import { CanvasTexture, SRGBColorSpace } from 'three'
import { KERB_BAYS } from './layout.js'

// 平面图的纵轴是离路缘的距离。每处一行，预留 mip 边距。
const SCALE=160, ROW=192, PAD=12
const WIDTH=Math.ceil(Math.max(...KERB_BAYS.map(b=>b.b-b.a))*SCALE)+2*PAD
const HEIGHT=ROW*KERB_BAYS.length
export function bayUV(i,x,r) {
  return [(PAD+(x-KERB_BAYS[i].a)*SCALE)/WIDTH,1-(ROW*i+PAD+r*SCALE)/HEIGHT]
}

function paving(c,width,random) {
  // 错缝灰褐花岗岩，短边浅倒角，留缝约 1 像素。比步道的浅灰板更暗。
  c.fillStyle='#514b46'
  c.fillRect(0,0,width,ROW)
  const palette=['#786e64','#726b64','#81766a','#766d66','#766e66','#7b726a']
  for(let y=0;y<ROW;y+=16){
    for(let x=-(y%32);x<width;x+=32){
      const tone=palette[Math.floor(random()*palette.length)]
      c.fillStyle=tone
      c.fillRect(x+1,y+1,31,15)
      c.fillStyle='rgba(255,240,214,.16)'
      c.fillRect(x+1,y+1,31,1)
      c.fillRect(x+1,y+2,1,14)
      c.fillStyle='rgba(36,30,22,.18)'
      c.fillRect(x+2,y+15,30,1)
    }
  }
}

function markings(c,bay) {
  c.translate(PAD+(bay.x-bay.a)*SCALE,PAD)
  c.scale(SCALE,SCALE)
  const stroke=(points,color,width)=>{
    c.strokeStyle=color
    c.lineWidth=width
    c.beginPath()
    points.forEach(([u,v],i)=>i?c.lineTo(u,v):c.moveTo(u,v))
    c.stroke()
  }
  // 暖白角线、靠步道侧细长边。车头向左出位，开口侧不画封口线。
  const chalk='#e4ddc9'
  stroke([[-.45,.48],[-.66,.48],[-.66,.57]],chalk,.022)
  stroke([[-.66,.87],[-.66,.96],[.56,.96],[.56,.85]],chalk,.022)
  stroke([[-.13,.48],[.08,.48]],chalk,.016)
  c.save()
  c.translate(-.597,.72)
  c.rotate(Math.PI/2)
  c.scale(1/SCALE,1/SCALE)
  c.fillStyle=chalk
  c.font='bold 18px sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText('试驾',0,0,.245*SCALE)
  c.restore()

  // 低饱和砂金短划沿实际车心线接到缺口，末端是一枚小折箭头。
  const path=bay.guide.map(p=>[p.x-bay.x,p.r])
  const [x,r]=path.at(-1), [u,v]=path.at(-3)
  const angle=Math.atan2(r-v,x-u)
  const amber='#e1b575'
  c.setLineDash([.095,.078])
  stroke(path.slice(3,-1),amber,.019)
  c.setLineDash([])
  c.translate(x,r)
  c.rotate(angle)
  stroke([[-.116,-.064],[0,0],[-.116,.064]],chalk,.026)
}

export function bayAtlas() {
  const canvas=document.createElement('canvas')
  canvas.width=WIDTH
  canvas.height=HEIGHT
  const c=canvas.getContext('2d')
  let seed=8249
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  KERB_BAYS.forEach((bay,i)=>{
    c.save()
    c.translate(0,i*ROW)
    paving(c,WIDTH,random)
    markings(c,bay)
    c.restore()
  })
  // 碎石矿点和少量露底的旧漆，共用一次像素处理，避免近景只有平涂色块。
  const pixels=c.getImageData(0,0,WIDTH,HEIGHT), data=pixels.data
  for(let i=0;i<data.length;i+=4){
    const mineral=random()
    const delta=(random()-.5)*19+(mineral<.05?-27:mineral>.963?23:0)
    const wear=data[i]>180 && mineral<.09 ? .68 : 1
    for(let j=i;j<i+3;j++)data[j]=data[j]*wear+delta
  }
  c.putImageData(pixels,0,0)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}
