import * as T from 'three'

// 静态合批沿用原材质，建车时只找一次。车库展车保留出厂亮度。
export function bindLamps(group){
  const lamps={head:null,tail:null,reverse:null}
  let reverseZ
  group.traverse(o=>{
    if(o.material?.name==='headlamp')lamps.head=o.material
    if(o.material?.name==='taillamp')lamps.tail=o.material
    if(o.userData.reverseZ!=null)reverseZ=o.userData.reverseZ
  })
  if(lamps.head)lamps.head.emissiveIntensity=0
  if(lamps.tail)lamps.tail.emissiveIntensity=0
  if(reverseZ!=null){
    const geometry=new T.PlaneGeometry(.126,.039)
    const material=new T.MeshBasicMaterial({color:new T.Color(3,3.2,3.4),toneMapped:false})
    const pair=new T.Group()
    for(const side of [-1,1]){
      const strip=new T.Mesh(geometry,material)
      strip.position.set(side*.48,.445,reverseZ)
      strip.rotation.y=Math.PI-side*.14
      pair.add(strip)
    }
    pair.visible=false
    group.add(pair)
    lamps.reverse=pair
  }
  return lamps
}

export function setLamps(v,level){
  const lamps=v?.lamps
  if(!lamps)return
  const reverse=v.gear<0
  const braking=v.handbrake||(reverse?v.throttle:v.brake)>.05
  if(lamps.head)lamps.head.emissiveIntensity=level*5
  // 红色在亮度通道中权重较低，尾灯也要越过 0.9 的辉光阈值。
  if(lamps.tail)lamps.tail.emissiveIntensity=level*(braking?12:5.5)
  if(lamps.reverse)lamps.reverse.visible=level>0&&reverse
}

// 一个加色贴图画两道近窄远宽的光束。车头朝 +Z，平面上沿 (v=1) 靠近保险杠。
export function beamTexture(){
  const w=128,h=192,data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const t=1-y/(h-1),distance=Math.abs(x/(w-1)-.5)*9
    const d=(distance-.66-.65*t)/(.39+1.9*t)
    const intensity=Math.exp(-d*d)*(1-Math.exp(-32*t))*(1-t)**1.45
    const i=(y*w+x)*4
    data[i]=216
    data[i+1]=233
    data[i+2]=255
    data[i+3]=Math.round(255*intensity)
  }
  const map=new T.DataTexture(data,w,h)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
