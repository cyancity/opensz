import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'

// 输入为东向 x、南向 z 的米制轮廓。OSM 本体和 building:part 可能共享部分或整条边。
// 统一绕向后，只有「所在直线、方向、沿线范围、高度范围」都重合的墙才会互相遮盖。
const EPS = 1e-7
const cross = (a,b,p) => (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0])
const equal = (a,b) => a[0] === b[0] && a[1] === b[1]
function area2(p) {
  let sum = 0
  for (let i = 2; i < p.length; i++) sum += cross(p[0],p[i-1],p[i])
  return sum
}

function ringOf(p) {
  const ring = []
  for (const q of p) {
    if (ring.length && equal(q,ring.at(-1))) continue
    ring.push(q)
  }
  if (ring.length > 1 && equal(ring[0],ring.at(-1))) ring.pop()
  if (area2(ring) < 0) ring.reverse()
  return ring
}

// OSM 精度为分米。用整数毫米约分方向向量，避免浮点斜率误分桶；不把隔街或反向墙误合并。
function lineKey(a,b) {
  const x = Math.round(a[0]*1000), z = Math.round(a[1]*1000)
  const dx = Math.round(b[0]*1000)-x, dz = Math.round(b[1]*1000)-z
  let m = Math.abs(dx), n = Math.abs(dz)
  while (n) { const r = m%n; m = n; n = r }
  if (!m) return null
  const u = dx/m, v = dz/m
  return u+','+v+','+(u*z-v*x)
}

// 在立面自身的平面上做矩形差集，保留被遮挡范围上下和左右的独立部分。
function subtractWall(pieces, cover) {
  const out = []
  for (const part of pieces) {
    const {s,t,baseM,h} = part
    const l = Math.max(s,cover.s), r = Math.min(t,cover.t)
    const bottom = Math.max(baseM,cover.baseM), top = Math.min(h,cover.h)
    if (r-l <= EPS || top-bottom <= EPS) {
      out.push(part)
      continue
    }
    if (l-s > EPS) out.push({s,t:l,baseM,h})
    if (t-r > EPS) out.push({s:r,t,baseM,h})
    if (bottom-baseM > EPS) out.push({s:l,t:r,baseM,h:bottom})
    if (h-top > EPS) out.push({s:l,t:r,baseM:top,h})
  }
  return out
}

function addWall(lines, row, a, b) {
  const key = lineKey(a,b)
  if (!key) return
  const k = Math.abs(a[0]-b[0]) >= Math.abs(a[1]-b[1]) ? 0 : 1
  const sign = Math.sign(b[k]-a[k])
  const s = a[k]*sign, t = b[k]*sign
  const whole = {s,t,baseM:row.baseM,h:row.h}
  const prior = lines.get(key)
  if (!prior) {
    lines.set(key,[whole])
    row.walls.push({a,b,baseM:row.baseM,h:row.h})
    return
  }
  let pieces = [whole]
  for (const w of prior) {
    if (!pieces.length) break
    pieces = subtractWall(pieces,w)
  }
  prior.push(whole)
  const at = u => {
    if (u === s) return a
    if (u === t) return b
    const f = (u-s)/(t-s)
    return [a[0]+f*(b[0]-a[0]), a[1]+f*(b[1]-a[1])]
  }
  for (const p of pieces) row.walls.push({a:at(p.s), b:at(p.t), baseM:p.baseM,h:p.h})
}

function bounds(p) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const q of p) {
    x0 = Math.min(x0,q[0]); x1 = Math.max(x1,q[0])
    z0 = Math.min(z0,q[1]); z1 = Math.max(z1,q[1])
  }
  return {x0,x1,z0,z1}
}
const overlaps = (a,b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0

// 楼板先三角化，再逐条裁剪边分出凸片。塔楼压在裙楼上时仅去掉相接的内部面；
// 伸出裙楼的悬挑底面、外露屋顶和凹轮廓中的天井均保留。
function subtractTriangle(poly, tri, out) {
  let inside = poly
  const before = out.length
  for (let k = 0; k < 3; k++) {
    const a = tri[k], b = tri[(k+1)%3]
    const keep = [], outside = []
    let p = inside.at(-1), d = cross(a,b,p)
    if (Math.abs(d) <= EPS) d = 0
    for (const q of inside) {
      let e = cross(a,b,q)
      if (Math.abs(e) <= EPS) e = 0
      if (d*e < 0) {
        const t = d/(d-e)
        const cut = [p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]
        outside.push(cut)
        keep.push(cut)
      }
      if (e >= 0) keep.push(q)
      if (e <= 0) outside.push(q)
      p = q
      d = e
    }
    if (area2(keep) <= EPS) {
      out.length = before
      out.push(poly)
      return
    }
    if (area2(outside) > EPS) out.push(outside)
    inside = keep
  }
}
function subtractSurface(polys, triangles) {
  for (const tri of triangles) {
    if (!polys.length) break
    const box = bounds(tri), next = []
    for (const poly of polys) {
      if (overlaps(box,bounds(poly))) subtractTriangle(poly,tri,next)
      else next.push(poly)
    }
    polys = next
  }
  return polys
}

function addCaps(cells, row, ring, id) {
  const faces = ShapeUtils.triangulateShape(ring.map(p => new Vector2(p[0],p[1])),[])
  const triangles = []
  for (const [a,b,c] of faces) {
    const tri = [ring[a],ring[b],ring[c]]
    const area = area2(tri)
    if (Math.abs(area) < EPS) continue
    if (area < 0) tri.reverse()
    triangles.push(tri)
  }
  row.roof = row.floor = triangles
  const entry = { row, triangles, ...bounds(ring), seen:-1 }
  for (let i = Math.floor(entry.x0/64); i <= Math.floor(entry.x1/64); i++) {
    for (let j = Math.floor(entry.z0/64); j <= Math.floor(entry.z1/64); j++) {
      const key = i+j*16384
      let bin = cells.get(key)
      if (!bin) cells.set(key, bin = [])
      for (const prev of bin) {
        if (prev.seen === id) continue
        prev.seen = id
        if (!overlaps(entry,prev)) continue
        const other = prev.row
        if (Math.abs(row.baseM-other.baseM) < EPS) row.floor = subtractSurface(row.floor,prev.triangles)
        if (Math.abs(row.h-other.h) < EPS) row.roof = subtractSurface(row.roof,prev.triangles)
        // 按顶部标高升序处理，当前楼的底板只可能与先前楼的屋面贴合。
        if (Math.abs(row.baseM-other.h) < EPS) {
          row.floor = subtractSurface(row.floor,prev.triangles)
          other.roof = subtractSurface(other.roof,triangles)
        }
      }
      bin.push(entry)
    }
  }
}

// 传入参与渲染的 resolveLandmarkHeights 结果，h 是绝对顶部标高。输出顺序、来源和原始点不变。
export function clipFacadeEdges(buildings) {
  const rows = buildings.map(b => ({ ...b, baseM:b.baseM ?? 0, walls:[], roof:[], floor:[] }))
  const lines = new Map(), cells = new Map()
  const order = rows.slice().sort((a,b) => a.h-b.h || a.baseM-b.baseM)
  for (let id = 0; id < order.length; id++) {
    const row = order[id]
    if (!Number.isFinite(row.h) || !(row.h-row.baseM > EPS) || !row.p?.length) continue
    const ring = ringOf(row.p)
    if (ring.length < 3 || area2(ring) <= EPS) continue
    for (let i = 0; i < ring.length; i++) addWall(lines,row,ring[i],ring[(i+1)%ring.length])
    addCaps(cells,row,ring,id)
  }
  return rows
}

// 生成与原无倒角 ExtrudeGeometry 相同的非索引 position / normal / uv，直接参与原有材质合批。
export function buildFacadeGeometry(row, scale = .2) {
  const positions = [], normals = [], uv = []
  function caps(polys, y, up) {
    for (const p of polys) for (let j = 2; j < p.length; j++) {
      const a = p[0], b = p[up ? j : j-1], c = p[up ? j-1 : j]
      // 交点在远离原点时可能舍入为相同的 GPU 顶点，在最终精度下剔除零面积碎片。
      const ax = Math.fround(a[0]*scale), az = Math.fround(a[1]*scale)
      const bx = Math.fround(b[0]*scale), bz = Math.fround(b[1]*scale)
      const cx = Math.fround(c[0]*scale), cz = Math.fround(c[1]*scale)
      const winding = (bx-ax)*(cz-az) - (bz-az)*(cx-ax)
      if (up ? winding >= 0 : winding <= 0) continue
      for (const q of [a,b,c]) {
        positions.push(q[0]*scale,y*scale,q[1]*scale)
        normals.push(0,up ? 1 : -1,0)
        uv.push(q[0]*scale,-q[1]*scale)
      }
    }
  }
  caps(row.floor,row.baseM,false)
  caps(row.roof,row.h,true)
  const capCount = positions.length/3
  for (const {a,b,baseM,h} of row.walls) {
    const x = a[0]*scale, z = a[1]*scale, u = b[0]*scale, v = b[1]*scale
    const lo = baseM*scale, hi = h*scale, len = Math.hypot(u-x,v-z)
    if (Math.fround(lo) === Math.fround(hi) ||
        (Math.fround(x) === Math.fround(u) && Math.fround(z) === Math.fround(v))) continue
    const nx = (v-z)/len, nz = (x-u)/len
    positions.push(u,lo,v, x,lo,z, u,hi,v, x,lo,z, x,hi,z, u,hi,v)
    for (let i = 0; i < 6; i++) normals.push(nx,0,nz)
    const horizontal = Math.abs(z-v) < Math.abs(x-u)
    const s = horizontal ? x : -z, t = horizontal ? u : -v
    const top = 1-hi+row.baseM*scale, bottom = 1-lo+row.baseM*scale
    uv.push(t,bottom,s,bottom,t,top,s,bottom,s,top,t,top)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('normal',new Float32BufferAttribute(normals,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.addGroup(0,capCount,0)
  geo.addGroup(capCount,positions.length/3-capCount,1)
  return geo
}
