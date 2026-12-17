import {CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace,Vector3} from 'three'
import {names,phrases} from '../presence.js'

const row=72, width=448, height=row*2
const nicknames=new Set(names.slice(1)),messages=new Set(phrases)

// Only local preset strings are painted. Never mount DOM overlays: the
// depth buffer must hide the label and the short phrase behind a wall.
function line(c,text,y,phrase){
  const x=width*.5
  c.font='600 34px "PingFang SC","Microsoft YaHei",sans-serif'
  const w=Math.min(width-8,Math.ceil(c.measureText(text).width)+(phrase?52:80))
  c.fillStyle=phrase?'rgba(199,252,232,.97)':'rgba(14,31,44,.87)'
  c.strokeStyle=phrase?'rgba(242,255,249,.96)':'rgba(182,239,227,.74)'
  c.lineWidth=2
  c.beginPath()
  if(c.roundRect)c.roundRect(x-w/2,y+3,w,row-6,30)
  else c.rect(x-w/2,y+3,w,row-6)
  c.fill()
  c.stroke()
  if(!phrase){
    c.fillStyle='#98f4dc'
    c.beginPath()
    c.arc(x-w/2+25,y+row/2,8,0,Math.PI*2)
    c.fill()
  }
  c.fillStyle=phrase?'#143733':'#ffffff'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText(text,x+(phrase?0:12),y+row/2+2,w-(phrase?42:68))
  return w
}

export function makeBadge(id,canvas=globalThis.document?.createElement('canvas')){
  if(canvas){canvas.width=width;canvas.height=height}
  const context=canvas?.getContext('2d')
  const map=context?new CanvasTexture(canvas):null
  if(map)map.colorSpace=SRGBColorSpace
  const material=new SpriteMaterial({
    map,depthTest:true,depthWrite:false,transparent:true,toneMapped:false,sizeAttenuation:false,
  })
  // In headless geometry tests use no GPU fallback rectangle.
  if(!map)material.opacity=0
  const root=new Sprite(material)
  root.name='同行 · 名牌'
  root.center.set(.5,0)
  root.visible=false
  root.frustumCulled=false
  root.raycast=()=>{}
  const clip=new Vector3(),area={left:0,right:0,top:0,bottom:0}
  let title='',phrase='',span=width
  function show(peer,camera,y,occupied){
    const text=(nicknames.has(peer.name)?peer.name:'同行')+' · '+id
    const next=messages.has(peer.ping)?peer.ping:''
    if(title!==text||phrase!==next){
      title=text
      phrase=next
      if(context){
        context.clearRect(0,0,width,height)
        span=line(context,title,row,false)
        if(phrase)span=Math.max(span,line(context,phrase,0,true))
        map.needsUpdate=true
      }
    }
    const viewport=Math.max(240,globalThis.innerHeight||720)
    const pixels=viewport<440?24:28
    const size=2*pixels/(viewport*Math.abs(camera.projectionMatrix.elements[5]))
    root.scale.set(size*width/row,size*2,1)
    root.position.set(peer.state.x,y,peer.state.z)
    root.visible=true
    root.center.y=0
    if(!occupied)return
    // A few people can share a doorway. Stack overlapping labels by their
    // painted width in screen space without moving their depth toward us.
    clip.copy(root.position).project(camera)
    const screenWidth=viewport*Math.abs(camera.projectionMatrix.elements[5]/camera.projectionMatrix.elements[0])
    const middle=(clip.x+1)*screenWidth*.5,base=(1-clip.y)*viewport*.5
    const half=pixels*span/(2*row)+2,block=pixels*(phrase?2:1)
    area.left=middle-half
    area.right=middle+half
    area.bottom=base
    for(let pass=0;pass<occupied.length;pass++){
      const start=area.bottom
      for(const other of occupied){
        if(area.right<=other.left||area.left>=other.right)continue
        if(area.bottom>other.top&&area.bottom-block<other.bottom)area.bottom=other.top-2
      }
      if(start===area.bottom)break
    }
    area.top=area.bottom-block
    if(base-area.top>4.5*pixels||area.top<1||area.right<0||area.left>screenWidth||
        area.top>=viewport||clip.z< -1||clip.z>1){
      root.visible=false
      return
    }
    root.center.y=(area.bottom-base)/(2*pixels)
    occupied.push(area)
  }
  function dispose(){
    root.removeFromParent()
    map?.dispose()
    material.dispose()
    // Sprite geometry is shared by Three.js, including unrelated sprites.
  }
  return {root,show,dispose}
}
