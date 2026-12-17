const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))

// The clip-space w sign matters. Projecting a point behind the eye with
// Vector3.project alone would mirror the arrow or put it inside the viewport.
export function projectMarker(clip, bearing, width, height, frame) {
  const cx=width/2, cy=height/2
  if (clip && clip.w>0 && Math.abs(clip.x)<=clip.w && Math.abs(clip.y)<=clip.w &&
      Math.abs(clip.z)<=clip.w) {
    return {x:cx*(1+clip.x/clip.w), y:cy*(1-clip.y/clip.w)-18, angle:null}
  }
  let dx=bearing.right, dy=-bearing.forward
  if (clip && clip.w>0) {
    dx=clip.x*cx
    dy=-clip.y*cy
  }
  if (Math.abs(dx)+Math.abs(dy)<1e-8) dy=1
  const {left,right,top,bottom}=frame
  const ox=clamp(cx,left,right), oy=clamp(cy,top,bottom)
  const tx=dx ? ((dx>0?right:left)-ox)/dx : Infinity
  const ty=dy ? ((dy>0?bottom:top)-oy)/dy : Infinity
  const t=Math.min(tx,ty)
  return {x:ox+dx*t, y:oy+dy*t, angle:Math.atan2(dx,-dy)*180/Math.PI}
}

// Insets already include safe areas. Reserve half the label and a gap.
export function markerFrame(width,height,insets) {
  const left=insets.left+49, top=insets.top+18
  return {left,right:Math.max(left,width-insets.right-49),
    top,bottom:Math.max(top,height-insets.bottom-18)}
}

export function placeMarker(p,frame,occupied) {
  const {left,right,top,bottom}=frame
  const x=clamp(p.x,left,right), y=clamp(p.y,top,bottom)
  // Keep edge labels on the same edge when two targets share a bearing.
  const horizontal=p.angle!=null && (Math.abs(y-top)<1 || Math.abs(y-bottom)<1)
  for (const across of [horizontal,!horizontal]) {
    for (const shift of [0,-1,1,-2,2,-3,3,-4,4,-5,5]) {
      const u=x+(across ? shift*96 : 0), v=y+(across ? 0 : shift*34)
      if (u<left || u>right || v<top || v>bottom) continue
      if (occupied.some(r=>u+46>r.left && u-46<r.right && v+16>r.top && v-16<r.bottom)) continue
      occupied.push({left:u-46,right:u+46,top:v-16,bottom:v+16})
      return {x:u,y:v,angle:p.angle}
    }
  }
  return null
}
