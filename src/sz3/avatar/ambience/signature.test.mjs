import test from 'node:test'
import assert from 'node:assert/strict'
import {residents} from '../../life/residents.js'
import {arrivalStyle} from '../arrivalScene.js'
import {residentStyle} from '../crowdMotion.js'
import {walkerStyle} from '../crowd.js'
import {walkerGeometry} from '../walker.js'
import {activity} from './gesture.js'

function seeded({id,look}){
  let seed=Number(id)
  return walkerStyle(Number(id),()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296,look)
}

// Conservative recognition check. Ignore all colours, height, carried items
// (hidden when talking), and the dark shoes that survive loss of the bib.
function signature(s,slots){
  const cut=s.cut===4&&!slots.has(12)?0:s.cut
  const head=s.head===2&&!slots.has(11)?0:s.head
  const frame=slots.has(9)?s.extra&1:0
  const hat=slots.has(10)?s.extra&2:0
  return [+s.female,cut,s.bottom,head,frame,hat,slots.has(7)?s.bag:0].join('-')
}

test('20 位街坊中近景各自有可见穿着组合，旧档返场保留原染色、体态与步频',()=>{
  for(const lod of [1,2]){
    const slots=[false,true].map(female=>{
      const geo=walkerGeometry(lod,female)
      const result=new Set(geo.attributes.aSlot.array)
      geo.dispose()
      return result
    })
    const previous=new Set(),seen=new Map()
    for(const person of residents){
      const {id,look}=person
      const before=seeded(person)
      const local=residentStyle({}, {assign:()=>person})
      const assigned=arrivalStyle({id,look})
      assert.deepEqual(assigned,local)
      for(const key of ['female','height','scale','width','look','shirt','pants','hair','skin','phase']){
        assert.deepEqual(assigned[key],before[key],person.name+'/'+key)
      }
      const mesh=slots[+local.female]
      previous.add(signature(before,mesh))
      const key=signature(local,mesh)
      assert.ok(!seen.has(key),person.name+' / '+seen.get(key))
      seen.set(key,person.name)
    }
    assert.equal(seen.size,20)
    assert.equal(previous.size,lod===2?17:16)
  }
})

test('同套装普通人、同编号旧名片、无 look 的兼容回退，都不套用常驻装饰',()=>{
  for(let i=0;i<residents.length;i++){
    const {id,look}=residents[i]
    for(const other of [{id:'1098476',look},{id,look:residents[(i+1)%residents.length].look}])
      assert.deepEqual(arrivalStyle(other),seeded(other))
  }
  assert.deepEqual(arrivalStyle({id:'8573000',role:'摄影师'}),seeded({id:'8573000',look:'pier'}))
})

test('早餐、花店、咖啡店的随身物跟随本人和返场，回礼交谈与摔倒优先',()=>{
  const items={rain:2,vinyl:2,gallery:3}
  for(const p of residents){
    for(const key of ['residentId','friendId']){
      const n={[key]:p.id,style:arrivalStyle(p)}
      assert.equal(activity(n),items[p.look]||0)
      for(const busy of ['chat','answer','down','away'])assert.equal(activity({...n,[busy]:1}),0)
      assert.equal(activity(n),items[p.look]||0)
    }
  }
})
