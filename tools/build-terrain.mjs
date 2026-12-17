// Keep both original masks at full precision. NPCs and the player's continuous
// collision system intentionally use different rules around buildings.
import {writeFile} from 'node:fs/promises'
import {bakeEastTerrain} from './cityTiles/expansion.mjs'
import osm from '../src/sz/futian-osm.json' with {type:'json'}
import {N,CX0,CZ0,HX,HZ,XMIN,ZMIN,XMAX,ZMAX,RIVERS,BRIDGE_LIST,walkable,streetTerrain} from './cityTiles/terrain.js'
const masks=Buffer.alloc(Math.ceil(N*N/4))
for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const x=XMIN+(i+.5)*(XMAX-XMIN)/N,z=ZMIN+(j+.5)*(ZMAX-ZMIN)/N,k=j*N+i
  masks[k>>2]|=(Number(walkable(x,z))|Number(streetTerrain(x,z))<<1)<<((k&3)*2)
}
const grid={N,CX0,CZ0,HX,HZ,XMIN,ZMIN,XMAX,ZMAX,RIVERS,BRIDGE_LIST,masks:masks.toString('base64')}
await writeFile('src/maps/streetGrid.json',JSON.stringify(bakeEastTerrain(grid,osm))+'\n')
console.log(N*N+' independent pedestrian / street flags → '+masks.length+' bytes')
