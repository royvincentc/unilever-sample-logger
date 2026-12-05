/** Each scene plays this long, then crossfades into the next; three scenes make one loop. */
export const SCENE_SECONDS = 12;
export const LOOP_SECONDS = SCENE_SECONDS * 3;

/** Full-screen triangle from gl_VertexID; no buffers needed. */
export const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

/**
 * Microscope loop: bacteria (swimming rods, corkscrew spirilla, ciliated rod, cocci), then parasites
 * (Giardia with falling-leaf rock, amoebae, cysts), then molds and yeast (growing hyphae, Aspergillus
 * heads, drifting spores, budding yeast). Cells are SDFs lit as domes and shaded with grain stipple.
 * Each scene only reads its local time, so the loop is seamless at LOOP_SECONDS.
 */
export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uOffset;
uniform float uGrain;
uniform vec3 uField; // x range as width fractions (lo, hi) and bias exponent: hero leans right, backdrop is even
uniform float uCell;  // cell size multiplier
out vec4 outColor;
#define PERIOD ${SCENE_SECONDS.toFixed(1)}
#define FADE 1.6
const vec3 BG=vec3(0.039,0.024,0.078);
const vec3 BLUE=vec3(0.18,0.27,1.0),VIOLET=vec3(0.545,0.24,1.0),MAGENTA=vec3(0.82,0.235,0.94),CYAN=vec3(0.0,0.82,1.0),MINT=vec3(0.0,0.94,0.77),INDIGO=vec3(0.29,0.17,1.0);
vec2 PX; float ASP; float CELL; // cell size: uCell, shrunk on portrait screens so a phone is not filled by a few cells
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h1(float n){return fract(sin(n*91.7)*43758.5453);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
// One cell: dist<0 inside, r = half-thickness, z = depth 0 (back, blurred) .. 1 (front).
vec3 shade(vec3 col,float dist,float r,vec2 q,vec3 tint,vec3 rimc,float z){
  float blur=.035+.45*(z-.62)*(z-.62)*4.;
  float a=smoothstep(blur,-blur,dist); if(a<=0.)return col;
  float h=clamp(-dist/r,0.,1.),dome=sqrt(h*(2.-h));
  vec3 n=normalize(vec3(-q.y*.5,q.x*.25,dome+.15));
  float diff=clamp(dot(n,normalize(vec3(-.5,.6,.7))),0.,1.);
  float rim=smoothstep(0.,.35,1.-dome);
  float spec=pow(clamp(dot(n,normalize(vec3(-.3,.5,1.))),0.,1.),24.);
  vec3 c=tint*(.18+.95*diff)+rimc*rim*.6+CYAN*spec*.8;
  float g=hash(PX+fract(uTime*.37)*vec2(57.,91.));
  c*=mix(1.,.45+.6*step(g,clamp(dot(c,vec3(.3,.5,.2))*1.25,0.,1.))+.25*g,uGrain);
  c*=mix(.35,1.,z)*1.3;
  return mix(col,c,a*mix(.55,1.,z));
}
vec3 thread(vec3 col,float d,float w,vec3 c,float z,float fade){return mix(col,c*(.35+.65*z),smoothstep(w*1.8,0.,d)*fade*(.3+.7*z));}
float fieldX(float h){return (mix(uField.x,uField.y,pow(h,uField.z))-.5)*ASP;}
vec2 place(float fi,float spread){return vec2(fieldX(h1(fi*1.7)),(h1(fi*2.3)-.5)*spread);}
vec2 wrapY(vec2 c){c.y=mod(c.y+.6,1.2)-.6;return c;}

vec3 bacteria(vec2 uv,float t){
  vec3 col=BG;
  for(int i=0;i<30;i++){
    float fi=float(i),z=fi/29.,kind=h1(fi*3.1),scale=mix(.04,.12,z*z)*CELL;
    float ang=h1(fi*7.7)*6.283+sin(t*.2+fi)*.3;
    vec2 dir=vec2(cos(ang),sin(ang));
    vec2 c=place(fi,1.)+dir*(.02*t*(.5+h1(fi)))+vec2(sin(t*.7+fi),cos(t*.6+fi))*.01;
    float lo=(uField.x-.5)*ASP; c.x=mod(c.x-lo,(uField.y-uField.x)*ASP)+lo; c=wrapY(c);
    vec2 q=rot(ang)*(uv-c)/scale;
    if(kind<.32){ // flagellated rod, tail wave behind
      float L=1.2+h1(fi*4.4); float hx=clamp(q.x,-L*.5,L*.5); float d=length(vec2(q.x-hx,q.y))-.5;
      float fx=-q.x-L*.5; if(fx>0.&&fx<3.){float w=.28*sin(fx*3.5+t*9.+fi)*smoothstep(0.,.5,fx);col=thread(col,abs(q.y-w),.035,mix(VIOLET,CYAN,.5),z,1.-fx/3.);}
      col=shade(col,d,.5,vec2(q.x/L,q.y),mix(BLUE,VIOLET,smoothstep(-L,L,q.x)),CYAN,z);
    } else if(kind<.5){ // spirillum: helical corkscrew
      float L=2.6; float ph=q.x*2.6-t*6.+fi;
      float y=.42*sin(ph), depth=cos(ph);
      // distance across the coil (not straight down), and a body that tapers to rounded tips instead of a flat cut
      float slope=.42*2.6*cos(ph);
      float taper=sqrt(clamp((L-abs(q.x))/.6,0.,1.));
      float d=abs(q.y-y)/sqrt(1.+slope*slope)-.2*(.75+.25*depth)*taper; d=max(d,abs(q.x)-L); // bounded; the taper reaches zero width at the bound
      col=shade(col,d,.22,vec2(q.x/L,q.y),mix(VIOLET,MAGENTA,.5+.5*depth)*(.75+.25*depth),MINT,z);
    } else if(kind<.62){ // ciliated rod: beating hairs all round
      float L=1.4; float hx=clamp(q.x,-L*.5,L*.5); float d=length(vec2(q.x-hx,q.y))-.55;
      if(d>0.&&d<.45){float wob=sin(q.x*9.+t*14.)*.06;col=thread(col,abs(fract((q.x+wob)*4.)-.5)*.25+max(0.,-d+.02),.02,mix(MINT,CYAN,.5),z,smoothstep(.45,.05,d)*.8);}
      col=shade(col,d,.55,vec2(q.x/L,q.y),mix(INDIGO,MAGENTA,smoothstep(-L,L,q.x)),CYAN,z);
    } else if(kind<.82){ // cocci chain, tumbling
      vec2 qq=rot(t*.4*(h1(fi)-.5))*q; float n=kind<.7?2.:4.; float x=qq.x+(n-1.)*.5;
      float idx=clamp(floor(x+.5),0.,n-1.); vec2 cq=vec2(x-idx,qq.y);
      col=shade(col,length(cq)-.5,.5,cq,mix(BLUE,VIOLET,h1(fi+idx)),CYAN,z);
    } else { // staph cluster
      float d=1e3;vec2 cq=q;
      for(int j=0;j<6;j++){float fj=float(j);vec2 o=vec2(h1(fi+fj*1.3)-.5,h1(fi+fj*2.9)-.5)*1.6;float dd=length(q-o)-.47;if(dd<d){d=dd;cq=q-o;}}
      col=shade(col,d,.47,cq,mix(VIOLET,MAGENTA,.4),CYAN,z);
    }
  }
  return col;
}
vec3 parasites(vec2 uv,float t){
  vec3 col=BG+vec3(.05,.0,.06)*smoothstep(1.,0.,length(uv-vec2(.5,.1)));
  for(int i=0;i<16;i++){
    float fi=float(i)+40.,z=float(i)/15.,kind=h1(fi*3.1),scale=mix(.05,.14,z*z)*CELL;
    vec2 c=vec2(fieldX(mix(.06,.94,h1(fi*1.7))),(h1(fi*2.3)-.5)*.9);
    if(kind<.55){ // Giardia trophozoite: falling-leaf rock and glide while sinking
      float sw=sin(t*1.1+fi);
      c+=vec2(sw*.08,-mod(t*.018+h1(fi),1.)*.25);
      vec2 q=rot(sw*.55)*(uv-c)/scale;
      float w=mix(.95,.32,smoothstep(.9,-1.2,q.y));
      float d=length(vec2(q.x/w,q.y*.75))-1.; d*=min(w,1.);
      for(int k=0;k<4;k++){float fk=float(k);float side=mod(fk,2.)*2.-1.;
        vec2 pq=q-vec2(side*.45*w,-.2-fk*.35); float along=-pq.y;
        if(along>0.&&along<1.8){float wv=.18*sin(along*4.-t*8.+fk)*along;col=thread(col,abs(pq.x-side*along*.25-wv),.03,mix(MAGENTA,MINT,.35),z,1.-along/1.8);}}
      col=shade(col,d,.9,q*.6,mix(MAGENTA,VIOLET,smoothstep(-1.,1.,q.y)),MINT,z);
      float a=smoothstep(.05,-.05,d);
      float nuc=min(length(q-vec2(-.3,.35)),length(q-vec2(.3,.35)))-.16;
      col=mix(col,INDIGO*.35,smoothstep(.04,-.04,nuc)*a*.9);
      col=mix(col,MINT*.6,smoothstep(.06,0.,abs(length(vec2(q.x*.9,q.y-.25))-.62))*a*.35);
    } else if(kind<.8){ // amoeba with flowing pseudopods
      c+=vec2(sin(t*.15+fi),cos(t*.13+fi))*.05;
      vec2 q=(uv-c)/scale; float th=atan(q.y,q.x);
      float r=1.+.28*sin(3.*th+t*.9+fi)+.16*sin(5.*th-t*1.3)+.1*sin(7.*th+t*.7);
      float d=(length(q)-r*.95)*.8;
      col=shade(col,d,.8,q*.5,mix(VIOLET,BLUE,.4),MAGENTA,z);
      float a=smoothstep(.05,-.05,d);
      col=mix(col,MAGENTA*.5,smoothstep(.06,-.06,length(q-vec2(.15,.1))-.28)*a*.8);
      col+=CYAN*.2*step(.96,hash(PX*.5+floor(t*4.)))*a*uGrain;
    } else { // cyst: double wall, four nuclei
      c+=vec2(sin(t*.2+fi),cos(t*.17+fi))*.02;
      vec2 q=rot(fi)*(uv-c)/scale; float d=length(vec2(q.x*.8,q.y))-.75;
      col=shade(col,d,.75,q*.7,mix(INDIGO,VIOLET,.5),CYAN,z);
      float a=smoothstep(.05,-.05,d);
      col=mix(col,MINT*.8,smoothstep(.05,0.,abs(d+.1))*a*.7);
      for(int k=0;k<4;k++){float fk=float(k);vec2 o=vec2(cos(fk*1.57+.4),sin(fk*1.57+.4))*.32;col=mix(col,MAGENTA*.45,smoothstep(.03,-.03,length(q-o)-.1)*a);}
    }
  }
  return col;
}
vec3 fungi(vec2 uv,float t){
  vec3 col=BG+vec3(.0,.03,.05)*smoothstep(1.,0.,length(uv-vec2(.4,-.2)));
  float grow=smoothstep(0.,7.,t);
  for(int i=0;i<4;i++){ // branching hyphae from the lower edge
    float fi=float(i);vec2 p=vec2(fieldX(mix(.1,.9,fi/3.)),-.62);float ang=1.45+(h1(fi)-.5)*.6;
    for(int k=0;k<7;k++){float fk=float(k);float len=.12*(1.-fk*.06);vec2 n=p+vec2(cos(ang),sin(ang))*len*clamp(grow*7.-fk,0.,1.);
      col=thread(col,seg(uv,p,n),.006+.002*(1.-fk/7.),mix(VIOLET,MINT,fk/7.),.8,1.);
      if(mod(fk,2.)==1.){float ba=ang+(h1(fi*9.+fk)>.5?.7:-.7);vec2 bn=n+vec2(cos(ba),sin(ba))*len*.7*clamp(grow*7.-fk-1.,0.,1.);col=thread(col,seg(uv,n,bn),.005,mix(INDIGO,CYAN,.5),.7,1.);}
      p=n;ang+=(h1(fi*3.+fk)-.5)*.5;}
  }
  for(int i=0;i<3;i++){ // Aspergillus-like heads: stalk, vesicle, radiating spore chains
    float fi=float(i)+90.,z=.55+float(i)*.2;vec2 base=vec2(fieldX(mix(.15,.85,float(i)/2.)),-.6);
    vec2 head=base+vec2(sin(fi)*.05,.55+.12*h1(fi))*vec2(1.,mix(.8,1.,grow));
    col=thread(col,seg(uv,base,head),.008,mix(VIOLET,BLUE,.5),z,1.);
    vec2 q=(uv-head)/(.05*CELL); float rr=length(q),th=atan(q.y,q.x);
    col=shade(col,rr-1.,1.,q,mix(VIOLET,MAGENTA,.5),CYAN,z);
    if(q.y>-.6&&rr>1.){float k=floor(th/.26+.5);vec2 rq=rot(-k*.26)*q;float bead=rq.x-1.25;
      float bi=floor(bead/.55+.5);float sway=sin(t*1.5+k)*.05*bi;
      if(bi>=0.&&bi<6.){vec2 bq=vec2(bead-bi*.55,rq.y-sway);col=shade(col,length(bq)-.22,.22,bq,mix(CYAN,MINT,bi/6.),VIOLET,z);}}
  }
  for(int i=0;i<40;i++){ // drifting spores
    float fi=float(i);vec2 c=vec2(fieldX(h1(fi*1.1)),mod(h1(fi*2.2)+t*(.01+.02*h1(fi)),1.2)-.6)+vec2(sin(t+fi)*.02,0.);
    float s=mix(.004,.012,h1(fi*3.3))*CELL;col=shade(col,length(uv-c)-s,s,(uv-c)/s,mix(CYAN,MINT,h1(fi)),VIOLET,.4+.5*h1(fi*4.4));}
  for(int i=0;i<7;i++){ // budding yeast: mother plus a daughter bud that grows on a 6 s cycle
    float fi=float(i)+120.,z=.3+.1*float(i),scale=mix(.05,.11,z)*CELL;
    vec2 c=place(fi,.9)+vec2(sin(t*.2+fi),cos(t*.18+fi))*.02;
    vec2 q=rot(h1(fi)*6.28)*(uv-c)/scale;
    float br=.55*smoothstep(0.,.85,fract(t/6.+h1(fi)));
    float d=smin(length(vec2(q.x*.85,q.y))-.8,length(q-vec2(.8+br*.85,0.))-br,.18);
    col=shade(col,d,.8,q*.6,mix(MAGENTA,VIOLET,smoothstep(-.5,1.5,q.x)),MINT,z);
    col=mix(col,INDIGO*.5,smoothstep(.04,-.04,length(q-vec2(-.1,.05))-.22)*smoothstep(.05,-.05,d)*.6);
  }
  return col;
}
vec3 scene(float s,vec2 uv,float t){return s<.5?bacteria(uv,t):(s<1.5?parasites(uv,t):fungi(uv,t));}
void main(){
  PX=gl_FragCoord.xy;ASP=uRes.x/uRes.y;CELL=uCell*clamp(ASP,.6,1.);
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  vec2 suv=uv+uOffset;
  float k=floor(uTime/PERIOD),lt=uTime-k*PERIOD,s=mod(k,3.);
  vec3 col=scene(s,suv,lt);
  if(lt>PERIOD-FADE)col=mix(col,scene(mod(s+1.,3.),suv,lt-PERIOD),smoothstep(PERIOD-FADE,PERIOD,lt));
  col+=(hash(PX*1.3+uTime)-.5)*.045*uGrain;
  col*=smoothstep(1.5,.5,.7*length(vec2(uv.x/(.5*ASP),uv.y*2.)));
  outColor=vec4(col,1.);
}`;
