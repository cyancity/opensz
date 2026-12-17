import { XMIN, ZMIN, XMAX, ZMAX, cellWidth as W, cellDepth as D,
  streetTerrain as walkable, clearTerrainCell } from '../../maps/streetGrid.js'
import { START, END, STOPS, roadZ, onAvenue, junctionAt } from '../avenue/axis.js'
import { crossings as fuhuaWalks, mainPoint, medianZ } from '../geo/CoreStreets/layout.js'

const inBounds = (x,z) => x > XMIN+2 && x < XMAX-2 && z > ZMIN+2 && z < ZMAX-2
const lane = (x,z) => onAvenue(x,z,.02) && !junctionAt(x)
const crossings = STOPS.flatMap(s => [s.x-s.half+.57, s.x+s.half-.57])
const pavement = (x,d) => ({ x, z:roadZ(x,d) + d*2.51 })
function sidewalkSide(p) {
  if (p.x < START || p.x > END) return 0
  for (const d of [-1,1]) if (Math.abs(pavement(p.x,d).z - p.z) < .86) return d
  return 0
}

// 与 walkable 共用格子大小。沿线逐格检查，不能因为两端可走就斜穿水域或楼角。
function terrainClear(x, z, u, v) {
  if (!inBounds(x,z) || !inBounds(u,v)) return false
  let i = Math.floor((x-XMIN)/W), j = Math.floor((z-ZMIN)/D)
  const ti = Math.floor((u-XMIN)/W), tj = Math.floor((v-ZMIN)/D)
  if (i === ti && j === tj) return clearTerrainCell(i,j,x,z,u,v,0,1)
  const si = u >= x ? 1 : -1, sj = v >= z ? 1 : -1
  const tx = W / Math.abs(u-x), tz = D / Math.abs(v-z)
  let nextX = i === ti ? Infinity : (XMIN + (i + (si > 0 ? 1 : 0))*W - x)/(u-x)
  let nextZ = j === tj ? Infinity : (ZMIN + (j + (sj > 0 ? 1 : 0))*D - z)/(v-z)
  let entry=0
  while (i !== ti || j !== tj) {
    const exit=Math.min(nextX,nextZ)
    if(!clearTerrainCell(i,j,x,z,u,v,entry,exit))return false
    entry=exit
    if (nextX < nextZ) {
      i += si
      nextX = i === ti ? Infinity : nextX + tx
    } else {
      j += sj
      nextZ = j === tj ? Infinity : nextZ + tz
    }
  }
  return clearTerrainCell(i,j,x,z,u,v,entry,1)
}

function extraClear(x, z, u, v, extra) {
  const n = Math.max(1, Math.ceil(Math.hypot(u-x, v-z)/.08))
  for (let i = 0; i <= n; i++) if (!extra(x + (u-x)*i/n, z + (v-z)*i/n)) return false
  return true
}

export function clearPath(grid, x, z, u, v, r, extra) {
  if (!terrainClear(x,z,u,v) || grid.sweep(x,z,u,v,r,0,0) < 1 || grid.at(u,v,r,0)) return false
  return !extra || extraClear(x,z,u,v,extra)
}

// 寻路可以沿人行横道过街。平滑折线时不为抄近道把一段步道换成沿车道走。
function shortcut(clear, a, b) {
  if (!clear(a.x,a.z,b.x,b.z)) return false
  const dx = b.x-a.x, dz = b.z-a.z
  if (Math.abs(dx) < 5 || lane(a.x,a.z) || lane(b.x,b.z)) return true
  const steps = Math.ceil(Math.hypot(dx,dz))
  for (let i = 1; i < steps; i++) if (lane(a.x+dx*i/steps, a.z+dz*i/steps)) return false
  return true
}

function smooth(clear, points) {
  const result = []
  let i = 0
  while (i < points.length-1) {
    let k = i+1
    while (k < points.length-1 && shortcut(clear,points[i],points[k+1])) k++
    result.push([points[k].x, points[k].z])
    i = k
  }
  return result
}

// 在相邻站点间沿弯曲的盲道外侧行走。两站隔街时先选具体的斑马线，
// 避免目标明明在 10u 外，小范围寻路却要遍历两百米长花坛四周的所有空地。
function sidewalkPath(clear, a, b, side) {
  const n = Math.max(1, Math.ceil(Math.abs(b.x-a.x)/2))
  const path = [a]
  for (let i = 1; i < n; i++) path.push(pavement(a.x + (b.x-a.x)*i/n, side))
  path.push(b)
  for (let i = 1; i < path.length; i++) {
    if (!clear(path[i-1].x,path[i-1].z,path[i].x,path[i].z)) return null
  }
  return smooth(clear,path)
}

function boulevard(clear, a, b) {
  const d = sidewalkSide(a), other = sidewalkSide(b)
  if (!d || !other) return null
  if (d === other) return sidewalkPath(clear,a,b,d)
  const cost = x => Math.abs(x-a.x) + Math.abs(x-b.x)
  for (const x of [...crossings].sort((u,v) => cost(u)-cost(v)).slice(0,3)) {
    const p = pavement(x,d), q = pavement(x,other)
    if (!clear(x,p.z,x,q.z)) continue
    const first = sidewalkPath(clear,a,p,d)
    if (!first) continue
    const last = sidewalkPath(clear,q,b,other)
    if (last) return [...first, [x,q.z], ...last]
  }
  return null
}

function push(heap, item) {
  let k = heap.length
  while (k > 0) {
    const parent = (k-1) >> 1
    if (heap[parent].f <= item.f) break
    heap[k] = heap[parent]
    k = parent
  }
  heap[k] = item
}
function pop(heap) {
  const first = heap[0], last = heap.pop()
  if (!heap.length) return first
  let i = 0
  while (i*2+1 < heap.length) {
    let j = i*2+1
    if (j+1 < heap.length && heap[j+1].f < heap[j].f) j++
    if (last.f <= heap[j].f) break
    heap[i] = heap[j]
    i = j
  }
  heap[i] = last
  return first
}

const steps = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
function search(clear, start, goal, step, budget) {
  const heap = [start], visited = new Map([[0,start]])
  while (heap.length && budget-- > 0) {
    const cur = pop(heap)
    if (cur !== visited.get(cur.key)) continue
    cur.closed = true
    if (Math.abs(cur.x - goal.x) <= step*2 && Math.abs(cur.z - goal.z) <= step*2 &&
      clear(cur.x,cur.z,goal.x,goal.z)) {
      const path = [goal]
      for (let p = cur; p; p = p.prev) path.push(p)
      return smooth(clear,path.reverse())
    }
    for (let dir = 0; dir < steps.length; dir++) {
      const move = steps[dir], i = cur.i+move[0], j = cur.j+move[1]
      const key = i + 32768*j
      const old = visited.get(key)
      if (old?.closed) continue
      const x = start.x + i*step, z = start.z + j*step
      let g = cur.g + (dir < 4 ? step : step*Math.SQRT2)
      if (old && old.g <= g) continue
      if (!clear(cur.x,cur.z,x,z)) continue
      if (lane(x,z)) g += step*1.2
      if (old && old.g <= g) continue
      const dx = Math.abs(goal.x-x), dz = Math.abs(goal.z-z)
      const h = Math.max(dx,dz) + (Math.SQRT2-1)*Math.min(dx,dz)
      const node = { x,z,i,j,key,g,f:g + 1.14*h,prev:cur,closed:false }
      visited.set(key,node)
      push(heap,node)
    }
  }
  return []
}

// 粗网格用于跨城区，窄巷、出入口和路边小品按需要在细网格重试。只返回经过实际扫掠检查的折线。
function planSegment(sx, sz, tx, tz, clear) {
  const start = { x:sx, z:sz, i:0, j:0, key:0, g:0 }
  const goal = { x:tx, z:tz }
  const along = boulevard(clear,start,goal)
  if (along) return along
  if (shortcut(clear,start,goal)) return [[tx,tz]]
  const dist = Math.hypot(tx-sx,tz-sz)
  const sizes = dist > 80 ? [2,1,.5] : dist > 20 ? [1,.5,.25] : [.5,.25]
  for (const step of sizes) {
    const path = search(clear,start,goal,step,16000)
    if (path.length) return path
    // 长线网格以起点为锚。有些店门落在一排建筑间的窄缝，换到门口反向展开即可对齐。
    const back = search(clear,{...goal, i:0,j:0,key:0,g:0},start,step,16000)
    if (back.length) {
      back.pop()
      back.reverse()
      back.push([tx,tz])
      return back
    }
  }
  return []
}

// 福华三路中点是地下通道，地面带路取真实过街折线。保留各节点，
// 尤其是中心五路东侧横道中间的转折，后续简化不能把它重新拉直。
const fuhuaPaths=fuhuaWalks.map(c=>{
  const at=v=>mainPoint(c.atOffset(v),v).map(u=>u/5)
  return [at(-15.54),...c.points.slice(1,-1).map(p=>p.map(u=>u/5)),at(28.3)]
})
function plan(sx,sz,tx,tz,clear) {
  if(Math.min(sz,tz)<-43 && Math.max(sz,tz)>-40 && Math.abs(sz-tz)>5) {
    const crossX=sx+(tx-sx)*(-41.7-sz)/(tz-sz)
    const side=(x,z)=>z*5-medianZ(x*5)
    const direction=sz<tz?1:-1
    if(Math.abs(crossX)<48 && side(sx,sz)*direction< -14 && side(tx,tz)*direction>14) {
      const cost=path=>Math.hypot(sx-path[0][0],sz-path[0][1])+
        Math.hypot(tx-path.at(-1)[0],tz-path.at(-1)[1])
      const choices=fuhuaPaths.map(p=>direction>0?p:p.slice().reverse()).sort((a,b)=>cost(a)-cost(b))
      for(const path of choices) {
        if(!path.every((p,i)=>!i || clear(...path[i-1],...p))) continue
        const before=planSegment(sx,sz,...path[0],clear)
        if(!before.length) continue
        const after=planSegment(...path.at(-1),tx,tz,clear)
        if(after.length) return [...before,...path.slice(1).map(p=>p.slice()),...after]
      }
    }
  }
  return planSegment(sx,sz,tx,tz,clear)
}

export function buildRoute(grid, sx, sz, tx, tz, r, extra) {
  if (!inBounds(sx,sz) || !inBounds(tx,tz) || !walkable(sx,sz) || !walkable(tx,tz)) return []
  if (grid.at(sx,sz,r,0) || grid.at(tx,tz,r,0) || (extra && (!extra(sx,sz) || !extra(tx,tz)))) return []
  // 地形格边保留转弯余量。起终点可贴到门边，内部拐点必须让出一小步。
  const endpoint = (x,z) => (x === sx && z === sz) || (x === tx && z === tz)
  const clear = (x,z,u,v) => {
    if (!clearPath(grid,x,z,u,v,r,null)) return false
    const a = endpoint(x,z) ? 0 : .04, b = endpoint(u,v) ? 0 : .04
    if (!a && !b) return true
    const i = Math.sign(v-z), j = Math.sign(x-u)
    return terrainClear(x+a*i,z+a*j,u+b*i,v+b*j) && terrainClear(x-a*i,z-a*j,u-b*i,v-b*j)
  }
  const path = plan(sx,sz,tx,tz,clear)
  // 停车位置可能改变，先对完整折线检查一次；只有确实受阻的路线才需要逐格查询临时障碍。
  if (extra) {
    let x = sx, z = sz
    for (const [u,v] of path) {
      if (!extraClear(x,z,u,v,extra)) {
        return plan(sx,sz,tx,tz,(a,b,c,d) => clear(a,b,c,d) && extraClear(a,b,c,d,extra))
      }
      x = u
      z = v
    }
  }
  return path
}
