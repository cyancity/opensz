import test from 'node:test'
import assert from 'node:assert/strict'
import {artBoundary} from '../../tools/art-boundary.mjs'
import {set,getState} from './artStore.js'
import {set as advance} from '../sz3/store.js'

test('the art import boundary leaves gameplay and other packages untouched',()=>{
  const {resolveId}=artBoundary()
  const entry='../sz3/store.js'
  const expected=/src\/perf\/artStore\.js$/
  assert.match(resolveId(entry,'/game/src/art/ArtDirector.jsx?t=4'),expected)
  assert.match(resolveId(entry,'path\\src\\art\\ArtSwitch.jsx'),expected)
  assert.equal(resolveId(entry,'/game/src/cars/Showroom.jsx'),undefined)
  assert.equal(resolveId('./preset.js','/game/src/art/ArtDirector.jsx'),undefined)
  assert.equal(resolveId(entry),undefined)
})

test('visual time follows the save during play, including across demo clock ticks',()=>{
  const {minute,day}=getState()
  try{
    advance({minute:600,day:6})
    for(const value of [1040,1042,1057,1096,0,1439.9]){
      set({minute:value})
      assert.equal(getState().minute,600)
      assert.equal(getState().day,6)
    }
    advance({minute:601,day:6})
    assert.equal(getState().minute,601)
  }finally{advance({minute,day})}
})
