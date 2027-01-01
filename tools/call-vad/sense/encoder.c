// WARMTH • single-utterance, batch-one SenseVoiceSmall INT8 encoder.
// Only for the model authenticated by os/call-pack-worker.mjs. The module
// has no host imports, threads, filesystem or audio capture.
// Softmax math and operation ordering follow ONNX Runtime Web 1.31.1.
// Copyright (c) Microsoft Corporation. MIT, see ../../../vendor/ort/LICENSE.txt.
#include <wasm_simd128.h>

typedef struct {
    int weights, bias, zero, scale;
} Matrix;
typedef struct {
    int mul, bias;
} Norm;
typedef struct {
    Norm in, post;
    int conv;
    Matrix qkv, out, ff1, ff2;
} Layer;
#include "layout.h"

typedef unsigned char u8;
typedef float f1 __attribute__((aligned(1)));
typedef v128_t Vec;
#define PUB(s) __attribute__((export_name(s)))
#define ALIGNED __attribute__((aligned(16)))
// Up to 22 s of audio (367 stacked frames), four controls and
// padding for vector operations on groups of four complete rows.
#define MAX 372
#define H 512
#define Q 1536
#define C 25055
#define PAD 25056
#define CH 560
#define D 128
#define FF 2048
#define GET(i) ((const f1 *)(model + (i)))
#define VLOAD wasm_v128_load
#define VSTORE wasm_v128_store
#define FADD wasm_f32x4_add
#define FMUL wasm_f32x4_mul
#define FSUB wasm_f32x4_sub
#define F wasm_f32x4_splat
#define IADD wasm_i32x4_add
#define I wasm_i32x4_splat
#define MIX wasm_i32x4_shuffle

// The packing scratchpad becomes the output buffer after initialization.
static u8 model[MODEL_BYTES] __attribute__((aligned(64)));
static union {
    float logits[MAX * PAD];
    u8 scratch[H * PAD];
} buffer ALIGNED;
#define scores buffer.logits
#define PACKED(m) (model + ((m).weights & -64))

static float state[MAX * CH], nx[MAX * CH], pe[MAX * CH], qkv[MAX * Q], ff[MAX * FF], att[MAX * H],
    work[MAX * H];
static float kernel[70][11 * H] ALIGNED;

static int ready, verified, used;
static float row[MAX], query[D];

#include "matrix.h"

PUB("model") int model_addr(void) { return (int)model; }
PUB("bytes") int model_size(void) { return MODEL_BYTES; }
PUB("input") int input_addr(void) { return (int)(state + 4 * CH); }

static inline float hsum(Vec v) {
    v = FADD(v, MIX(v, v, 2, 3, 0, 1));
    return wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1);
}

// Transpose four contiguous rows into the four corresponding columns.
static inline void transpose(Vec *dst, const float *p, int stride) {
    Vec a = VLOAD(p), b = VLOAD(p + stride), c = VLOAD(p + 2 * stride), d = VLOAD(p + 3 * stride);
    Vec p0 = MIX(a, c, 0, 1, 4, 5), p1 = MIX(b, d, 0, 1, 4, 5);
    Vec p2 = MIX(a, c, 2, 3, 6, 7), p3 = MIX(b, d, 2, 3, 6, 7);
    dst[0] = MIX(p0, p1, 0, 4, 2, 6);
    dst[1] = MIX(p0, p1, 1, 5, 3, 7);
    dst[2] = MIX(p2, p3, 0, 4, 2, 6);
    dst[3] = MIX(p2, p3, 1, 5, 3, 7);
}
// Welford reductions run across frames, never across channels.
// Changing the reduction order even slightly can change the *next*
// layer's dynamic quantization and therefore its transcript.
static void normalize(const float *x, float *out, int n, int k, Norm r) {
    const f1 *weight = GET(r.mul), *bias = GET(r.bias);
    for (int t = 0; t < n; t += 4, x += 4 * k, out += 4 * k) {
        Vec mean = F(0), m2 = F(0);
        for (int a = 0; a < k; a += 4) {
            Vec cols[4];
            transpose(cols, x + a, k);
            for (int i = 0; i < 4; i++) {
                Vec delta = FSUB(cols[i], mean);
                mean = FADD(mean, wasm_f32x4_div(delta, F((float)(a + i + 1))));
                m2 = FADD(m2, FMUL(delta, FSUB(cols[i], mean)));
            }
        }
        Vec sigma = wasm_f32x4_sqrt(FADD(wasm_f32x4_div(m2, F((float)k)), F(1.e-5f)));
#pragma clang loop unroll(full)
        for (int i = 0; i < 4; i++) {
            float m[4], s[4];
            VSTORE(m, mean);
            VSTORE(s, sigma);
            for (int a = 0; a < k; a += 4) {
                Vec y = wasm_f32x4_div(FSUB(VLOAD(x + i * k + a), F(m[i])), F(s[i]));
                VSTORE(out + i * k + a, FADD(VLOAD(bias + a), FMUL(VLOAD(weight + a), y)));
            }
        }
    }
}

// Restrict to nonpositive values used by softmax. MLAS coefficients
// and reduction order from Microsoft ONNX Runtime v1.31.1 (MIT).
static inline Vec exp4(Vec x) {
    x = wasm_f32x4_pmax(F(-88.3762626647949f), x);
    Vec a = wasm_f32x4_nearest(FMUL(x, F(1.44269504088896341f)));
    x = FSUB(x, FMUL(a, F(.693145752f)));
    x = FSUB(x, FMUL(a, F(1.42860677e-6f)));
    Vec p = F(0x1.694000p-10f);
    p = FADD(FMUL(p, x), F(0x1.125edcp-7f));
    p = FADD(FMUL(p, x), F(0x1.555b5ap-5f));
    p = FADD(FMUL(p, x), F(0x1.555450p-3f));
    p = FADD(FMUL(p, x), F(0x1.fffff6p-2f));
    p = FADD(FMUL(p, x), F(1.f));
    p = FADD(FMUL(p, x), F(1.f));
    return FMUL(p, wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(FADD(F(127.f), a)), 23));
}
static float softmax(float *row, int n, float mx) {
    Vec sum = F(0);
    int t = 0;
    for (; t <= n - 4; t += 4) {
        Vec v = exp4(FSUB(VLOAD(row + t), F(mx)));
        VSTORE(row + t, v);
        sum = FADD(sum, v);
    }
    float d = hsum(sum);
    for (; t < n; t++) {
        Vec v = exp4(F(row[t] - mx));
        row[t] = wasm_f32x4_extract_lane(v, 0);
        d += row[t];
    }
    return 1.f / d;
}

// sinf/cosf coefficients from FreeBSD msun via musl (k_sinf.c/k_cosf.c).
// Conversion to float by Ian Lance Taylor, Cygnus Support; optimized by Bruce D. Evans.
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this software is freely
// granted, provided that this notice is preserved.
static void build_positions(void) {
    float steps[CH / 2];
    for (int i = 0; i < CH / 2; i += 4) {
        Vec x = wasm_f32x4_make(i, i + 1, i + 2, i + 3);
        VSTORE(steps + i, exp4(FMUL(x, F(-9.2103405f / 279.f))));
    }
    // The only arguments are in (0,MAX]. Reduce to a quadrant before
    // applying the two single-precision polynomials in double precision.
    for (int t = 0; t < MAX; t++)
        for (int j = 0; j < CH / 2; j++) {
            double a = steps[j] * (t + 1);
            int turn = (int)(a * 0.63661977236758134 + 0.5);
            double x = a - turn * 1.5707963267948966;
            double z = x * x;
            const double sin1 = -0x15555554cbac77.0p-55, sin2 = 0x111110896efbb2.0p-59;
            const double sin3 = -0x1a00f9e2cae774.0p-65, sin4 = 0x16cd878c3b46a7.0p-71;
            const double cos1 = -0x1ffffffd0c5e81.0p-54, cos2 = 0x155553e1053a42.0p-57;
            const double cos3 = -0x16c087e80f1e27.0p-62, cos4 = 0x199342e0ee5069.0p-68;
            float s = x + x * z * ((sin1 + z * sin2) + z * z * (sin3 + z * sin4));
            float c = 1. + z * ((cos1 + z * cos2) + z * z * (cos3 + z * cos4));
            if (turn & 1) {
                float prev = s;
                s = c;
                c = -prev;
            }
            if (turn & 2) {
                s = -s;
                c = -c;
            }
            pe[t * CH + j] = s;
            pe[t * CH + j + CH / 2] = c;
        }
}
static Vec keys[MAX / 4][D];
static float values[MAX][D];
// Queries are scaled before the dot product. Accumulate consecutive
// values in groups of 128 as in ORT Web's WASM SGEMM.
static void attention(int n) {

    for (int h = 0; h < H; h += D) {
        for (int t = 0; t < n; t += 4)
            for (int j = 0; j < D; j += 4) transpose(keys[t / 4] + j, qkv + t * Q + H + h + j, Q);
        for (int t = 0; t < n; t++)
            for (int j = 0; j < D; j += 4) VSTORE(values[t] + j, VLOAD(qkv + t * Q + H * 2 + h + j));
        for (int t = 0; t < n; t++) {

            for (int j = 0; j < D; j += 4)
                VSTORE(query + j, FMUL(VLOAD(qkv + t * Q + h + j), F(.08838834765f)));
            int u = 0;
            for (; u + 12 <= n; u += 12) {
                Vec x = F(0), y = F(0), z = F(0);
                for (int j = 0; j < D; j++) {
                    Vec factor = wasm_v128_load32_splat(query + j);
                    x = FADD(x, FMUL(factor, keys[u / 4][j]));
                    y = FADD(y, FMUL(factor, keys[u / 4 + 1][j]));
                    z = FADD(z, FMUL(factor, keys[u / 4 + 2][j]));
                }
                VSTORE(row + u, x);
                VSTORE(row + u + 4, y);
                VSTORE(row + u + 8, z);
            }
            for (; u < n; u += 4) {
                Vec x = F(0);
                for (int j = 0; j < D; j++)
                    x = FADD(x, FMUL(wasm_v128_load32_splat(query + j), keys[u / 4][j]));
                VSTORE(row + u, x);
            }
            float mx = row[0];
            for (int j = 1; j < n; j++)
                if (row[j] > mx) mx = row[j];
            float inv = softmax(row, n, mx);
            for (int i = 0; i < n; i += 4) VSTORE(row + i, FMUL(VLOAD(row + i), F(inv)));
            float *dst = att + t * H + h;
            for (int block = 0; block < n; block += 128) {
                int end = block + 128 < n ? block + 128 : n;
                for (int j = 0; j < D; j += 16) {
                    Vec a = F(0), b = F(0), c = F(0), d = F(0);
                    for (int i = block; i < end; i++) {
                        Vec factor = wasm_v128_load32_splat(row + i);
                        const float *p = values[i] + j;
                        a = FADD(a, FMUL(factor, VLOAD(p)));
                        b = FADD(b, FMUL(factor, VLOAD(p + 4)));
                        c = FADD(c, FMUL(factor, VLOAD(p + 8)));
                        d = FADD(d, FMUL(factor, VLOAD(p + 12)));
                    }
                    if (block) {
                        a = FADD(a, VLOAD(dst + j));
                        b = FADD(b, VLOAD(dst + j + 4));
                        c = FADD(c, VLOAD(dst + j + 8));
                        d = FADD(d, VLOAD(dst + j + 12));
                    }
                    VSTORE(dst + j, a);
                    VSTORE(dst + j + 4, b);
                    VSTORE(dst + j + 8, c);
                    VSTORE(dst + j + 12, d);
                }
            }
        }
    }
}

// The scalar tail of the depthwise memory filter starts at tap zero,
// then accumulates groups of four as in the reference matrix-vector path.
static void residual(int layer, int n) {
    for (int t = 0; t < n; t++) {
        float *dst = state + t * H;
        const float *v = qkv + t * Q + 2 * H;
        for (int i = 0; i < H; i += 4) {
            Vec total = F(0), part = F(0);
            for (int j = 0; j < 11; j++) {
                int a = t + j - 5;
                Vec z = (unsigned)a < (unsigned)n
                            ? FMUL(VLOAD(v + (j - 5) * Q + i), VLOAD(kernel[layer] + j * H + i))
                            : F(0);
                if (t >= (n & -4) && j >= 1 && j <= 8) {
                    part = FADD(part, z);
                    if ((j & 3) == 0) {
                        total = FADD(total, part);
                        part = F(0);
                    }
                } else
                    total = FADD(total, z);
            }

            total = FADD(FADD(total, VLOAD(v + i)), VLOAD(work + t * H + i));
            if (layer) total = FADD(total, VLOAD(dst + i));
            VSTORE(dst + i, total);
        }
    }
}

// Clear all active frame buffers on success and on a rejected decode.
// Undoing a pack or retaining a microphone sample is never necessary.
PUB("clear") void release(void) {
    if (!used) return;
#define WIPE(a, n) __builtin_memset(a, 0, (n) * sizeof((a)[0]))
    WIPE(state, used * CH);
    WIPE(nx, used * CH);
    WIPE(qkv, used * Q);
    WIPE(ff, used * FF);
    WIPE(att, used * H);
    WIPE(work, used * H);
    WIPE(xq, used * FF);
    WIPE(slab, used * BLOCK);
    WIPE(keys, used / 4);
    WIPE(values, used);
    WIPE(row, used);
    WIPE(query, D);
    WIPE(corrections, used);
    WIPE(scores, used * PAD);
#undef WIPE
    used = 0;
}

// Run this before reading the user's installed model. The fixture has
// an odd row count, a padded last block, positive/negative extremes and
// both signs of outliers. Compare against a scalar integer product.
PUB("check") int self_check(void) {
    if (ready || verified) return 0;
    Matrix m = {128, 1024, 8, 16};
    model[m.zero] = 173;
    model[m.zero + 1] = 1;
    float quarter = .25f;
    __builtin_memcpy(model + m.scale, &quarter, 4);
    for (int j = 0; j < 31; j++) {
        float b = (float)j * .5f;
        __builtin_memcpy(model + m.bias + j * 4, &b, 4);
        for (int i = 0; i < 16; i++) model[m.weights + i * 31 + j] = (u8)(i * 67 + j * 29);
    }
    used = 4;
    for (int i = 0; i < 48; i++) state[i] = (float)((i * 73) & 255) - 128.f;
    state[1] = 127.f;
    int expected[3][31];
    for (int t = 0; t < 3; t++)
        for (int j = 0; j < 31; j++) {
            int sum = 0;
            for (int d = 0; d < 16; d++)
                sum += (int)state[t * 16 + d] * (model[m.weights + d * 31 + j] - 173);
            expected[t][j] = sum;
        }
    pack(m, 16, 31);
    cursor = 0;
    mul(state, nx, 3, 16, 31, m);
    int ok = 1;
    for (int t = 0; t < 3; t++)
        for (int j = 0; j < 31; j++)
            if (nx[t * 32 + j] != (float)expected[t][j] * quarter + (float)j * .5f) ok = 0;
    cursor = 0;
#if USE_DOT
    count = 0;
#endif
    __builtin_memset(model, 0, 1152);
    release();
    verified = ok;
    return ok;
}

PUB("init") int init(void) {
    if (ready || !verified) return 0;
    for (int i = 0; i < 70; i++) {
        const Layer *l = layers + i;
        pack(l->qkv, i ? H : CH, Q);
        pack(l->out, H, H);
        pack(l->ff1, H, FF);
        pack(l->ff2, FF, H);
        const f1 *src = GET(l->conv);
        for (int t = 0; t < 11; t++)
            for (int x = 0; x < H; x++) kernel[i][t * H + x] = src[x * 11 + t];
    }
    pack(last_matrix, H, C);
    if (cursor != COLS) return 0;
#if USE_DOT
    if (count != OUTLIERS) return 0;
#endif
    build_positions();
    __builtin_memset(buffer.scratch, 0, sizeof(buffer.scratch));
    ready = 1;
    return 1;
}

PUB("run") int infer(int rows, int lang) {
    if (!ready || rows < 1 || rows > 367 || used) return 0;
    if (lang != 0 && lang != 3 && lang != 4 && lang != 7 && lang != 11 && lang != 12) return 0;
    used = (rows + 4 + 3) & -4;
    int n = rows + 4;
    cursor = 0;
    const int prefix[4] = {lang, 1, 2, 14};
    for (int i = 0; i < 4; i++)
        for (int j = 0; j < CH; j += 4)
            VSTORE(state + i * CH + j, VLOAD(GET(EMBED) + prefix[i] * CH + j));
    for (int j = 0; j < n * CH; j += 4)
        VSTORE(state + j, FADD(FMUL(VLOAD(state + j), F(22.627416998f)), VLOAD(pe + j)));
    for (int i = 0; i < 70; i++) {
        const Layer *l = layers + i;
        const int k = i ? H : CH;
        if (i == 50) normalize(state, state, n, H, post_norm);
        normalize(state, nx, n, k, l->in);
        mul(nx, qkv, n, k, Q, l->qkv);
        attention(n);
        mul(att, work, n, H, H, l->out);
        residual(i, n);
        normalize(state, nx, n, H, l->post);
        mul(nx, ff, n, H, FF, l->ff1);
        for (int j = 0; j < n * FF; j += 4) VSTORE(ff + j, wasm_f32x4_pmax(F(0), VLOAD(ff + j)));
        mul(ff, work, n, FF, H, l->ff2);
        for (int j = 0; j < n * H; j += 4) VSTORE(state + j, FADD(VLOAD(state + j), VLOAD(work + j)));
    }
    normalize(state, nx, n, H, final_norm);
    mul(nx, scores, n, H, C, last_matrix);
    for (int t = 1; t < n; t++) __builtin_memmove(scores + t * C, scores + t * PAD, C * 4);
    if (cursor != COLS) return 0;
    return (int)scores;
}
