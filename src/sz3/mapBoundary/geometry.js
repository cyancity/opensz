// 分片和场景边界都用 u。边缘分片可能只含越界的建筑或树冠。
export function buildBoundary(manifest) {
  const { tileSize: size, tiles, bounds, preview } = manifest ?? {}
  if (preview || !Number.isFinite(size) || size <= 0 || !Array.isArray(tiles)) return null
  // 兼容只裁剪一个方向的清单，未给出的边界由分片自身限定。
  if (bounds && ![bounds.xmin,bounds.xmax,bounds.zmin,bounds.zmax]
    .every(value => value == null || Number.isFinite(value))) return null
  const cells = new Map()
  const key = (ix, iz) => ix + '_' + iz
  for (const tile of tiles) {
    const { ix, iz } = tile ?? {}
    if (!Number.isSafeInteger(ix) || !Number.isSafeInteger(iz)) return null
    const x = Math.max(ix * size, bounds?.xmin ?? -Infinity)
    const z = Math.max(iz * size, bounds?.zmin ?? -Infinity)
    const u = Math.min((ix + 1) * size, bounds?.xmax ?? Infinity)
    const v = Math.min((iz + 1) * size, bounds?.zmax ?? Infinity)
    if (x < u && z < v) {
      if (![x,z,u,v].every(Number.isFinite)) return null
      cells.set(key(ix, iz), { ix, iz, x, z, u, v })
    }
  }
  if (!cells.size) return null

  // 遮罩按行合并相邻格。只对没有邻居的边描线，内洞和离岛也保留。
  const { rows, addEdge, finish } = outline()
  for (const { ix, iz, x, z, u, v } of [...cells.values()].sort((a,b) => a.iz-b.iz || a.ix-b.ix)) {
    const last = rows.at(-1)
    if (last && last[1] === z && last[2] === x) last[2] = u
    else rows.push([x, z, u, v])
    if (!cells.has(key(ix-1, iz))) addEdge(x, z, x, v, -1)
    if (!cells.has(key(ix+1, iz))) addEdge(u, z, u, v, 1)
    if (!cells.has(key(ix, iz-1))) addEdge(x, z, u, z, -1)
    if (!cells.has(key(ix, iz+1))) addEdge(x, v, u, v, 1)
  }
  return finish()
}

export function rectangleBoundary(bounds) {
  const {xmin:x, xmax:u, zmin:z, zmax:v} = bounds ?? {}
  if (![x,z,u,v].every(Number.isFinite) || x >= u || z >= v) return null
  const { rows, addEdge, finish } = outline()
  rows.push([x,z,u,v])
  addEdge(x,z,x,v,-1)
  addEdge(u,z,u,v,1)
  addEdge(x,z,u,z,-1)
  addEdge(x,v,u,v,1)
  return finish()
}

// 每条水平/垂直线上的区间互不重叠。按行、列的生成顺序已按起点排序。
function outline() {
  const rows = [], edges = [], vertical = new Map(), horizontal = new Map()
  function addEdge(x,z,u,v,sign) {
    edges.push([x,z,u,v])
    const axis = x === u ? vertical : horizontal
    const at = x === u ? x : z
    if (!axis.has(at)) axis.set(at, {at, spans:[]})
    axis.get(at).spans.push({lo:x === u ? z : x, hi:x === u ? v : u, sign})
  }
  function finish() {
    const bands = []
    for (const [x,z,u,v] of rows) {
      if (bands.at(-1)?.lo !== z) bands.push({lo:z, hi:v, spans:[]})
      bands.at(-1).spans.push({lo:x, hi:u})
    }
    const lines = map => [...map.values()].sort((a,b) => a.at-b.at)
    return indexBoundary(rows,edges,bands,[lines(vertical),lines(horizontal)])
  }
  return {rows,addEdge,finish}
}

// 找到第一个右端点 >= p 的区间。最近区间只可能是它或前一个。
function lowerBound(spans,p,field='hi') {
  let lo = 0, hi = spans.length
  while (lo < hi) {
    const mid = (lo+hi) >>> 1
    if (spans[mid][field] < p) lo = mid+1
    else hi = mid
  }
  return lo
}

function indexBoundary(rows,edges,bands,axes) {
  function contains(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false
    // 分片闭区间。在水平接缝上，两侧都可能包含此点。
    for (let i=lowerBound(bands,z); i<bands.length && bands[i].lo<=z; i++) {
      const spans = bands[i].spans
      const j = lowerBound(spans,x)
      if (j < spans.length && spans[j].lo <= x) return true
    }
    return false
  }

  // 每条支撑线最多取一个候选，当前 21×9 格城市场景至多 22+10 条线。
  // 不随查询半径或玩家离场距离扩圈。传入半径时命中即可提前返回。
  function search(x,z,radius) {
    const probe = radius !== undefined
    let best = probe ? radius*radius : Infinity
    let dx = 0, dz = 0
    for (let axis=0; axis<2; axis++) {
      const lines = axes[axis], p = axis ? z : x, q = axis ? x : z
      // 从两侧较近的线开始，剩余线距离下界超过最优值时停止。
      let right = lowerBound(lines,p,'at'), left = right-1
      while (left >= 0 || right < lines.length) {
        const takeLeft = right === lines.length || (left >= 0 && p-lines[left].at <= lines[right].at-p)
        const {at,spans} = lines[takeLeft ? left-- : right++]
        const gap = at-p
        if (gap*gap > best) break
        const j = lowerBound(spans,q)
        const span = j === spans.length || (j > 0 && q-spans[j-1].hi <= spans[j].lo-q)
          ? spans[j-1] : spans[j]
        const along = Math.max(span.lo,Math.min(span.hi,q))-q
        const d2 = gap*gap + along*along
        if (d2 > best) continue
        if (probe) return true
        if (d2 === 0) {
          if (best !== 0) dx = dz = 0
          // 两岛仅角点相接时，按已选 x 方向取同侧水平边，避免指向另一座岛。
          if (axis) dz = dx > 0 && spans[j+1]?.lo === q ? spans[j+1].sign : span.sign
          else dx = span.sign
        } else if (d2 < best) {
          dx = axis ? along : gap
          dz = axis ? gap : along
        }
        best = d2
      }
    }
    if (probe) return false
    const inside = contains(x,z)
    const distance = Math.sqrt(best)
    // 在外侧将指向最近点的向量翻转。恰在角点则取相邻边外法向的平分线。
    const factor = distance ? (inside ? 1 : -1)/distance : 1/Math.hypot(dx,dz)
    return {inside, distance, nx:dx*factor || 0, nz:dz*factor || 0}
  }
  function within(x,z,radius) {
    return Number.isFinite(x) && Number.isFinite(z) && radius >= 0 && search(x,z,radius)
  }
  function nearest(x,z) {
    return Number.isFinite(x) && Number.isFinite(z) ? search(x,z) : null
  }
  return { rows, edges, contains, within, nearest }
}
