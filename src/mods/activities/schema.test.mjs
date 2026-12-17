import test from 'node:test'
import assert from 'node:assert/strict'
import {gestureList} from '../../sz3/avatar/gestures.js'
import {validateMod} from '../modSchema.js'
import {ACTIVITY_LIMIT, normalizeActivity, parseActivity, upgradeActivitySave} from './schema.js'
import work from './futian.json' with {type:'json'}

const copy = () => structuredClone(work)
const reject = input => assert.throws(() => normalizeActivity(input), TypeError)
const bind = row => ({...work,activities:[{mission:0,step:0,...row}]})

test('API 2 canonical order, detached deep immutable data and closed API 1', () => {
  const raw = copy()
  raw.permissions.reverse()
  raw.activities.reverse()
  const out = normalizeActivity(raw)
  raw.missions[0].steps[0].x = -500
  raw.activities[0].template = 'unknown'
  assert.deepEqual(out,work)
  assert.deepEqual(normalizeActivity(out),out)
  for (const obj of [out,out.permissions,out.missions,out.missions[0],out.missions[0].steps,
    out.missions[0].steps[0],out.activities,...out.activities]) assert.ok(Object.isFrozen(obj))
  assert.throws(() => validateMod(out), TypeError)
})

test('bounded parser including UTF-8 bytes, BOM, syntax and fixed error messages', () => {
  const json = JSON.stringify(work)
  assert.deepEqual(parseActivity('\uFEFF'+json),work)
  assert.deepEqual(parseActivity(json.padEnd(json.length+ACTIVITY_LIMIT-Buffer.byteLength(json))),work)
  assert.throws(() => parseActivity(json.padEnd(ACTIVITY_LIMIT)), /activity.size/)
  for (const bad of [null, work, 'not json','{}','null','[]']) {
    assert.throws(() => parseActivity(bad), TypeError)
  }
  assert.throws(() => parseActivity(json.replace('"api"', '"__proto__":{}, "api"')), /^TypeError: activity.fields$/)
})

test('only route and activity grants together, no side effects or untrusted hints at any level', () => {
  for (const api of [undefined,'2',1,3,null]) reject({...work,api})
  for (const permissions of [[],['missions'],['activities'],['activities','activities'],
    ['activities','missions','scene'],['vehicles','missions'],null]) reject({...work,permissions})
  for (const field of ['rewards','reward','money','permissionsExtra','url','script','event','effects',
    'callback','private','friendId','radius','position','vehicles','objects','target','save','constructor']) {
    for (const find of [w=>w,w=>w.missions[0],w=>w.missions[0].steps[0],w=>w.activities[1]]) {
      const w = copy()
      find(w)[field] = 1
      reject(w)
    }
  }
  for (const text of ['https://example.invalid','www','domain.invalid','域名。测试','<img>','eval(1)',
    'javascript','a l e r t','onload','file:///a','微信','1234567','A\nB','\u202e','x'.repeat(121)]) {
    const w = copy()
    w.missions[0].steps[0].text = text
    reject(w)
    reject({...work,title:text})
  }
})

test('no getters, holes, hidden/symbol keys, custom prototypes or coercion', () => {
  const getter = {get(){assert.fail('getter executed')},enumerable:true}
  for (const edit of [
    w => Object.defineProperty(w,'api',getter),
    w => Object.defineProperty(w.permissions,0,getter),
    w => Object.defineProperty(w.activities,1,getter),
    w => Object.defineProperty(w.activities[1],'gesture',getter),
    w => Object.defineProperty(w.missions[0].steps[0],'x',getter),
    w => Object.defineProperty(w.activities[1],'extra',{value:1}),
    w => {w.activities[Symbol()] = 0},
    w => {delete w.activities[1]},
    w => Object.setPrototypeOf(w.activities,null),
    w => Object.setPrototypeOf(w.activities[0],{}),
    w => {w.activities[0].step = {valueOf(){assert.fail('coerced')}}},
  ]) {
    const w = copy()
    edit(w)
    reject(w)
  }
})

test('real wheel actions, exact parameter sets and safe solo alternatives', () => {
  for (const {id} of gestureList) {
    normalizeActivity(bind({template:'gesture',gesture:id}))
    normalizeActivity(bind({template:'companion',solo:id}))
  }
  normalizeActivity(bind({template:'wavePair'}))
  normalizeActivity(bind({template:'wavePair',solo:'heart'}))
  for (const row of [{},{template:'photo',solo:'wave'},{template:'gesture'},{template:'gesture',gesture:'browse'},
    {template:'companion'},{template:'companion',solo:true},{template:'checkIn',gesture:'sit'},
    {template:'wavePair',solo:'custom'},{template:'sz-gesture'},{template:'constructor'}]) reject(bind(row))
})

test('bounded missions, coordinates, references and unique bindings', () => {
  const full = copy()
  full.missions = Array.from({length:8}, () => ({title:'走走', steps:
    Array.from({length:16}, () => ({x:-500,z:500,text:'到站'}))}))
  full.activities = Array.from({length:16},(_,step)=>({mission:7,step,template:'checkIn'}))
  normalizeActivity(full)
  reject({...full,activities:[...full.activities,{mission:0,step:1,template:'photo'}]})
  reject({...full,missions:[...full.missions,full.missions[0]]})
  full.missions[0].steps.push(full.missions[0].steps[0])
  reject(full)
  for (const activities of [[], null, [work.activities[1],work.activities[1]]]) reject({...work,activities})
  for (const n of [-1,4,0.1,'0',NaN,Infinity,null]) {
    reject(bind({template:'photo',step:n}))
    reject(bind({template:'photo',mission:n}))
  }
  for (const n of [-501,500.01,'1',NaN,Infinity,null]) {
    const w = copy()
    w.missions[0].steps[0].x = n
    reject(w)
  }
})

test('upgrade contiguous flags only, reject stale, foreign or forged fields, idempotent v2', () => {
  const legacy = {version:1, work, mission:0, steps:[true,true,false,false]}
  const out = upgradeActivitySave(legacy,work)
  assert.deepEqual(out,{version:2,work,mission:0,completed:[0,1]})
  assert.deepEqual(upgradeActivitySave(out,work),out)
  const changed = copy()
  changed.activities[1].gesture = 'heart'
  const bad = input => assert.throws(()=>upgradeActivitySave(input,work),TypeError)
  for (const steps of [[true,false,true,false],[true],[],[1,1,0,0],null]) bad({...legacy,steps})
  for (const completed of [[1],[0,0],[0,2],[0,1,2,3,4],['0'],[0,,2],null]) bad({...out,completed})
  for (const delta of [{work:changed},{version:3},{mission:1},{consent:true},{cursor:4},{steps:[]},
    {epoch:0},{private:1},{done:true}]) bad({...out,...delta})
  bad({...legacy,completed:[]})
  bad({...out,get completed(){assert.fail('save getter')}})
})
