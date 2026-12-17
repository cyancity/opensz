import test from 'node:test'
import assert from 'node:assert/strict'
import { paintParkingAsphalt } from './parkingAsphalt.js'

// 以原不透明填充和同一串随机数运算为对照，覆盖整幅 RGBA 和后续停车位采样。
function reference(width, height) {
  const data = new Uint8ClampedArray(width*height*4)
  let seed = 9182
  const rnd = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i]=0x33
    data[i+1]=0x37
    data[i+2]=0x3c
    data[i+3]=0xff
    const n=(rnd()-.5)*.14*255
    data[i]+=n*.9
    data[i+1]+=n*.95
    data[i+2]+=n
  }
  return {data,rnd}
}

test('印力中心旧沥青底图逐字节一致，车位与车色后续采样保持原序，无画布读回',()=>{
  for(const [w,h] of [[1,1],[27,31],[1024,928]]){
    const expected=reference(w,h)
    let image, writes=0
    const rnd=paintParkingAsphalt({
      createImageData(width,height){
        assert.deepEqual([width,height],[w,h])
        assert.equal(image,undefined)
        image={data:new Uint8ClampedArray(width*height*4)}
        return image
      },
      putImageData(output,x,y){
        writes++
        assert.equal(output,image)
        assert.equal(x,0)
        assert.equal(y,0)
      },
      getImageData(){assert.fail('发生画布读回')},
    },w,h)
    assert.equal(writes,1)
    assert.ok(Buffer.from(expected.data.buffer).equals(Buffer.from(image.data.buffer)))
    for(let i=0;i<4096;i++)assert.equal(rnd(),expected.rnd())
  }
})
