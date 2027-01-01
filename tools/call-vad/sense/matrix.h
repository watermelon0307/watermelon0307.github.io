// Matrix layout and batch-one DynamicQuantizeLinear / MatMulInteger.
// Both builds produce the *same* integer product. No trained bytes are
// embedded in this file. Shapes and strides are for this one graph only.
#define BLOCK 16
#define COLS (70 * (Q + H + FF + H) + PAD)

static int corrections[MAX];
static int slab[MAX * BLOCK] ALIGNED;
static int cursor;

static int zero_point(Matrix m) {
    int a = model[m.zero];
    return (a & 128) ? ((a & 127) | (model[m.zero + 1] << 7)) : a;
}

// The last CTC block contains 15 real columns. Load the preceding byte
// and discard it rather than reading another tensor's first byte.
static Vec row16(const u8 *p, int remaining, int z) {
    if (remaining == 15) {
        return wasm_i8x16_shuffle(VLOAD(p - 1), wasm_i8x16_splat(z), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
                                  12, 13, 14, 15, 16);
    }
    return VLOAD(p);
}

#if USE_DOT
// The first operand of relaxed_dot is signed. Keeping every second
// operand in 0..127 makes signed/unsigned interpretations identical,
// and every pair of products fits int16. Preserve the *exact* remainder
// of each outlier instead of rounding the model into seven bits.
typedef signed char Sample;
#define STEP 4
#define WEIGHTS wasm_v128_load
#define MAC(a, b, c) wasm_i32x4_relaxed_dot_i8x16_i7x16_add(a, b, c)
enum { OUTLIERS = 76423 };
static int column_sum[COLS] ALIGNED;
static int boundary[COLS / BLOCK + 1];
static int remainder[OUTLIERS], count;

static int origin(int zero) { return zero < 64 ? 0 : zero > 192 ? 128 : zero - 64; }

static Vec window(Vec weights, Vec low, Vec high, int row) {
    Vec clipped = wasm_u8x16_min(wasm_u8x16_max(weights, low), high);
    unsigned bits = wasm_i8x16_bitmask(wasm_i8x16_ne(weights, clipped));
    if (bits) {
        u8 original[16], used[16];
        VSTORE(original, weights);
        VSTORE(used, clipped);
        while (bits) {
            int i = __builtin_ctz(bits);
            if (count >= OUTLIERS) __builtin_trap();
            // Signed correction in the high half. The low half is a
            // coordinate (row < 2048, column within the 16-wide tile).
            remainder[count++] = (original[i] - used[i]) * 65536 + row * BLOCK + i;
            bits &= bits - 1;
        }
    }
    return wasm_i8x16_sub(clipped, low);
}

static void interleave(u8 *dst, Vec a, Vec b, Vec c, Vec d) {
    Vec ab = wasm_i8x16_shuffle(a, b, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23);
    Vec cd = wasm_i8x16_shuffle(c, d, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23);
    Vec ef = wasm_i8x16_shuffle(a, b, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31);
    Vec gh = wasm_i8x16_shuffle(c, d, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31);
    VSTORE(dst, wasm_i16x8_shuffle(ab, cd, 0, 8, 1, 9, 2, 10, 3, 11));
    VSTORE(dst + 16, wasm_i16x8_shuffle(ab, cd, 4, 12, 5, 13, 6, 14, 7, 15));
    VSTORE(dst + 32, wasm_i16x8_shuffle(ef, gh, 0, 8, 1, 9, 2, 10, 3, 11));
    VSTORE(dst + 48, wasm_i16x8_shuffle(ef, gh, 4, 12, 5, 13, 6, 14, 7, 15));
}

static void tile(const u8 *w, u8 *dst, int k, int n, int remaining, int zero, int col) {
    Vec low = wasm_i8x16_splat(origin(zero)), high = wasm_i8x16_splat(origin(zero) + 127);
    Vec a = I(-k * zero), b = a, c = a, d = a;
    boundary[col / BLOCK] = count;
    for (int block = 0; block < k; block += 128) {
        Vec lo = I(0), hi = I(0);
        int end = block + 128 < k ? block + 128 : k;
        for (int t = block; t < end; t += 4) {
            Vec r[4];
#pragma clang loop unroll(full)
            for (int i = 0; i < 4; i++) {
                Vec data = row16(w + (t + i) * n, remaining, zero);
                lo = wasm_i16x8_add(lo, wasm_u16x8_extend_low_u8x16(data));
                hi = wasm_i16x8_add(hi, wasm_u16x8_extend_high_u8x16(data));
                r[i] = window(data, low, high, t + i);
            }
            interleave(dst, r[0], r[1], r[2], r[3]);
            dst += 64;
        }
        a = IADD(a, wasm_u32x4_extend_low_u16x8(lo));
        b = IADD(b, wasm_u32x4_extend_high_u16x8(lo));
        c = IADD(c, wasm_u32x4_extend_low_u16x8(hi));
        d = IADD(d, wasm_u32x4_extend_high_u16x8(hi));
    }
    VSTORE(column_sum + col, a);
    VSTORE(column_sum + col + 4, b);
    VSTORE(column_sum + col + 8, c);
    VSTORE(column_sum + col + 12, d);
    boundary[col / BLOCK + 1] = count;
}
#else
// Baseline SIMD128 has an exact signed 16-bit dot product. Interleave
// pairs of input channels per output and widen them during each load.
typedef short Sample;
#define STEP 2
#define WEIGHTS wasm_u16x8_load8x8
#define MAC(a, b, c) IADD(wasm_i32x4_dot_i16x8(a, b), c)

static void tile(const u8 *w, u8 *dst, int k, int n, int remaining, int zero, int col) {
    (void)col;
    for (int d = 0; d < k; d += 2) {
        Vec a = row16(w + d * n, remaining, zero);
        Vec b = row16(w + (d + 1) * n, remaining, zero);
        VSTORE(dst, wasm_i8x16_shuffle(a, b, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23));
        VSTORE(dst + 16,
               wasm_i8x16_shuffle(a, b, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31));
        dst += 32;
    }
}
#endif

static Sample xq[MAX * FF] ALIGNED;

static void pack(Matrix m, int k, int n) {
    int zero = zero_point(m);
    int stride = (n + 15) & -16;
    for (int j = 0; j < stride; j += BLOCK)
        tile(model + m.weights + j, buffer.scratch + j * k, k, n, n - j, zero, cursor + j);
    // The verified private copy can be repacked in place. layout.py
    // proves that alignment preserves all scalars and remaining tensors.
    __builtin_memcpy(PACKED(m), buffer.scratch, stride * k);
    cursor += stride;
}

static Vec rounded(const float *x, Vec step, Vec shift) {
    Vec value = wasm_f32x4_nearest(wasm_f32x4_div(VLOAD(x), step));
    return IADD(wasm_i32x4_trunc_sat_f32x4(value), shift);
}

static float quantize(const float *x, int rows, int k, int *zero, int zw) {
    Vec lo = F(0), hi = F(0);
    for (int i = 0; i < rows * k; i += 4) {
        Vec v = VLOAD(x + i);
        lo = wasm_f32x4_pmin(lo, v);
        hi = wasm_f32x4_pmax(hi, v);
    }
    lo = wasm_f32x4_pmin(lo, MIX(lo, lo, 2, 3, 0, 1));
    hi = wasm_f32x4_pmax(hi, MIX(hi, hi, 2, 3, 0, 1));
    float a = __builtin_fminf(wasm_f32x4_extract_lane(lo, 0), wasm_f32x4_extract_lane(lo, 1));
    float b = __builtin_fmaxf(wasm_f32x4_extract_lane(hi, 0), wasm_f32x4_extract_lane(hi, 1));
    float scale = b > a ? (b - a) / 255.f : 1.f;
    *zero = (int)__builtin_nearbyintf(-a / scale);
    Vec step = F(scale), shift = I(*zero - 128);
    for (int t = 0; t < rows; t++) {
        Vec sum = I(0);
        for (int d = 0; d < k; d += STEP * 4) {
            const float *p = x + t * k + d;
            Vec left = wasm_i16x8_narrow_i32x4(rounded(p, step, shift), rounded(p + 4, step, shift));
#if USE_DOT
            Vec right =
                wasm_i16x8_narrow_i32x4(rounded(p + 8, step, shift), rounded(p + 12, step, shift));
            Vec values = wasm_i8x16_narrow_i16x8(left, right);
            sum = MAC(values, wasm_i8x16_splat(1), sum);
#else
            Vec clamp =
                wasm_i16x8_min(wasm_i16x8_max(left, wasm_i16x8_splat(-128)), wasm_i16x8_splat(127));
            Vec values = wasm_i16x8_add(clamp, wasm_i16x8_splat(128 - *zero));
            sum = MAC(values, wasm_i16x8_splat(1), sum);
#endif
            VSTORE(xq + t * k + d, values);
        }
        sum = IADD(sum, MIX(sum, sum, 2, 3, 0, 1));
        int total = wasm_i32x4_extract_lane(sum, 0) + wasm_i32x4_extract_lane(sum, 1);
#if USE_DOT
        corrections[t] = total * (origin(zw) - zw);
#else
        corrections[t] = -total * zw;
#endif
    }
    return scale;
}

// For each pair of frames, accumulate 16 adjacent outputs without any
// horizontal reduction. MAX is a multiple of four, so a final dummy row
// is always inside the allocation and never reaches the next layer.
static void mul(const float *x, float *out, int rows, int k, int n, Matrix m) {
    int za;
    float scale = quantize(x, rows, k, &za, zero_point(m)) * *GET(m.scale);
    const f1 *bias = GET(m.bias);
    int stride = (n + 15) & -16;
    for (int j = 0; j < stride; j += BLOCK) {
        const u8 *base = PACKED(m) + j * k;
        Vec adjust[4], offset[4];
        for (int lane = 0; lane < 4; lane++) {
            int col = j + lane * 4;
            if (col + 4 <= n) {
                offset[lane] = VLOAD(bias + col);
            } else {
                // The only partial block ends with three valid biases.
                // Fill the unused lane without reading past the tensor.
                Vec last = VLOAD(bias + n - 4);
                offset[lane] = MIX(last, F(0), 1, 2, 3, 4);
            }
#if USE_DOT
            adjust[lane] = wasm_i32x4_mul(I(128 - za), VLOAD(column_sum + cursor + j + lane * 4));
#else
            adjust[lane] = I(0);
#endif
        }
        for (int t = 0; t < rows; t += 2) {
            Vec first[4], second[4];
            for (int h = 0; h < 4; h++) first[h] = second[h] = adjust[h];
            const Sample *a = xq + t * k;
            const u8 *w = base;
#pragma clang loop unroll(disable)
            for (int d = 0; d < k; d += STEP, w += BLOCK * STEP, a += STEP) {
                Vec x0 = wasm_v128_load32_splat(a);
                Vec x1 = wasm_v128_load32_splat(a + k);
#pragma clang loop unroll(full)
                for (int h = 0; h < 4; h++) {
                    Vec weights = WEIGHTS(w + h * 4 * STEP);
                    first[h] = MAC(x0, weights, first[h]);
                    second[h] = MAC(x1, weights, second[h]);
                }
            }
            for (int h = 0; h < 4; h++) {
                VSTORE(slab + t * BLOCK + h * 4, IADD(first[h], I(corrections[t])));
                VSTORE(slab + (t + 1) * BLOCK + h * 4, IADD(second[h], I(corrections[t + 1])));
            }
        }
#if USE_DOT
        int group = (cursor + j) / BLOCK;
        for (int mpos = boundary[group]; mpos < boundary[group + 1]; mpos++) {
            int z = remainder[mpos];
            int d = (z & 65535) / BLOCK, column = z & 15, delta = z >> 16;
            for (int t = 0; t < rows; t++) slab[t * BLOCK + column] += xq[t * k + d] * delta;
        }
#endif
        for (int t = 0; t < rows; t++) {
            float *dst = out + t * stride + j;
            for (int h = 0; h < BLOCK; h += 4) {
                Vec v = wasm_f32x4_convert_i32x4(VLOAD(slab + t * BLOCK + h));
                Vec b = offset[h / 4];
                VSTORE(dst + h, FADD(b, FMUL(F(scale), v)));
            }
        }
    }
    cursor += stride;
}
