// Optional preliminary language cue, or corroboration for ambiguous Chinese.
// A separate instance in the private voice worker. No mic, WASI, heap or I/O.
#include "filters.h"
#define EXPORT(x) __attribute__((export_name(x)))
extern double ext_log(double) __attribute__((import_module("env"), import_name("log")));

#define WIDTH 384
static float weights[SIZE];
#ifdef PREVIEW
static float predictions[PREVIEW];
#endif
static struct {
    float spectrum[4][129];
    float mel[WIDTH][32];
    float a[(WIDTH+8)*64], b[(WIDTH+8)*64];
    float pool[192], hidden[96];
    unsigned count;
} state;
static float max(float x,float y) {return x>y?x:y;}

EXPORT("reset") void reset(void) {
#ifdef PREVIEW
    for(int i=0;i<PREVIEW;i++)predictions[i]=0;
#endif
    volatile unsigned char *p=(unsigned char*)&state;
    for (unsigned i=0;i<sizeof(state);i++)p[i]=0;
}

EXPORT("init") unsigned init(void) {
    for(unsigned i=0;i<SIZE;i++)weights[i]=(float)packed[i];
    return (unsigned)state.spectrum;
}

// Four adjacent 8 ms magnitude frames from the voice detector. Compress
// immediately into a bounded ring. The time axis is independent of sample rate.
EXPORT("feed") void feed(void) {
    for (int t=0;t<4;t++) {
        float *frame=state.mel[state.count++%WIDTH];
        for(int k=0;k<32;k++)frame[k]=0;
        for(unsigned j=0;j<BANDS;j++) {
            float v=state.spectrum[t][bins[j]];
            frame[mels[j]]+=v*v*mix[j];
        }
        for(int k=0;k<32;k++)frame[k]=4.342944819f*ext_log(frame[k]+1.e-14);
    }
}

static inline float dot(const float *x,const float *w,int size) {
    float a=0,b=0,c=0,d=0;
    for(int i=0;i<size;i+=4) {
        a+=x[i]*w[i]; b+=x[i+1]*w[i+1]; c+=x[i+2]*w[i+2]; d+=x[i+3]*w[i+3];
    }
    return (a+b)+(c+d);
}

// Per-output symmetric 8-bit weights. Batch normalisation is folded
// into the channel scale and bias at build time.
static inline int layer(const float *x,float *out,int steps,int channels,int size,
                        int k,int stride,int gap,const float *w,const float *gain,const float *bias) {
    int len=(steps+stride-1)/stride;
    for(int i=0;i<len;i++) {
        int first=i*stride-k/2*gap;
        // One four-lane group produces four output channels together.
        // Operands are pre-interleaved by the builder. No horizontal sum
        // or browser-specific intrinsic is needed in the inner loop.
        typedef float vector __attribute__((vector_size(16), aligned(4), may_alias));
        for(int j=0;j<size;j+=4) {
            const vector *kernel=(const vector*)(w+j*channels*k);
            vector a={0},b={0},c={0},d={0};
            for(int h=0;h<k;h++) {
                int t=first+gap*h;
                if(t<0||t>=steps)continue;
                const float *p=x+t*channels;
                const vector *v=kernel+h*channels;
                for(int z=0;z<channels;z+=4) {
                    a+=v[z]*p[z]; b+=v[z+1]*p[z+1];
                    c+=v[z+2]*p[z+2]; d+=v[z+3]*p[z+3];
                }
            }
            const vector value=*(const vector*)(bias+j)+*(const vector*)(gain+j)*((a+b)+(c+d));
            for(int lane=0;lane<4;lane++)out[i*size+j+lane]=max(0.f,value[lane]);
        }
    }
    return len;
}

// Called on active speech, never in the audio worklet.
// The caller rejects short, stale, uncertain and unsupported results.
#ifdef PREVIEW
EXPORT("predict") unsigned predict(void) {
#else
EXPORT("predict") float predict(void) {
#endif
    float *a=state.a,*b=state.b;
    int n=state.count<WIDTH?state.count:WIDTH;
#ifdef PREVIEW
    if(n<112)return 0;
#else
    if(n<256)return 0.f;
#endif
    float peak=-1000.f;
    for(int i=0;i<n;i++) {
        const float *x=state.mel[(state.count-n+i)%WIDTH];
        for(int j=0;j<32;j++) {
            a[i*32+j]=x[j];
            peak=max(peak,x[j]);
        }
    }
    for(int j=0;j<32;j++) {
        float mean=0,var=0;
        for(int i=0;i<n;i++){
            float v=max(-46.f,a[i*32+j]-peak);
            a[i*32+j]=v; mean+=v;
        }
        mean/=n;
        for(int i=0;i<n;i++) {
            float v=a[i*32+j]-mean;
            var+=v*v;
        }
        float scale=1.f/__builtin_sqrtf(var/n+13.f);
        for(int i=0;i<n;i++)a[i*32+j]=(a[i*32+j]-mean)*scale;
    }
    n=layer(a,b,n,32,64,5,2,1,F0);
    n=layer(b,a,n,64,64,3,2,1,F1);
    n=layer(a,b,n,64,80,3,1,1,F2);
    n=layer(b,a,n,80,96,3,1,2,F3);
    n=layer(a,b,n,96,96,3,1,3,F4);
    n=layer(b,a,n,96,96,1,1,1,F5);
    for(int j=0;j<96;j++) {
        float mean=0,var=0;
        for(int i=0;i<n;i++) mean+=a[i*96+j];
        mean/=n;
        for(int i=0;i<n;i++) {
            float v=a[i*96+j]-mean;
            var+=v*v;
        }
        state.pool[j]=mean;
        state.pool[j+96]=__builtin_sqrtf(var/n);
    }
    layer(state.pool,state.hidden,1,192,96,1,1,1,F6);
#ifdef PREVIEW
    for(int i=0;i<PREVIEW;i++) {
        predictions[i]=last_bias[i]+last_gain[i]*dot(state.hidden,weights+FINAL+96*i,96);
    }
    return (unsigned)predictions;
#else
    return last_bias+last_gain*dot(state.hidden,weights+FINAL,96);
#endif
}
