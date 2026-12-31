// A small supplemental pause cue. No audio input, transcript, browser
// hooks or speaker model. The input is an existing 32ms VAD spectrum.
#include "end.h"
#define EXPORT(x) __attribute__((export_name(x)))
extern double ext_log(double) __attribute__((import_module("env"), import_name("log")));
#define W 192
#define B 32
#define R 320
static const unsigned char bins[B+1]={0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,18,20,22,25,28,31,35,39,44,50,57,65,75,86,98,112,129};
static float spectrum[516],weight[sizeof(parameters)],a[W*B/2],b[W*B/2];
static struct{float x[R][B],energy[R];int used,index;} state;
static float high(float a,float b){return a>b?a:b;}
static float low(float a,float b){return a<b?a:b;}

EXPORT("init") unsigned init(void){
    for(unsigned i=0;i<sizeof(parameters);i++)weight[i]=parameters[i];
    return (unsigned)spectrum;
}

EXPORT("reset") void reset(void){
    state.used=state.index=0;
    for(int i=0;i<R;i++){
        state.energy[i]=0;
        for(int j=0;j<B;j++)state.x[i][j]=0;
    }
    for(int i=0;i<W*B/2;i++)a[i]=b[i]=0;
    for(int i=0;i<516;i++)spectrum[i]=0;
}
EXPORT("feed") void feed(void){
    for(int t=0;t<4;t++){
        float power=0,*src=spectrum+129*t;
        for(int band=0;band<B;band++){
            float sum=0;
            for(int i=bins[band];i<bins[band+1];i++)sum+=src[i]*src[i];
            power+=sum;
            state.x[state.index][band]=high(0,low(255,__builtin_nearbyintf(128+6*ext_log(sum+1e-12f))));
        }
        state.energy[state.index]=power;
        if(state.used<R)state.used++;
        state.index=(state.index+1)%R;
    }
}

static float act(float z){return z*low(6,high(0,z+3))*(1.f/6.f);}
static inline float dot(const float *x,const float *w,int n){
    float q=0,p=0,r=0,k=0;
    for(int i=0;i<n;i+=4){
        p+=x[i]*w[i];q+=x[i+1]*w[i+1];r+=x[i+2]*w[i+2];k+=x[i+3]*w[i+3];
    }
    return (p+q)+(r+k);
}
static void layer(float *x,float *y,int steps,int in,int out,int kernel,int *offset,int *channel){
    int width=in*kernel;
    for(int i=0;i<steps;i+=2){
        int start=i-kernel/2;
        int skip=start<0?-start:0;
        int limit=start+kernel>steps?steps-start:kernel;
        for(int j=0;j<out;j++){
            int row=*channel+j;
            const float *w=weight+*offset+j*width+skip*in;
            float z=dot(x+(start+skip)*in,w,(limit-skip)*in);
            *y++=act(base[row]+z*scales[row]);
        }
    }
    *offset+=width*out;
    *channel+=out;
}
static float energy(int t){
    return t<0||t>=state.used?0:state.energy[(state.index+R-1-t)%R];
}
EXPORT("predict") float predict(void){
    if(state.used<48)return 0;
    float peak=0;
    for(int t=0;t<state.used;t++){
        float e=energy(t+2)+energy(t+1)+energy(t)+energy(t-1);
        peak=high(peak,e);
    }
    if(peak<1e-6f)return 0;
    int stop=0;
    while(stop<state.used&&energy(stop+2)+energy(stop+1)+energy(stop)+energy(stop-1)<.0025f*peak)stop++;
    if(stop>38||state.used-stop<40)return 0;
    float level=0;
    for(int j=0;j<W/2;j++) {
        int t=W-2*j+stop;
        const float *first=state.x[(state.index+R-(t<=state.used?t:state.used))%R];
        const float *second=state.x[(state.index+R-(t-1<=state.used?t-1:state.used))%R];
        for(int k=0;k<B;k++){
            float z=.5f*(first[k]+second[k]);
            a[j*B+k]=z;
            level=high(level,z);
        }
    }
    for(int j=0;j<W*B/2;j++)a[j]=high(-1.9f,(a[j]-level+50)*.04f);
    int offset=0,ch=0;
    layer(a,b,96,32,24,3,&offset,&ch);
    layer(b,a,48,24,24,5,&offset,&ch);
    layer(a,b,24,24,32,3,&offset,&ch);
    layer(b,a,12,32,32,3,&offset,&ch);
    layer(a,b,6,32,32,3,&offset,&ch);
    for(int j=0;j<24;j++){
        a[j]=act(base[ch]+scales[ch]*dot(b,weight+offset,96));ch++;offset+=96;
    }
    return base[ch]+scales[ch]*dot(a,weight+offset,24);
}
