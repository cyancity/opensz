// 程序化街车摩托：车头朝 +z、车底贴 y=0、全长约 2.1m、轴距 1.4m。
// 风格与 src/cars/models 一致：MeshStandardMaterial 简洁色块。
// 前轮 + 车把 + 前叉都在 steerGroup 内，绕 y 转向；frontWheel/rearWheel 独立滚动。

const UP = { x: 0, y: 1, z: 0 }

export function buildMoto(THREE) {
  const group = new THREE.Group()
  const up = new THREE.Vector3(UP.x, UP.y, UP.z)

  const paint = new THREE.MeshStandardMaterial({ color: 0xe8452a, metalness: 0.55, roughness: 0.3 })   // 亮色油箱/侧板
  const paintDark = new THREE.MeshStandardMaterial({ color: 0xb33317, metalness: 0.5, roughness: 0.35 })
  const black = new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0.3, roughness: 0.6 })
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.05, roughness: 0.9 })
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.85, roughness: 0.35 })
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.95, roughness: 0.18 })
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161616, metalness: 0, roughness: 0.92 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.8, roughness: 0.3 })
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffffff, emissiveIntensity: 1.6, metalness: 0.1, roughness: 0.2 })
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 1.6, metalness: 0.1, roughness: 0.25 })
  lightMat.name='headlamp'
  tailMat.name='taillamp'
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x0a0f14, metalness: 0.4, roughness: 0.15 })
  const dashGlow = new THREE.MeshStandardMaterial({ color: 0x0d2536, emissive: 0x2288cc, emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.3 })
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.95, roughness: 0.1 })

  function box(parent, w, h, d, x, y, z, material, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    parent.add(mesh)
    return mesh
  }
  // 两点之间的圆柱杆（构建期一次性求方向，非每帧分配）
  function strut(parent, x1, y1, z1, x2, y2, z2, r, material, segments = 10) {
    const dir = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1)
    const len = dir.length()
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segments), material)
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2)
    mesh.quaternion.setFromUnitVectors(up, dir.normalize())
    parent.add(mesh)
    return mesh
  }

  const wheelRadius = 0.32

  // ---------- 车轮（独立可滚动 Group，轴向 x）----------
  function buildWheel(radius, width, isFront) {
    const wheel = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat)
    tire.rotation.z = Math.PI / 2
    wheel.add(tire)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.005, 16), rimMat)
    rim.rotation.z = Math.PI / 2
    wheel.add(rim)
    // 五辐条
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.012, radius * 0.52, 0.035), rimMat)
      spoke.position.set(0, Math.cos(a) * radius * 0.27, Math.sin(a) * radius * 0.27)
      spoke.rotation.x = -a
      wheel.add(spoke)
    }
    if (isFront) {
      // 前刹车盘
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width + 0.02, 16), chrome)
      disc.rotation.z = Math.PI / 2
      disc.position.x = width * 0.6
      wheel.add(disc)
    }
    return wheel
  }

  // ---------- 转向总成：车把 + 前叉 + 前轮 一体绕 y 转 ----------
  const steerGroup = new THREE.Group()
  steerGroup.position.set(0, 1.02, 0.42)   // 转向头（车架主管顶端）
  group.add(steerGroup)

  const frontWheel = buildWheel(wheelRadius, 0.11, true)
  frontWheel.position.set(0, -0.7, 0.28)   // 相对转向头 → 世界 (0, 0.32, 0.7)
  steerGroup.add(frontWheel)

  // 前叉双管（铬），从转向头两侧连到轮轴
  for (const side of [-1, 1]) {
    strut(steerGroup, side * 0.055, 0.02, 0, side * 0.055, -0.66, 0.26, 0.021, chrome)
    // 黑色下叉筒
    strut(steerGroup, side * 0.055, -0.4, 0.155, side * 0.055, -0.66, 0.26, 0.03, black)
    // 轴端
    box(steerGroup, 0.03, 0.09, 0.05, side * 0.07, -0.68, 0.28, engineMat)
  }

  // 圆形大灯（朝 +z）+ 灯杯
  const lampCup = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.09, 16), black)
  lampCup.position.set(0, -0.05, 0.14)
  lampCup.rotation.x = Math.PI / 2 - 0.1
  steerGroup.add(lampCup)
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 16), lightMat)
  lamp.position.set(0, -0.045, 0.185)
  lamp.rotation.x = Math.PI / 2 - 0.1
  steerGroup.add(lamp)

  // 前挡泥板（两段弯折薄板贴在轮上）
  box(steerGroup, 0.15, 0.015, 0.22, 0, -0.42, 0.28, paintDark, 0.12)
  box(steerGroup, 0.15, 0.015, 0.16, 0, -0.45, 0.42, paintDark, 0.75)
  box(steerGroup, 0.15, 0.015, 0.16, 0, -0.45, 0.14, paintDark, -0.55)

  // 车把立管 + 横把（沿 x）
  strut(steerGroup, 0, 0, 0, 0, 0.08, -0.02, 0.02, black)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 10), chrome)
  bar.position.set(0, 0.08, -0.02)
  bar.rotation.z = Math.PI / 2
  steerGroup.add(bar)
  // 把手胶套 + 端堵
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.13, 10), seatMat)
    grip.position.set(side * 0.27, 0.08, -0.02)
    grip.rotation.z = Math.PI / 2
    steerGroup.add(grip)
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.015, 8), black)
    endCap.position.set(side * 0.335, 0.08, -0.02)
    endCap.rotation.z = Math.PI / 2
    steerGroup.add(endCap)
    // 后视镜杆 + 镜片
    strut(steerGroup, side * 0.19, 0.09, -0.02, side * 0.27, 0.24, -0.06, 0.008, black, 6)
    const mirror = box(steerGroup, 0.09, 0.055, 0.015, side * 0.28, 0.26, -0.06, black, 0, side * -0.25, 0)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.042), mirrorMat)
    glass.position.set(0, 0, -0.009)
    glass.rotation.y = Math.PI
    mirror.add(glass)
  }
  // 圆形仪表：表壳 + 发光表盘，面朝车手（-z 上方倾斜）
  const dashCup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.045, 14), dashMat)
  dashCup.position.set(0, 0.1, -0.05)
  dashCup.rotation.x = Math.PI / 2 - 0.5
  steerGroup.add(dashCup)
  const dashFace = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.008, 14), dashGlow)
  dashFace.position.set(0, 0.112, -0.042)
  dashFace.rotation.x = Math.PI / 2 - 0.5
  steerGroup.add(dashFace)

  // ---------- 主车体 ----------
  // 主车架脊梁 + 下梁
  strut(group, 0, 1.02, 0.42, 0, 0.62, -0.28, 0.045, black)
  strut(group, 0, 0.55, 0.35, 0, 0.35, -0.3, 0.035, black)
  // 发动机缸体 + 变速箱
  box(group, 0.34, 0.3, 0.5, 0, 0.38, -0.02, engineMat)
  box(group, 0.26, 0.16, 0.34, 0, 0.24, -0.05, engineMat)
  box(group, 0.3, 0.05, 0.4, 0, 0.52, 0.12, black)   // 缸头盖
  // 水箱/侧板（亮色）
  for (const side of [-1, 1]) {
    box(group, 0.03, 0.3, 0.4, side * 0.19, 0.62, 0.28, paint, -0.25)
  }

  // 油箱：圆润主体（缩放球）+ 底座，亮色——第一人称画面下方的视觉主角
  box(group, 0.34, 0.16, 0.52, 0, 0.76, 0.12, paint)
  const tankTop = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), paint)
  tankTop.scale.set(0.9, 0.62, 1.45)
  tankTop.position.set(0, 0.86, 0.1)
  group.add(tankTop)
  // 油箱盖
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.015, 10), chrome)
  cap.position.set(0, 0.945, 0.02)
  group.add(cap)

  // 座椅：前座 + 后座（阶梯）
  box(group, 0.3, 0.08, 0.42, 0, 0.76, -0.32, seatMat)
  box(group, 0.26, 0.07, 0.3, 0, 0.82, -0.62, seatMat)
  // 尾部上翘罩 + 尾灯
  box(group, 0.24, 0.1, 0.34, 0, 0.86, -0.78, paint, -0.18)
  box(group, 0.16, 0.05, 0.03, 0, 0.88, -0.95, tailMat, -0.18)

  // 后平叉（摇臂）+ 链条罩
  box(group, 0.06, 0.07, 0.62, 0.08, 0.33, -0.38, engineMat, 0.02)
  box(group, 0.04, 0.05, 0.55, -0.08, 0.36, -0.4, black)
  // 后轮
  const rearWheel = buildWheel(wheelRadius, 0.13, false)
  rearWheel.position.set(0, wheelRadius, -0.7)
  group.add(rearWheel)
  // 后挡泥板
  box(group, 0.16, 0.015, 0.3, 0, 0.72, -0.78, black, -0.5)
  // 排气：前段弯管从缸头右侧绕下 + 大尾段消音筒（铬）
  strut(group, 0.1, 0.45, 0.28, 0.14, 0.22, 0.1, 0.032, chrome, 8)
  strut(group, 0.14, 0.22, 0.1, 0.15, 0.3, -0.45, 0.032, chrome, 8)
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.42, 12), chrome)
  muffler.position.set(0.15, 0.33, -0.68)
  muffler.rotation.x = Math.PI / 2 - 0.06
  group.add(muffler)
  const mufflerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 12), black)
  mufflerTip.position.set(0.15, 0.343, -0.888)
  mufflerTip.rotation.x = Math.PI / 2 - 0.06
  group.add(mufflerTip)

  // 脚踏
  for (const side of [-1, 1]) {
    box(group, 0.09, 0.02, 0.04, side * 0.22, 0.34, -0.18, black)
  }

  group.userData = {
    moto: true,
    steerGroup,
    frontWheel,
    rearWheel,
    wheelRadius,
    cockpit: { x: 0, y: 1.18, z: -0.12 },   // 车手眼睛位置：座椅前方、油箱上方
    handlebar: bar,
  }
  return group
}
