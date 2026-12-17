// Offline only. Input is one OSM Overpass 'out geom' snapshot. No server
// requests are made here or by the game. See README.md for the actual query.
import poi from '../../src/sz/futian-poi.json' with {type:'json'}
import { PART_FOOTPRINTS } from '../../src/sz3/geo/landmarkParts.js'
const parts=new Set(PART_FOOTPRINTS.map(item=>item[1]))
const {lon,lat,mx,mz}=poi.origin
const round=x=>Math.round(x*10)/10
const point=q=>[round((q.lon-lon)*mx),round((lat-q.lat)*mz)]
const cityKeys=['buildings','roads','parks','water']
const close=(a,b,d=.01)=>Math.abs(a[0]-b[0])<d&&Math.abs(a[1]-b[1])<d
const mid=(p,i)=>p.reduce((s,q)=>s+q[i],0)/p.length
const positive=n=>Number.isFinite(n)&&n>0
const byId=(a,b)=>a.id-b.id
const widthByType={
  motorway:16,trunk:16,primary:14,secondary:10,tertiary:8,unclassified:7,
  residential:6,service:5,footway:3,cycleway:3,pedestrian:8,living_street:6,
}

// de-duplicate touching data by matching vertices, not by dropping distinct
// carriageways, kiosks or row houses with similar centroids.
function sameGeometry(old) {
  const index=new Map()
  const key=(x,z)=>Math.floor(x)+'/'+Math.floor(z)
  function add(p) {
    for(const [x,z] of [p[0],p.at(-1)]) {
      const k=key(x,z)
      if(!index.has(k)) index.set(k,[])
      index.get(k).push(p)
    }
  }
  for(const item of old) add(item.p)
  return p=>{
    const [x,z]=p[0]
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
      for(const q of index.get(key(x+i,z+j))||[]) {
        if(q.length!==p.length) continue
        if(q.every((a,k)=>close(a,p[k],.31))||q.every((a,k)=>close(a,p.at(-k-1),.31))) return true
      }
    }
    add(p)
    return false
  }
}
function inside(x,z,ring) {
  let hit=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>z)!==(d>z) && x<a+(c-a)*(z-b)/(d-b)) hit=!hit
  }
  return hit
}

// Northern edge of the mapped Shenzhen River. This same edge constrains
// imported features and the playable area. Do not infer a road to the south.
export function bankAt(x,ring) {
  let z=Infinity
  for(let i=1;i<ring.length;i++) {
    const [a,b]=ring[i-1],[c,d]=ring[i]
    if((a<=x)!==(c<=x)) z=Math.min(z,b+(d-b)*(x-a)/(c-a))
  }
  return z
}
function clean(points) {
  return points.filter((p,i)=>!i||!close(p,points[i-1]))
}
function cross(a,b,axis,value) {
  const k=(value-a[axis])/(b[axis]-a[axis])
  return a.map((v,i)=>i===axis?value:round(v+(b[i]-v)*k))
}
function cropRing(p,limits) {
  let q=p
  for(const [axis,sign,value] of limits) {
    const out=[]
    let prev=q.at(-1)
    for(const v of q) {
      const a=sign*(prev[axis]-value)>=0,b=sign*(v[axis]-value)>=0
      if(a!==b) out.push(cross(prev,v,axis,value))
      if(b) out.push(v)
      prev=v
    }
    q=out
  }
  if(q.length&&!close(q[0],q.at(-1))) q.push(q[0])
  return clean(q)
}
function cropLine(p,limits,allowed) {
  const result=[]
  let line=[]
  for(let i=1;i<p.length;i++) {
    let a=p[i-1],b=p[i],valid=true
    for(const [axis,sign,value] of limits) {
      const first=sign*(a[axis]-value)>=0,last=sign*(b[axis]-value)>=0
      if(!first&&!last) {valid=false;break}
      if(first!==last) {
        const q=cross(a,b,axis,value)
        if(first) b=q
        else a=q
      }
    }
    if(!valid||close(a,b)||!allowed(a)||!allowed(b)) continue
    if(!line.length||!close(line.at(-1),a)) {line=[a];result.push(line)}
    line.push(b)
  }
  return result
}

function roadInfo(tags) {
  const link=tags.highway.endsWith('_link')
  const type=tags.highway.replace(/_link$/,'')
  if(!Object.hasOwn(widthByType,type)) return null
  const lanes=Number(tags.lanes)
  const tagged=Number(tags.width)
  // Widths are estimated per mapped carriageway only. A four-lane way is
  // not both directions combined. Keep existing Shennan geometry to x=985 m.
  const width=positive(tagged)&&tagged<=48?tagged:
    positive(lanes)&&lanes<=8?round(lanes*3.5):
    link?6:widthByType[type]
  const t=type==='footway'||type==='cycleway'?'pedestrian':link?'tertiary':type
  return {t,w:width,...(tags.oneway==='yes'?{oneway:true}:{}),
    ...(Number.isSafeInteger(lanes)&&lanes>0&&lanes<=8?{lanes}:{})}
}

export function baseCity(osm) {
  const result={note:osm.note}
  for(const kind of cityKeys) result[kind]=osm[kind].slice(0,osm.expansion?.baseCounts[kind])
  return result
}

// The new columns retain the original cell pitch. Existing bit-packed cells
// never change when the eastern edge moves.
export function extractEast(source,base,grid,columns=144) {
  if(source?.version!==.6||source.remark||!source.osm3s?.copyright?.includes('ODbL')||
    !source.osm3s.timestamp_osm_base||!Array.isArray(source.elements))
    throw Error('Expected a complete ODbL Overpass JSON snapshot with geometry')
  if(!Number.isSafeInteger(columns)||columns<1) throw Error('Invalid east column count')
  const cell=(grid.XMAX-grid.XMIN)/grid.N
  const xmax=grid.XMAX+columns*cell
  const edge=xmax*5,west=984.5,zmin=grid.ZMIN*5,zmax=grid.ZMAX*5
  const limits=[[0,1,west],[0,-1,edge+60],[1,1,zmin-60],[1,-1,zmax+60]]
  const river=source.elements.find(r=>r.type==='relation'&&r.id===9791660)
  const ring=river?.members.find(m=>m.ref===704228887&&m.role==='outer')?.geometry?.map(point)
  if(!ring?.length||!close(ring[0],ring.at(-1))) throw Error('Missing complete Shenzhen River bank')
  const allowed=([x,z])=>z<=bankAt(x,ring)
  const data={buildings:[],roads:[],parks:[],water:[]}
  const duplicate=Object.fromEntries(cityKeys.map(k=>[k,sameGeometry(k==='roads'?
    base.roads.filter(r=>r.n!=='深南大道'||r.t!=='primary'||r.w!==28):base[k])]))
  const rows=source.elements.filter(e=>e.type==='way').sort(byId)
  // Current geometry format handles closed simple rings. Preserve each
  // separate outer (notably Shenzhen Central Park). Never join disconnected
  // parts or fill courtyards in multipolygons with unsupported inner rings.
  for(const e of source.elements.filter(e=>e.type==='relation').sort(byId)) {
    if(e===river || e.members.some(m=>m.role==='inner')) continue
    for(const m of e.members) if(m.type==='way'&&m.role==='outer'&&m.geometry)
      rows.push({id:m.ref,geometry:m.geometry,tags:e.tags,relation:e.id})
  }
  for(const e of rows) {
    const t=e.tags||{}
    if(!e.geometry?.length||e.geometry.some(q=>!Number.isFinite(q?.lon)||!Number.isFinite(q?.lat))) continue
    if(t.location==='underground'||t.indoor==='yes'||t.tunnel||Number(t.layer)<0) continue
    const p=clean(e.geometry.map(point))
    if(p.length<2) continue
    const name=t['name:zh']||t.name
    const meta={oid:e.id,...(e.relation?{rel:e.relation}:{}),...(name?{n:name}:{})}
    if(t.highway) {
      const info=roadInfo(t)
      if(!info||t.area==='yes'||['private','no'].includes(t.access)) continue
      if((t.bridge||Number(t.layer)>0)&&info.t==='pedestrian') continue
      if(duplicate.roads(p)) continue
      for(const line of cropLine(p,limits,allowed)) {
        data.roads.push({p:line,...info,...meta,...(t.bridge?{bridge:true}:{})})
      }
      continue
    }
    if(p.length<4 || !close(p[0],p.at(-1))) continue
    const x=mid(p,0),z=mid(p,1)
    if(x<west||x>edge||z<zmin||z>zmax||!allowed([x,z])) continue
    if(t.building&&t.building!=='no') {
      if(parts.has(e.id) || ['construction','roof','train_station'].includes(t.building) || Number(t.layer)>0 ||
        Number(t.min_height)>0 || Number(t['building:min_level'])>0 || duplicate.buildings(p)) continue
      const height=Number(t.height?.replace(/\s*m$/i,''))
      const floors=Number(t['building:levels'])
      const tagged=positive(height)&&height<650
      const levels=positive(floors)&&floors<150
      data.buildings.push({p,...meta,h:tagged?height:levels?round(floors*3.3):null,
        ...(!tagged&&levels?{levels:floors}:{})})
    } else if(t.natural==='water'||t.landuse==='reservoir') {
      if(!duplicate.water(p)) data.water.push({p,...meta})
    } else if(['park','garden','playground'].includes(t.leisure)||
      ['grass','village_green','recreation_ground'].includes(t.landuse)) {
      if(!duplicate.parks(p)) data.parks.push({p,...meta})
    }
  }
  const bank=cropRing(ring,limits)
  if(bank.length<4) throw Error('Shenzhen River missing at eastern edge')
  data.water.push({p:bank,oid:704228887,rel:river.id})
  const counts=Object.fromEntries(cityKeys.map(k=>[k,data[k].length]))
  const meta={id:'futian-east',columns,xmax,origin:poi.origin,
    timestamp:source.osm3s.timestamp_osm_base,attribution:'© OpenStreetMap contributors',
    copyright:'https://www.openstreetmap.org/copyright',license:'https://opendatacommons.org/licenses/odbl/1-0/',
    source:'https://overpass-api.de/api/interpreter',counts}
  return {meta,data}
}

export function appendEast(base,pack) {
  const baseCounts={}
  const osm={note:base.note}
  for(const k of cityKeys) {
    baseCounts[k]=base[k].length
    if(pack.data[k].length!==pack.meta.counts[k]) throw Error('Incomplete '+k)
    osm[k]=base[k].concat(pack.data[k])
  }
  osm.expansion={baseCounts,...pack.meta}
  return osm
}

function applyRing(columns,grid,p,visit) {
  const dx=(grid.XMAX-grid.XMIN)*5/grid.N,dz=(grid.ZMAX-grid.ZMIN)*5/grid.N
  const x0=grid.XMAX*5,z0=grid.ZMIN*5
  const xs=p.map(a=>a[0]),zs=p.map(a=>a[1])
  const left=Math.max(0,Math.floor((Math.min(...xs)-x0)/dx))
  const right=Math.min(columns-1,Math.floor((Math.max(...xs)-x0)/dx))
  const top=Math.max(0,Math.floor((Math.min(...zs)-z0)/dz))
  const bottom=Math.min(grid.N-1,Math.floor((Math.max(...zs)-z0)/dz))
  for(let i=left;i<=right;i++) for(let j=top;j<=bottom;j++) {
    if(inside(x0+(i+.5)*dx,z0+(j+.5)*dz,p)) visit(j*columns+i)
  }
}

export function bakeEastTerrain(grid,osm) {
  if(!osm.expansion) return grid
  const {columns,xmax,baseCounts}=osm.expansion
  const flags=new Uint8Array(columns*grid.N).fill(3)
  const water=osm.water.slice(baseCounts.water)
  const bank=water.find(r=>r.rel===9791660).p
  for(const r of water) applyRing(columns,grid,r.p,i=>{flags[i]=0})
  const dx=(grid.XMAX-grid.XMIN)*5/grid.N,dz=(grid.ZMAX-grid.ZMIN)*5/grid.N
  const x0=grid.XMAX*5,z0=grid.ZMIN*5
  // Existing collision handles building walls continuously. Restore tagged
  // bridge crossings over water, then apply the impassable river boundary.
  for(const road of osm.roads.slice(baseCounts.roads)) {
    if(!road.bridge) continue
    for(let i=1;i<road.p.length;i++) {
      const a=road.p[i-1],b=road.p[i]
      const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(dz*.45))
      for(let j=0;j<=steps;j++) {
        const u=Math.floor((a[0]+(b[0]-a[0])*j/steps-x0)/dx)
        const v=Math.floor((a[1]+(b[1]-a[1])*j/steps-z0)/dz)
        if(u>=0&&v>=0&&u<columns&&v<grid.N) flags[v*columns+u]=3
      }
    }
  }
  for(let i=0;i<columns;i++) {
    const z=bankAt(x0+(i+.5)*dx,bank)
    for(let j=0;j<grid.N;j++) if(z0+(j+.5)*dz>=z) flags[j*columns+i]=0
  }
  for(const b of osm.buildings.slice(baseCounts.buildings)) applyRing(columns,grid,b.p,i=>{flags[i]&=2})
  const masks=Buffer.alloc(Math.ceil(flags.length/4))
  for(let k=0;k<flags.length;k++) masks[k>>2]|=flags[k]<<((k&3)*2)
  return {...grid,east:{columns,xmax,masks:masks.toString('base64')}}
}
