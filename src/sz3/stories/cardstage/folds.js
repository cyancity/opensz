// Projection units are local to a 680 × 410 paper theatre. The same
// polygons are measured at the back row, painted on the take-home card
// and projected onto the miniature street set.
export const W=680,H=410,base=307
export const slots=Object.freeze([204,340,476])
export const boards=Object.freeze(['roof','stairs'])
export const stairsCount=6
export const faceNames=['向右','朝里','向左','朝外']
export const foldNames={roof:['平放','折角','展檐'],stairs:['收平','半开','拉满']}
export const boardNames={roof:'折角板',stairs:'手风琴板'}

export function paper(reverse=false){
  const roof=reverse?2:0
  return {roof:{slot:roof,turn:roof,fold:2,clip:true},stairs:{slot:2-roof,turn:2-roof,fold:2,clip:true}}
}
export const validPart=p=>p&&typeof p.clip==='boolean'&&
  Number.isInteger(p.slot)&&p.slot>=0&&p.slot<=2&&
  Number.isInteger(p.turn)&&p.turn>=0&&p.turn<=3&&
  Number.isInteger(p.fold)&&p.fold>=0&&p.fold<=2

const round=v=>Math.round(v*1e4)/1e4
const along=(values,n)=>{
  const a=Math.floor(n),t=n-a
  return t?values[a]+(values[a+1]-values[a])*t:values[a]
}

// Fractional poses only exist during painting. Checkpoints, controls
// and the back row all operate on the settled integer settings.
export function unfold(before,d,t){
  if(t>=1)return d
  const shape={}
  for(const id of boards){
    const a=before[id],b=d[id]
    const degrees=(b.turn-a.turn+4)%4
    const delta=degrees>2?degrees-4:degrees
    shape[id]={...b,turn:a.turn+delta*t,fold:a.fold+(b.fold-a.fold)*t}
  }
  return shape
}
// Quarter turns around a vertical pin. The narrow return flap becomes
// visible edge-on, and a low oblique view keeps the folded ribs legible.
function pin(part,open){
  const a=part.turn*Math.PI/2,sn=round(Math.sin(a)),cs=round(Math.cos(a)),x=slots[part.slot]
  return (u,h,depth=0)=>[x+(cs*u-sn*depth)*open,base-(h-(sn*u+cs*depth)*.14)*open]
}
const path=(at,points)=>points.map(p=>at(...p))
function canopy(p,open){
  const at=pin(p,open)
  const length=along([83,199,326],p.fold),h=along([86,139,176],p.fold)
  const ridge=along([7,19,35],p.fold)
  const post=path(at,[[-21,0],[19,0],[25,h-16],[-21,h-16]])
  const side=path(at,[[19,0],[19,0,14],[25,h-16,14],[25,h-16]])
  const edge=path(at,[[-59,h+4],[-21,h+ridge],[length-68,h+ridge],[length,h+4],
    [length-12,h-18],[-45,h-18]])
  const trim=path(at,[[-59,h+4],[length,h+4],[length-12,h-18],[-45,h-18]])
  const fold=path(at,[[length,h+4],[length,h+4,21],[length-12,h-18,21],[length-12,h-18]])
  return {edge,post,side,trim,fold,at,h,length,ridge,ink:[post,side,edge,fold]}
}
function stairway(p,open){
  const at=pin(p,open),w=along([6.5,16.5,26],p.fold),h=along([11,15,17],p.fold)
  const steps=[],feet=[at(-9,0)],outline=[at(0,0)]
  for(let i=1;i<=stairsCount;i++){
    const x=(i-1)*w,y=i*h
    const tread=[at(x,y),at(x+w,y),at(x+w,y,16),at(x,y,16)]
    const face=[at(x,0),at(x,y),at(x+w,y),at(x+w,0)]
    const riser=[at(x,y-h),at(x,y),at(x,y,16),at(x,y-h,16)]
    steps.push({face,tread,riser})
    feet.push(at(x+w/2,y))
    outline.push(...tread.slice(0,2))
  }
  outline.push(at(stairsCount*w,0))
  const back=path(at,[[w*6,0],[w*6,h*6],[w*6,h*6,16],[w*6,0,16]])
  return {steps,feet,outline,back,at,w,h,ink:[outline,back,...steps.flatMap(s=>[s.tread,s.riser])]}
}
export function projectPaper(d,open=1){
  return {roof:canopy(d.roof,open),stairs:stairway(d.stairs,open)}
}
export function contains(p,x,y){
  let odd=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [u,v]=p[i],[a,b]=p[j]
    if((v>y)!==(b>y)&&x<u+(y-v)*(a-u)/(b-v))odd=!odd
  }
  return odd
}

const checks={
  eave:['屋檐没有连到另一边。','把折角板拉到展檐，再让长边朝向台阶。'],
  rise:['后排只看到一块板。','拉满手风琴板，台阶口朝向屋檐。'],
  gap:['台阶口被遮住了。','把两块分到左右，中间空一格。'],
  clear:['一线长檐，六级台阶。','缺口够大，最后一个人也能走过去。'],
}
const report=(key,at)=>({ok:key==='clear',key,at,tip:checks[key][0],help:checks[key][1]})

// Deliberately no winning configuration table. Check a continuous eave,
// six readable treads and an unobstructed 22 × 41 opening over the landing.
export function backRow(d){
  const {roof,stairs}=projectPaper(d)
  const a=slots[d.roof.slot],b=slots[d.stairs.slot]
  const heading=Math.sign(a-b)
  for(let x=Math.min(a,b)-21;x<=Math.max(a,b)+21;x+=2){
    if(!contains(roof.edge,x,132))return report('eave',[x,132])
  }
  for(let i=1;i<=stairsCount;i++){
    const [x,y]=stairs.feet[i],[u,v]=stairs.feet[i-1]
    if((x-u)*heading<20||v-y<13||!contains(stairs.outline,x,y+2)){
      return report('rise',[x,y])
    }
  }
  const [x,y]=stairs.feet[stairsCount]
  for(let u=-11;u<=11;u+=2)for(let v=3;v<=44;v+=2){
    if(roof.ink.some(q=>contains(q,x+u,y-v)))return report('gap',[x,y-23])
  }
  return report('clear',[x,y-23])
}

export function changeBoard(d,id,field,value){
  if(!boards.includes(id)||!['slot','turn','fold','clip'].includes(field))return null
  const p=d[id],other=id==='roof'?'stairs':'roof'
  if(p[field]===value||p.clip&&field!=='clip')return null
  const next={...p,[field]:value}
  if(!validPart(next)||next.slot===d[other].slot)return null
  return {...d,[id]:next}
}

export function oneHint(d){
  const towards=d.roof.slot>d.stairs.slot?2:0
  const target=paper(!!towards)
  for(const field of ['slot','fold','turn','clip']){
    for(const id of boards){
      const p=d[id],q=target[id]
      if(p[field]===q[field])continue
      const label=boardNames[id]
      if(p.clip)return {id,field:'clip',value:false,text:'先松开'+label+'的夹子。'}
      const text=field==='slot'?'把'+label+'移到'+(q.slot===2?'右':'左')+'槽。':
        field==='fold'?label+'选「'+foldNames[id][q.fold]+'」。':
        field==='turn'?label+'再转一格。':'用夹子固定'+label+'。'
      return {id,field,value:field==='turn'?(p.turn+1)%4:q[field],text}
    }
  }
  return null
}
