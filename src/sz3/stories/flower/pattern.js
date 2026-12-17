export const hands=['left','right']
export const flip=side=>side==='left'?'right':'left'
export const sideLabel=side=>side==='left'?'左':'右'
export const heights=['低','中','高']
export const wraps=['窄纸套','宽纸托']
export const steps=['paper','grip','turn','offer']
export const stages=['折纸','试握','转身','交接']
export const routes=[
  {x:46,y:77,w:99,h:25,label:'会展中心'},
  {x:46,y:116,w:99,h:25,label:'换乘方向'},
]

// The drawing and the two route checks share the same right-handed design
// coordinates. A left-handed preview reflects both, then redraws readable text.
export const origin=[212,172]
const round=v=>Math.round(v*100)/100
const at=([x,y],angle,[a,b])=>{
  const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
  return [round(origin[0]+a+(x-a)*c-(y-b)*s),round(origin[1]+b+(x-a)*s+(y-b)*c)]
}
function overlaps([x,y],r,{x:a,y:b,w,h}){
  const dx=Math.max(a-x,0,x-a-w),dy=Math.max(b-y,0,y-b-h)
  return dx*dx+dy*dy < r*r
}
function inTriangle(p,[a,b,c]){
  const cross=(u,v)=>(v[0]-u[0])*(p[1]-u[1])-(v[1]-u[1])*(p[0]-u[0])
  const s=[cross(a,b),cross(b,c),cross(c,a)]
  return s.every(v=>v>=0)||s.every(v=>v<=0)
}
function covers(paper,rect){
  if(paper.some(p=>overlaps(p,.01,rect)))return true
  const {x,y,w,h}=rect
  for(const a of [x,x+w])for(const b of [y,y+h])if(inTriangle([a,b],paper))return true
  // Catch the thin edge of a flap even when none of its vertices is in the cell.
  return paper.some(([a,b],i)=>{
    const [c,d]=paper[(i+1)%3]
    for(const v of [x,x+w]){
      const t=(v-a)/(c-a),z=b+(d-b)*t
      if(t>=0&&t<=1&&z>=y&&z<=y+h)return true
    }
    for(const v of [y,y+h]){
      const t=(v-b)/(d-b),z=a+(c-a)*t
      if(t>=0&&t<=1&&z>=x&&z<=x+w)return true
    }
    return false
  })
}

// Purely local paper exercise. Values describe this drawing, never the
// character's real hand, navigation, bag, balance or phone.
export function shape(d) {
  const held=d.hand===d.strap
  const angle=d.turned?-13:d.tried?held?-5:-24:0
  const pivot=[52,-25]
  const height=[-60,-78,-102][d.lift]
  const wing=d.wrap?80:55
  const corner=d.tucked?[-43,-32]:[-wing,-72]
  const paper=[corner,[5,-17],[-16,41]]
  const bloom=[-24-10*d.lift,height]
  const radius=21
  const center=at(bloom,angle,pivot)
  const rotated=paper.map(p=>at(p,angle,pivot))
  const cells=routes.map(rect=>{
    if(overlaps(center,radius,rect))return 'bloom'
    if(covers(rotated,rect))return 'paper'
    return ''
  })
  return {held,angle,pivot,wing,corner,paper,height,bloom,radius,cells}
}

export function routeLine(d){
  if(!d.turned)return '先转个身，看看花束怎么摆。'
  if(!d.read)return '看一眼路线，试试能不能读清两格。'
  const {cells}=shape(d)
  if(cells.includes('bloom'))return '花头遮住了上角。把花头往下收一档。'
  if(cells.includes('paper'))return '纸角挡住了下边那格。顺折痕收短一点。'
  return '两格都看得清，另一只手可以看路线了。'
}
export const fits=d=>d.tried&&d.hand===d.strap
export const clear=d=>fits(d)&&d.turned&&d.read&&shape(d).cells.every(cell=>!cell)
export const ready=d=>d.stage==='offer'&&clear(d)&&d.shown&&(d.ending==='pass'?d.out:d.face===d.slot)

export const first=()=>({
  stage:'paper',wrap:0,crease:'',hand:'right',strap:'left',lift:2,
  tried:false,turned:false,read:false,tucked:false,
  ending:'pass',slot:'left',face:'right',out:false,shown:false,
})
export const sample=()=>({...first(),stage:'offer',crease:'lr',strap:'right',lift:1,
  tried:true,turned:true,read:true,out:true,shown:true})
