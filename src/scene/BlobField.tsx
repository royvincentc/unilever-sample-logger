import {useEffect,useRef,useState} from 'react';
import {isConstrainedDevice,useWorkspaceMotion} from '../motion';
import {FRAG,LOOP_SECONDS,VERT} from './blob.frag.glsl';
import {nextQuality,QUALITY} from './quality';

type Mode='webgl'|'video'|'poster';
type Scene={draw(t:number,parallax:[number,number]):void;resize():void};
type Pending={ready():boolean;build():Scene;dispose():void};

const PARALLAX_PX=12;
const WATCH_MS=2000;
const POSTER='/media/blob-poster.webp';
/** hero: cells lean right, behind left-aligned copy. backdrop: an even, finer field. stage: an even, close-up field filling the login's scene panel. */
const LAYOUTS={hero:{field:[.38,1.12,.75],cell:1},backdrop:{field:[-.04,1.04,1],cell:.62},stage:{field:[-.06,1.06,1],cell:.95}} as const;
type Layout=keyof typeof LAYOUTS;
// DEV-only recording stage (main.tsx ?scene=record): the live scene is kept and exposed for scripts/record-blob-loop.mjs.
const record=import.meta.env.DEV&&new URLSearchParams(location.search).get('scene')==='record';
/** Where the live scene goes when it cannot run: the video loop, or the still poster under Data Saver. */
const fallback=():Mode=>(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData?'poster':'video';

function shader(gl:WebGL2RenderingContext,type:number,source:string){
  const created=gl.createShader(type)!;
  gl.shaderSource(created,source);
  gl.compileShader(created);
  return created;
}

/** Starts compiling without reading status, so drivers with KHR_parallel_shader_compile don't block the main thread. */
function startScene(canvas:HTMLCanvasElement,layout:Layout,level:{current:number}):Pending|null{
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power',preserveDrawingBuffer:record});
  if(!gl)return null;
  const parallel=gl.getExtension('KHR_parallel_shader_compile') as {COMPLETION_STATUS_KHR:number}|null;
  const program=gl.createProgram()!;
  const frag=shader(gl,gl.FRAGMENT_SHADER,FRAG);
  gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,VERT));
  gl.attachShader(program,frag);
  gl.linkProgram(program);
  return {
    ready:()=>!parallel||Boolean(gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR)),
    dispose:()=>gl.deleteProgram(program),
    build(){
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getShaderInfoLog(frag)||gl.getProgramInfoLog(program)||'shader link failed');
      gl.useProgram(program);
      const uRes=gl.getUniformLocation(program,'uRes'),uTime=gl.getUniformLocation(program,'uTime'),uOffset=gl.getUniformLocation(program,'uOffset');
      // Video encoding destroys stipple, so recorded media is smooth and gets CSS grain back on playback.
      gl.uniform1f(gl.getUniformLocation(program,'uGrain'),record?0:1);
      gl.uniform3fv(gl.getUniformLocation(program,'uField'),LAYOUTS[layout].field);
      gl.uniform1f(gl.getUniformLocation(program,'uCell'),LAYOUTS[layout].cell);
      return {
        resize(){
          const {scale,dprCap}=QUALITY[level.current];
          const ratio=Math.min(devicePixelRatio||1,dprCap)*(record?1:scale);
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
    },
  };
}

/** Full-bleed microscope loop (login backdrop, home hero): live WebGL2 that lowers its resolution and frame rate on slow machines, else a looping video, else a still poster. */
export function BlobField({className,layout='backdrop'}:{className?:string;layout?:Layout}){
  const motion=useWorkspaceMotion();
  // Reduced motion or the motion preference off get the still poster; the recorder always gets the live scene.
  const still=!record&&!motion.animate;
  const [base,setBase]=useState<Mode>('webgl');
  const mode:Mode=still?'poster':base;
  const [level,setLevel]=useState(()=>!record&&isConstrainedDevice()?1:0);
  const quality=useRef(level);
  const [inView,setInView]=useState(true);
  const rootRef=useRef<HTMLDivElement>(null);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const videoRef=useRef<HTMLVideoElement>(null);
  const scene=useRef<Scene|null>(null);
  const time=useRef(0);
  const pointer=useRef<[number,number]>([0,0]);

  // Off-screen scenes (scrolled-away hero) stop drawing and decoding; the recorder ignores this.
  useEffect(()=>{
    const root=rootRef.current;
    if(record||!root)return;
    const observer=new IntersectionObserver(([entry])=>setInView(entry.isIntersecting));
    observer.observe(root);
    return()=>observer.disconnect();
  },[]);

  // WebGL lifetime: built per webgl mount; a lost context or a failed build drops to the fallback.
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(mode!=='webgl'||!canvas)return;
    const pending=startScene(canvas,layout,quality);
    if(!pending){setBase(fallback());return;}
    let poll=0,sizes:ResizeObserver|undefined;
    const lost=(event:Event)=>{event.preventDefault();scene.current=null;setBase(fallback());};
    canvas.addEventListener('webglcontextlost',lost);
    const finish=()=>{
      if(!pending.ready()){poll=requestAnimationFrame(finish);return;}
      let created:Scene;
      try{created=pending.build();}
      catch(error){if(import.meta.env.DEV)console.warn('BlobField shader failed; using fallback',error);setBase(fallback());return;}
      scene.current=created;
      created.resize();
      created.draw(time.current,pointer.current);
      sizes=new ResizeObserver(()=>{created.resize();created.draw(time.current,pointer.current);});
      sizes.observe(canvas);
      if(record)(window as unknown as {__blobScene?:unknown}).__blobScene={canvas,render:(t:number)=>created.draw(t,[0,0])};
    };
    finish();
    return()=>{cancelAnimationFrame(poll);canvas.removeEventListener('webglcontextlost',lost);sizes?.disconnect();scene.current=null;pending.dispose();};
  },[mode,layout]);

  // Frame loop: only while the tab is visible and the scene is on screen. Record mode is driven by the recorder instead.
  useEffect(()=>{
    if(mode!=='webgl'||!motion.visible||!inView||record)return;
    const target:[number,number]=[0,0];
    const fine=matchMedia('(pointer: fine)').matches&&innerWidth>=1024;
    const move=(event:PointerEvent)=>{target[0]=(event.clientX/innerWidth-.5)*2*PARALLAX_PX;target[1]=(event.clientY/innerHeight-.5)*2*PARALLAX_PX;};
    if(fine)addEventListener('pointermove',move,{passive:true});
    // Each loop start opens a fresh measuring window, so a hidden tab or scroll pause never counts as slow frames.
    let frame=0,last=performance.now(),lastDraw=0,windowStart=0,draws=0;
    const tick=(now:number)=>{
      frame=requestAnimationFrame(tick);
      // A gap this long is the browser pausing frames (occluded window, hiccup), not a slow GPU: restart the measuring window.
      if(now-last>1000)windowStart=0;
      time.current=(time.current+Math.min(now-last,100)/1000)%LOOP_SECONDS;
      last=now;
      pointer.current[0]+=(target[0]-pointer.current[0])*.06;
      pointer.current[1]+=(target[1]-pointer.current[1])*.06;
      const current=scene.current;
      if(!current){windowStart=0;return;}
      if(now-lastDraw<1000/QUALITY[quality.current].fps-2)return;
      lastDraw=now;
      current.draw(time.current,pointer.current);
      if(!windowStart){windowStart=now;draws=0;return;}
      draws++;
      if(now-windowStart<WATCH_MS)return;
      const next=nextQuality(quality.current,(now-windowStart)/draws);
      windowStart=0;
      if(next==='video'){setBase(fallback());return;}
      if(next!==quality.current){quality.current=next;setLevel(next);current.resize();}
    };
    frame=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(frame);removeEventListener('pointermove',move);};
  },[mode,motion.visible,inView]);

  useEffect(()=>{
    const video=videoRef.current;
    if(mode!=='video'||!video)return;
    if(motion.visible&&inView)void video.play().catch(()=>{/* Autoplay refused: the poster stays. */});
    else video.pause();
  },[mode,motion.visible,inView]);

  return <div ref={rootRef} className={`blob-field${className?` ${className}`:''}`} data-mode={mode} data-quality={mode==='webgl'?level:undefined} aria-hidden="true">
    {mode==='webgl'&&<canvas ref={canvasRef}/>}
    {mode==='video'&&<video ref={videoRef} muted loop playsInline preload="auto" poster={POSTER}>
      <source src="/media/blob-loop.webm" type="video/webm"/>
      <source src="/media/blob-loop.mp4" type="video/mp4" onError={()=>setBase('poster')}/>
    </video>}
    {mode==='poster'&&<img src={POSTER} alt="" decoding="async"/>}
  </div>;
}
