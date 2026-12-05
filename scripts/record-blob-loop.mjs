// Records the BlobField fallback media from the DEV-only ?scene=record stage.
// Usage: run the dev server (node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173), then
//   BASE_URL=http://127.0.0.1:5173 node scripts/record-blob-loop.mjs
import {writeFile,mkdir,stat} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const base=process.env.BASE_URL??'http://127.0.0.1:5173';
const out=new URL('../public/media/',import.meta.url);
const PERIOD=36,FPS=24,LIMIT=1.5*1024*1024;

await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--no-proxy-server']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  await page.goto(`${base}/?scene=record`);
  await page.waitForFunction(()=>window.__blobScene);
  const media=await page.evaluate(async({PERIOD,FPS})=>{
    const {canvas,render}=window.__blobScene;
    const toBase64=async blob=>{const bytes=new Uint8Array(await blob.arrayBuffer());let text='';for(let i=0;i<bytes.length;i+=0x8000)text+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(text);};
    // Exactly PERIOD*FPS frames at t=i/FPS, paced in real time because MediaRecorder timestamps by the clock.
    const record=async mimeType=>{
      const stream=canvas.captureStream(0);
      const [track]=stream.getVideoTracks();
      const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:300_000});
      const chunks=[];
      recorder.ondataavailable=event=>event.data.size&&chunks.push(event.data);
      const stopped=new Promise(resolve=>recorder.onstop=resolve);
      render(0);track.requestFrame();
      recorder.start();
      const start=performance.now();
      for(let frame=0;frame<PERIOD*FPS;frame++){
        render(frame/FPS);track.requestFrame();
        const wait=start+(frame+1)*1000/FPS-performance.now();
        if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
      }
      recorder.stop();
      await stopped;
      track.stop();
      return toBase64(new Blob(chunks,{type:mimeType}));
    };
    const pick=types=>types.find(type=>MediaRecorder.isTypeSupported(type));
    const webm=pick(['video/webm;codecs=vp9','video/webm']);
    const mp4=pick(['video/mp4;codecs=avc1.42E01F','video/mp4;codecs=avc1','video/mp4']);
    render(6); // poster: mid bacteria scene
    const poster=await toBase64(await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82)));
    return {webm:webm&&{type:webm,data:await record(webm)},mp4:mp4&&{type:mp4,data:await record(mp4)},poster};
  },{PERIOD,FPS});

  const files=[['blob-poster.webp',media.poster],['blob-loop.webm',media.webm?.data],['blob-loop.mp4',media.mp4?.data]];
  for(const [name,data] of files){
    if(!data){console.log(`SKIP ${name}: MediaRecorder cannot encode it in this browser`);continue;}
    const file=new URL(name,out);
    await writeFile(file,Buffer.from(data,'base64'));
    const {size}=await stat(file);
    console.log(`${size<=LIMIT?'OK  ':'OVER'} ${name} ${(size/1024).toFixed(0)} KB${name.endsWith('webm')?` (${media.webm.type})`:name.endsWith('mp4')?` (${media.mp4.type})`:''}`);
    if(size>LIMIT)process.exitCode=1;
  }
}finally{
  await browser.close();
}
