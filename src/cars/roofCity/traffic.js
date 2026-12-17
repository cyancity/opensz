import * as T from 'three'
import { prefab, shade, unlit } from './shapes.js'
import { roads, crossings, half, extent, seeded } from './streets.js'
import { pedestrians } from './pedestrians.js'
import { uploadPrefix } from './visibility.js'

// Both the signal heads and the car-following model use this clock. A short
// all-red interval lets a vehicle committed on amber clear the junction.
export function phase(seconds, ns) {
  const t = (seconds + (ns ? 0 : 18)) % 36
  return t < 11.5 ? 2 : t < 14 ? 1 : 0
}
const paints = [0xedece6, 0xe9e8ed, 0x7c90a4, 0x222f43, 0xd34742, 0x224766, 0x9699a6, 0xf2f0e8, 0x485163, 0x1b2333]
export function makeLanes() {
  const rand = seeded(809), lanes = []
  const counts = [0,0,0,0] // commuter car, SUV, blue EV taxi, city bus
  let cars = 0, buses = 0
  for (const r of roads) {
    if (r.key === 'access') continue
    for (const sign of [-1, 1]) for (let lane = 0; lane < r.lanes; lane++) {
      const stops = crossings(r).filter(s => s.key !== 'access').map(s => sign * s.at - half(s) - 3.8).sort((a, b) => a - b)
      const n = Math.floor(11 + rand() * 6)
      const offset = r.median + (lane + .5) * r.lane
      const speed = 13.8 - .72 * lane + rand()
      const start = rand() * .95
      const vehicles = []
      for (let i = 0; i < n; i++) {
        const bus = lane === r.lanes - 1 && i % 6 === 1
        const kind = bus ? 3 : cars % 7 === 1 ? 2 : cars % 3 === 2 ? 1 : 0
        const paint = bus ? (rand() < .5 ? 0x39bdaf : 0x3e89ca) : paints[Math.floor(rand() * paints.length)]
        vehicles.push({
          kind, bus, paint: kind === 2 ? 0xeceff3 : paint, index: counts[kind]++, half: bus ? 5.1 : 2.22,
          u: extent - (i + start) * (2 * extent / n),
          v: speed, top: speed * (.88 + .16 * rand()), committed: null
        })
        if (bus) buses++
        else cars++
      }
      lanes.push({ r, sign, offset, stops, vehicles, last: 0 })
    }
  }
  return { lanes, cars, buses, counts }
}

export function advance(lanes, time, dt) {
  for (let j = 0; j < lanes.length; j++) {
    const { r, vehicles, stops } = lanes[j]
    const lights = phase(time, r.ns)
    const amber = lights === 1 && lanes[j].last === 2
    lanes[j].last = lights
    for (let i = 0; i < vehicles.length; i++) {
      const car = vehicles[i]
      const front = vehicles[i ? i - 1 : vehicles.length - 1]
      const gap = front.u + (i ? 0 : 2 * extent) - front.half - car.u - car.half - 1.45
      let limit = gap
      // Brake for the next junction only. The lead car in another lane must
      // never make this lane stop halfway across the intersection.
      if (lights !== 2) {
        for (let k = 0; k < stops.length; k++) {
          const delta = stops[k] - car.u - car.half
          if (delta < -.001 || car.committed === stops[k]) continue
          if (amber && car.v > .5 && delta < car.v * car.v / 8.5) {
            car.committed = stops[k]
            continue
          }
          limit = Math.min(limit, delta)
        }
      } else car.committed = null
      const safeSpeed = Math.min(car.top, Math.sqrt(Math.max(0, 7.2 * limit)), Math.max(0, gap * 1.1))
      const accel = car.bus ? 1.85 : 2.8
      car.v = Math.max(0, Math.min(car.v + dt * accel, Math.max(car.v - dt * 5.5, safeSpeed), limit / dt))
      car.u += car.v * dt
    }
    if (vehicles[0].u > extent) {
      const first = vehicles.shift()
      first.u -= 2 * extent
      first.committed = null
      vehicles.push(first)
    }
  }
}

// Chamfered sections describe a sloping bonnet, boot and the glasshouse,
// so the vehicles read as cars even from the steepest overhead camera.
function shell(rings) {
  const xyz = [], indices = []
  for (let j=0;j<rings.length;j++) {
    const [y,rear,front,w,k] = rings[j]
    xyz.push(rear+k,y,-w, rear,y,-w+k, rear,y,w-k, rear+k,y,w,
      front-k,y,w, front,y,w-k, front,y,-w+k, front-k,y,-w)
    const base = j*8
    if (j===0) continue
    for (let i=0;i<8;i++) {
      const a=base+i, b=base+(i+1)%8
      indices.push(a-8,b-8,b, a-8,b,a)
    }
    if (j===rings.length-1) for (let i=1;i<7;i++) indices.push(base,base+i,base+i+1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(xyz.length/3*2),2))
  g.setIndex(indices)
  const flat = g.toNonIndexed()
  g.dispose()
  flat.computeVertexNormals()
  return flat
}

function vehicleModel(kind, spills) {
  const bus = kind === 3, taxi = kind === 2, suv = kind === 1
  const length = bus ? 10.2 : 4.44, width = bus ? 2.48 : 1.84
  const top = suv ? 1.64 : 1.41
  const back = suv ? -1.69 : -1.03
  const belt = suv ? 1.067 : .96
  const painted = prefab((part, box) => {
    if (bus) {
      box(0xffffff, 0, 1, 0, length, 1.41, width)
      box(0xffffff, 0, 3.06, 0, length - .12, .22, width)
    } else {
      part(shell([[.205,-2.13,2.08,.83,.19],[.54,-2.22,2.22,.91,.14],
        [belt-.13,-2.15,2.14,.91,.21],[belt,-2.02,1.45,.864,.15]]),0xffffff,0,0,0)
      part(shell([[top-.012,back-.03,.62,.763,.108],[top+.061,back+.05,.52,.726,.14]]),0xffffff,0,0,0)
    }
  })
  const trim = prefab((part, box) => {
    if (bus) {
      box(0x162538, 0, 2.286, 0, length, 1.36, width)
      box(0xb9d1e2, 0, 3.19, 0, 9.84, .093, 2.36)
      box(0x8f9fae, -.56, 3.33, 0, 4.7, .2, 1.62)
      for (let i = 0; i < 6; i++) box(0x35425a, -.3 - i * .3, 3.44, 0, .164, .025, 1.32)
      box(0xffcd64, 5.12, 2.73, 0, .05, .21, 1.6, 0, 0, 0, 0)
      box(0x2b3d51, -5.1, .85, 0, .047, .57, 1.53)
      box(0xd4bb69, -5.14, .96, 0, .05, .27, .68)
    } else {
      part(shell([[belt-.016,suv?-2:-1.72,1.31,.883,.15],[top,back,.6,.737,.107]]),0x234363,0,0,0)
      if (taxi) {
        box(0x0d7fc0,0,.567,0,4.11,.36,1.846)
        box(0x0e6acc,-.11,top+.154,0,.31,.175,.89)
        box(0xd1ffd5,-.11,top+.206,0,.34,.11,.77)
      } else box(0x213c56, suv ? -.58 : -.09, top+.07, 0, suv ? 1.72 : .75, .014, 1.18)
      box(0x0d1829,2.196,.496,0,.05,.225,.91)
      box(taxi ? 0x87d5a4 : 0x3e74b1,-2.224,.597,0,.041,.174,.488)
    }
    for (const sign of [-1, 1]) {
      if (bus) {
        for (let i = -4; i <= 4; i++) box(0x32717e, i * 1.01, 2.24, sign * 1.249, .046, 1.25, .045)
        box(0xd0faff, 0, 2.56, sign * 1.25, 9.95, .067, .024)
        box(0xbfefff, 0, 1.46, sign * 1.248, 9.98, .23, .025)
        box(0x246a88, 0, .616, sign * 1.248, 9.98, .27, .022)
      } else {
        box(0x141b2b, -.267, (belt+top)/2, sign*.824, .106,top-belt,.065,0,sign*-.247)
        box(0x28425c, .83,belt+.075,sign*.963, .18,.137,.188)
      }
      for (const end of [-1, 1]) {
        const radius = bus ? .49 : .324
        const wx = length * end * .316
        part(new T.CylinderGeometry(radius, radius, .18, 8), 0x121722, wx, radius, sign * (width / 2 - .07), 0, Math.PI / 2)
        part(new T.CylinderGeometry(radius*.56, radius*.56, .063, 7), 0x8795a2, wx, radius, sign * (width / 2 + .014), 0, Math.PI / 2)
        box(end < 0 ? 0xff251b : 0xfff5db, end * (length / 2-(bus?0:.134)), bus ? 1.11 : belt-.235, sign * (width / 2 - .264), .188, .156, .386, sign*end*.244, 0, 0, 0)
      }
    }
  })
  // The three passenger variants share a footprint, a light texture and
  // a translucent plane. Only the full-size bus needs a separate pair.
  const key=bus ? 1 : 0
  const glow=spills[key] ??= headlightSpill(length,width)
  return [
    [painted, unlit({vertexColors: true})],
    [trim, unlit({vertexColors: true})],
    glow
  ]
}

function headlightSpill(length,width) {
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = 128
  const c = canvas.getContext('2d')
  c.translate(128, 64)
  const area = length + 10
  c.scale(256 / area, 128 / 8)
  function spill(x, y, w, h, color, alpha) {
    c.save()
    c.translate(x, y); c.scale(w, h)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color + alpha); g.addColorStop(1, color + '00')
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  spill(-2, 0, length * .81, width * 1.27, '#050e1f', 'ef')
  spill(length / 2 + .2, 0, 4.6, 2.05, '#ffead1', '76')
  for (const s of [-1, 1]) {
    spill(length / 2 - .83, .75 * s, 2.1, .74, '#fff4da', 'b6')
    spill(-length / 2 - 2.32, .76 * s, 1.72, .64, '#ff2d20', 'bb')
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const glow = new T.PlaneGeometry(area, 8).rotateX(-Math.PI / 2).translate(2, .036, 0)
  return [glow, unlit({map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1})]
}

// Distant cars keep their paint, glasshouse and directional lights. The
// wheel rims, grilles, mirrors and light pools are only needed up close.
function proxyModel(bus) {
  const body=prefab((part,box)=>{
    box(0xffffff,0,bus ? 1 : .6,0,bus ? 10.2 : 4.44,bus ? 1.41 : .74,bus ? 2.48 : 1.84)
    if (!bus) box(0xffffff,-.3,1.425,0,1.7,.1,1.46)
  })
  const trim=prefab((part,box)=>{
    box(0x131d2b,0,.151,0,bus ? 9.53 : 4.05,.30,bus ? 2.28 : 1.71)
    if (bus) {
      box(0x162538,0,2.286,0,10.2,1.36,2.48)
      box(0xb9d1e2,0,3.08,0,10.08,.24,2.36)
    } else {
      part(shell([[.956,-1.75,1.31,.883,.15],[1.41,-1.12,.6,.737,.107]]),0x234363,0,0,0)
    }
    for (const s of [-1,1]) box(s<0 ? 0xff251b : 0xfff5db, s*(bus ? 5.1 : 2.22),
      bus ? 1.11 : .72,0,.1,.148,bus ? 2.05 : 1.56,0,0,0,0)
  })
  const material=unlit({vertexColors:true})
  return [[body,material],[trim,material]]
}

function fleet(group, model, count, label) {
  let transforms
  const parts=model.map(([geo, mat],i) => {
    const mesh = new T.InstancedMesh(geo, mat, count)
    mesh.name='street/'+label+'/'+['body','trim','spill'][i]
    mesh.frustumCulled = false
    mesh.visible=false
    if (!i) {
      transforms=mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    } else mesh.instanceMatrix=transforms
    group.add(mesh)
    return mesh
  })
  return { parts, body:parts[0], count:0 }
}

export function createTraffic(group, bulbs, view) {
  const { lanes, counts, cars, buses } = makeLanes()
  const walk = pedestrians(group,view)
  const spills=[]
  const fleets = counts.map((count,kind) => fleet(group,vehicleModel(kind,spills),count,'near-'+kind))
  const distant=[fleet(group,proxyModel(false),cars,'far-car'), fleet(group,proxyModel(true),buses,'far-bus')]
  const batches = fleets.concat(distant)
  const color = new T.Color(), matrix = new T.Matrix4()
  const signals = new T.InstancedMesh(shade(new T.SphereGeometry(.195, 8, 5), 0xffffff, .1), unlit({vertexColors:true}), bulbs.length)
  for (let i = 0; i < bulbs.length; i++) signals.setMatrixAt(i, matrix.makeTranslation(...bulbs[i].position))
  group.add(signals)
  for (const row of lanes) {
    for (const car of row.vehicles) car.tint=new T.Color(car.paint)
  }
  let time = 0, last = -1
  // Start with natural gaps and queues instead of all cars side by side.
  for (let i = 0; i < 212; i++, time += .1) advance(lanes, time, .1)
  return function update(dt) {
    if (dt > 0) {
      time += dt
      advance(lanes, time, dt)
    }
    walk(time)
    const signalKey = phase(time, true) * 3 + phase(time, false)
    if (signalKey !== last) {
      last = signalKey
      for (let i = 0; i < bulbs.length; i++) {
        const { ns, slot } = bulbs[i]
        const light = phase(time, ns) === slot ? (slot === 0 ? 0xff3726 : slot === 1 ? 0xffba36 : 0x36ff9b) : 0x293447
        signals.setColorAt(i, color.set(light))
      }
      signals.instanceColor.needsUpdate = true
    }
    for (let i=0;i<batches.length;i++) batches[i].count=0
    for (let j = 0; j < lanes.length; j++) {
      const { r, vehicles, sign, offset } = lanes[j]
      matrix.makeRotationY((r.ns ? 0 : -Math.PI / 2) + (sign < 0 ? Math.PI : 0))
      for (let i = 0; i < vehicles.length; i++) {
        const car = vehicles[i]
        const x = r.ns ? sign*car.u : r.at-sign*offset
        const z = r.ns ? r.at+sign*offset : sign*car.u
        const d = view.distanceSq(x,1,z)
        if (d>view.visibleRange) continue
        const near=d<=view.fullRange
        const radius = near && view.effects ? (car.bus ? 13 : 10) : (car.bus ? 6 : 3)
        if (!view.intersects(x,1,z,radius)) continue
        const batch=near ? fleets[car.kind] : distant[car.bus ? 1 : 0]
        batch.body.setColorAt(batch.count,car.tint)
        batch.body.setMatrixAt(batch.count++,matrix.setPosition(x,0,z))
      }
    }
    for (let i=0;i<batches.length;i++) {
      const {parts,body,count}=batches[i]
      for (let k=0;k<parts.length;k++) {
        parts[k].count=count
        parts[k].visible=count>0 && (k!==2 || view.effects>0)
      }
      if (count) {
        uploadPrefix(body.instanceColor,count)
        uploadPrefix(body.instanceMatrix,count)
      }
    }
  }
}
