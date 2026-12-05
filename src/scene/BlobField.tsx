import {useEffect,useRef,useState} from 'react';
import {isConstrainedDevice,useWorkspaceMotion} from '../motion';
import {FRAG,LOOP_SECONDS,VERT} from './blob.frag.glsl';

type Mode='webgl'|'video'|'poster';
type Scene={draw(t:number,parallax:[number,number]):void;resize():void};

const DPR_CAP=1.5;
const RENDER_SCALE=.75;
const PARALLAX_PX=12;
const POSTER='/media/blob-poster.webp';
/** hero: cells lean right, behind left-aligned copy. backdrop: an even, finer field. stage: an even, close-up field filling the login's scene panel. */
const LAYOUTS={hero:{field:[.38,1.12,.75],cell:1},backdrop:{field:[-.04,1.04,1],cell:.62},stage:{field:[-.06,1.06,1],cell:.95}} as const;
type Layout=keyof typeof LAYOUTS;
// DEV-only recording stage (main.tsx ?scene=record): the live scene is kept and exposed for scripts/record-blob-loop.mjs.
const record=import.meta.env.DEV&&new URLSearchParams(location.search).get('scene')==='record';

function compile(gl:WebGL2RenderingContext,type:number,source:string){
  const shader=gl.createShader(type)!;
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader)??'shader compile failed');
  return shader;
}

function createScene(canvas:HTMLCanvasElement,layout:Layout):Scene|null{
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power',preserveDrawingBuffer:record});
  if(!gl)return null;
  const program=gl.createProgram()!;
  gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,VERT));
  gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,FRAG));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)??'shader link failed');
  gl.useProgram(program);
  const uRes=gl.getUniformLocation(program,'uRes'),uTime=gl.getUniformLocation(program,'uTime'),uOffset=gl.getUniformLocation(program,'uOffset');
  // Video encoding destroys stipple, so recorded media is smooth and gets CSS grain back on playback.
  gl.uniform1f(gl.getUniformLocation(program,'uGrain'),record?0:1);
  gl.uniform3fv(gl.getUniformLocation(program,'uField'),LAYOUTS[layout].field);
  gl.uniform1f(gl.getUniformLocation(program,'uCell'),LAYOUTS[layout].cell);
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
      gl.uniform1f(uTime,t);
      gl.uniform2f(uOffset,-parallax[0]/h*.4,parallax[1]/h*.4);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
  };
}

function tryCreateScene(canvas:HTMLCanvasElement,layout:Layout){
  try{return createScene(canvas,layout);}
  catch(error){if(import.meta.env.DEV)console.warn('BlobField shader failed; using video',error);return null;}
}

/** Full-bleed microscope loop (login backdrop, home hero): live WebGL2, else a looping video, else a still poster. */
export function BlobField({className,layout='backdrop'}:{className?:string;layout?:Layout}){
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
    const created=tryCreateScene(canvas,layout);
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
  },[mode,layout]);

  // Frame loop: only while the tab is visible. Record mode is driven by the recorder instead.
  useEffect(()=>{
    if(mode!=='webgl'||!motion.visible||record)return;
    const target:[number,number]=[0,0];
    const fine=matchMedia('(pointer: fine)').matches&&innerWidth>=1024;
    const move=(event:PointerEvent)=>{target[0]=(event.clientX/innerWidth-.5)*2*PARALLAX_PX;target[1]=(event.clientY/innerHeight-.5)*2*PARALLAX_PX;};
    if(fine)addEventListener('pointermove',move,{passive:true});
    let frame=0,last=performance.now();
    const tick=(now:number)=>{
      time.current=(time.current+Math.min(now-last,100)/1000)%LOOP_SECONDS;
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
