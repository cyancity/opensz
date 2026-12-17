// XZ 平面上的圆盘与拉伸多边形。只给静态物件建一次 4u 网格，移动时不分配射线或 Box3。
const CELL = 4
const key = (i, j) => i + j * 4096
const cell = x => Math.floor(x / CELL)

// Only designated ground features yield. A low wall, seat or post stays solid.
// Motorcycles keep their existing avenue planting behaviour.
export function canRideOver(shape, bike = false) {
  return !shape.r && shape.base === 0 &&
    (!!shape.planting || (!bike && !!shape.rideOver))
}

function overlaps(s, x, z, r) {
  if (s.r) {
    const u = x - s.x, v = z - s.z
    return u*u + v*v <= (r + s.r) ** 2
  }
  if (s.rect) {
    const u = Math.max(s.x0 - x, x - s.x1, 0)
    const v = Math.max(s.z0 - z, z - s.z1, 0)
    return u*u + v*v <= r*r
  }
  let inside = false
  const p = s.p
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], az = p[j][1], ex = p[i][0] - ax, ez = p[i][1] - az
    if ((az > z) !== (p[i][1] > z) && x < ax + (z - az) * ex / ez) inside = !inside
    const px = x - ax, pz = z - az, l2 = ex*ex + ez*ez
    const t = l2 ? Math.max(0, Math.min(1, (px*ex + pz*ez) / l2)) : 0
    const u = px - t*ex, v = pz - t*ez
    if (u*u + v*v <= r*r) return true
  }
  return inside
}

// 解 |p + t·d|² = r²。t 限于 [0,end]，没有命中时保留已有上界。
function diskCast(px, pz, dx, dz, d2, r, end) {
  const c = px*px + pz*pz - r*r
  if (c <= 0) return 0
  const b = px*dx + pz*dz
  if (b >= 0) return end
  const disc = b*b - d2*c
  return disc < 0 ? end : Math.min(end, c / (Math.sqrt(disc) - b))
}

// 先把线段裁到物体竖直范围，再对每条边扫圆。顶点按圆弧处理，凹楼角不会被填平。
function cast(s, x, z, dx, dz, d2, r, y, dy, limit) {
  let start = 0, end = limit
  if (dy > 0) {
    start = Math.max(0, (s.base - y) / dy)
    end = Math.min(limit, (s.top - y) / dy)
  } else if (dy < 0) {
    start = Math.max(0, (s.top - y) / dy)
    end = Math.min(limit, (s.base - y) / dy)
  }
  if (end < start) return limit
  x += start * dx
  z += start * dz
  const remaining = end - start
  let hit = remaining
  if (overlaps(s, x, z, r)) return start
  if (!d2 || !remaining) return limit
  if (s.r) {
    hit = diskCast(x - s.x, z - s.z, dx, dz, d2, r + s.r, remaining)
  } else {
    const p = s.p
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ax = p[j][0], az = p[j][1], ex = p[i][0] - ax, ez = p[i][1] - az
      const u = x - ax, v = z - az
      hit = diskCast(u, v, dx, dz, d2, r, hit)
      const side = ex*v - ez*u, vel = ex*dz - ez*dx
      if (side * vel >= 0) continue
      const e2 = ex*ex + ez*ez
      const t = ((side > 0 ? r : -r) * Math.sqrt(e2) - side) / vel
      if (t < 0 || t >= hit) continue
      const along = ex * (u + dx*t) + ez * (v + dz*t)
      if (along >= 0 && along <= e2) hit = t
    }
  }
  return hit < remaining ? start + hit : limit
}

// Reuse the exact circle/edge cast after the caller has selected a small
// set of shapes by height. Coordinates may be either world or car local.
export function castPlanar(shape,ax,az,bx,bz,r,limit=1){
  const dx=bx-ax,dz=bz-az
  return cast(shape,ax,az,dx,dz,dx*dx+dz*dz,r,0,0,limit)
}

export class CollisionGrid {
  cells = new Map()
  count = 0
  stamp = 0

  // 注册和注销都只访问覆盖到的格子。返回的对象可以直接交给 remove。
  insert(s) {
    s.seen = 0
    for (let j = cell(s.z0); j <= cell(s.z1); j++) {
      for (let i = cell(s.x0); i <= cell(s.x1); i++) {
        const k = key(i, j)
        let items = this.cells.get(k)
        if (!items) this.cells.set(k, items = [])
        items.push(s)
      }
    }
    this.count++
    return s
  }

  remove(s) {
    if (s.removed) return
    s.removed = true
    this.count--
    for (let j = cell(s.z0); j <= cell(s.z1); j++) {
      for (let i = cell(s.x0); i <= cell(s.x1); i++) {
        const k = key(i, j), items = this.cells.get(k)
        items.splice(items.indexOf(s), 1)
        if (!items.length) this.cells.delete(k)
      }
    }
  }

  pole(x, z, r, top, base = 0) {
    return this.insert({ x0: x-r, x1: x+r, z0: z-r, z1: z+r, x, z, r, top, base })
  }

  polygon(p, top, base = 0, rect = false) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (const [x,z] of p) {
      x0 = Math.min(x, x0); x1 = Math.max(x, x1)
      z0 = Math.min(z, z0); z1 = Math.max(z, z1)
    }
    return this.insert({ x0, x1, z0, z1, p, rect, top, base })
  }

  box(x, z, w, d, top, yaw = 0, base = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const u = c*w/2, v = -s*w/2, a = s*d/2, b = c*d/2
    return this.polygon([
      [x-u-a, z-v-b], [x+u-a, z+v-b], [x+u+a, z+v+b], [x-u+a, z-v+b],
    ], top, base, yaw === 0)
  }

  // One broad phase for a whole swept body, including its rotation.
  // The caller owns the array but must treat the shape references as read-only.
  collect(out,x0,z0,x1,z1,low,high){
    out.length=0
    const id=++this.stamp
    for(let j=cell(z0);j<=cell(z1);j++)for(let i=cell(x0);i<=cell(x1);i++){
      const list=this.cells.get(key(i,j))
      if(!list)continue
      for(let n=0;n<list.length;n++){
        const s=list[n]
        if(s.seen===id)continue
        s.seen=id
        if(s.top<=low||s.base>=high||s.x1<x0||s.x0>x1||s.z1<z0||s.z0>z1)continue
        out.push(s)
      }
    }
    return out
  }

  // support=true 查询当前位置脚下的最高低障碍面，正常移动查询遇到第一处碰撞即返回。
  at(x, z, r, foot, support = false) {
    let height = 0
    for (let j = cell(z-r); j <= cell(z+r); j++) {
      for (let i = cell(x-r); i <= cell(x+r); i++) {
        const items = this.cells.get(key(i, j))
        if (!items) continue
        for (let n = 0; n < items.length; n++) {
          const s = items[n]
          if (support ? (s.top > foot || s.top <= height || s.base > 0) : (foot < s.base || foot >= s.top)) continue
          if (x+r < s.x0 || x-r > s.x1 || z+r < s.z0 || z-r > s.z1) continue
          if (overlaps(s, x, z, r)) {
            if (!support) return true
            height = s.top
          }
        }
      }
    }
    return support ? height : false
  }

  sweep(ax, az, bx, bz, r, y, endY, contact = null, layer = 0) {
    if (contact) contact.shape = null
    const dx = bx - ax, dz = bz - az, d2 = dx*dx + dz*dz
    const x0 = Math.min(ax, bx) - r, z0 = Math.min(az, bz) - r
    const x1 = Math.max(ax, bx) + r, z1 = Math.max(az, bz) + r
    const y0 = Math.min(y, endY), y1 = Math.max(y, endY)
    // 长线只遍历穿过的格子。对大楼一次求交即可，使用序号消除来自相邻格子的重复项。
    const slices = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / CELL))
    const id = ++this.stamp
    let hit = 1, x = ax, z = az
    for (let k = 1; k <= slices && k-1 < hit*slices; k++) {
      const xx = k === slices ? bx : ax + dx*(k/slices)
      const zz = k === slices ? bz : az + dz*(k/slices)
      const i0 = cell(Math.min(x, xx) - r), i1 = cell(Math.max(x, xx) + r)
      const j0 = cell(Math.min(z, zz) - r), j1 = cell(Math.max(z, zz) + r)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const items = this.cells.get(key(i, j))
        if (!items) continue
        for (let n = 0; n < items.length; n++) {
          const s = items[n]
          if (layer && canRideOver(s) !== (layer===2)) continue
          if (s.seen === id) continue
          s.seen = id
          if (x1 < s.x0 || x0 > s.x1 || z1 < s.z0 || z0 > s.z1 || y1 < s.base || y0 >= s.top) continue
          const fraction = cast(s, ax, az, dx, dz, d2, r, y, endY-y, hit)
          if (contact && fraction < hit) contact.shape = s
          hit = fraction
          if (hit === 0) return 0
        }
      }
      x = xx
      z = zz
    }
    return hit
  }
}
