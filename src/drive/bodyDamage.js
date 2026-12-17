// The city merge pass bakes the static body into vehicle-local metres.
// Touch only that clone, never shared materials, collision data or wheel pivots.
const damage=new WeakMap()

export function bodyWear(group,v){
  if(!group.userData.cityMerged||v.kind==='moto')return
  const stage=v.condition===0?3:v.condition<=30?2:v.condition<=50?1:0
  let body=damage.get(group)
  if((body?.stage??0)===stage)return
  if(!body){
    const shell=group.children.find(child=>child.name===(group.name||'static')+'__merged')
    if(!shell)return
    body={stage:0,parts:[],side:v.gear<0?-1:1}
    const limit=v.spec.length*.31
    for(const mesh of shell.children){
      const pos=mesh.geometry?.attributes.position
      if(!pos||pos.isInterleavedBufferAttribute||pos.itemSize!==3)continue
      // Only the crumple zone needs a recovery copy. Use the same deformation
      // for coincident vertices of different materials to avoid split seams.
      const indices=[],original=[]
      for(let i=0;i<pos.count;i++){
        const z=pos.getZ(i)
        if(z*body.side<limit)continue
        indices.push(i)
        original.push(pos.getX(i),pos.getY(i),z)
      }
      if(indices.length)body.parts.push({pos,indices:new Uint32Array(indices),xyz:new Float32Array(original)})
    }
    damage.set(group,body)
  }
  body.stage=stage
  const depth=stage===3?.35:stage===2?.19:stage===1?.082:0
  for(const {pos,indices,xyz} of body.parts){
    for(let i=0;i<indices.length;i++){
      const x=xyz[i*3],y=xyz[i*3+1],z=xyz[i*3+2]
      const amount=depth*Math.min(1,Math.max(0,(z*body.side/v.spec.length-.31)/.17))**2
      const fold=Math.sin(18*z+2.4*x)*.58+Math.sin(x*12)*.21
      pos.setXYZ(indices[i],x+amount*fold*.11,
        y+amount*(.4+fold)*Math.min(1,y*3),z-amount*body.side*(.72+.23*Math.sin(x*4.1)))
    }
    pos.needsUpdate=true
  }
  if(!stage)damage.delete(group)
}
