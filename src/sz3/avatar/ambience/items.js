// Raw centimetres in the commuter's bind pose. Slots 13–15 share the arm
// vertices' rigid transforms. No textures or separately mounted prop meshes.
export function commuterItems(g,bodyWidth,setSlot){
  const hand=23.63*bodyWidth
  let part=5
  function face(color,a,b,c,d){
    const i=g.xyz.length/3
    for(const p of [a,b,c,d])g.v(...p,color,part)
    g.index.push(i,i+1,i+2,i,i+2,i+3)
  }
  function box(x,r,y,u,z,v,main,side,top){
    const a=[x-r,y,z],b=[x+r,y,z],c=[x+r,u,z],d=[x-r,u,z]
    const e=[x-r,y,v],f=[x+r,y,v],h=[x+r,u,v],j=[x-r,u,v]
    face(main,e,f,h,j)
    face(main,b,a,d,c)
    face(side,f,b,c,h)
    face(side,a,e,j,d)
    face(side,a,b,f,e)
    if(top)face(top,j,h,c,d)
  }

  // Dark teal phone, anodised edge and a recessed, pale screen towards
  // its owner. The shader rotates it around a point inside the palm.
  setSlot(13)
  const x=-hand+2.7
  box(x,3.73,70.5,85.9,5.49,6.48,0x174455,0x536c7b,0x70918f)
  face(0xbbe6ed,[x+3.26,71.4,5.4],[x-3.26,71.4,5.4],[x-3.26,85.12,5.4],[x+3.26,85.12,5.4])

  // Iced tea, slightly tapered, with a contrasting lid and short straw.
  setSlot(14)
  const cup=-hand+4.85
  const rim=(j,y,r)=>[cup+Math.sin(j*Math.PI/3)*r,y,4.2+Math.cos(j*Math.PI/3)*r]
  for(let j=0;j<6;j++){
    face(0xd68c45,rim(j,70.7,3.14),rim(j+1,70.7,3.14),rim(j+1,84.9,4.44),rim(j,84.9,4.44))
    face(0xfff1d6,rim(j,84.9,4.44),rim(j+1,84.9,4.44),rim(j+1,86.1,4.6),rim(j,86.1,4.6))
  }
  for(const j of [1,3])face(0xffefd0,rim(0,86.1,4.6),rim(j,86.1,4.6),rim(j+1,86.1,4.6),rim(j+2,86.1,4.6))
  const straw=[[cup-.48,86,4],[cup+.48,86,4],[cup+1.2,93,4],[cup+.24,93,4]]
  face(0x37655b,...straw)
  face(0x37655b,...straw.reverse())

  // Paper tote. Two narrow double-sided ribbons meet the other hand.
  setSlot(15)
  part=6
  const bag=hand+2.5
  box(bag,5.1,46.4,69.4,-6.8,14.9,0xb76043,0xf0cf91)
  for(const side of [-1,1]){
    const z=4+side*7.75
    const strip=[[bag,69,z],[bag,69,z+1.14],[hand+.61,79,4.58],[hand+.61,79,3.44]]
    face(0x714334,...strip)
    face(0x714334,...strip.reverse())
  }
}
