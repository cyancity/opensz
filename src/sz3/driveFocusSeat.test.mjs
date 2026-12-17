import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, MeshNormalMaterial, PerspectiveCamera, Raycaster, Vector3} from 'three'
import dimensions from '../cars/studio/dimensions.json' with {type:'json'}
import {VEHICLE_SPECS} from '../drive/powertrain.js'
import {createDriverView, maskShell, placeDriver, selectDriverView, turnDriver, SEAT_FOV} from './motoring/driverView.js'
import {createCockpit} from './motoring/cockpit.js'
import {cockpitAngle} from './motoring/cockpitSteer.js'
import {createDials, readDials} from './motoring/cockpitDials.js'
import {responsiveFov} from './touch/fov.js'

const cars = Object.values(VEHICLE_SPECS).filter(spec => !spec.bike)
const displays = [[16/9,false],[390/844,true],[844/390,true],[768/1024,true]]
const close = (x, y, e = 1e-6) => assert.ok(Math.abs(x - y) < e, x + ' vs ' + y)
function vehicle(spec = cars[0]) {
  return {spec,kind:'car',group:new Group(),x:45,z:-3,y:.052,groundY:.17,yaw:1.19,
    gear:1,speed:0,engineRpm:spec.idle,wheelAngle:0,model:{color:'#c34835'}}
}
function cameraFor(aspect, mobile) {
  return new PerspectiveCamera(responsiveFov(SEAT_FOV, aspect, mobile), aspect, .045, 480)
}

test('C 循环三档；V 恢复最近跟车档，暂停、拍照、切摩托、下车均不残留车壳', () => {
  const state = createDriverView(), v = vehicle()
  const read = (key='', photo=false) => selectDriverView(state,v,key==='C',key==='V',photo)
  assert.equal(read(), 'near')
  assert.equal(read('C'), 'far')
  assert.equal(read('C'), 'seat')
  assert.equal(v.group.visible, false)
  assert.equal(read('C'), 'near')
  assert.equal(v.group.visible, true)
  assert.equal(read('V'), 'seat')
  v.paused = true
  assert.equal(read('C'), 'seat')
  assert.equal(read('V'), 'seat')
  v.paused = false
  assert.equal(read('V',true), 'near')
  assert.equal(v.group.visible, true)
  assert.equal(read(), 'seat')
  assert.equal(read('V'), 'near')
  assert.equal(read('C'), 'far')
  assert.equal(read('V'), 'seat')
  assert.equal(read('V'), 'far')
  assert.equal(read('V'), 'seat')
  const old = v.group
  v.group = new Group()
  read()
  assert.equal(old.visible, true)
  assert.equal(v.group.visible, false)
  assert.equal(selectDriverView(state, {kind:'moto'}, false, true, false), 'near')
  assert.equal(v.group.visible, true)
  assert.equal(read(), 'near')
  assert.equal(read('V'), 'seat')
  assert.equal(selectDriverView(state, null, true, true, false), 'near')
  assert.equal(v.group.visible, true)
  v.group.visible = false
  assert.equal(read('V'), 'seat')
  maskShell(state, null)
  assert.equal(v.group.visible, false)
})

test('九款车左驾眼点与实际尺寸相符，地平线固定，悬挂、冲撞、加速和转向不抖视线', () => {
  assert.equal(cars.length,9)
  for (const spec of cars) for (const [aspect,mobile] of displays) {
    const camera = cameraFor(aspect,mobile), v = vehicle(spec)
    const [,width,height,axle,rearZ] = dimensions[spec.id]
    for (const yaw of [0,Math.PI/2,Math.PI,5.71]) {
      v.yaw = yaw
      placeDriver(camera,v)
      camera.updateMatrixWorld()
      const pos = camera.position.clone(), forward = camera.getWorldDirection(new Vector3())
      const x = pos.x * 5 - v.x, z = pos.z * 5 - v.z
      const s = Math.sin(yaw), c = Math.cos(yaw)
      close(c * x - s * z, width * .000225)
      close(s * x + c * z, (rearZ + axle * .55) * .001)
      const eye = (pos.y - v.groundY) * 5 - v.y
      assert.ok(eye > .9 && eye < 1.4 && height / 1000 - eye >= .18)
      const horizon = pos.clone().add(new Vector3(s,0,c)).project(camera)
      close(horizon.x,0)
      close((1 - horizon.y)/2,.43)
      const road = pos.clone().add(new Vector3(s * 1, -eye / 5, c * 1)).project(camera)
      assert.ok(road.y > -.36 && road.y < .14)
      Object.assign(v,{suspPitch:-.07,impact:1,suspRoll:.05,wheelAngle:-.45,speed:60})
      placeDriver(camera,v)
      assert.ok(camera.position.equals(pos))
      assert.ok(camera.getWorldDirection(new Vector3()).equals(forward))
    }
  }
})

function canvasStub() {
  const labels = []
  return {labels,getContext:() => ({
    fillRect(){},fillText(text){ labels.push(text) },
  })}
}

test('电车、油车、中性挡及倒车按实际速度/转速读数，停车不重复上传纹理', () => {
  const v = vehicle()
  const canvas = canvasStub(), display = createDials(canvas)
  Object.assign(v,{speed:-4.4,gear:-1,engineRpm:2873})
  display.update(v,.016)
  assert.deepEqual(canvas.labels,['R','16','km/h','2850','RPM'])
  const version = display.map.version
  for (let i = 0; i < 120; i++) display.update(v,1/60)
  assert.equal(display.map.version,version)
  Object.assign(v,{spec:VEHICLE_SPECS['gpt-evija'],speed:32,gear:1})
  display.update(v,.1)
  assert.deepEqual(canvas.labels.slice(-5),['D','115','km/h','2850','EV RPM'])
  v.gear = 0
  assert.equal(readDials(v,{}).gear,'N')
  display.map.dispose()
})

test('手机、平板与桌面仪表对准左侧驾驶位，满舵时数字可见，车内转头看侧窗不挡路；卸载释放资源', t => {
  const cabin = createCockpit(canvasStub), v = vehicle()
  assert.equal(cabin.root.children.length,0)
  const cast = new Raycaster()
  for (const [aspect,mobile] of displays) {
    const camera = cameraFor(aspect,mobile)
    const hits = (x,y) => {
      cast.setFromCamera({x,y},camera)
      return cast.intersectObject(cabin.root).map(hit => hit.object.name)
    }
    for (const steer of [-.6,-.55,-.5,0,.5,.55,.6]) {
      v.wheelAngle = steer
      placeDriver(camera,v)
      camera.updateMatrixWorld()
      // 急反打保留完整行程，等待回盘结束再逐点测试仪表、车窗和外壳。
      for (let i=0;i<9;i++) cabin.update(camera,v,.05)
      cabin.root.updateMatrixWorld()
      const screen = cabin.root.getObjectByName('instruments')
      const wheel = cabin.root.getObjectByName('steering')
      close(wheel.rotation.z,cockpitAngle(v.spec.id,steer))
      const centre = screen.getWorldPosition(new Vector3()).project(camera)
      close(centre.x,aspect<.76?-.08:-.31)
      const portrait = aspect < .76
      if (portrait) assert.ok(centre.y > -.46 && centre.y < -.38)
      else assert.ok(centre.y > -.88 && centre.y < -.75)
      for (const u of [-.217,0,.217]) for (const w of [-.084,0,.084]) {
        const pt = new Vector3(u,w,0).applyMatrix4(screen.matrixWorld).project(camera)
        assert.ok(Math.abs(pt.x) < .73 && pt.y > -.95 && pt.z > -1)
        // 375 × 812 和 390 × 844 真实触控布局。保留右侧视角、下车、
        // 喇叭、加速与手刹，左侧摇杆，倒置左右手时也不遮挡。
        if (portrait) {
          assert.ok(Math.abs(pt.x) < .525)
          assert.ok((1-pt.y)/2 < .76 && (1-pt.y)/2 > .65)
        }
        assert.equal(hits(pt.x,pt.y)[0],'instruments')
      }
      for (const x of [-.62,0,.62]) for (const y of [-.342,0,.5]) {
        assert.deepEqual(hits(x,y),[])
      }
      const eyes = camera.position.clone()
      for (const yaw of [-Math.PI/2,Math.PI/2,Math.PI]) {
        placeDriver(camera,v)
        turnDriver(camera,{yaw,pitch:0})
        camera.updateMatrixWorld()
        assert.deepEqual(hits(0,0),[])
        assert.ok(camera.position.equals(eyes))
      }
    }
  }
  let draws = 0, triangles = 0, releases = 0
  cabin.root.traverse(o => {
    if (!o.isMesh) return
    draws++
    triangles += o.geometry.index.count / 3
    o.geometry.addEventListener('dispose', () => releases++)
  })
  assert.ok(draws <= 5 && triangles < 9010)
  t.diagnostic(draws + ' draws, ' + triangles + ' triangles')
  cabin.dispose()
  assert.equal(releases,draws)
  assert.equal(cabin.root.children.length,0)
  assert.equal(cabin.root.visible,false)
})

test('单面法线预通道完整覆盖两侧 A 柱、前盖、方向盘和风口，不让远景描边穿透', () => {
  const cabin = createCockpit(canvasStub), v = vehicle()
  const cast = new Raycaster()
  const normalMaterial = new MeshNormalMaterial(), original = new Map()
  for (const [aspect,mobile] of displays) {
    const camera = cameraFor(aspect,mobile)
    placeDriver(camera,v)
    camera.updateMatrixWorld()
    cabin.update(camera,v,.016)
    cabin.root.updateMatrixWorld()
    cabin.root.traverse(o=>{
      if (!o.isMesh) return
      assert.ok(o.geometry.getAttribute('normal'))
      original.set(o,o.material)
      o.material = normalMaterial
    })
    const hit = (x,y) => {
      cast.setFromCamera({x,y},camera)
      return cast.intersectObject(cabin.root)[0]?.object.name
    }
    for (const side of [-1,1]) {
      assert.equal(hit(side * .91,.27),'dash')
      assert.equal(hit(side * .941,-.1),'dash')
    }
    assert.equal(hit(aspect<.76?-.08:-.31,aspect < .76 ? -.41 : -.8),'instruments')
    if (!mobile) {
      assert.equal(hit(-.31,-.445),'steering')
      assert.equal(hit(.365,-.493),'bonnet')
      assert.equal(hit(.62,-.77),'dash')
    }
    for (const [mesh,material] of original) mesh.material = material
  }
  normalMaterial.dispose()
  cabin.dispose()
})
