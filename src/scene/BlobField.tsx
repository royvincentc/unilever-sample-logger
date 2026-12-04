import {useEffect,useRef,useState} from 'react';
import {isConstrainedDevice,useWorkspaceMotion} from '../motion';
import {BLOBS,BLOBS_VIOLET,FRAG,VERT} from './blob.frag.glsl';

type Mode='webgl'|'video'|'poster';
type Scene={draw(t:number,parallax:[number,number]):void;resize():void};

const PERIOD=12;
const DPR_CAP=1.5;
const RENDER_SCALE=.75;
const PARALLAX_PX=12;
const AMP=.075;
const POSTER='/media/blob-poster.webp';
const TAU=Math.PI*2;
// DEV-only recording stage (main.tsx ?scene=record): the live scene is kept and exposed for scripts/record-blob-loop.mjs.
const record=import.meta.env.DEV&&new URLSearchParams(location.search).get('scene')==='record';

// [x across the width 0..1, y in height units (up), radius, depth 0..1]; the first BLOBS_VIOLET are violet, the rest indigo.
const LAYOUT:number[][]=[
  [.16,.2,.25,.7],[.3,-.12,.2,.4],[.1,-.36,.16,.9],[.63,.28,.18,.5],[.8,-.16,.27,.8],[.94,.3,.15,.3],[.5,-.4,.13,.6],[.45,.06,.11,.2],
  [.38,.3,.21,.6],[.22,.02,.14,1],[.66,-.02,.22,.3],[.9,-.42,.16,.7],[.03,.42,.13,.4],[.57,.47,.12,.9],
];

/** Blob centres/radii at time t, periodic with PERIOD (integer frequencies), in shader units (height = 1). */
function blobs(t:number,aspect:number,parallax:[number,number],out:Float32Array){
  const phase=(t/PERIOD)%1;
  LAYOUT.forEach(([x,y,r,depth],i)=>{
    const seed=i*2.399963,fx=1+(i%2),fy=1+((i+1)%2);
    out[i*4]=(x-.5)*aspect+AMP*(1+i%3*.4)*Math.sin(TAU*fx*phase+seed)+parallax[0]*(.4+.6*depth);
    out[i*4+1]=y+AMP*Math.cos(TAU*fy*phase+seed*1.3)+parallax[1]*(.4+.6*depth);
    out[i*4+2]=r*(1+.07*Math.sin(TAU*(1+i%3)*phase+seed*.7));
    out[i*4+3]=depth*.12;
  });
  return out;
}

function compile(gl:WebGL2RenderingContext,type:number,source:string){
  const shader=gl.createShader(type)!;
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)??'shader compile failed');
  return shader;
}

function createScene(canvas:HTMLCanvasElement):Scene|null{
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power',preserveDrawingBuffer:record});
  if(!gl)return null;
  const program=gl.createProgram()!;
  gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,VERT));
  gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,FRAG));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)??'shader link failed');
  gl.useProgram(program);
  const uRes=gl.getUniformLocation(program,'uRes'),uBlob=gl.getUniformLocation(program,'uBlob');
  // Video encoding destroys stipple, so recorded media is smooth and gets CSS grain back on playback.
  gl.uniform1f(gl.getUniformLocation(program,'uGrain'),record?0:1);
  const data=new Float32Array(BLOBS*4);
  const scale=record?1:RENDER_SCALE;
  return {
    resize(){
      const ratio=Math.min(devicePixelRatio||1,DPR_CAP)*scale;
      canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));
      canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uRes,canvas.width,canvas.height);
    },
    draw(t,parallax){
      const h=canvas.clientHeight||1;
      gl.uniform4fv(uBlob,blobs(t,canvas.width/canvas.height,[parallax[0]/h,-parallax[1]/h],data));
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
  };
}

function tryCreateScene(canvas:HTMLCanvasElement){
  try{return createScene(canvas);}
  catch(error){if(import.meta.env.DEV)console.warn('BlobField shader failed; using video',error);return null;}
}

/** Full-bleed violet and ice blob scene behind the login card: live WebGL2, else a looping video, else a still poster. */
export function BlobField({className}:{className?:string}){
  const motion=useWorkspaceMotion();
  // Reduced motion, the motion preference off, or a constrained device get the still poster; the recorder always gets the live scene.
  const still=!record&&(!motion.animate||isConstrainedDevice());
  const [base,setBase]=useState<Mode>('webgl');
  const mode:Mode=still?'poster':base;
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const videoRef=useRef<HTMLVideoElement>(null);
  const scene=useRef<Scene|null>(null);
  const time=useRef(0);
  const pointer=useRef<[number,number]>([0,0]);

  // WebGL lifetime: built per webgl mount; a lost context or a failed build drops to the video loop.
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(mode!=='webgl'||!canvas)return;
    const created=tryCreateScene(canvas);
    if(!created){setBase('video');return;}
    scene.current=created;
    created.resize();
    created.draw(time.current,pointer.current);
    const lost=(event:Event)=>{event.preventDefault();scene.current=null;setBase('video');};
    canvas.addEventListener('webglcontextlost',lost);
    const sizes=new ResizeObserver(()=>{created.resize();created.draw(time.current,pointer.current);});
    sizes.observe(canvas);
    if(record)(window as unknown as {__blobScene?:unknown}).__blobScene={canvas,render:(t:number)=>created.draw(t,[0,0])};
    return()=>{canvas.removeEventListener('webglcontextlost',lost);sizes.disconnect();scene.current=null;};
  },[mode]);

  // Frame loop: only while the tab is visible. Record mode is driven by the recorder instead.
  useEffect(()=>{
    if(mode!=='webgl'||!motion.visible||record)return;
    const target:[number,number]=[0,0];
    const fine=matchMedia('(pointer: fine)').matches&&innerWidth>=1024;
    const move=(event:PointerEvent)=>{target[0]=(event.clientX/innerWidth-.5)*2*PARALLAX_PX;target[1]=(event.clientY/innerHeight-.5)*2*PARALLAX_PX;};
    if(fine)addEventListener('pointermove',move,{passive:true});
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      time.current=(time.current+Math.min(now-last,100)/1000)%PERIOD;
      last=now;
      pointer.current[0]+=(target[0]-pointer.current[0])*.06;
      pointer.current[1]+=(target[1]-pointer.current[1])*.06;
      scene.current?.draw(time.current,pointer.current);
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(frame);removeEventListener('pointermove',move);};
  },[mode,motion.visible]);

  useEffect(()=>{
    const video=videoRef.current;
    if(mode!=='video'||!video)return;
    if(motion.visible)void video.play().catch(()=>{/* Autoplay refused: the poster stays. */});
    else video.pause();
  },[mode,motion.visible]);

  return <div className={`blob-field${className?` ${className}`:''}`} data-mode={mode} aria-hidden="true">
    {mode==='webgl'&&<canvas ref={canvasRef}/>}
    {mode==='video'&&<video ref={videoRef} muted loop playsInline preload="auto" poster={POSTER}>
      <source src="/media/blob-loop.webm" type="video/webm"/>
      <source src="/media/blob-loop.mp4" type="video/mp4" onError={()=>setBase('poster')}/>
    </video>}
    {mode==='poster'&&<img src={POSTER} alt="" decoding="async"/>}
  </div>;
}
