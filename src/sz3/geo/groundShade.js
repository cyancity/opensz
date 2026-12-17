import { BufferGeometry, Float32BufferAttribute } from 'three'
import { SHOP_FRONTS, shopWindow } from './shopSigns.js'

// 橱窗与地砖交界的软阴影。只有已建橱窗的外墙参与，避免在仅有路牌的地点画假门槛。
// 三个门口合成一个透明批次，颜色和衰减在顶点内插，无需额外采样、更新或投影灯。
export function storefrontShade(){
  const pos=[],color=[],index=[]
  for(const s of Object.values(SHOP_FRONTS)){
    const {x,z,nx,nz,w}=s, {base}=shopWindow(s), half=w/2
    const segments=[[-half-.35,0],[-half-.07,.77],[-half,1],[half,1],[half+.07,.77],[half+.35,0]]
    const start=pos.length/3, n=segments.length
    for(const [d,alpha] of [[-.052,.6],[-.017,.44],[.048,.29],[.124,.17],[.28,.067],[.48,0]]){
      for(const [l,fade] of segments){
        const i=pos.length/3
        pos.push(x+d*nx+l*nz,base+.0016,z+d*nz-l*nx)
        color.push(.018,.026,.038,alpha*fade)
        if(i>=start+n && (i-start)%n)index.push(i-n-1,i-1,i-n, i-n,i-1,i)
      }
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setAttribute('color',new Float32BufferAttribute(color,4))
  g.setIndex(index)
  return g
}
