// Fit the photo around the viewfinder controls. Insets are CSS pixels in
// the game surface, not device pixels. Leave at least 10px clear of the UI.
export function canFrameSquare({width,height,top=0,right=0,bottom=0,landmark}){
  return !landmark&&width>0&&!right&&(height-width)/2>=Math.max(top,bottom)+12
}

export function apertureFor(box,close){
  let {width,height,top=0,right=0,bottom=0}=box
  if(!(width>0&&height>0))return undefined
  if(close&&canFrameSquare(box))top=bottom=(height-width)/2
  const edge=(room,span,limit)=>Math.max(.12,Math.min(limit,1-2*(room+10)/span))
  // A vertical two-shot is usually limited by elbow width, not height.
  // Keep the street in the full shot and use the side margins for close-ups.
  const portrait=Math.min(1,Math.max(0,(1-width/height)*2.2))
  const horizontal=.87999+portrait*(close?.064:-.105)
  return {
    left:edge(0,width,horizontal),right:edge(right,width,horizontal),
    top:edge(top,height,.91999),bottom:edge(bottom,height,.91999),
  }
}
