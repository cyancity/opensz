// 米制，+Z 朝车头。车队烘焙会去掉 UV，因此灯、徽标和轮辐都直接用几何表达。
const sides = [-1, 1]
const mix = (a, b, t) => a + (b - a) * t
function sample(rows, z) {
  const i = rows.findIndex(row => row[0] >= z)
  if (i < 0) return rows.at(-1)
  if (!i) return rows[0]
  const a = rows[i - 1], b = rows[i]
  return a.map((v, j) => mix(v, b[j], (z - a[0]) / (b[0] - a[0])))
}

// 两组车共用曲面工具。车壳截面 [z, 半宽, 机盖中线高, 翼子板峰高]，
// 座舱截面 [z, 窗底半宽, 腰线高, 顶边半宽, 顶边高]，都按尾到头排列。
export function coachwork(T, spec, studio) {
  if (studio) studio.configure(spec)
  const fine = !!studio || spec.pearl
  const { body, cabin, axles, radius, floor, roof, wheel, arch = .025, bow = .14 } = spec
  const root = new T.Group()
  root.name = spec.name
  root.userData.wheels = []
  const material = (color, metalness, roughness, props) => new T.MeshPhysicalMaterial({
    color, metalness, roughness, side: T.DoubleSide, ...props
  })
  const paint = material(spec.color, spec.metalness ?? (spec.pearl ? .21 : .34), .23, {
    clearcoat: 1, clearcoatRoughness: .1, iridescence: spec.pearl ? .08 : 0
  })
  const glass = material(0x142033, .12, .09, { transparent: true, opacity: fine ? .35 : .8,
    depthWrite: false, clearcoat: 1, clearcoatRoughness: .04, reflectivity: .95 })
  const black = material(0x0c1015, .12, .45)
  const carbon = material(0x272c32, .42, .34)
  const tire = material(0x222327, 0, .92)
  const silver = material(0xc7cdd1, .74, .24)
  const alloy = material(wheel.color, .7, .29)
  const brake = material(wheel.brake, .35, .3)
  const light = material(0xd6f2ff, .17, .16, { emissive: 0xbce9ff, emissiveIntensity: 2 })
  const red = material(0x9c0413, .2, .21, { emissive: 0xfc0310, emissiveIntensity: 1.65 })
  light.name='headlamp'
  red.name='taillamp'
  // 后保险杠两侧的倒车灯安装深度，沿用 face 的曲率。
  root.userData.reverseZ=body[0][0]-.054+bow*.48*.48

  // 双面车漆的颜色通道可见背面，单面深度及法线通道只接受正面。
  // 对已校准的公路版车壳，在建模时纠正镜像绕序，不追加背面或绘制批次。
  const outward = spec.outward && !studio
  function mesh(mat, points, indices, parent = root, name = '', reverse = false) {
    if (outward && reverse) {
      for (let i = 0; i < indices.length; i += 3) {
        const b = indices[i+1]
        indices[i+1] = indices[i+2]
        indices[i+2] = b
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const m = new T.Mesh(geo, mat)
    m.name = name
    parent.add(m)
    return m
  }
  // 规则网格共享法线，分开的网格保留钣金折线。
  function skin(mat, rows, parent, name, reverse) {
    const indices = [], n = rows[0].length
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const k = i * n + j
        indices.push(k, k + n, k + 1, k + 1, k + n, k + n + 1)
      }
    }
    return mesh(mat, rows.flat(), indices, parent, name, reverse)
  }
  function panel(mat, points, parent, name, reverse) {
    const indices = []
    for (let i = 2; i < points.length; i++) indices.push(0, i - 1, i)
    return mesh(mat, points, indices, parent, name, reverse)
  }
  const facing = reverse => ({
    skin: (mat,rows,name) => skin(mat,rows,root,name,reverse),
    panel: (mat,points,name) => panel(mat,points,root,name,reverse)
  })
  const flipped = facing(true)
  function line(mat, r, points) {
    const p = points.map(v => new T.Vector3(...v))
    let normal = new T.Vector3(0, 1, 0)
    flipped.skin(mat, p.map((v, i) => {
      const tangent = p[Math.min(i + 1, p.length - 1)].clone().sub(p[Math.max(0, i - 1)]).normalize()
      if (Math.abs(normal.dot(tangent)) > .98) normal.set(1, 0, 0)
      const b = tangent.clone().cross(normal).normalize()
      normal = b.clone().cross(tangent)
      return [normal, b, normal.clone().negate(), b.clone().negate(), normal].map(n => v.clone().addScaledVector(n, r).toArray())
    }))
  }
  // 横向挤出翼型、端板。轮廓为 [z,y]。
  function blade(mat, x1, x2, profile) {
    const at = x => profile.map(([z, y]) => [x, y, z])
    const a = at(x1), b = at(x2)
    panel(mat, a); panel(mat, b)
    skin(mat, [[...a, a[0]], [...b, b[0]]])
  }
  // 车头 / 车尾面随保险杠向两侧回收；正偏移总是向外。
  const end = dir => dir > 0 ? body.at(-1) : body[0]
  const face = (dir, x, y, d = .008) => [x, y, end(dir)[0] + dir * (d - bow * x * x)]
  function fascia(dir, mat, points, depth) {
    panel(mat, points.map(([x, y]) => face(dir, x, y, depth)))
  }
  function band(dir, mat, rows, depth) {
    facing(dir<0).skin(mat, rows.map(([x, low, high]) => [face(dir, x, low, depth), face(dir, x, high, depth)]))
  }
  function lamp(dir, x, y, rx, ry, mat, depth = .024, tilt = 0, n = 16) {
    panel(mat, Array.from({ length: n }, (_, i) => {
      const a = i * 2 * Math.PI / n, h = ry * Math.sin(a)
      return face(dir, x + rx * Math.cos(a), y + h, depth - h * tilt)
    }))
  }
  function hood(x, z, lift = .008) {
    const [, w, center, peak] = sample(body, z)
    const u = Math.abs(x) / w
    const [, y] = sample([[0, center], [.46, center - .012], [.77, peak], [.91, peak - .026]], u)
    return [x, y + lift, z]
  }
  const side = (s, z, y, d = .009) => [s * (sample(body, z)[1] + d), y, z]

  const wheelMarks = spec.pearl && wheel.lip && wheel.marks?.map(text =>
    svgMark(T,`<text x="256" y="103" font-size="116" font-style="italic" text-anchor="middle" font-family="Arial" font-weight="900" fill="white">${text}</text>`))
  // 轮胎、轮圈、制动盘分别绕 X 轴旋压，轮圈中间镂空，能看到制动钳。
  const axleSpec = z => z < 0 ? {radius,...wheel,...spec.rearWheel} : {radius,...wheel}
  const cutAt = z => axleSpec(z).radius + (wheel.gap ?? .022)
  function makeWheel(s, z, width) {
    const wheel = axleSpec(z), radius = wheel.radius
    const group = new T.Group()
    group.name = `${z > 0 ? 'front' : 'rear'} wheel ${s}`
    group.userData.wheel = true
    const half = wheel.width / 2, rim = radius * wheel.ratio
    const camber = z < 0 ? wheel.camber || 0 : 0
    group.rotation.z = s * camber
    group.position.set(s * (width - half), Math.max(radius * Math.cos(camber) + (half - .022) * Math.sin(camber), radius + (spec.pearl ? .0007 : 0)), z)
    root.add(group)
    root.userData.wheels.push(group)
    const polar = (a, r, d) => [s * (half + d), r * Math.cos(a), r * Math.sin(a)]
    const circle = (r, d, n) => Array.from({ length: n }, (_, i) => polar(i * 2 * Math.PI / n, r, d))
    function turn(mat, profile, name, n = fine ? 96 : 20) {
      const rows = profile.map(([r, d]) => circle(r, d, n))
      skin(mat, rows.map(row => [...row, row[0]]), group, name)
    }
    if (studio) studio.tyre({skin,half,radius,rim,tire,black,group,polar,turn})
    else turn(tire, [[rim, -2 * half], [radius - .025, -2 * half], [radius, .022 - 2 * half],
      [radius, -.025], [radius - .018, -.004], [(radius + rim) / 2, .002], [rim, -.004]], 'tread & sidewall')
    const segments = fine ? 96 : 20
    panel(black, circle(rim, -2 * half, segments), group)
    if (fine) {
      if (!studio) for (const d of [-.17,-.113,-.055]) turn(black, [[radius+.0007, d], [radius+.0007, d+.006]], 'tread groove')
      turn(tire, [[rim+.006,.001],[rim+.009,.004],[rim+.013,.002]], 'bead protector')
      turn(wheel.lip ? alloy : silver, [[rim-.009,.004],[rim-.013,.002],[rim-.022,-.016]], 'turned edge')
    }
    turn(alloy, [[rim, -.004], [rim - .009, .004], [rim - .019, -.024]], 'rim lip')
    turn(black, [[rim - .019, -.024], [rim - .019, -.096]], 'barrel')
    panel(carbon, circle(rim * .78, -.061, segments), group, 'brake disc')
    turn(silver, [[rim * .75, -.058], [rim * .48, -.058]], 'disc track', fine ? 96 : 16)
    const a = z > 0 ? -Math.PI / 2 : Math.PI / 2
    skin(brake, [-.46, -.28, .28, .46].map(t => [polar(a + t, rim * .51, -.041), polar(a + t, rim * .84, -.041)]), group, 'caliper')
    if (fine) {
      // 四活塞钳体的桥、肩部、散热槽，打孔盘与轮毂螺母。
      const dot = (mat, angle, offset, d, r, n) => {
        const [x,y,z] = polar(angle, offset, d)
        panel(mat, Array.from({length:n}, (_,i) => [x,y+r*Math.cos(i*2*Math.PI/n),z+r*Math.sin(i*2*Math.PI/n)]),group)
      }
      for (let i=0; i<24; i++) for (let k=0; k<2; k++) dot(black,i*Math.PI/12+.088*k,rim*(.593+.091*k),-.057,.0045,6)
      const bolts = spec.pearl && wheel.lip ? 4 : wheel.lock ? 0 : 5
      for (let i=0; i<bolts; i++) {
        const angle = i*2*Math.PI/bolts
        dot(black, angle, .039, .004, .009, 10)
        dot(silver, angle, .039, .005, .006, 6)
      }
      const shape = [[.525,-.067],[.525,-.043],[.578,-.032],[.794,-.032],[.84,-.04],[.84,-.075]]
      const sections = [-.52,-.45,-.32,0,.32,.45,.52].map(t => shape.map(([r,d]) =>
        polar(a+t, rim * (.68 + (r-.68)*(Math.abs(t)>.47?.62:1)), d)))
      skin(brake,sections,group,wheel.caliperName || 'brake bridge')
      for (const row of [sections[0],sections.at(-1)]) panel(brake,row,group)
      for (const t of [-.35,.35]) skin(carbon,[t-.018,t+.018].map(k=>[polar(a+k,rim*.6,-.031),polar(a+k,rim*.76,-.031)]),group)
    }
    if (wheelMarks) {
      wheelMarks.forEach((mat,i) => {
        const sticker = new T.Mesh(new T.PlaneGeometry(.079,.01975),mat)
        sticker.position.set(s*(half-(i===2?.029:.003)),0,i===2?Math.sin(a)*rim*.66:(i===0?.135:-.135))
        sticker.rotation.y=s*Math.PI/2
        if(i===2) sticker.rotateZ(Math.PI/2)
        else if(studio){
          sticker.position.applyAxisAngle(new T.Vector3(1,0,0),Math.PI/6)
          sticker.rotateZ(s*Math.PI/6)
        }
        sticker.name=wheel.marks[i]
        group.add(sticker)
      })
    }
    const { count, sweep = .06, split = 0, breadth = .12 } = wheel
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count + (wheel.lip ? Math.PI/2+(studio?Math.PI/6:0) : 0)
      if (spec.pearl && wheel.lip) {
        // 径向轮辐，锻造腹板的侧厚、倒角、内凹和亮银深唇分开塑形。
        const spoke = [[.042,.035,-.014],[.071,.031,-.006],[.103,.022,-.004],[.183,.023,-.013],[rim-.017,.029,-.02]]
        skin(alloy,spoke.map(([r,b,d])=>[[-b,d-.017],[-b,d-.004],[-b+.004,d],[b-.004,d],[b,d-.004],[b,d-.017]].map(([w,h])=>
          polar(angle+Math.atan2(w,r),Math.hypot(w,r),h))),group,wheel.spokeName || 'forged spoke')
        continue
      }
      for (const fork of split ? sides : [0]) {
        if (studio) {
          studio.spoke({skin,alloy,angle,fork,split,breadth,sweep,group,rim,polar})
          continue
        }
        const path = [[.17, 0, .32, -.026], [.47, sweep * .22, breadth, -.01], [.95, sweep + fork * split, breadth * .64, -.014]]
        skin(alloy, path.map(([r, t, b, d]) => [polar(angle + t - b, r * rim, d),
          polar(angle + t, r * rim, d + .009), polar(angle + t + b, r * rim, d)]), group, 'spoke')
      }
    }
    turn(wheel.lock ? silver : alloy, [[.061, -.026], [.048, .002]], 'hub', 10)
    panel(black, circle(.048, .002, 10), group)
    panel(wheel.lock ? brake : silver, circle(wheel.lock ? .034 : .017, .005, 6), group, 'centre cap')
  }

  // 按圆弧在车壳中真正留出轮洞，内沿折入轮舱，避免实心车门遮住轮辐。
  const steps = studio ? 72 : spec.pearl ? 40 : 12
  const arches = axles.map(z => Array.from({ length: steps + 1 }, (_, i) => {
    const angle = i * Math.PI / steps, cut = cutAt(z), radius = axleSpec(z).radius
    return [z - cut * Math.cos(angle), radius + cut * Math.sin(angle)]
  }))
  if (studio) {
    const helpers = { studio, root, paint, glass, black, carbon, silver, tire, alloy, brake, light, red,
      skin, panel, line, blade, face, fascia, band, lamp, hood, side, arches }
    studio.surface(helpers,spec,axleSpec,makeWheel)
    if (spec.pearl) spec.cockpit?.(T,helpers,spec.pano)
    return helpers
  }
  const stations = body.map(([z]) => [z, floor]).filter(([z]) => axles.every(a => Math.abs(z - a) > cutAt(a)))
  for (const curve of arches) stations.push([curve[0][0] - .018, floor], ...curve, [curve.at(-1)[0] + .018, floor])
  stations.sort((a, b) => a[0] - b[0])
  // 在车门、引擎盖和尾门过渡处补样，轮拱仍由独立圆弧约束。
  if (spec.pearl) {
    for (let i=stations.length-1; i>0; i--) {
      const [a,low] = stations[i-1], [b,high] = stations[i]
      if (low !== floor || high !== floor || b-a < .25) continue
      const n = Math.ceil((b-a)/.082)
      for (let j=n-1; j>0; j--) stations.splice(i,0,[mix(a,b,j/n),floor])
    }
  }
  for (const s of sides) {
    const outer = facing(s<0)
    const rows = stations.map(([z, bottom]) => {
      const [, w, h, f] = sample(body, z)
      const wheelWell = bottom > floor
      const peak = Math.max(f, bottom + arch + .048)
      const p = (u, y) => {
        const x = s * w * u
        if (z === body[0][0] || z === body.at(-1)[0]) return face(Math.sign(z), x, y, 0)
        const dz = Math.min(z-body[0][0],body.at(-1)[0]-z)
        const curve = spec.pearl ? Math.max(0, 1 - dz/.38) ** 2 : 0
        return [x, y, z - Math.sign(z)*curve*bow*x*x]
      }
      const shoulder = Math.max(bottom + arch + .01, peak - .10)
      return [p(0, h), p(.46, h - .012), p(.77, peak), p(.91, peak - .026), p(.986, shoulder),
        p(1, mix(shoulder, bottom + arch, .28)), p(wheelWell ? 1 : .977, bottom + arch),
        p(wheelWell ? 1 + (wheel.flare || .008) / w : .946, bottom), p(.65, bottom)]
    })
    if (spec.pearl) {
      // 开出座舱，不让机盖穿过座椅或仪表。内侧饰板与前后隔板封闭客舱。
      const rear = rows.findIndex(r => r[0][2] >= (spec.pano ? -1.55 : -1.36))
      const front = rows.findIndex(r => r[0][2] >= (spec.pano ? .94 : .805))
      skin(paint, rows.slice(0,rear+1).map(r=>r.slice(0,7)))
      skin(paint, rows.slice(front).map(r=>r.slice(0,7)))
      const sill = rows.slice(rear,front+1)
      skin(paint,sill.map(r=>r.slice(2,7)))
      skin(paint,sill.map(row=>{
        const z = row[2][2], [,w,y] = sample(cabin,z)
        return [row[2],[s*w,y-.005,z]]
      }))
      skin(carbon,sill.map(r=>[r[2],[r[2][0],floor,r[2][2]]]))
      for (const row of [rows[rear],rows[front]]) skin(black,row.slice(0,3).map(p=>[p,[p[0],floor,p[2]]]))
    } else if (spec.tunnels) {
      // Evija 留出左右进风口，不在管道后方放封闭的车门面。
      skin(paint,rows.map(r=>r.slice(0,5)))
      const start = stations.findIndex(([z])=>z===spec.tunnels[0])
      const end = stations.findIndex(([z])=>z===spec.tunnels[1])
      skin(paint,rows.slice(0,start+1).map(r=>r.slice(4,7)))
      skin(paint,rows.slice(end).map(r=>r.slice(4,7)))
      skin(paint,rows.slice(start,end+1).map(r=>[r[6],[r[5][0],.289,r[5][2]]]))
    } else outer.skin(paint, rows.map(r => r.slice(0, 7)), 'sculpted shoulder')
    outer.skin(spec.cladding ? black : paint, rows.map(r => r.slice(6, 8)))
    outer.skin(black, rows.map(r => r.slice(7)))
    outer.skin(black, stations.map(([z, y]) => [[s * sample(body, z)[1] * .65, y, z], [s * .53, floor, z]]))
    for (const [i, dir] of [[0, -1], [rows.length - 1, 1]]) {
      if (spec.tunnels && dir < 0) continue // 由文丘里管口环面收尾
      const contour = rows[i].slice(0, 8)
      // 独立法线的端面，横向分段匹配灯带曲率。
      const endCap = facing(s===dir)
      endCap.skin(paint, contour.slice(0, 5).map(p => [p, face(dir, p[0], floor, 0)]))
      endCap.panel(paint, [...contour.slice(4), face(dir, contour[4][0], floor, 0)])
    }
    for (const z of axles) makeWheel(s, z, sample(body, z)[1] + (wheel.flare || 0) - .009)
    const back = axles[0] + cutAt(axles[0]), front = axles[1] - cutAt(axles[1])
    outer.skin(spec.cladding ? black : carbon, [back, 0, front].map(z => [side(s, z, floor + .077, -.015),
      side(s, z, floor + .025, .006), side(s, z, floor - .012, .003), side(s, z, floor - .012, -.09)]))
  }
  panel(black, [[-.54, floor, body[0][0]], [.54, floor, body[0][0]], [.54, floor, body.at(-1)[0]], [-.54, floor, body.at(-1)[0]]])

  // 弧顶与前后风挡共用边界，侧窗独立收腰。两端宽 C 柱、细 A 柱。
  const top = cabin.map(([z, , , w, y]) => [-1, -.83, -.45, 0, .45, .83, 1].map(t => [w * t, y + .042 * (1 - t * t), z]))
  skin(spec.solidRear ? carbon : glass, top.slice(0, roof[0] + 1))
  skin(spec.pano ? glass : spec.darkRoof ? carbon : paint, top.slice(roof[0], roof[1] + 1))
  skin(glass, top.slice(roof[1]))
  for (const s of sides) {
    const window = cabin.map(([z, w, low, tw, high]) => [[s * w, low, z], [s * tw, high, z]])
    const pillar = facing(s>0)
    pillar.skin(paint, window.slice(0, 2))
    skin(glass, window.slice(1, -1))
    pillar.skin(paint, window.slice(-2))
    if (!spec.pearl) facing(s<0).skin(paint, window.map(([p]) => [p, [p[0] * .96, p[1] - .14, p[2]]]))
    else {
      // 玻璃外缘密封条，前后挡下沿黑色丝印。
      line(black,.017,window.map(([,p])=>[p[0]+s*.022,p[1]-.025,p[2]]))
      for(const i of [0,window.length-1]) {
        const [p,q] = window[i]
        skin(paint,[[p,[p[0]*.97,p[1]-.082,p[2]]],[q,[q[0]*.96,q[1]-.082,q[2]]],[[0,q[1]+.042,q[2]],[0,q[1]-.04,q[2]]]])
      }
    }
    line(black, .018, window.map(([p]) => p))
    line(paint, .035, window.map(([, p]) => p))
    for (const z of spec.posts || []) {
      const [, w, y, tw, ty] = sample(cabin, z)
      line(black, .037, [[s * w, y, z], [s * tw, ty, z - .04]])
    }
    if (!spec.mirror) continue
    const [mz, reach] = spec.mirror
    const [, w, y] = sample(cabin, mz)
    line(black, .025, [[s * w, y + .015, mz], [s * (reach - .055), y + .087, mz - .038]])
    const cap = new T.Mesh(new T.SphereGeometry(1, spec.pearl ? 28 : 8, spec.pearl ? 16 : 4), spec.darkMirror ? black : paint)
    cap.scale.set(.115, .058, .081)
    cap.position.set(s * reach, y + .108, mz - .04)
    root.add(cap)
    if (spec.pearl) {
      const mirror = new T.Mesh(new T.SphereGeometry(1,20,10),silver)
      mirror.scale.set(.085,.038,.011)
      mirror.position.set(s*reach,y+.108,mz-.111)
      root.add(mirror)
    }
    line(carbon, .018, [[s * (reach - .095), y + .078, mz - .07], [s * (reach + .08), y + .078, mz - .07]])
    const [, , sill] = sample(cabin, 0)
    if (!spec.pearl) blade(black, s * .17, s * .54, [[-.32, sill - .06], [-.41, sill + .18], [-.34, sill + .21], [-.22, sill - .06]])
  }
  for (const i of [0, ...roof, top.length - 1]) line(black, .016, top[i])
  if (spec.pearl) spec.cockpit?.(T, {root, black, carbon, silver, brake, line, skin, panel, blade}, spec.pano)
  return { root, paint, glass, black, carbon, silver, alloy, brake, light, red,
    skin, panel, line, blade, face, fascia, band, lamp, hood, side, arches, facing }
}

// 在浏览器内绘制小件；无 DOM 的模型检查仍能得到完整几何和底色。
export function printed(T, base, w, h, draw) {
  const mat = new T.MeshPhysicalMaterial({color:base, roughness:.36, clearcoat:.24})
  if (typeof document === 'undefined') return mat
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return mat
  draw(ctx,w,h)
  mat.map = new T.CanvasTexture(canvas)
  mat.map.colorSpace = T.SRGBColorSpace
  mat.map.anisotropy = 4
  mat.color.set(0xffffff)
  return mat
}

// 只栅格化模型内定义的矢量标识，不请求远端字体或图片。
export function svgMark(T, markup, w=512, h=128) {
  const mat = printed(T,0xeeeeee,w,h,()=>{})
  mat.transparent=true; mat.alphaTest=.3; mat.depthWrite=false
  if (mat.map && typeof Image !== 'undefined') {
    const tex = mat.map, image = new Image()
    image.onload = () => {
      tex.image.getContext('2d').drawImage(image,0,0,w,h)
      tex.needsUpdate=true
    }
    mat.ready = new Promise((resolve,reject) => {
      image.addEventListener('load',resolve)
      image.addEventListener('error',reject)
    })
    image.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${markup}</svg>`)
    tex.addEventListener('dispose',()=>{image.onload=null})
  }
  return mat
}

export function roadPlates(T, root, text, frontZ, frontY, rearZ, rearY, electric = false) {
  const width = electric ? .48 : .44
  const plate = printed(T,electric ? 0x65d478 : 0x104696,880,280,(ctx,w,h)=>{
    const gradient = ctx.createLinearGradient(0,0,0,h)
    gradient.addColorStop(0,'#effffb'); gradient.addColorStop(1,'#42d975')
    ctx.fillStyle=electric?gradient:'#104696';ctx.fillRect(0,0,w,h)
    ctx.fillStyle=ctx.strokeStyle=electric?'#132d21':'white';ctx.lineWidth=6;ctx.strokeRect(12,12,w-24,h-24)
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 174px "Microsoft YaHei", sans-serif'
    ctx.fillText(text,w/2,h*.53,w-64)
  })
  for (const [z,y] of [[frontZ,frontY],[rearZ,rearY]]) {
    const plane = new T.Mesh(new T.PlaneGeometry(width,.14),plate)
    plane.name = text; plane.position.set(0,y,z); plane.rotation.y = z<0 ? Math.PI : 0
    root.add(plane)
  }
  return root
}
