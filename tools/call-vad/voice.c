// WARMTH in-call voice activity. Single stream inference for the architecture
// and weights of Silero VAD 6.3 (Silero Team, MIT, see vendor/silero/LICENSE.txt).
// Static memory, no WASI, networking, allocator, threads or native audio access.
#include "weights.h"
#define EXPORTED(name) __attribute__((export_name(name)))

extern double external_exp(double) __attribute__((import_module("env"), import_name("exp")));
extern double external_sin(double) __attribute__((import_module("env"), import_name("sin")));
static float params[WEIGHTS];
static float basis[258][256];

// One WebAssembly instance per active input. Only the previous 64 samples,
// hidden and cell state are required across blocks.
static struct {
    float x[64 + 512 + 64];
    float spec[6][129], one[6][128], two[4][64], three[3][64], four[128];
    float cell[128], hidden[128], gates[512];
} s;

static inline float sigmoid(float x) { return 1.f / (1.f + (float)external_exp(-x)); }
static inline float activation(float x) { return 2.f * sigmoid(x+x) - 1.f; }
static inline float relu(float x) { return x > 0.f ? x : 0.f; }

static float from_half(unsigned bits) {
    // The pinned weights are finite. Handle subnormal values explicitly.
    unsigned exponent = (bits >> 10) & 31;
    unsigned fraction = bits & 1023;
    union { unsigned u; float f; } v;
    v.u = ((exponent + 112) << 23) | (fraction << 13);
    float value = exponent ? v.f : (float)fraction / 16777216.f;
    return bits & 32768 ? -value : value;
}

EXPORTED("init") unsigned init(void) {
    for (int i = 0; i < WEIGHTS; i++) params[i] = from_half(packed[i]);
    double sine[256];
    for (int n = 0; n < 256; n++) sine[n] = external_sin(n * (3.141592653589793 / 128.));
    for (int n = 0; n < 256; n++) {
        const double w = .5 - .5 * sine[(n + 64) & 255];
        for (int k = 0; k <= 128; k++) {
            basis[k][n] = w * sine[(n*k + 64) & 255];
            basis[k+129][n] = -w * sine[(n*k) & 255];
        }
    }
    return (unsigned)&s.x[64];
}

static inline float dot(const float *a, const float *b, int len) {
    // Four independent accumulators avoid a long scalar dependency chain.
    float p=0, q=0, r=0, u=0;
    int i=0;
    for (; i+3<len; i+=4) {
        p+=a[i]*b[i]; q+=a[i+1]*b[i+1]; r+=a[i+2]*b[i+2]; u+=a[i+3]*b[i+3];
    }
    for (; i<len; i++) p+=a[i]*b[i];
    return (p+q)+(r+u);
}

// Each input has a permanently zero time slot on either side.
static inline void layer(const float *input, float *output, int features, int channels,
                         int steps, int stride, const float *w, const float *bias) {
    const int width = features*3;
    for (int t=0; t<steps; t++) {
        const float *start = input + t * stride * features;
        for (int i=0; i<channels; i++)
            *output++ = relu(dot(start, w+i*width, width) + bias[i]);
    }
}

EXPORTED("score") float score(void) {
    for (int i=0; i<64; i++) s.x[576+i] = s.x[574-i]; // reflect right
    for (int t=0; t<4; t++) {
        const float *x = &s.x[t*128];
        for (int k=0; k<=128; k++) {
            const float re = dot(x, basis[k], 256);
            const float im = dot(x, basis[k+129], 256);
            s.spec[t+1][k] = __builtin_sqrtf(re*re + im*im);
        }
    }
    for (int i=0; i<64; i++) s.x[i] = s.x[512+i];
    layer(s.spec[0], s.one[1],   129, 128, 4, 1, conv1_weight, conv1_bias);
    layer(s.one[0],  s.two[1],   128,  64, 2, 2, conv2_weight, conv2_bias);
    layer(s.two[0],  s.three[1],  64,  64, 1, 2, conv3_weight, conv3_bias);
    layer(s.three[0], s.four,     64, 128, 1, 1, conv4_weight, conv4_bias);
    for (int k=0; k<512; k++) {
        s.gates[k] = lstm_cell_bias_hh[k] + lstm_cell_bias_ih[k]
                   + dot(s.hidden, lstm_cell_weight_hh+k*128, 128)
                   + dot(s.four, lstm_cell_weight_ih+k*128, 128);
    }
    float logit = final_conv_bias[0];
    for (int i=0; i<128; i++) {
        const float *g = s.gates+i;
        s.cell[i] = sigmoid(g[128])*s.cell[i] + sigmoid(g[0])*activation(g[256]);
        s.hidden[i] = sigmoid(g[384])*activation(s.cell[i]);
        logit += final_conv_weight[i]*relu(s.hidden[i]);
    }
    return sigmoid(logit);
}

// Optional local dialect hints can reuse the four current STFT frames in
// this worker. The main thread receives no spectrum or voice identity.
EXPORTED("spectrum") unsigned spectrum(void) { return (unsigned)&s.spec[1][0]; }

EXPORTED("reset") void reset(void) {
    volatile unsigned char *p = (unsigned char *)&s;
    for (unsigned i=0; i<sizeof(s); i++) p[i]=0;
}
