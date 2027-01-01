// Signed distances in millimetres in a left-handed player's palm frame.
#include <cmath>
#include <algorithm>
#include <vector>
using namespace std;
struct V{
 float x,y,z;
 V operator+(V a)const{return{x+a.x,y+a.y,z+a.z};}
 V operator-(V a)const{return{x-a.x,y-a.y,z-a.z};}
 V operator*(float a)const{return{x*a,y*a,z*a};}
 V operator*(V a)const{return{x*a.x,y*a.y,z*a.z};}
 V operator/(float a)const{return *this*(1/a);}
 float dot(V a)const{return x*a.x+y*a.y+z*a.z;}
 float length()const{return sqrtf(dot(*this));}
 V unit()const{return *this/max(length(),.00001f);}
 V cross(V a)const{return{y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
};
float sat(float a){return max(0.f,min(1.f,a));}
float smooth(float l,float h,float v){float t=sat((v-l)/(h-l));return t*t*(3-2*t);}
float blend(float a,float b,float k){float d=max(0.f,k-abs(a-b));return min(a,b)-d*d/(4*k);}
float mix(float a,float b,float t){return a+(b-a)*t;}
V mix(V a,V b,float t){return a+(b-a)*t;}
V rd(float* a){return {a[0],a[1],a[2]};}
constexpr float step=.72f;
constexpr int X=226,Y=638,Z=234;
constexpr V lo{-72,-288,-82};
constexpr int count=X*Y*Z;
static float* f; static V pivot,shaft,fore,upper;
static inline int idx(int i,int j,int k){return (k*Y+j)*X+i;}
float fieldCore(V p,bool ray){
 V q=(p-lo)/step;
 int i=floorf(q.x),j=floorf(q.y),k=floorf(q.z);
 float offset=0; if(i<0 || j<0 || k<0 || i>=X-1||j>=Y-1||k>=Z-1){
  V d{max({-q.x,0.f,q.x-X+2}),max({-q.y,0.f,q.y-Y+2}),max({-q.z,0.f,q.z-Z+2})};
  offset=d.length()*step; if(ray)return max(1.f,offset);
  i=clamp(i,0,X-2); j=clamp(j,0,Y-2);k=clamp(k,0,Z-2);
  q={clamp(q.x,0.f,float(X-1)),clamp(q.y,0.f,float(Y-1)),clamp(q.z,0.f,float(Z-1))};
 }
 float *b=f+idx(i,j,k);float u=q.x-i,v=q.y-j,w=q.z-k;
 auto interp=[&](float*c){return mix(mix(c[0],c[1],u),mix(c[X],c[X+1],u),v);};
 float val=mix(interp(b),interp(b+X*Y),w);return offset>0.f ? max(val,offset):val;
}

// A rounded, tapered radius/ulna envelope meets the deformable wrist.
// The lifted upper arm joins the lower arm under the rolled cuff.
inline float skin(V p, bool trace) {
 float v=-p.dot(fore);
 float u=clamp(v,18.f,244.f);
 float r=22.2f+21.75f*smooth(19.f,200.f,u)-2.2f*smooth(207.f,244.f,u);
 float arm=(p+fore*u).length()-r;
 V q=p+fore*244.f;
 float b=clamp(-q.dot(upper),0.f,105.f);
 float muscle=(q+upper*b).length()-43.f-7.f*smooth(4.f,113.f,b);
 float limb=blend(arm,muscle,17.f);
 if(p.y<-84.f)return limb;
 float palm=fieldCore(p,trace);
 return mix(palm,limb,smooth(5.f,79.f,-p.y));
}
float field(V p){return skin(p,false);}

float stick(V p){
 V q=p-pivot;float t=q.dot(shaft),r=(q-shaft*t).length();
 float tube=7.12f-3.6f*smooth(202,286,t);
 float dx=r-tube+2.f,dy=max(-108.f-t,t-289.f);
 float d=hypotf(max(0.f,dx),max(0.f,dy))+min(0.f,max(dx,dy))-2.f;
 float h=hypotf(r,(t-294)*.69f)-5.35f;
 return blend(d,h,1.45f);
}
extern "C" void build(float* data,int n,float* param,float* fg){
 f=fg;pivot=rd(param);shaft=rd(param+3);fore=rd(param+6+6*638);upper=rd(param+9+6*638);
 // Build the arm and palm as tapered, eccentric elliptical stations.
 #pragma omp parallel for schedule(static)
 for(int k=0;k<Z;k++){
  for(int j=255;j<Y;j++){
   float* a=param+6+j*6;
   float z=(lo.z+step*k-a[2])/a[3],z2=z*z;
   for(int i=0;i<X;i++){
    float x=(lo.x+step*i-a[0])/a[1];
    float d=(sqrtf(x*x+z2)-1)*min(a[1],a[3]);
    f[idx(i,j,k)]=max(d,a[4]);
   }
  }
  // The skin closes over the base of each digit. Keep separate contact surfaces at each fingertip.
  for(int l=0;l<n;l++){
   float* m=data+10*l;V a=rd(m),b=rd(m+3);float r=m[6],s=m[7],sm=m[8];
   float w=max(r,s)+sm+12;
   float z=lo.z+step*k;
   if(z<min(a.z,b.z)-w||z>max(a.z,b.z)+w)continue;
   int I=max(0,int((min(a.x,b.x)-lo.x-w)/step)),M=min(X,int((max(a.x,b.x)-lo.x+w)/step)+1);
   int J=max(0,int((min(a.y,b.y)-lo.y-w)/step)),N=min(Y,int((max(a.y,b.y)-lo.y+w)/step)+1);
   V ab=b-a;float inv=1.f/max(1.e-5f,ab.dot(ab));
   for(int j=J;j<N;j++){
    for(int i=I;i<M;i++){
     V p{lo.x+step*i,lo.y+step*j,z};V ap=p-a;
     float t=sat(ap.dot(ab)*inv);
     float d=(ap-ab*t).length()-mix(r,s,t);
     float& old=f[idx(i,j,k)];
     old=blend(old,d,sm);
    }
   }
  }
 }
}
float dist(V p){return min(field(p),stick(p));}
V normal(V p,bool wood){
 auto D=wood?stick:field;float e=wood?.26f:.88f;
 V a{e,0,0},b{0,e,0},c{0,0,e};
 return V{D(p+a)-D(p-a),D(p+b)-D(p-b),D(p+c)-D(p-c)}.unit();
}
float shadow(V p,V sun){
 float d=1.3f,light=1.f;
 for(int i=0;i<25&&d<85.f;i++){
  float h=dist(p+sun*d);
  light=min(light,2.45f*h/d);
  if(light<.03f)return 0;
  d+=max(1.f,h);
 }
 return sat(light);
}
V shade(V p,V dir,V right,V up,bool wood,float* nails){
 V n=normal(p,wood);
 V key=(right*-.46f+up*.86f+dir*.48f).unit(),rim=(right*.58f+up*.66f-dir*.61f).unit();
 float light=.12f+.88f*shadow(p+n*.7f,key);
 float occ=0;
 for(float d:{2.f,5.f,11.f,22.f,41.f})occ+=sat(1.f-dist(p+n*d)/d)*.2f;
 float ao=1.f-.87f*occ;
 // Side and back light use different colour temperatures so the knuckles separate.
 float facing=sat(dir.dot(n)),diff=n.dot(key),wrap=smooth(-.44f,.92f,diff)*light;
 float edge=powf(sat(n.dot(rim)),2.7f)*(.25f+.75f*shadow(p+n*.6f,rim));
 float bounce=sat(-.5f*n.dot(up)+.5f);
 float spec=powf(sat(n.dot((key+dir).unit())),28.f)*light;
 V col;
 if(!wood){
  V base=mix(V{139,73,43},V{218,146,85},wrap);
  base=base+V{20,11,13}*(1.f-bounce)+V{0,5,13}*bounce;
  float art=0;
  for(int i=0;i<5;i++){
   float* k=nails+i*14;V c=p-rd(k);if(c.dot(c)>490)continue;
   V u=rd(k+3),v=rd(k+6),d=rd(k+9);
   float x=c.dot(u)/k[12],y=c.dot(v)/k[13],h=c.dot(d);
   if(h<2||h>11.5f||n.dot(d)<.11f)continue;
   float b=powf(abs(x),3)+powf(abs(y),3);
   float amount=(1.f-smooth(.71f,1.36f,b))*smooth(.11f,.48f,n.dot(d));
   base=mix(base,V{197,126,102}+V{55,72,58}*wrap,amount*.82f);
   art+=amount*.46f+smooth(.50f,.85f,y)*amount*.63f;
   base=base*(1.f-.115f*expf(-4.8f*abs(b-1.12f)));
  }
  for(int j=5;j<9;j++){
   float* k=nails+j*14; V c=p-rd(k);
   if(c.dot(c)>195.f)continue;
   float u=c.dot(rd(k+3)),v=c.dot(rd(k+6)),z=c.dot(rd(k+9));
   float across=smooth(4.f,8.5f,u)*(1.f-smooth(4.f,8.f,abs(z)));
   float l=abs(v+.045f*z*z-.16f*z);
   float crease=.154f*expf(-2.2f*l*l)+.085f*expf(-2.6f*(l-2.3f)*(l-2.3f));
   base=base*V{1.f,1.f-.07f*across,1.f-.07f*across}*(1.f-across*crease);
  }
  float warm=smooth(51.f,104.f,p.y);
  base=base*V{1.f,1.f-.044f*warm,1.f-.03f*warm};
  col=(base+V{16,19,23}*spec+V{27,27,25}*art)*V{powf(ao,1.05f),powf(ao,1.33f),powf(ao,1.46f)};
 }else{
  V q=p-pivot;float t=q.dot(shaft);V v=q-shaft*t;
  float grain=sin(5.3f*v.x+.018f*t+sin(1.9f*v.z))*.4f+cos(2.1f*v.z+.035f*t)*.5f;
  float band=1.f-.73f*(smooth(-96,-95,t)-smooth(-94,-93,t)+smooth(-91,-90,t)-smooth(-88,-87,t));
  col=((mix(V{123,77,41},V{255,219,153},.16f+.84f*wrap)+V{20,18,16}*spec)*band+V{5,4,3}*grain)*ao;
 }
 col=col+V{66,80,97}*(edge*ao)+V{30,16,13}*((1.f-facing)*wrap);
 if(!wood){
    float elbow=smooth(127,241,-p.dot(fore));
    col=mix(col,V{194,111,62}+V{23,17,11}*diff,elbow*.26f);
    V radial=(p+fore*244);
    float crease=abs(radial.dot((fore+upper).unit())-6.f);
    float shade=smooth(17,39,radial.dot((fore-upper).unit()))*exp(-.025f*crease*crease);
    col=col*(1.f-.21f*shade);
    float top=smooth(.05f,.82f,n.dot(up))*.18f;
    col=col+V{36,30,22}*top;
 }
 return col*(.67f+.33f*smooth(.0f,.32f,facing));
}

extern "C" void render(int W,int H,float scale,float* cam,float* nails,unsigned char* out,float* drum){

 V c=rd(cam),right=rd(cam+3),up=rd(cam+6),dir=right.cross(up).unit();
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<H;j++){
  for(int i=0;i<W;i++){
   float u=(i-W*.5f)/scale,v=(H*.5f-j)/scale;
   V o=c+right*u+up*v;
   V color{0,0,0};
   unsigned char alpha=0;
   // Skip pixels outside the two swept projection bounds.
   auto axisDistance=[&](V a,V b){
       V q=o-a; V line=b-a; q=q-dir*dir.dot(q); line=line-dir*dir.dot(line);
       return (q-line*sat(q.dot(line)/max(.00001f,line.dot(line)))).length();
   };
   if(axisDistance(fore*(-244),fore*(-244)-upper*105)>54 && axisDistance(pivot-shaft*111,pivot+shaft*302)>9.3f && axisDistance(fore*(-244),V{0,0,0})>50 && axisDistance(V{0,0,0},V{9,105,0})>65) {
       for(int q=0;q<4;q++)out[(j*W+i)*4+q]=0;
       continue;
   }
   float d=483,stepBack=0;
   for(int k=0;k<235&&d>-462;k++){
    V p=o+dir*d;
    float a=skin(p,true),b=stick(p),h=min(a,b);
    if(h<.045f){
     if(h<-.01f){ float l=d,r=d+stepBack;for(int t=0;t<10;t++){float m=(l+r)*.5f; if(dist(o+dir*m)>0)r=m;else l=m;} p=o+dir*r; a=field(p); b=stick(p);}
     color=shade(p,dir,right,up,b<a,nails);
     if(b>=a) {
        float fill=smooth(-131,29,p.y);
        color=mix(color,V{199,125,75},.13f*fill);
        color=color+V{14,9,5}*fill;
     }
     // Split nearer geometry for redraw in front of the cuff.
     alpha=(b<a||-p.dot(fore)<125.f)?254:255;
     break;
    }
    stepBack=max(.045f,min(.77f*h, (a < 50.f ? 10.f: 34.f)));d-=stepBack;
   }
   out[(j*W+i)*4+3]=alpha;
   for(int q=0;q<3;q++)out[(j*W+i)*4+q]=clamp((&color.x)[q]+.5f,0.f,255.f);
  }
 }
}
