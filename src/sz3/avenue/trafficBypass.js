// For a persistent obstruction, share the remaining width between the
// lanes. Try every possible split (cars passing left vs. right), keeping the
// one with the least lateral displacement. Never force a path through a kerb.
const temp = new Float64Array(4)
const sample = {}
function plan(track, road, x, z, hw, hl, yaw, dir, edge=road.edge) {
  const {centres,radii}=road
  const last=centres.length-1
  const p = road.laneAt(x, dir, last*.5, sample)
  const side = -(x - p.x) * Math.cos(p.yaw) + (z - p.z) * Math.sin(p.yaw)
  const r = hw * Math.abs(Math.cos(p.yaw - yaw)) + hl * Math.abs(Math.sin(p.yaw - yaw))
  if (Math.abs(side) > edge + r) return
  const base = dir > 0 ? 4 : 0
  let cost = Infinity, pair = -1
  // A car left perpendicular to the avenue may take up two lanes. If all
  // columns won't fit, route one pair through a shared, alternating queue.
  for (let join = -1; join < last; join++) {
    if (join === 0 && cost < Infinity) break
    const gap = join < 0 ? 0.062 : 0.043
    for (let split = 0; split <= centres.length; split++) {
      if (join >= 0 && split === join + 1) continue
      let left = side - r - 0.064, right = side + r + 0.064
      let delta = 0
      for (let i = split - 1; i >= 0; i--) {
        const same = i === join
        const target = same ? centres[i + 1] + temp[i + 1] : Math.min(centres[i], left - radii[i])
        temp[i] = target - centres[i]
        if (!same) left = target - radii[i] - gap
        delta += temp[i] * temp[i]
      }
      for (let i = split; i <= last; i++) {
        const same = i > 0 && i === join + 1
        const w = i === join ? radii[i + 1] : radii[i]
        const target = same ? centres[i - 1] + temp[i - 1] : Math.max(centres[i], right + w)
        temp[i] = target - centres[i]
        if (!same) right = target + w + gap
        delta += temp[i] * temp[i]
      }
      if (centres[0] + temp[0] - radii[0] < -edge + 0.036 ||
          centres[last] + temp[last] + radii[last] > edge - 0.036 || delta >= cost) continue
      cost = delta
      pair = join
      track.offsets.set(temp, base)
    }
  }
  if (pair >= 0) {
    track.peer[base + pair] = pair + 1
    track.peer[base + pair + 1] = pair
  }
  // 三车道上横置的车辆有时只能借少量路肩绕过，仍限定在本方向的路幅内。
  if(cost===Infinity && road.reserveEdge>edge) plan(track,road,x,z,hw,hl,yaw,dir,road.reserveEdge)
}

export function makeTracks() {
  return Array.from({ length: 10 }, () => ({
    epoch: -1, offsets: new Float64Array(8), peer: new Int8Array(8), owner: [null, null], turn: [-1, -1],
  }))
}

// Reserve a short one-car pinch point. During the initial transition, let
// any traffic already in the receiving lane clear before the adjacent queue.
function reserve(flow, track, dir) {
  const k = dir > 0 ? 1 : 0
  const base = k * 4
  const old = track.owner[k]
  if (old && (track.x - old.x) * dir > -1.85 && (track.x - old.x) * dir < 12) return
  track.owner[k] = null
  let best = Infinity
  let next = -1
  for (const row of flow.lanes) {
    if (row.dir !== dir || track.peer[base + row.lane] < 0) continue
    const offset = Math.abs(track.offsets[base + row.lane])
    let nearest = Infinity, first = null
    for (const c of row.cars) {
      const d = (track.x - c.x) * dir
      if (d <= -1.85 || d >= 12 || d >= nearest) continue
      nearest = d
      first = c
    }
    if (!first) continue
    const score = nearest < 8 ? nearest * 0.5 + offset * 1.35 :
      nearest - (track.turn[k] === row.lane ? 1 : 0)
    if (score >= best) continue
    best = score
    track.owner[k] = first
    next = track.peer[base + row.lane]
  }
  track.turn[k] = next
}

export function trackObstacle(flow, id, x, z, w, h, yaw) {
  const track = flow.tracks[id]
  if (!track) return null
  if (track.since === undefined || track.epoch !== flow.epoch - 1 || Math.abs(track.x - x) > 0.083 ||
      Math.abs(track.z - z) > 0.083 || Math.abs(track.yaw - yaw) > 0.1) {
    track.since = flow.time
    track.x = x; track.z = z; track.yaw = yaw
    track.ready = false
  }
  track.epoch = flow.epoch
  if (!track.ready && flow.time - track.since > 6.5) {
    track.offsets.fill(0)
    track.peer.fill(-1)
    track.owner.fill(null)
    plan(track, flow.road, x, z, w, h, yaw, -1)
    plan(track, flow.road, x, z, w, h, yaw, 1)
    track.ready = true
  }
  if (track.ready) {
    if (track.peer[0] >= 0 || track.peer[2] >= 0) reserve(flow, track, -1)
    if (track.peer[4] >= 0 || track.peer[6] >= 0) reserve(flow, track, 1)
  }
  return track.ready ? track : null
}
