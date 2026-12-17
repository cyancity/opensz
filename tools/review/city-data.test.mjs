import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decode} from '@msgpack/msgpack'
import cityData from '../city-data.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const path=id=>resolve(root,id)
for(const key of ['futian-osm','futian-poi']){
  test(key+' references via siblings and nested paths share the exact same binary module',()=>{
    const plugin=cityData()
    plugin.configResolved({root})
    const file=key+'.json'
    const source=path('src/sz/'+file)
    const virtual=plugin.resolveId('./'+file,path('src/sz/FutianDistrict.jsx'))
    assert.equal(virtual,'\0city-metadata:'+key+'.js')
    for (const [request,from] of [
      ['../sz/'+file,path('src/sz3/MapRender.js')],
      ['../../sz/'+file,path('src/sz3/collision/roadSigns.js')+'?t=1'],
      ['.\\'+file,path('src/sz/FutianLandscape.jsx').replaceAll('/','\\')],
      ['/src/sz/'+file], [source],
    ]) assert.equal(plugin.resolveId(request,from),virtual)
    assert.equal(plugin.resolveId('./'+file,path('src/other/sz/example.js')),undefined)
    assert.equal(plugin.resolveId('../sz/'+file,path('node_modules/p/game/tool.js')),undefined)
    assert.equal(plugin.resolveId('./'+file+'?raw',path('src/sz/example.js')),undefined)
    assert.equal(plugin.resolveId(file),undefined)
    const assets=[], watched=[]
    const js=plugin.load.call({addWatchFile:p=>watched.push(p),emitFile:e=>assets.push(e)},virtual)
    assert.deepEqual(watched,[source])
    assert.equal(assets.length,1)
    assert.ok(js.includes(assets[0].fileName))
    assert.ok(js.length<850)
    assert.deepEqual(decode(gunzipSync(assets[0].source)),JSON.parse(readFileSync(source,'utf8')))
    const hints=plugin.transformIndexHtml.handler
    const bundle={geo:assets[0],js:{...assets[0],type:'chunk'},wrong:{...assets[0],fileName:'map.gz'}}
    assert.deepEqual(hints('',{path:'/about',bundle}),[])
    assert.deepEqual(hints('',{path:'/index.html',bundle}),[{
      tag:'link',injectTo:'head',
      attrs:{rel:'preload',as:'fetch',crossorigin:'anonymous',href:'./'+assets[0].fileName}
    }])
    plugin.configResolved({root,base:'/opensz/'})
    assert.equal(hints('',{path:'/',bundle})[0].attrs.href,'/opensz/'+assets[0].fileName)
    const inspect=id=>plugin.generateBundle.call({error:m=>{throw Error(m)}},{},{out:{type:'chunk',modules:{[id]:{}}}})
    assert.throws(()=>inspect(source),/Map JSON bundled/)
    assert.throws(()=>inspect(source+'?raw'),/Map JSON bundled/)
    inspect(virtual)
    inspect(path('node_modules/test/sz/'+file))
  })
}
