import {test} from 'node:test'
import assert from 'node:assert/strict'
import {artQuery} from './streetArt.js'

test('street uses BC by default, preserves opt-out, demo selector and unrelated links',()=>{
  const preset=q=>new URL(artQuery('https://example.org/city/?'+q+'#walk'))
  for(const q of ['','art=','map=sz&art=c','art=real','perf=1'])assert.equal(preset(q).searchParams.get('art'),'bc')
  assert.equal(preset('art=off').searchParams.get('art'),'off')
  assert.equal(preset('artdemo=1&art=real').searchParams.get('art'),'real')
  assert.equal(preset('map=garage').searchParams.has('art'),false)
  const demo=preset('map=sz&stop=nayuki&profile=qa')
  assert.equal(demo.searchParams.get('stop'),'nayuki')
  assert.equal(demo.searchParams.get('profile'),'qa')
  assert.equal(demo.hash,'#walk')
})
