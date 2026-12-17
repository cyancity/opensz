import {apertureFor,canFrameSquare} from './aperture.js'
import {framePairSelfie} from './framing.js'
import {sweepAt} from '../../collision/world.js'

// The same incoming pose that draws the friend, in street units. The phone
// never moves either avatar or stores an extra copy of the other person's pose.
function person({x,y,z,height},close){
  const h=Math.min(205,Math.max(140,height||170))/500
  // The invited subjects are upright. Keep the same hat clearance and
  // sightline checks, but fit just the upper body when explicitly selected.
  const crop=close?h*.5:0
  return {x,y:y+crop,z,height:h*1.045-crop,width:(close?.119:.137)*Math.max(1,h/.36)}
}
function line(eye,p){
  return sweepAt(eye.x,eye.z,p.x,p.z,.014,eye.y-p.y,p.height*.83)>=1
}
const search=[-.25,.25,-.52,.52,-.88,.88,-1.3,1.3,Math.PI]
const issues={blocked:'镜头被挡 · 试着转向',overlap:'有点重叠 · 转动镜头',limited:'空间不足 · 靠近朋友',invalid:'等两人站稳'}
export function createStreetStudio(subject,clear=line){
  let baseYaw,tip='',close=false
  let whole,detail,square=false
  function viewport(box){
    whole=apertureFor(box,false)
    detail=apertureFor(box,true)
    square=canFrameSquare(box)
    return square
  }
  function aim(camera,{ax,az,base,height,yaw,lens,clip}){
    const guest=subject()
    if(!guest){
      tip=''
      return false
    }
    const args={camera,self:person({x:ax,z:az,y:base,height},close),partner:person(guest,close),yaw,baseYaw,lens,clip,clear,
      maxDistance:2.5,aperture:close?detail:whole}
    let result=framePairSelfie(args)
    if(args.aperture&&result.status==='limited'){
      // A nearby wall can make extra margins impossible. Keep the photo
      // available when the underlying, unobstructed composition still fits.
      args.aperture=undefined
      result=framePairSelfie(args)
    }
    if(baseYaw===undefined&&Number.isFinite(result.baseYaw)){
      baseYaw=result.baseYaw
      // Find an open angle once. Later drags must not pull the camera back.
      if(!result.ok&&!lens.pitch&&!lens.yaw){
        for(const d of search){
          args.baseYaw=baseYaw+d
          const alt=framePairSelfie(args)
          if(alt.ok){
            result=alt
            baseYaw=alt.baseYaw
            break
          }
        }
      }
    }
    tip=issues[result.status]??''
    const view=result.ok?result:result.preview
    if(!view)return false
    camera.position.copy(view.position)
    camera.lookAt(view.target.x,view.target.y,view.target.z)
    return true
  }
  const photoFormat=()=>close&&square?'square':'full'
  return {aim,viewport,photoFormat,hint:()=>tip,toggleCrop:()=>{close=!close;return close}}
}
