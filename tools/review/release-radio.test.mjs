import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {transformSync} from 'rolldown/experimental'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {radio} from '../../src/audio/radio/index.js'
import {songs} from '../../src/audio/radio/songs.js'

test('每首发行曲目切换后，普通与紧凑收音机都显示对应曲名、作者和序号',async t=>{
  // Load only the real controls in memory, as in audio/radio/controls.test.mjs.
  const hooks=registerHooks({load(url,context,next){
    if(url.endsWith('/radio/radio.css'))return {format:'module',shortCircuit:true,source:''}
    if(!url.endsWith('/radio/Radio.jsx'))return next(url,context)
    const {code}=transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'})
    return {format:'module',shortCircuit:true,source:code}
  }})
  t.after(()=>hooks.deregister())
  const {RadioControls}=await import('../../src/audio/radio/Radio.jsx')
  assert.equal(radio.read().count,songs.length)
  for(const [i,song] of songs.entries()){
    assert.deepEqual(radio.read().song,song)
    const label=song.title+' · '+song.artist
    const expected=renderToStaticMarkup(createElement('span',{title:label},label))
    for(const compact of [false,true]){
      const html=renderToStaticMarkup(createElement(RadioControls,{compact}))
      assert(html.includes(expected),song.src)
      assert(html.includes('>'+(i+1)+' / '+songs.length+'<'),song.src)
    }
    radio.next()
  }
  assert.equal(radio.read().index,0)
})
