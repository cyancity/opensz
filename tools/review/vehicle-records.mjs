import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import sports from '../../src/cars/models/gpt.js'
import bikes from '../../src/cars/models/moto.js'

const ids=[...sports,...bikes].map(m=>m.id).sort()
const layers=['','.lod1','.lod2']
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

// The inventory tracks the exact compressed objects a map or workshop
// client downloads. Editing any LOD must be reviewed alongside its sources.
export function inventory(read){
  const table=[]
  for(const id of ids){
    assert.match(id,/^[a-z0-9-]+$/)
    const files=layers.map(level=>read('cars/glb/'+id+level+'.glb.gz'))
    const raw=gunzipSync(files[0],{maxOutputLength:32*1024*1024})
    const g=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)))
    const names=new Map()
    const add=(map,name)=>{
      if(!map)return
      const ix=g.textures[map.index].extensions.KHR_texture_basisu.source
      const image=g.images[ix]
      assert.equal(image.mimeType,'image/ktx2')
      assert(!image.uri&&Number.isSafeInteger(image.bufferView))
      assert(!/[|<>\r\n]/.test(name))
      names.set(ix,name)
    }
    for(const mat of g.materials){
      add(mat.pbrMetallicRoughness?.baseColorTexture,mat.name)
      add(mat.normalTexture,'胎纹法线')
    }
    assert.equal(names.size,g.images.length,id+' contains unlisted textures')
    const labels=g.images.map(({name},i)=>{
      assert.match(name,/^(?:normal|decal[0-9]+)$/)
      return name+' → '+names.get(i)
    })
    table.push('### '+id,'',labels.join(' · '),'','| 层级 | SHA-256 |','| --- | --- |')
    files.forEach((file,i)=>table.push('| LOD '+i+' | `'+hash(file)+'` |'))
    table.push('')
  }
  return table.join('\n')
}

if(import.meta.main)console.log(inventory(key=>readFileSync('public/'+key)))
