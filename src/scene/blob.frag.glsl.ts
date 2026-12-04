/** Blob counts shared with BlobField: the first BLOBS_VIOLET are violet bodies, the rest are indigo bodies. */
export const BLOBS_VIOLET = 8;
export const BLOBS = 14;

/** Full-screen triangle from gl_VertexID; no buffers needed. */
export const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

/**
 * Two groups of smooth-unioned circles lifted into spheres (height from SDF depth), lit from the upper left,
 * shaded by stipple dithering (static screen-space hash), with cast shadows and contact creases between groups.
 * Time never enters the shader: BlobField passes positions already periodic in t, so the loop is seamless.
 */
export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec4 uBlob[${BLOBS}];
uniform float uGrain;
out vec4 outColor;

const vec3 ABYSS=vec3(.027,.039,.110);
const vec3 VIOLET=vec3(.608,.420,1.);
const vec3 ICE=vec3(.431,.949,1.);
const vec3 INDIGO=vec3(.180,.140,.470);
const vec3 L=normalize(vec3(-.55,.62,.56));

float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}

// x: smooth-union SDF, y: blended radius, z: blended depth
vec3 group(vec2 p,int a,int b){
  float d=1e3,r=0.,z=0.;
  const float k=.11;
  for(int i=a;i<b;i++){
    vec4 o=uBlob[i];
    float di=length(p-o.xy)-o.z;
    float h=clamp(.5+.5*(di-d)/k,0.,1.);
    d=mix(di,d,h)-k*h*(1.-h);
    r=mix(o.z,r,h);z=mix(o.w,z,h);
  }
  return vec3(d,r,z);
}
float lift(vec3 g){float e=clamp(-g.x,0.,g.y);return sqrt(e*(2.*g.y-e));}
float height(vec3 g){return g.x<0.?lift(g)+g.z:-1e3;}
// Stipple: binary dither blended with the smooth tone; uGrain 0 gives the smooth tone for video encoding.
#define STIPPLE(v) mix(v,step(n1,v),.72*uGrain)

// Material shading for one group (violet or indigo) at p; self/other are this and the other group's heights.
vec3 shade(vec2 p,bool violet,vec3 g,float self,float other,float n1){
  int a=violet?0:${BLOBS_VIOLET},b=violet?${BLOBS_VIOLET}:${BLOBS};
  float e=.0015;
  vec2 grad=vec2(group(p+vec2(e,0.),a,b).x-g.x,group(p+vec2(0.,e),a,b).x-g.x)/e;
  float depth=clamp(-g.x,0.,g.y);
  float lifted=lift(g);
  vec3 n=normalize(vec3(grad*(g.y-depth),max(lifted,1e-4)));

  float diff=max(dot(n,L),0.);
  float tone=pow(diff,violet?1.3:1.6);
  float spec=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),160.);
  float sheen=pow(diff,7.);
  float rim=pow(1.-n.z,2.5)*smoothstep(.3,-.7,dot(n.xy,L.xy));

  // The other group sitting above this one darkens it: a crease where they meet and a short cast shadow.
  float crease=other>-1e2?smoothstep(.0,.05,self-other):1.;
  vec3 gs=group(p-L.xy*.05,violet?${BLOBS_VIOLET}:0,violet?${BLOBS}:${BLOBS_VIOLET});
  float over=height(gs)-self;
  float occl=over>.01?.4:1.;
  tone*=mix(.3,1.,crease)*occl;

  vec3 col;
  if(violet){
    // Violet core falling off to abyss, a lavender sheen, and an ice rim light.
    col=mix(ABYSS,VIOLET,STIPPLE(tone));
    col=mix(col,vec3(.82,.74,1.),STIPPLE(sheen*.75*occl));
    col+=ICE*.5*STIPPLE(rim);
  }else{
    // Indigo bodies: deep surfaces that catch ice as a sparse stipple and a violet bounce on the far rim.
    col=mix(ABYSS*.45,INDIGO,STIPPLE(tone));
    col=mix(col,ICE*.85,STIPPLE(pow(tone,2.2)*.55));
    col+=VIOLET*.75*STIPPLE(rim);
  }
  return mix(col,ICE,STIPPLE(min(spec*1.2,1.)*occl));
}

void main(){
  vec2 fc=gl_FragCoord.xy;
  vec2 p=(fc-.5*uRes)/uRes.y;
  float px=1.5/uRes.y;
  float n1=hash(fc),n2=hash(fc+71.3);

  // Backdrop: abyss with a faint violet bloom and ice warmth, then the blobs' cast shadow.
  vec3 bg=ABYSS;
  bg+=VIOLET*.10*exp(-dot(p-vec2(.25,-.15),p-vec2(.25,-.15))*2.2);
  bg+=ICE*.035*exp(-dot(p-vec2(-.55,.45),p-vec2(-.55,.45))*3.);
  vec2 sp=p+vec2(.045,.06);
  float ds=min(group(sp,0,${BLOBS_VIOLET}).x,group(sp,${BLOBS_VIOLET},${BLOBS}).x);
  bg*=1.-.75*smoothstep(.09,-.05,ds);
  bg*=1.+(n2-.5)*.5*uGrain;

  vec3 ga=group(p,0,${BLOBS_VIOLET}),gb=group(p,${BLOBS_VIOLET},${BLOBS});
  float ha=height(ga),hb=height(gb);
  // The top group wins the pixel, so the two materials meet on a hard line.
  bool violetTop=ha>=hb;
  vec3 g=violetTop?ga:gb;
  vec3 col=violetTop?shade(p,true,ga,ha,hb,n1):shade(p,false,gb,hb,ha,n1);

  float cover=smoothstep(px,-px,g.x);
  col=mix(bg,col,cover);

  float v=length((fc/uRes-.5)*vec2(1.,.8));
  col*=1.-.45*v*v;
  outColor=vec4(col,1.);
}`;
