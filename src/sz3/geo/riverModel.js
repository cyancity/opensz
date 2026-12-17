import {BoxGeometry,Matrix4} from 'three'
import {parapet,riverBridges,sectionHeight} from './riverBridges.js'

// One bent box per continuous strip, sharing the static urban material
// buckets. No coplanar internal caps, extra render passes or frame updates.
function strip(b,width,height,apron){
  const count=b.sections.length-(apron?1:2)
  const g=new BoxGeometry(width,height,count*2,1,1,count*2)
  const p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const j=Math.round(p.getZ(i))
    const {at,y}=b.sections[Math.abs(j)]
    p.setY(i,p.getY(i)+y)
    p.setZ(i,at*Math.sign(j))
  }
  g.computeVertexNormals()
  return g
}

export function addRiverBridges(batch,box,cylinder){
  const {inset,width,height}=parapet
  for(const b of riverBridges){
    const frame=new Matrix4().makeRotationY(b.yaw).setPosition(b.x,0,b.z)
    function place(bucket,g,color,x,y,z,sx=1,sy=1,sz=1){
      const local=new Matrix4().makeScale(sx,sy,sz).setPosition(x,y,z)
      batch.add(bucket,g,frame.clone().multiply(local),color)
    }
    const deck=strip(b,b.w,.024,true)
    const base=strip(b,width,.115,false)
    const bar=strip(b,.04,.023,false)
    const edge=strip(b,.024,.0024,false)
    place('solid',deck,'#454e57',0,-.012,0)
    for(const sign of [-1,1]){
      const x=sign*(b.w/2-inset)
      place('solid',base,'#889296',x,.0575,0)
      place('metal',bar,'#43515e',x,height-.0115,0)
      place('metal',bar,'#596670',x,.217,0)
      // A continuous edge, without inventing a centre line or a lane count.
      place('solid',edge,'#adb4b2',x-sign*.17,.001,0)
      const n=Math.ceil(b.len/.55)
      for(let i=0;i<=n;i++){
        const z=(i/n-.5)*(b.len-.06)
        place('metal',box,'#47555e',x,sectionHeight(b,z)+.224,z,.043,.228,.045)
      }
      const z=sign*b.len*.25,h=sectionHeight(b,z)-.02+.2
      place('solid',cylinder,'#737f84',0,h/2-.2,z,.54,h,.54)
    }
    for(const g of [deck,base,bar,edge])g.dispose()
  }
}
