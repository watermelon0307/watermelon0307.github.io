// Read-only, local language evidence from a short, normalised transcript.
// No audio, microphone, allocator, WASI or host functions.
#include "cues.h"
#define EXPORT(x) __attribute__((export_name(x)))
static unsigned short input[384];
static unsigned char seen[(COUNT+7)/8];
static unsigned scores[LANGS], support[LANGS], this_word[LANGS];
EXPORT("language") unsigned language(unsigned i){return i<LANGS?tags[i]:0;}
static unsigned bit(unsigned id){return 1u<<(id&7);}
static unsigned suffix(unsigned i){return ((upper[i]&4095u)<<8)|lower[i];}
static void mark(unsigned key, unsigned n){
    const unsigned p=key>>20,end=prefix[p+1],wanted=key&0xfffff;
    unsigned lo=prefix[p],hi=end;
    while(lo<hi){
        unsigned mid=(lo+hi)>>1;
        if(suffix(mid)<wanted) lo=mid+1;
        else hi=mid;
    }
    if(lo>=end||suffix(lo)!=wanted)return;
    // The six-bit language index is split across the high nibble of
    // the key word and a side table with four entries per byte.
    const unsigned group=(groups[lo>>2]>>(2u*(lo&3)))&3u;
    const unsigned lang=(group<<4)|(upper[lo]>>12);
    if(!(seen[lo>>3]&bit(lo))){
        seen[lo>>3]|=bit(lo);
        scores[lang]+=weights[lo];
        if(this_word[lang]!=n){
            this_word[lang]=n;
            support[lang]++;
        }
    }
}
EXPORT("input") unsigned short *data(void){return input;}
EXPORT("score") unsigned score(unsigned i){return i<LANGS?scores[i]:0;}
EXPORT("support") unsigned votes(unsigned i){return i<LANGS?support[i]:0;}
EXPORT("clear") void clear(void){
    for(unsigned i=0;i<384;i++)input[i]=0;
    for(unsigned i=0;i<LANGS;i++)scores[i]=support[i]=this_word[i]=0;
    for(unsigned i=0;i<sizeof seen;i++)seen[i]=0;
}
EXPORT("run") unsigned run(unsigned size){
    if(size>384)size=384;
    unsigned n=0;
    for(unsigned p=0;p<size;){
        unsigned start=p;
        while(p<size&&input[p]!=' ')p++;
        unsigned count=p-start;
        p++;
        if(!count)continue;
        n++;
        // Enumerate boundary-aware substrings of 2 to 5 letters.
        for(unsigned i=0;i<=count;i++){
            unsigned hash=2166136261u;
            for(unsigned j=i;j<=count+1&&j<i+5;j++){
                unsigned c=j==0?'^':j>count?'$':input[start+j-1];
                hash=(hash^c)*16777619u;
                if(j>i)mark(hash,n);
            }
        }
    }
    unsigned first=0,second=0;
    for(unsigned i=1;i<LANGS;i++){
        if(scores[i]>scores[first]){
            second=first;
            first=i;
        }else if(first==second||scores[i]>scores[second])second=i;
    }
    return first+256*second;
}
