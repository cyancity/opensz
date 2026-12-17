// Scene units (5 m/u). The exclusion disk covers the shared car at any yaw,
// including its occupants. The local vehicle collision map cannot see it.
const budgets=[3,5,8,12]
const radii=[12,15,18,22]
const square=(x,z)=>x*x+z*z
const distance=(a,b)=>square(a.x-b.x,a.z-b.z)

function ordinary(n){
  return n?.placed && n.style && n.friendId==null && n.residentId==null &&
    !n.down && !n.fall && !n.answer && !n.chat && !n.away && !n.touching &&
    Number.isFinite(n.x+n.y+n.z+n.yaw+n.speed) && n.speed>0
}

// near(x,z,r) lends the indices from People.gatherNear for this call only.
// Each renderer owns one projector. Its result is scratch space for one
// render.update, never a simulation, interaction or roster input.
export function createPassengerCrowd({candidates,paths,safety,near,origin}){
  const local=[],sources=[],slots=Array.from({length:12},()=>({placed:false}))
  const shown=[],choices=[],scores=[]
  let next=0,last=-1

  function clear(){
    for(const w of slots){
      w.placed=false
      w.style=null
    }
    shown.length=local.length=sources.length=0
    next=0
    last=-1
  }

  function clearOfPeople(w,view,px,pz){
    if(distance(w,view)<=1 || square(w.x-px,w.z-pz)<=.5**2 || distance(w,origin)<=.4**2)return false
    for(let i=0;i<shown.length;i++){
      const other=shown[i]
      if(other.style===w.style || distance(w,other)<.32**2)return false
    }
    return true
  }

  // Keep only a bounded shortlist. Grid iteration order breaks distance ties.
  function shortlist(view,radius,limit){
    choices.length=scores.length=0
    const indices=near(view.x,view.z,radius)
    for(let i=0;i<indices.length;i++){
      const id=indices[i],c=candidates[id],d=distance(c,view)
      if(!(d>3**2 && d<=radius*radius))continue
      let j=choices.length
      if(j===limit && scores[j-1]<=d)continue
      while(j>0&&scores[j-1]>d){
        if(j<limit){
          choices[j]=choices[j-1]
          scores[j]=scores[j-1]
        }
        j--
      }
      choices[j]=id
      scores[j]=d
    }
  }

  function fill(view,px,pz,radius,limit){
    shortlist(view,radius,limit*2)
    let donor=0,slot=0
    for(let i=0;i<choices.length && shown.length<limit;i++){
      while(slot<limit&&slots[slot].placed)slot++
      if(slot===limit)return
      while(donor<sources.length && inUse(sources[donor]))donor++
      if(donor===sources.length)return
      const id=choices[i],c=candidates[id],path=paths[c.sw],w=slots[slot]
      if(!path||!(c.s>=0&&c.s<=path.len)||hasSample(id))continue
      // Stable lane, stride and initial spacing for each pavement sample.
      const seed=Math.imul(id+1,0x9e3779b1)>>>0
      w.sw=c.sw
      w.s=Math.max(0,Math.min(path.len,c.s+((seed&255)/255-.5)*1.6))
      w.dir=(seed>>>31) ? 1 : -1
      w.lat=w.dir*(.11+((seed>>>8)&255)/255*(path.approach ? .1 : .27))
      w.speed=.226+((seed>>>16)&255)/255*.143
      w.style=sources[donor]
      w.sample=id
      if(!safety.place(w,path,true)||distance(w,view)>radius*radius||!clearOfPeople(w,view,px,pz))continue
      w.placed=true
      shown.push(w)
      donor++
    }
  }

  function inUse(style){
    for(let i=0;i<shown.length;i++)if(shown[i].style===style)return true
    return false
  }

  function hasSample(id){
    for(let i=0;i<shown.length;i++)if(shown[i].sample===id)return true
    return false
  }

  return function project(state,view,traffic,px,pz){
    if(!view){
      if(last>=0)clear()
      return null
    }
    const {walkers,active,time}=state
    const count=Math.min(walkers.length,active)
    const tier=Number.isInteger(traffic)&&traffic>=0&&traffic<budgets.length ? traffic : 0
    const limit=Math.min(count,budgets[tier])
    if(!limit||view.stale||view.y>.32||!Number.isFinite(view.x+view.y+view.z+px+pz+time)){
      clear()
      return shown
    }
    const dt=last<0?0:Math.max(0,Math.min(.1,time-last))
    last=time
    const radius=radii[tier],range=radius*radius
    shown.length=sources.length=0
    // Prefer real passers-by at their actual coordinates. Copy only the fields
    // read by the batch. It writes distance2 even for off-screen walkers.
    for(let i=0;i<count;i++){
      const n=walkers[i]
      if(!ordinary(n))continue
      const d=distance(n,view)
      if(d>range){
        sources.push(n.style)
        continue
      }
      let j=shown.length
      if(j===limit&&shown[j-1].range<=d)continue
      if(!paths[n.sw]||!clearOfPeople(n,view,px,pz)||!safety.candidate(n.x,n.z))continue
      if(j===limit)j--
      const w=shown[j]??(local[j]??={placed:true})
      while(j>0&&shown[j-1].range>d){
        shown[j]=shown[j-1]
        j--
      }
      w.range=d
      w.x=n.x;w.y=n.y;w.z=n.z;w.yaw=n.yaw
      w.speed=n.speed;w.style=n.style;w.paused=n.paused
      shown[j]=w
    }
    const nearby=shown.length
    for(let i=0;i<slots.length;i++){
      const w=slots[i]
      if(!w.placed)continue
      if(i>=limit||shown.length>=limit||distance(w,view)>range||!sources.includes(w.style)){
        w.placed=false
        continue
      }
      if(dt)safety.advance(w,paths[w.sw],dt)
      if(w.placed&&clearOfPeople(w,view,px,pz))shown.push(w)
      else w.placed=false
    }
    if(shown.length<limit&&shown.length-nearby<sources.length&&time>=next){
      next=time+(view.speed>12 ? .25 : .5)
      fill(view,px,pz,radius,limit)
    }
    return shown
  }
}
