// Original low-poly display car. Build the three files in memory first.
// No imported models, image data, network requests or extra dependencies.
import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {Document, NodeIO} from '@gltf-transform/core'
import {BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Sections from the rear toward +Z. Widths are measured to either side of X=0.
function shell(sections) {
  const rings = sections.map(([z, bottom, top, y, h]) => {
    const r = Math.min((h-y)/3, .065)
    return [[-bottom+r,y,z], [bottom-r,y,z], [bottom,y+r,z], [top,h-r,z],
      [top-r,h,z], [-top+r,h,z], [-top,h-r,z], [-bottom,y+r,z]]
  })
  const points = []
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i-1], b = rings[i]
    for (let j = 0; j < 8; j++) {
      const k = (j+1)%8
      points.push(...a[j], ...a[k], ...b[k], ...a[j], ...b[k], ...b[j])
    }
  }
  const rear = rings[0], front = rings.at(-1)
  for (let j = 1; j < 7; j++) {
    points.push(...rear[0], ...rear[j+1], ...rear[j], ...front[0], ...front[j], ...front[j+1])
  }
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}

async function carBytes() {
  const doc = new Document(), scene = doc.createScene(), buffer = doc.createBuffer()
  const mesh = doc.createMesh('Tide')
  scene.addChild(doc.createNode().setMesh(mesh))
  doc.getRoot().setDefaultScene(scene)
  const groups = new Map()
  const paint = '#198880', glass = '#183347', cream = '#ffe5bb', tire = '#202329'
  const lamp = '#fff8de', brake = '#dc4931', trim = '#a2bac3'
  function part(color, geometry) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    if (!groups.has(color)) groups.set(color, [])
    groups.get(color).push(g)
  }
  function box(color, w, h, d, x, y, z) {
    part(color, new BoxGeometry(w,h,d).translate(x,y,z))
  }
  function wheel(color, r, width, x, z) {
    part(color, new CylinderGeometry(r,r,width,24).rotateZ(Math.PI/2).translate(x,.325,z))
  }
  part(paint, shell([
    [-1.90,.65,.65,.35,.75], [-1.64,.754,.77,.255,.88],
    [ .89,.754,.77,.255,.84], [1.55,.75,.745,.27,.77], [1.90,.65,.65,.35,.68],
  ]))
  part(glass, shell([
    [-1.58,.715,.68,.81,.92], [-1.30,.735,.63,.81,1.46],
    [ .52,.735,.63,.81,1.46], [1.09,.715,.67,.81,.89],
  ]))
  box(cream, 1.235,.064,1.89, 0,1.478,-.39)
  for (const side of [-1, 1]) {
    box(tire, 1.27,.107,.066, 0,.4,side*1.897)
    box(tire, 1.10,.128,.026, 0,.562,side*1.9)
    box(lamp, .32,.078,.022, side*.404,.562,1.917)
    box(brake, .31,.078,.022, side*.404,.562,-1.917)
    part(cream, new BoxGeometry(.036,.627,.083).rotateZ(side*.222).translate(side*.679,1.16,-.345))
    box(cream,.096,.086,.158, side*.832,1.01,.708)
    box(glass,.16,.04,.06, side*.764,1.003,.705)
    box(trim,.03,.04,.19, side*.768,.74,-.19)
    box(cream,.031,.035,1.65, side*.765,.365,0)
    for (const z of [-1.19, 1.19]) {
      wheel(tire,.325,.21,side*.762,z)
      wheel(trim,.221,.024,side*.862,z)
      wheel(paint,.154,.011,side*.873,z)
      wheel(cream,.061,.006,side*.877,z)
    }
  }
  // Batch static surfaces by paint. One mesh, no external buffers or textures.
  for (const [hex, parts] of groups) {
    const g = mergeGeometries(parts)
    const material = doc.createMaterial().setBaseColorFactor([...new Color(hex).toArray(), 1])
      .setMetallicFactor(hex === trim ? .7 : .18).setRoughnessFactor(hex === glass ? .17 : .49)
    const primitive = doc.createPrimitive().setMaterial(material)
    for (const name of ['position','normal']) {
      const attribute = doc.createAccessor().setType('VEC3').setBuffer(buffer).setArray(g.getAttribute(name).array)
      primitive.setAttribute(name.toUpperCase(), attribute)
    }
    mesh.addPrimitive(primitive)
  }
  return new NodeIO().writeBinary(doc)
}

export async function exhibit() {
  const pack = {version: 1, cars: [{
    id: 'tide', title: '潮汐', variant: '街角小车', color: '#198880',
    dims: [3860, 1760, 1510, 2380, -1190],
  }]}
  // Display mode places the active car at (0, .087, 0). Slots are for other cars.
  const roof = {
    kind: 'roof-layout', version: 1, slots: [], lift: null, panel: null,
    discs: [['graphite',0,.032,0,3.03,.064,3.1], ['stone',0,.074,0,2.98,.020,2.98]],
    rings: [['gold',2.9,.028,.085], ['guide',2.73,.018,.085]],
    boxes: Array.from({length:24}, (_, i) => {
      const a = Math.PI*i/12
      return [i%6 ? 'guide' : 'white', 2.82*Math.sin(a), .085, 2.82*Math.cos(a), .026, .002, .07, a]
    }),
    pools: [], signs: [],
  }
  const json = (name, value) => new File([JSON.stringify(value, null, 2) + '\n'], name, {type:'application/json'})
  return [new File([await carBytes()], 'tide.glb', {type:'model/gltf-binary'}),
    json('pack.json', pack), json('roof.json', roof)]
}

if (import.meta.main) {
  const [folder, ...extra] = process.argv.slice(2)
  if (!folder || extra.length || folder.startsWith('-')) {
    console.error('用法  node docs/workshop/showcar.mjs 新目录名')
    process.exitCode = 1
  } else {
    try {
      const files = await exhibit()
      await mkdir(folder) // refuse an existing directory, even if empty
      for (const file of files) {
        await writeFile(join(folder,file.name), new Uint8Array(await file.arrayBuffer()), {flag: 'wx'})
      }
      console.log('已生成 tide.glb、pack.json、roof.json，请在车型展览中一次选中这三个文件。')
    } catch (error) {
      console.error(error.code === 'EEXIST' ? '目标已存在，请改用新的目录名。' : '生成失败，请检查依赖和目录的写入权限。')
      process.exitCode = 1
    }
  }
}
