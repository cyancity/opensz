import {TRANSIT} from '../../../sz3/life/contracts.js'
import {spots} from '../../../sz3/postcard/places.js'

// Static game landmarks only. A snapshot never records the player's
// coordinates, a real-world location, phone contents or a user-named pin.
const marks=[
  ...spots.map(s=>({id:'view-'+s.id,label:s.place,pos:s.zone.slice(0,2)})),
  ...TRANSIT.map(s=>({id:'stop-'+s.id,label:s.label,pos:[...s.pos]})),
].map(p=>Object.freeze({...p,pos:Object.freeze(p.pos)}))
const district=Object.freeze({id:'futian',label:'福田街头',pos:null})
const lookup=new Map([...marks,district].map(p=>[p.id,p]))
export const placeFor=id=>lookup.get(id)
export function nearLandmark(x,z){
  let best=district,limit=45**2
  for(const p of marks){
    const d=(p.pos[0]-x)**2+(p.pos[1]-z)**2
    if(d<limit){best=p;limit=d}
  }
  return best
}
export const where=place=>place.pos?place.label+'附近':place.label
export const greeting=place=>'上回在'+where(place)+'拍的那张，还记得吗？今天也一起拍吧。'
