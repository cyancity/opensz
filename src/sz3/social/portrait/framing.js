// A subject is an upright cylinder. x/y/z are the feet, height includes
// hair and width is the full arm span of the current pose, in world units.
const finite=Number.isFinite
function body(p){
  return p&&finite(p.x)&&finite(p.y)&&finite(p.z)&&finite(p.height)&&p.height>0&&
    finite(p.width)&&p.width>0
}

// Keep the original heading if it shows both people. For a tandem start,
// turn towards the closer broadside view before applying any manual drag.
function initialYaw(a,b,yaw){
  const dx=b.x-a.x,dz=b.z-a.z
  const along=dx*Math.sin(yaw)+dz*Math.cos(yaw)
  const across=dx*Math.cos(yaw)-dz*Math.sin(yaw)
  const gap=Math.hypot(dx,dz)
  if(!gap)return yaw
  const turn=Math.atan2(along*(across<0?-1:1),Math.abs(across))
  const limit=Math.min(.78,Math.acos(Math.min(1,.55*(a.width+b.width)/gap)))
  return yaw+turn-Math.max(-limit,Math.min(limit,turn))
}

// In the camera basis, b points back towards the lens. At distance d
// the depth of a point is d-b. A right edge with slope k must satisfy
// x+k*b <= shift+k*d. The opposite edge gives the other bound on shift.
function cylinder(p,origin,sy,cy,sp,cp){
  const dx=p.x-origin.x,dz=p.z-origin.z
  const z=dx*sy+dz*cy,lo=p.y-origin.y,hi=lo+p.height,r=p.width/2
  const foot=z*cp+lo*sp,head=z*cp+hi*sp
  return {r,x:dx*cy-dz*sy,low:lo*cp-z*sp,high:hi*cp-z*sp,foot,head,
    back:Math.max(foot,head),near:Math.max(foot,head)+r*cp,far:Math.min(foot,head)-r*cp}
}

// Maximise signed screen coordinate + k*b over both cylinders. The
// circular footprint contributes its radius times the gradient length.
function bounds(a,b,sp,cp,horizontal,k){
  if(horizontal){
    const scale=Math.sqrt(1+(k*cp)**2)
    const u=k*a.back+a.r*scale,v=k*b.back+b.r*scale
    return {plus:Math.max(u+a.x,v+b.x),minus:Math.max(u-a.x,v-b.x)}
  }
  const up=Math.abs(k*cp-sp),down=Math.abs(k*cp+sp)
  return {
    plus:Math.max(Math.max(a.low+k*a.foot,a.high+k*a.head)+a.r*up,
      Math.max(b.low+k*b.foot,b.high+k*b.head)+b.r*up),
    minus:Math.max(Math.max(k*a.foot-a.low,k*a.head-a.high)+a.r*down,
      Math.max(k*b.foot-b.low,k*b.head-b.high)+b.r*down),
  }
}

// On the non-limiting axis centre the projected silhouette too. Only
// narrow the cone while both edges still fit at the chosen distance.
function centre(a,b,sp,cp,horizontal,k,edges,d){
  let lo=0,hi=k
  if(edges.plus+edges.minus<2*k*d*(1-1e-6)){
    for(let i=0;i<10;i++){
      const mid=(lo+hi)/2
      const next=bounds(a,b,sp,cp,horizontal,mid)
      if(next.plus+next.minus<=2*mid*d){
        hi=mid
        edges=next
      }else lo=mid
    }
  }
  return (edges.plus-edges.minus)/2
}

// Support asymmetric UI insets. At distance d, the valid translation
// interval is [plus - kPlus*d, kMinus*d - minus]. Use its exact minimum
// distance, then move the optical centre only when a control would cover
// a silhouette. The subject dimensions and overlap tests never change.
function axis(a,b,sp,cp,horizontal,high,low){
  const edges=bounds(a,b,sp,cp,horizontal,high)
  const plus=edges.plus
  const minus=low===high?edges.minus:bounds(a,b,sp,cp,horizontal,low).minus
  const k=Math.max(high,low)
  return {
    distance:(plus+minus)/(high+low),
    shift(d){
      const natural=centre(a,b,sp,cp,horizontal,k,
        high===k?edges:bounds(a,b,sp,cp,horizontal,k),d)
      return Math.min(low*d-minus,Math.max(plus-high*d,natural))
    },
  }
}

function fit(self,partner,origin,yaw,angle,limits,near,far){
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(angle),cp=Math.cos(angle)
  const a=cylinder(self,origin,sy,cy,sp,cp),b=cylinder(partner,origin,sy,cy,sp,cp)
  const x=axis(a,b,sp,cp,true,limits.right,limits.left)
  const y=axis(a,b,sp,cp,false,limits.top,limits.bottom)
  const d=Math.max(x.distance,y.distance,near+Math.max(a.near,b.near))
  const right=x.shift(d),up=y.shift(d)
  const target={x:origin.x+right*cy-up*sy*sp,y:origin.y+up*cp,z:origin.z-right*sy-up*cy*sp}
  const position={x:target.x+d*sy*cp,y:target.y+d*sp,z:target.z+d*cy*cp}
  return {position,target,angle,distance:d,farLimit:far+Math.min(a.far,b.far)}
}

// Angular silhouettes in the ground plane. Reject a possible overlap
// conservatively, even if the two face centres happen to project apart.
function overlap(eye,a,b){
  const ax=a.x-eye.x,az=a.z-eye.z,bx=b.x-eye.x,bz=b.z-eye.z
  const da=Math.hypot(ax,az),db=Math.hypot(bx,bz)
  if(da<=a.width/2||db<=b.width/2)return true
  const gap=Math.atan2(Math.abs(ax*bz-az*bx),ax*bx+az*bz)
  return gap<Math.asin(a.width/(2*da))+Math.asin(b.width/(2*db))
}

// Matches clipCamera(camera,x,z,eye,desired,ground) without exposing the
// live camera to its position.set side effect. Only the fraction is used.
function reach(clip,{target,position},ground){
  if(!clip)return 1
  const probe={position:{set(x,y,z){this.x=x;this.y=y;this.z=z}}}
  const k=clip(probe,target.x,target.z,target.y,{...position},ground)
  return finite(k)?Math.max(0,Math.min(1,k)):0
}

function failure(status,suggestion,detail){
  return {ok:false,status,suggestion,position:null,target:null,selfVisible:false,partnerVisible:false,...detail}
}

/**
 * Read-only perspective camera. Optional aperture edges are positive NDC limits. yaw is the player's heading.
 * Save the returned baseYaw for the session to lock the initial side.
 * lens.yaw/pitch are additive phone controls in radians. clear(eye,body)
 * optionally checks each sightline in addition to the centre boom clip.
 * Only apply an ok pose: position.copy(result.position), then
 * lookAt(target.x,target.y,target.z). No automatic partial-body crop.
 */
export function framePairSelfie({camera,self,partner,yaw=0,baseYaw,lens={},maxDistance=Infinity,clip,clear,aperture}={}){
  const {aspect,fov,zoom=1,near=0,far=Infinity}=camera||{}
  const {yaw:turn=0,pitch=0}=lens||{}
  if(!body(self)||!body(partner)||!finite(yaw)||!finite(turn)||!finite(pitch)||
    (baseYaw!==undefined&&!finite(baseYaw))||!finite(aspect)||aspect<=0||!finite(fov)||fov<=0||fov>=180||
    !finite(zoom)||zoom<=0||!finite(near)||near<0||!(far>near)||!(maxDistance>=0)||
    camera.isOrthographicCamera||camera.view?.enabled||camera.filmOffset){
    return failure('invalid','等两人站稳、镜头准备好再拍。')
  }
  baseYaw??=initialYaw(self,partner,yaw)
  const orbit=baseYaw+turn
  const ground=Math.min(self.y,partner.y)
  const top=Math.max(self.y+self.height,partner.y+partner.height)
  const origin={x:(self.x+partner.x)/2,y:(ground+top)/2,z:(self.z+partner.z)/2}
  // NDC spans two units. Inset a little beyond 6% / 4% for roundoff.
  const slope=Math.tan(fov*Math.PI/360)/zoom
  const {left=.87999,right=.87999,top:above=.91999,bottom=.91999}=aperture||{}
  if(![left,right,above,bottom].every(n=>finite(n)&&n>0&&n<=1))
    return failure('invalid','等镜头准备好再拍。')
  const limits={left:left*slope*aspect,right:right*slope*aspect,top:above*slope,bottom:bottom*slope}
  const solve=angle=>fit(self,partner,origin,orbit,angle,limits,near+1e-6,far-1e-6)
  let pose=solve(.14-Math.max(-.72,Math.min(.72,pitch)))
  // On long, narrow shots an upward drag could put the lens underground.
  const floor=ground+.1*Math.min(self.height,partner.height)
  if(pose.position.y<floor){
    let low=pose.angle,high=0
    pose=solve(0)
    for(let i=0;i<7;i++){
      const next=solve((low+high)/2)
      if(next.position.y<floor)low=next.angle
      else {high=next.angle;pose=next}
    }
  }
  const {position,target,angle,distance,farLimit}=pose
  const detail={baseYaw,yaw:orbit,angle,distance}
  if(!finite(distance)||!finite(position.x+position.y+position.z))
    return failure('invalid','等镜头准备好再拍。')
  const available=Math.max(0,Math.min(maxDistance,farLimit,distance*reach(clip,pose,ground)))
  if(available<distance)
    return failure('limited','后退空间不足，试试靠近并排站，或换到开阔处。',{...detail,available})
  if(overlap(position,self,partner))
    return failure('overlap','两人有重叠，向侧面转动镜头或并排站。',{...detail,preview:{position,target}})
  const selfVisible=!clear||!!clear(position,self)
  const partnerVisible=!clear||!!clear(position,partner)
  if(!selfVisible||!partnerVisible)
    return failure('blocked','镜头被挡住了，向另一侧转一点。',{...detail,selfVisible,partnerVisible,preview:{position,target}})
  return {ok:true,status:'full',suggestion:'',position,target,selfVisible,partnerVisible,...detail}
}
