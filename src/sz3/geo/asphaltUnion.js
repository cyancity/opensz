import { Float32BufferAttribute } from 'three'

// 同一桶里方向相反的 OSM 路带和路口会大面积共面，材质偏移无法分开
// 同一次绘制的两个面。仅对水平沥青取并集，保留原有路缘、标高及分片边界。
function boundary(position,index){
  const edges=new Map(),n=position.count
  const x=i=>position.getX(i),z=i=>position.getZ(i)
  function add(a,b){
    if(x(a)===x(b))return
    // 抵消路带内部相邻三角形共享的边。重合但索引不同的路带由扫描线合并。
    const sign=x(a)<x(b)?-1:1
    const [i,j]=sign===1?[b,a]:[a,b]
    const key=i*n+j,edge=edges.get(key)
    if(!edge)edges.set(key,{lo:x(i),hi:x(j),z0:z(i),z1:z(j),sign})
    else if(!(edge.sign+=sign))edges.delete(key)
  }
  for(let k=0;k<index.count;k+=3){
    const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2)
    // 只保留原材质可见的朝上面，排除急弯处反折的背面。
    if((x(b)-x(a))*(z(c)-z(a))>=(x(c)-x(a))*(z(b)-z(a)))continue
    add(a,b);add(b,c);add(c,a)
  }
  return [...edges.values()].sort((a,b)=>a.lo-b.lo)
}

export const at=(e,x)=>x===e.hi?e.z1:e.z0+(x-e.lo)/(e.hi-e.lo)*(e.z1-e.z0)

// 顶点和交点之间边的次序不变，每段并集恰为若干互不相交的梯形。
function cuts(edges){
  const xs=new Set(),active=new Set()
  for(const e of edges){
    xs.add(e.lo);xs.add(e.hi)
    for(const f of active){
      if(f.hi<=e.lo){active.delete(f);continue}
      const end=Math.min(e.hi,f.hi)
      const d=e.z0-at(f,e.lo),s=at(e,end)-at(f,end)
      if(d*s<0)xs.add(e.lo+(end-e.lo)*d/(d-s))
    }
    active.add(e)
  }
  return [...xs].sort((a,b)=>a-b)
}

export function scanEdges(edges,visit){
  const xs=cuts(edges)
  let cursor=0,active=[]
  for(let i=1;i<xs.length;i++){
    const a=xs[i-1],b=xs[i],mid=(a+b)/2
    active=active.filter(e=>e.hi>a)
    while(cursor<edges.length&&edges[cursor].lo<=a)active.push(edges[cursor++])
    if(Math.fround(a)===Math.fround(b))continue
    for(const e of active)e.z=at(e,mid)
    active.sort((u,v)=>u.z-v.z||v.sign-u.sign)
    visit(active,a,b)
  }
}

function unionStrips(edges){
  const strips=[]
  scanEdges(edges,(active,a,b)=>{
    // 从小 z 到大 z，覆盖数从 0 上升时进入路面，回到 0 才离开。
    let count=0,top
    for(let j=0;j<active.length;j++){
      const edge=active[j]
      if(!count)top=edge
      count+=edge.sign
      if(count)continue
      // 交点转成世界坐标 Float32 时可落在相邻的格点。合并小于一格
      // 的狭缝（全图最远处约 0.6 mm），避免两个梯形在取整后反穿。
      if(j+1<active.length&&active[j+1].z-edge.z<2**-13){
        count+=active[++j].sign
        continue
      }
      // 其他道路的折点不应沿整块瓦片切碎一条直路。
      if(top.strip?.bottom===edge&&top.strip.b===a)top.strip.b=b
      else strips.push(top.strip={a,b,top,bottom:edge})
    }
  })
  return strips
}

export function mergeAsphalt(g){
  const p=g.attributes.position,y=p.getY(0)
  const strips=unionStrips(boundary(p,g.index))
  const pos=[],uv=[],normals=[],idx=[],columns=new Map()
  function vertex(x,z){
    let column=columns.get(x)
    if(!column)columns.set(x,column=new Map())
    if(column.has(z))return column.get(z)
    const i=pos.length/3
    column.set(z,i)
    pos.push(x,y,z)
    normals.push(0,1,0)
    // 旧路带各自从零计弧长。改用连续世界坐标，跨路口与瓦片共用贴图相位。
    uv.push(x*.18,z*.18)
    return i
  }
  for(const {a,b,top,bottom} of strips){
    const left=Math.fround(a),right=Math.fround(b)
    const tl=vertex(left,Math.fround(at(top,a))),bl=vertex(left,Math.fround(at(bottom,a)))
    const tr=vertex(right,Math.fround(at(top,b))),br=vertex(right,Math.fround(at(bottom,b)))
    if(tl!==bl)idx.push(tl,bl,tr)
    if(tr!==br)idx.push(tr,bl,br)
  }
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setAttribute('normal',new Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  return g
}
