// © OpenStreetMap contributors, ODbL. See docs/look/wongtee/README.md.
import osm from '../../sz/futian-osm.json' with {type:'json'}
import { courts, stoneBeds, forecourtPalms, forecourtLamps } from './wongteeSurvey.js'

export const plaza=osm.buildings.find(b=>b.n==='皇庭广场')
export const mallPath=plaza.p.slice(0,-1)
export const mallGround=.348
export const stoneBedHeight=.725 // 米，相对前庭铺装
export const mallDoor=[-6,-248.6]
export const plazaGates=[[-5.7,-229.7],[-118.9,-334.5],[99,-360.1]]
export const hotelTower=osm.buildings.find(b=>b.n==='深圳四季酒店')
export const hotelBase=osm.buildings.find(b=>b.n==='中信证券大厦')
// Portico wraps the southwest corner. The low stone monument faces Fuhua 3rd Rd.
export const hotelMonument={x:-186.7,z:-233.36,w:11.56,d:1.15}
export const hotelCanopy={x:-205.35,z:-240.44,w:13.7,d:12.6}
export const hotelTrees=[[-196.45,-234.02],[-212.81,-248.91],[-212,-259],[-212.4,-273],[-212.8,-289],[-170,-233.8],
  [-154,-254],[-154.3,-272],[-154.6,-290],[-154.9,-308],[-155.35,-344],[-155.65,-359]]
export const hotelColumns=[[-210.85,-235.35],[-199.85,-235.35],[-210.85,-245.53]]
// The collision controller also handles impacts and jumping off planter
// rims. Neither can be allowed to land on the void at street height.
const fallGuard=.50 // u, above the 1.62² / (2 × 2.72) knockback apex.

export function addWongtee(grid){
  const poly=(ring,h)=>grid.polygon(ring.map(([x,z])=>[x/5,z/5]),h/5)
  for(const {halves,axis,guards,pots,facade} of courts){
    // Until the terrain controller supports negative floors, the guard rails
    // and floors below them are a single closed volume, except on the two bridges.
    for(const {poly:ring} of halves)poly(ring,fallGuard*5)
    for(const rail of guards){
      const [x,,z]=rail.at(rail.length/2,0,0)
      grid.box(x/5,z/5,rail.length/5,.032,fallGuard,rail.yaw)
    }
    for(const [u,d] of pots){
      const [x,,z]=axis.at(u,0,d)
      grid.box(x/5,z/5,.174,.094,.149,axis.yaw)
    }
    grid.box(axis.b[0]/5,axis.b[1]/5,1.84,.158,.948,facade.yaw)
  }
  for(const p of stoneBeds)poly(p,stoneBedHeight)
  for(const [x,z,h] of forecourtPalms){
    grid.pole(x/5,z/5,.061,h/5)
    if(z> -231)grid.box(x/5,z/5,.382,.372,.056)
  }
  for(const [x,z] of forecourtLamps)grid.pole(x/5,z/5,.029,1.14)
  for(const [x,z] of hotelTrees)grid.pole(x/5,z/5,.058,1.62)
  for(const [x,z] of hotelColumns)grid.pole(x/5,z/5,.067,1.16)
  grid.pole(-204.04/5,-237.94/5,1.46/5,3.85/5)
  const m=hotelMonument,c=hotelCanopy
  grid.box(m.x/5,m.z/5,(m.w+.28)/5,(m.d+.28)/5,.632,.014)
  grid.box(c.x/5,c.z/5,c.w/5,c.d/5,1.24,0,1.11)
}
