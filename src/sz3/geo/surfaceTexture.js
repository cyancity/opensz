import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace,
} from 'three'

// 4.8 m 一重复。600 × 400 mm 错缝板，与 400 mm 宽的导向砖等高。
// 数据贴图在 Node 和浏览器的字节完全相同，所有图层复用像素和 mipmap。
export const STONE_REPEAT_M=4.8
const W=512
const textures=new Map()

function random(seed){
  // 闭包内保留有符号 32 位状态，取样时再按无符号值归一化。
  // imul 只使用低 32 位，因此所有随机位和原图一致。
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)|0
    return (seed>>>0)/4294967296
  }
}

// 闭合的低频噪声给石材和沥青带来缓慢变化，不在重复边界画一条深线。
function grainField(rnd,cols,rows){
  const dots=Float32Array.from({length:cols*rows},()=>rnd()*2-1)
  return (u,v)=>{
    const x=u*cols,y=v*rows,i=x|0,j=y|0
    const f=x-i,g=y-j,ii=(i+1)%cols,a=j*cols,b=((j+1)%rows)*cols
    return (dots[a+i]*(1-f)+dots[a+ii]*f)*(1-g)+(dots[b+i]*(1-f)+dots[b+ii]*f)*g
  }
}

function stone(tactile){
  const rnd=random(20613)
  const rows=tactile?20:12,h=tactile?1024:W
  const data=new Uint8Array(W*h*4)
  const vein=grainField(rnd,14,tactile?26:14), mineral=grainField(rnd,51,tactile?86:51)
  const tiles=Float32Array.from({length:rows*8},()=>rnd()*17-8.5)
  const tones=Float32Array.from({length:rows*8},()=>rnd()*6-3)
  for(let y=0;y<h;y++){
    const row=Math.floor(y*rows/h), dy=y-Math.ceil(row*h/rows)
    const guide=tactile && row===9
    const v=y/h, pitch=guide?12:8
    const ridge=(v*rows-row)*4%1
    for(let x=0;x<W;x++){
      const i=4*(y*W+x), u=x/W
      const xx=guide?x:(x+(row%2)*32)%W
      const col=Math.floor(xx*pitch/W), dx=xx-Math.ceil(col*W/pitch)
      const joint=Math.min(dx,dy)
      const fleck=rnd()
      const detail=vein(u,v)*5.3+mineral(u,v)*5.2+(rnd()-.5)*17
        +(fleck<.041?-22:fleck>.969?19:0)
      // 缝心和两侧倒角分别着色，远处使用 mipmap 平均后的柔和轮廓。
      const trailing=dx>=W/pitch-1.5 || y+1===Math.ceil((row+1)*h/rows)
      const finish=detail+(joint===0?-56:joint===1?-13:joint===2?8:trailing?-16:0)
      if(guide){
        // 四道凸棱在每块导向砖两端收头，保留铺设方向。
        const end=Math.min(dx,W/pitch-dx)
        const rib=end<3?0:ridge<.25?0:ridge<.35?24:ridge<.64?12:ridge<.75?-20:0
        const value=finish+rib
        data[i]=Math.min(255,191+value);data[i+1]=143+value;data[i+2]=Math.max(0,57+value*.7)
      }else{
        const slab=tiles[row*8+col], value=finish+slab, tone=tones[row*8+col]
        const border=tactile && (row===0||row===rows-1)?-9:0
        data[i]=158+value+tone+border;data[i+1]=154+value+border
        data[i+2]=146+value-tone-slab*.22+border*.6
      }
      data[i+3]=255
    }
  }
  return new DataTexture(data,W,h)
}

function asphalt(arterial){
  const rnd=random(13157), data=new Uint8Array(W*W*4)
  const patch=grainField(rnd,12,11), aggregate=grainField(rnd,63,56)
  for(let x=0;x<W;x++){
    const u=x/W
    // 深南大道整幅 16m，四条 3.6m 车道。支路、福华三路不套四车道轮迹。
    const lateral=Math.abs((u-.5)*16)
    const tyre=(Math.abs(lateral-(lateral<3.6?1.8:5.4))-.78)/.32
    const wear=arterial?6*Math.exp(-tyre*tyre)+Math.max(0,lateral-7.23)*9:0
    for(let y=0;y<W;y++){
      const v=y/W,i=4*(y*W+x)
      const chip=rnd()
      const n=patch(u,v)*4.1+aggregate(u,v)*4.6+(rnd()-.5)*21
        +(chip<.042?-13:chip>.96?19:0)-wear
      data[i]=82+n;data[i+1]=87+n;data[i+2]=91+n;data[i+3]=255
    }
  }
  return new DataTexture(data,W,W)
}

// 每个调用者可独立设置 repeat 或销毁贴图，底层 Source 仍然共享。
export function surfaceTexture(kind,repeatX=1,repeatY=repeatX){
  if(!textures.has(kind)){
    let t
    if(kind==='stone'||kind==='tactile')t=stone(kind==='tactile')
    else if(kind==='asphalt'||kind==='arterial')t=asphalt(kind==='arterial')
    else throw new RangeError('未知地表材质 '+kind)
    t.name='street-'+kind
    t.colorSpace=SRGBColorSpace
    t.wrapS=t.wrapT=RepeatWrapping
    t.anisotropy=4
    t.magFilter=LinearFilter
    t.minFilter=LinearMipmapLinearFilter
    t.generateMipmaps=true
    t.needsUpdate=true
    textures.set(kind,t)
  }
  const map=textures.get(kind).clone()
  map.repeat.set(repeatX,repeatY)
  return map
}

// 路面和人行道贴图的各向异性过滤倍数：桌面高档最高 8×，抑制斜视角地砖和盲道的摩尔纹；
// 手机和低档保持 4×。不超过显卡上限。
export function pavingAnisotropy(gl, effectsTier = 2) {
  const max = gl?.capabilities?.getMaxAnisotropy?.() || 4
  const target = effectsTier <= 1 ? 4 : 8
  return Math.max(1, Math.min(target, max))
}
