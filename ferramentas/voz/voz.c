// Motor de inferência da rede de voz: som de 16 kHz (15600 amostras) -> 14 notas. Sem biblioteca nenhuma.
#include <wasm_simd128.h>
#include <stdint.h>
extern float js_log(float); extern float js_cos(float);
#define N 15600
static float som[N], fr[512], fi[512], cs[256], sn[256], nota[14]; static int8_t A[48*32*64+64], B[48*32*64+64]; static int16_t lin[1024+16];
extern uint8_t __heap_base; static int pronto;
__attribute__((export_name("entrada"))) float* entrada(void){return som;}
__attribute__((export_name("saida"))) float* saida(void){return nota;}
__attribute__((export_name("pesos"))) uint8_t* pesos(void){return (uint8_t*)(((uintptr_t)&__heap_base+15)&~15);}
static inline const uint8_t* al(const uint8_t*p){return (const uint8_t*)(((uintptr_t)p+15)&~15);}
static inline int8_t req(int32_t a,float m,int zy){float v=a*m; int r=(int)__builtin_nearbyintf(v)+zy; return r<-128?-128:r>127?127:r;}
static void fft(void){
  for(int i=1,j=0;i<512;i++){int b=256;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){float t=fr[i];fr[i]=fr[j];fr[j]=t;t=fi[i];fi[i]=fi[j];fi[j]=t;}}
  for(int L=2;L<=512;L<<=1){int h=L/2,p=512/L;for(int i=0;i<512;i+=L)for(int k=0;k<h;k++){float c=cs[k*p],s=-sn[k*p],a=fr[i+k+h]*c-fi[i+k+h]*s,b=fr[i+k+h]*s+fi[i+k+h]*c;fr[i+k+h]=fr[i+k]-a;fi[i+k+h]=fi[i+k]-b;fr[i+k]+=a;fi[i+k]+=b;}}
}
__attribute__((export_name("roda"))) void roda(void){
  if(!pronto){for(int i=0;i<256;i++){cs[i]=js_cos(6.283185307f*i/512);sn[i]=js_cos(6.283185307f*i/512-1.570796327f);}pronto=1;}
  const uint8_t*p=pesos(); const float*jan=(const float*)p; p=al(p+400*4); const float*mel=(const float*)p; p=al(p+64*257*4); const float*off=(const float*)p; p=al(p+64*4); const float*qz=(const float*)p; p=al(p+8);
  static float mg[260];
  for(int t=0;t<96;t++){
    for(int i=0;i<400;i++){fr[i]=som[t*160+i]*jan[i];fi[i]=0;} for(int i=400;i<512;i++)fr[i]=fi[i]=0; fft(); for(int i=0;i<257;i++)mg[i]=__builtin_sqrtf(fr[i]*fr[i]+fi[i]*fi[i]);
    for(int m=0;m<64;m++){const float*w=mel+m*257;float s=off[m];for(int i=0;i<257;i++)s+=w[i]*mg[i]; float v=__builtin_nearbyintf(js_log(s)*qz[0])+qz[1]; A[t*64+m]=v<-128?-128:v>127?127:(int8_t)v;}
  }
  int8_t*x=A,*y=B; int H=0,W=0,C=0;
  for(int l=0;l<27;l++){
    const int32_t*c=(const int32_t*)p; int tipo=c[0],h=c[1],w=c[2],ci=c[3],co=c[4],st=c[5],zx=c[6],zy=c[7]; p+=32; const float*m=(const float*)p; p=al(p+co*4); const int32_t*b=(const int32_t*)p; p=al(p+co*4); const int8_t*k=(const int8_t*)p; int ho=(h+st-1)/st,wo=(w+st-1)/st,ph=((ho-1)*st+3-h),pw=((wo-1)*st+3-w); ph=ph>0?ph/2:0; pw=pw>0?pw/2:0;
    if(tipo==2){ p=al(p+ci*co);
      for(int i=0;i<h*w;i++){const int8_t*q=x+i*ci; for(int j=0;j<ci;j+=8)wasm_v128_store(lin+j,wasm_i16x8_load8x8(q+j));
        for(int o=0;o<co;o++){const int8_t*r=k+o*ci; v128_t s=wasm_i32x4_splat(0); for(int j=0;j<ci;j+=8)s=wasm_i32x4_add(s,wasm_i32x4_dot_i16x8(wasm_v128_load(lin+j),wasm_i16x8_load8x8(r+j)));
          int32_t a=wasm_i32x4_extract_lane(s,0)+wasm_i32x4_extract_lane(s,1)+wasm_i32x4_extract_lane(s,2)+wasm_i32x4_extract_lane(s,3); y[i*co+o]=req(a+b[o],m[o],zy);}}
    } else { int dw=tipo==1; p=al(p+9*(dw?co:ci*co));
      for(int i=0;i<ho;i++)for(int j=0;j<wo;j++)for(int o=0;o<co;o++){int32_t a=b[o]; for(int u=0;u<3;u++)for(int v=0;v<3;v++){int yy=i*st-ph+u,xx=j*st-pw+v; int e=(yy<0||yy>=h||xx<0||xx>=w)?zx:x[(yy*w+xx)*ci+(dw?o:0)]; a+=e*(dw?k[(u*3+v)*co+o]:k[o*9+u*3+v]);} y[(i*wo+j)*co+o]=req(a,m[o],zy);}
    }
    int8_t*t=x;x=y;y=t; H=ho;W=wo;C=co;
  }
  const float*md=(const float*)p; p=al(p+12); const float*mf=(const float*)p; p=al(p+56); const int32_t*b=(const int32_t*)p; p=al(p+56); const int8_t*k=(const int8_t*)p; static float me[1024];
  for(int c=0;c<1024;c++){int s=0;for(int i=0;i<6;i++)s+=x[i*1024+c]; me[c]=__builtin_nearbyintf((s-6*md[1])*md[0])+md[2]; me[c]=me[c]<-128?-128:me[c]>127?127:me[c];}
  for(int o=0;o<14;o++){int32_t a=b[o];for(int c=0;c<1024;c++)a+=k[o*1024+c]*(int)me[c]; nota[o]=a*mf[o];}
}
__attribute__((no_builtin("memset"))) void* memset(void*d,int v,unsigned long n){uint8_t*p=d;while(n--)*p++=v;return d;}
