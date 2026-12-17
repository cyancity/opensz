import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { voiceAssets, collectVoiceClips } from './release-audio.mjs'

const read = f => readFileSync(new URL('../../' + f, import.meta.url))

test('inline audio matches source clips and named credits', () => {
  const sources = voiceAssets(read), bundle = new Set()
  for (const name of ['yes', 'okay', 'thanks', 'bye']) {
    const file = read('src/npc-lab/voices/' + name + '.mp3')
    const data = file.toString('base64')
    collectVoiceClips('audio="data:audio/mpeg;base64,' + data + '"', bundle)
    collectVoiceClips('audio="data:audio/mp3;base64,' + data + '"', bundle)
  }
  assert.deepEqual(bundle, sources)
  collectVoiceClips('audio="data:audio/mpeg;base64,YQ=="', bundle)
  assert.notDeepEqual(bundle, sources)
})

test('a changed recording, missing attribution or missing source fails review', () => {
  assert.throws(() => voiceAssets(f => f.endsWith('yes.mp3') ? Buffer.alloc(12) : read(f)))
  for (const pattern of ['Wei Gao', 'https://commons.wikimedia.org/wiki/File:Zh-', 'bye.mp3']) {
    assert.throws(() => voiceAssets(f => f.endsWith('md') ?
      Buffer.from(read(f).toString().replace(pattern, 'x')) : read(f)), pattern)
  }
})
