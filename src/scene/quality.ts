/** BlobField quality ladder, best first: render scale, devicePixelRatio cap, frame cap. */
export const QUALITY=[{scale:.75,dprCap:1.5,fps:60},{scale:.5,dprCap:1.25,fps:30},{scale:.35,dprCap:1,fps:30}] as const;

/** Next level after a measuring window; frames 1.5x over budget step down (never up), past the last level the video loop takes over. */
export function nextQuality(level:number,avgFrameMs:number):number|'video'{
  if(avgFrameMs<=1.5*(1000/QUALITY[level].fps))return level;
  return level+1<QUALITY.length?level+1:'video';
}
