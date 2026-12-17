import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Mesh, MeshBasicMaterial, PlaneGeometry, PerspectiveCamera, Raycaster, Vector3} from 'three'
import {dashboardGeometry, hoodGeometry, wheelGeometry, binnacleGeometry} from './cockpitBody.js'

const cars = ['gpt-992-gt3','gpt-964-rs','gpt-m4-f82','gpt-aventador-svj',
  'gpt-revuelto','gpt-emira','gpt-evija','city-hatch','city-crossover']
const parts = [dashboardGeometry,hoodGeometry,wheelGeometry,binnacleGeometry]

test('四批次各自具备九种不同轮廓，默认 GT3，含动态面板不超 9000 三角形', t => {
  const totals = cars.map(()=>2)
  for (const make of parts) {
    const positions = new Set()
    for (const [i,id] of cars.entries()) {
      const g = make(id), a = g.attributes
      assert.equal(g.groups.length,0)
      for (const key of ['position','color','normal']) {
        assert.equal(a[key].count,a.position.count)
        assert.ok(a[key].array.every(Number.isFinite))
      }
      positions.add(a.position.array.join(','))
      if (!i) assert.deepEqual(a.position.array,make().attributes.position.array)
      totals[i]+=g.index.count/3
      if (make===dashboardGeometry) assert.ok(make(id,true).index.count<=g.index.count)
      g.dispose()
    }
    assert.equal(positions.size,cars.length,make.name)
  }
  t.diagnostic(totals.join(', '))
  assert.ok(totals.every(n=>n<=9000))
})

function fixture(id,aspect) {
  const root = new Group(), camera = new PerspectiveCamera(aspect<.76 ? 84 : 61,aspect,.045,480)
  const portrait = aspect<.76, t = Math.tan(camera.fov*Math.PI/360)
  const axis = portrait ? -.08 : -.31, u = t*Math.min(portrait ? .9 : 1,aspect/.54)
  const d = portrait ? .154 : .11, scale = d*(portrait ? Math.min(t*.74,u) : u)
  const panel = new PlaneGeometry(.444,.171)
  const material = new MeshBasicMaterial()
  const [dash,hood,wheel,casework,screen] = [...parts.map(make=>make(id,portrait)),panel].map(g=>new Mesh(g,material))
  for (const m of [dash,hood]) m.scale.set(Math.max(.32,t*aspect),t,1)
  wheel.position.set(axis*aspect*t*.11,-(portrait ? .938 : .802)*t*.11,-.11)
  wheel.scale.set(.11*u,.11*u,1)
  for (const m of [casework,screen]) {
    m.position.set(axis*aspect*t*(d-.008),portrait ? -.429*t*d : wheel.position.y+.055*.11*u,-d)
    m.scale.set(scale,scale,1)
  }
  screen.position.z+=.008
  root.add(dash,hood,wheel,casework,screen)
  root.updateMatrixWorld()
  return {root,camera,wheel,screen,dash}
}

test('单面预通道可见 A 柱，前方、两侧及后窗无遮挡，旋转不盖住仪表四角', () => {
  const cast = new Raycaster()
  for (const id of cars) for (const aspect of [16/9,844/390,390/844,.75]) {
    const {root,camera,wheel,screen,dash} = fixture(id,aspect)
    function hit(x,y) {
      cast.setFromCamera({x,y},camera)
      return cast.intersectObject(root)[0]?.object
    }
    for (const s of [-1,1]) {
      if (id==='gpt-992-gt3') {
        // GT3 左舵。旧柱位让出路口，另一侧仅在向副驾侧环视时可见。
        assert.ok(!hit(s*.91,.27) && !hit(s*.941,-.1),id)
        for (const y of [-.3,-.1,0,.27,.47]) assert.ok(!hit(s*.927,y),id+' '+aspect+' '+y)
        assert.ok(!hit(s*.986,0))
        const edge = s<0 ? -.983 : 1.08
        assert.equal(hit(edge,.27),dash)
        assert.ok(!hit(edge+s*.039,.27) && !hit(edge-s*.039,.27))
      } else {
        assert.ok(hit(s*.91,.27)===dash && hit(s*.941,-.1)===dash,id)
      }
    }
    for (const yaw of [-Math.PI/2,Math.PI/2,Math.PI,0]) {
      camera.rotation.y=yaw
      camera.updateMatrixWorld()
      assert.ok(!hit(0,0),id)
    }
    for (const a of [-2.8,-1.57,-.76,0,.76,1.57,2.8]) {
      wheel.rotation.z=a
      wheel.updateMatrixWorld()
      for (const x of [-.62,0,.62]) assert.ok(!hit(x,-.342),id+' '+aspect+' '+x)
      for (const x of [-.221,0,.221]) for (const y of [-.085,.085]) {
        const v = new Vector3(x,y,0).applyMatrix4(screen.matrixWorld).project(camera)
        assert.ok(hit(v.x,v.y)===screen,id+' '+aspect+' '+a)
      }
    }
  }
})

test('GT3 横屏可见黄色回正带、车头与右侧中控，窄屏转向后仪表上方仍留空', () => {
  const cast = new Raycaster()
  for (const aspect of [16/9,390/844]) {
    const {root,camera,wheel,dash} = fixture('gpt-992-gt3',aspect)
    function first(x,y) {
      cast.setFromCamera({x,y},camera)
      return cast.intersectObject(root)[0]
    }
    const axis = aspect>1 ? -.31 : -.08
    const mark = new Vector3(0,.359,.006).applyMatrix4(wheel.matrixWorld).project(camera)
    const hit = first(mark.x,mark.y)
    assert.ok(hit?.object===wheel)
    const color = wheel.geometry.attributes.color
    const i = hit.face.a
    assert.ok(color.getX(i)>color.getY(i) && color.getY(i)>5*color.getZ(i))
    assert.ok(first(aspect>1 ? .15 : .76,-.73)?.object===dash)
    if (aspect>1) assert.ok(first(.365,-.493)?.object===root.children[1])
    wheel.rotation.z=Math.PI
    wheel.updateMatrixWorld()
    assert.ok(!first(axis,-.342))
  }
})
