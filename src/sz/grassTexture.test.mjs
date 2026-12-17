import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {tilingTex} from './futianSurface.js'
import {grassTexture} from './tex.js'

const sha = value => createHash('sha256').update(value).digest('hex')

test('草地底图无需画布读回，保留全部 RGBA 与三百处草簇及黄斑', () => {
  const commands = []
  let pixels, creates = 0, writes = 0
  const ctx = {
    createImageData(width, height) {
      assert.deepEqual([width, height], [512, 512])
      creates++
      return {data: new Uint8ClampedArray(width * height * 4)}
    },
    getImageData() { assert.fail('草地底图发生画布读回') },
    putImageData(image, x, y) {
      assert.deepEqual([x, y], [0, 0])
      writes++
      pixels = image.data
    },
    beginPath() { commands.push('path') },
    arc(...args) { commands.push(args) },
    fill() { commands.push(this.fillStyle) },
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  globalThis.document = {createElement(tag) {
    assert.equal(tag, 'canvas')
    return {getContext(type) { assert.equal(type, '2d'); return ctx }}
  }}
  let map, clone
  try {
    map = grassTexture()
    clone = tilingTex('grassTexture')
    assert.notEqual(map, clone)
    assert.equal(map.source, clone.source)
    assert.deepEqual([creates, writes, commands.length], [1, 1, 900])
    // 旧版在不透明 #5d7d45 上写入同一组噪点，下面是改动前完整数据的哈希。
    assert.equal(sha(pixels), '7931eef0be79b9d9dcf2cb147288e10fdb1030c96a9b222c377febcc6f01ed51')
    assert.equal(sha(JSON.stringify(commands)), '421f445e48c26b32dbd82aadec6d113b827453e4ee47bf169d8191159e26f167')
  } finally {
    map?.dispose()
    clone?.dispose()
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else delete globalThis.document
  }
})
