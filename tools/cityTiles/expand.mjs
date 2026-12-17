// node tools/cityTiles/expand.mjs [--osm=overpass.json] [--columns=144]
// Rebuild from the checked ODbL pack by default. --osm replaces the entire
// eastern strip from a new complete query, never appends the same strip twice.
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises'
import {gzipSync,gunzipSync} from 'node:zlib'
import {baseCity,extractEast,appendEast,bakeEastTerrain} from './expansion.mjs'
import osm from '../../src/sz/futian-osm.json' with {type:'json'}
import grid from '../../src/maps/streetGrid.json' with {type:'json'}
import poi from '../../src/sz/futian-poi.json' with {type:'json'}

const args=process.argv.slice(2)
const option=name=>args.find(s=>s.startsWith('--'+name+'='))?.slice(name.length+3)
if(args.some(arg=>!/^--(osm|columns)=.+/.test(arg))) throw Error('Unknown option')
const input=option('osm'),columns=Number(option('columns')??144)
if(!input&&option('columns')) throw Error('Specify --osm for a new extent')
const file=new URL('../../public/chunks/osm/futian-east.json.gz',import.meta.url)
const base=baseCity(osm)
const pack=input?extractEast(JSON.parse(await readFile(input,'utf8')),base,grid,columns):
  JSON.parse(gunzipSync(await readFile(file)))
const {meta,data}=pack
if(meta.id!=='futian-east'||meta.license!=='https://opendatacommons.org/licenses/odbl/1-0/'||
   !meta.attribution.includes('OpenStreetMap')||JSON.stringify(meta.origin)!==JSON.stringify(poi.origin)||
   !Number.isSafeInteger(meta.columns)||meta.columns<=0||
   meta.xmax!==grid.XMAX+meta.columns*((grid.XMAX-grid.XMIN)/grid.N))
  throw Error('Unexpected provenance, projection or extent')
// Reject incomplete excerpts that cannot cover the expected eastbound route.
for(const name of ['深南大道','深南中路','华强北路']) {
  if(!data.roads.some(r=>r.n===name)) throw Error('Missing road '+name)
}
for(let x=grid.XMAX*5;x<meta.xmax*5;x+=500) {
  const reaches=p=>p.some(([u])=>u>=x&&u<=x+500)
  for(const k of ['buildings','roads']) if(!data[k].some(row=>reaches(row.p))) throw Error('No '+k+' at '+x)
}
const merged=appendEast(base,pack)
const terrain=bakeEastTerrain(grid,merged)
async function save(url,bytes) {
  const target=new URL(url,import.meta.url)
  const temp=new URL(target.href+'.tmp')
  await mkdir(new URL('./',target),{recursive:true})
  await writeFile(temp,bytes)
  await rename(temp,target)
}
if(input) await save(file,gzipSync(JSON.stringify(pack)+'\n',{level:9}))
await save('../../src/sz/futian-osm.json',JSON.stringify(merged))
await save('../../src/maps/streetGrid.json',JSON.stringify(terrain)+'\n')
console.log(meta.attribution,meta.timestamp,meta.counts,'east boundary',meta.xmax)
