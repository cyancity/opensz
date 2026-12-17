import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {RepeatWrapping, SRGBColorSpace} from 'three'
import {waterTexture} from './tex.js'
import {addWaterRipples} from './waterRipples.js'

const size = 512
const sha = value => createHash('sha256').update(value).digest('hex')
// 保存于改动前的 waterTexture。全 0 / 全 1 覆盖半整数舍入的奇偶情况。
// 混合底色覆盖 0–255、超限钳制和非固定透明通道。
const expected = [
  'f27700a0e914e4c0e3e8ef5a2d12e10457d69af8ae197b8bfe99fc8a0c93adfd',
  '92002101cdfd5a1ab1a465117def4ee06c3d4722dca90f045727a4c03b154eb0',
  'bc9dba60ae65143f865165a613fb34b4f407d27d61ec8d1ea32fe09418550cb2',
]

function base(value) {
  const data = new Uint8ClampedArray(size * size * 4)
  if (value < 2) return data.fill(value)
  for (let i = 0; i < data.length; i++) data[i] = (i * 73 + (i >>> 9) * 17 + (i >>> 14) * 19) & 255
  return data
}

test('水面 512² 三组完整像素保留旧算法 SHA-256', () => {
  for (let i = 0; i < expected.length; i++) {
    const pixels = base(i)
    addWaterRipples(pixels, size)
    assert.equal(sha(pixels), expected[i])
  }
})

test('水面仍按原渐变、单次读写和 500 处固定波光合成，复用同一张纹理', () => {
  const commands = []
  let reads = 0, writes = 0
  const ctx = {
    createLinearGradient(...args) {
      commands.push(args)
      return {addColorStop(...args) { commands.push(args) }}
    },
    fillRect(...args) { commands.push([this.fillStyle, ...args]) },
    getImageData(...args) {
      assert.deepEqual(args, [0, 0, size, size])
      reads++
      return {data: base(2)}
    },
    putImageData(image, x, y) {
      assert.deepEqual([x, y], [0, 0])
      assert.equal(sha(image.data), expected[2])
      writes++
    },
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  globalThis.document = {createElement(tag) {
    assert.equal(tag, 'canvas')
    return {getContext(type) { assert.equal(type, '2d'); return ctx }}
  }}
  let texture
  try {
    texture = waterTexture()
    assert.equal(waterTexture(), texture)
    assert.equal(texture.image.width, size)
    assert.equal(texture.image.height, size)
    assert.equal(texture.colorSpace, SRGBColorSpace)
    assert.equal(texture.wrapS, RepeatWrapping)
    assert.equal(texture.wrapT, RepeatWrapping)
    assert.equal(texture.anisotropy, 4)
    assert.deepEqual([reads, writes, commands.length], [1, 1, 505])
    assert.equal(sha(JSON.stringify(commands)), '213dc0d03d29d47505872eb702fbb478072d52b4106cff1c4f57075804f41eb2')
  } finally {
    texture?.dispose()
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else delete globalThis.document
  }
})
