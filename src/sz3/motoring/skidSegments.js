// Scene coordinates. Check the actual Float32 vertex locations before lifting
// the ribbon 24 mm. Interpolation error may be up to 4 mm on a curved ramp.
export const RISE=.0048
const ERROR=.0008,DEPTH=5
const point=()=>({x:0,z:0,y:0,side:0,power:0})
const layer=()=>({a:point(),b:point(),c:point(),d:point()})
export function makeSegments(){
  return {layers:Array.from({length:DEPTH+1},layer),seam:{a:point(),b:point()},floor:null,now:0,offset:0,
    written:0,limit:0,work:0}
}
function edge(p,w,side,floor){
  p.x=Math.fround(w.x+w.dx*side)
  p.z=Math.fround(w.z+w.dz*side)
  p.y=floor?.(p.x,p.z)??w.y-RISE
  p.side=side
  p.power=w.power
}
function vertex(t,i,p,now){
  t.positions[i]=p.x;t.positions[i+1]=p.y+RISE;t.positions[i+2]=p.z
  t.params[i]=now;t.params[i+1]=p.power;t.params[i+2]=p.side
}
function write(t,s,a,b,c,d){
  const i=((t.next+s.written++)%t.births.length)*24+s.offset
  vertex(t,i,a,s.now)
  vertex(t,i+3,b,s.now)
  vertex(t,i+6,c,s.now)
  vertex(t,i+9,d,s.now)
}
function error(floor,a,b){
  const mid=Math.abs(floor((a.x+b.x)/2,(a.z+b.z)/2)-(a.y+b.y)/2)
  if(mid>ERROR)return mid
  // A narrow raised strip can sit entirely between the midpoint and a
  // corner. Bound extra probes along long edges, especially at low Hz.
  const dx=b.x-a.x,dz=b.z-a.z
  const n=Math.min(8,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.06))
  for(let i=1;i<n;i++){
    const u=i/(2*n)
    const lo=Math.abs(floor(a.x+dx*u,a.z+dz*u)-(a.y+(b.y-a.y)*u))
    const hi=Math.abs(floor(b.x-dx*u,b.z-dz*u)-(b.y+(a.y-b.y)*u))
    if(Math.max(lo,hi)>ERROR)return Math.max(lo,hi)
  }
  return mid
}
function fits(floor,a,b,c){
  const x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3
  return Math.abs(floor(x,z)-(a.y+b.y+c.y)/3)<=ERROR
}
function interpolate(floor,p,a,b,u){
  p.x=Math.fround(a.x+(b.x-a.x)*u)
  p.z=Math.fround(a.z+(b.z-a.z)*u)
  p.y=floor(p.x,p.z)
  p.side=a.side+(b.side-a.side)*u
  p.power=a.power+(b.power-a.power)*u
}
// Follow the larger height jump down to a short bracket. Keep one vertex
// on each bank so a triangle never has to fill a vertical riser.
function cut(floor,a,b,p,q,err){
  let lo=0,hi=1,l=a.y,h=b.y
  if(err>ERROR&&Math.abs(l-h)>2*ERROR){
    for(let i=0;i<12;i++){
      const mid=(lo+hi)/2
      const y=floor(a.x+(b.x-a.x)*mid,a.z+(b.z-a.z)*mid)
      if(Math.abs(y-l)<Math.abs(y-h)){lo=mid;l=y}
      else{hi=mid;h=y}
    }
  }
  if(Math.abs(l-h)<=2*ERROR||hi-lo===1)lo=hi=.5
  else{
    // Stay clear of Float32 rounding at the shared boundary.
    const inset=.00005/Math.max(.00005,Math.abs(a.x-b.x),Math.abs(a.z-b.z))
    lo=Math.max(0,lo-inset);hi=Math.min(1,hi+inset)
  }
  interpolate(floor,p,a,b,lo)
  interpolate(floor,q,a,b,hi)
}
// A diagonal kerb may cut just one corner. Isolate the vertex shared by
// the two least planar edges and retest both pieces against the street.
// The depth and work limits discard unresolved slivers on noisy surfaces.
function triangle(t,s,a,b,c,depth){
  if(s.written>=s.limit||--s.work<0)return
  const f=s.floor,ab=error(f,a,b),ac=error(f,a,c),bc=error(f,b,c)
  if(Math.max(ab,ac,bc)<=ERROR&&fits(f,a,b,c)){
    write(t,s,a,b,c,c)
    return
  }
  if(depth>=DEPTH)return
  if(ab<=ac&&ab<=bc)split(t,s,c,a,b,ac,bc,depth)
  else if(ac<=bc)split(t,s,b,a,c,ab,bc,depth)
  else split(t,s,a,b,c,ab,ac,depth)
}
function split(t,s,a,b,c,ab,ac,depth){
  const p=s.layers[depth+1]
  cut(s.floor,a,b,p.a,p.b,ab)
  cut(s.floor,a,c,p.c,p.d,ac)
  triangle(t,s,a,p.a,p.c,depth+1)
  quad(t,s,p.b,b,p.d,c,depth+1)
}
function quad(t,s,a,b,c,d,depth){
  if(s.written>=s.limit||--s.work<0)return
  const f=s.floor
  if(!f){
    write(t,s,a,b,c,d)
    return
  }
  const ab=error(f,a,b),ac=error(f,a,c),bd=error(f,b,d),cd=error(f,c,d)
  if(Math.max(ab,ac,bd,cd)<=ERROR&&error(f,b,c)<=ERROR&&fits(f,a,b,c)&&fits(f,c,b,d)){
    write(t,s,a,b,c,d)
    return
  }
  if(depth>=DEPTH)return
  if(ac>ERROR&&bd>ERROR||ab>ERROR&&cd>ERROR){
    const across=ab>ERROR&&cd>ERROR&&Math.min(ab,cd)>Math.min(ac,bd)
    if(across){
      const tmp=b;b=c;c=tmp
    }
    const p=s.layers[depth+1]
    cut(f,a,c,p.a,p.c,across?ab:ac)
    cut(f,b,d,p.b,p.d,across?cd:bd)
    quad(t,s,a,b,p.a,p.b,depth+1)
    quad(t,s,p.c,p.d,c,d,depth+1)
  }else{
    triangle(t,s,a,b,c,depth)
    triangle(t,s,c,b,d,depth)
  }
}

export function segmentWheel(t,from,to,offset,limit,now,floor){
  const s=t.segments,p=s.layers[0]
  s.floor=floor;s.now=now;s.offset=offset;s.limit=limit;s.written=0;s.work=40
  edge(p.a,from,-1,floor);edge(p.b,from,1,floor)
  edge(p.c,to,-1,floor);edge(p.d,to,1,floor)
  // An at-grade junction can hide a narrow transition between regular
  // height probes. Sample both tyre edges at the road boundary itself.
  const u=limit>1&&floor?.seamAt?.(p.a,p.c)
  const v=limit>1&&floor?.seamAt?.(p.b,p.d)
  if(u||v){
    const {a,b}=s.seam
    interpolate(floor,a,p.a,p.c,u||v)
    interpolate(floor,b,p.b,p.d,v||u)
    quad(t,s,p.a,p.b,a,b,0)
    quad(t,s,a,b,p.c,p.d,0)
  }else quad(t,s,p.a,p.b,p.c,p.d,0)
  s.floor=null
  return s.written
}
// The two wheels share one ring and draw range. Collapse any unused quad
// at its own contact point, including when reusing a previously visible slot.
export function padWheel(t,w,offset,start,count,now){
  const s=t.segments,p=s.layers[0].a
  p.x=w.x;p.y=w.y-RISE;p.z=w.z;p.side=1;p.power=0
  s.written=start;s.offset=offset;s.now=now
  while(s.written<count)write(t,s,p,p,p,p)
}

// Three clears updateRanges after each upload. Reuse the descriptors even
// when a multi-section write straddles the end of the ring.
const range=()=>({start:0,count:0})
const ranges=()=>({first:range(),wrapped:range()})
function update(a,r,offset,size){
  const start=offset*a.itemSize,count=size*a.itemSize
  const first=Math.min(count,a.array.length-start)
  a.clearUpdateRanges()
  r.first.start=start;r.first.count=first
  a.updateRanges.push(r.first)
  if(first<count){
    r.wrapped.start=0;r.wrapped.count=count-first
    a.updateRanges.push(r.wrapped)
  }
  a.needsUpdate=true
}
export function uploadSegments(attrs,r,offset,size){
  update(attrs.position,r.position,offset,size)
  update(attrs.parameters,r.parameters,offset,size)
}
export const makeRanges=()=>({position:ranges(),parameters:ranges()})
