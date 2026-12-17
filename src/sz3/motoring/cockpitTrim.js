import {BufferGeometry, Color, Float32BufferAttribute, Vector3} from 'three'

export const defaultCar = 'gpt-992-gt3'
export const tau = 2 * Math.PI
export const ink = 0x070b10, steel = 0xb7c2ca

// 表皮、软包、滚边、轮圈、握位、镶条。颜色按 sRGB 输入，亮度在线性空间烘焙。
const cabins = {
  [defaultCar]: ['gt', 0x414851,0x262c34,0xffce36,0x343940,0x222831,0x788693],
  'gpt-964-rs': ['rs', 0x574b43,0xa9754e,0xe4bf86,0x332f2d,0x423b37,0x947455],
  'gpt-m4-f82': ['m4', 0x354152,0x853736,0x55b4ff,0x273445,0x303642,0x4e6886],
  'gpt-aventador-svj': ['svj', 0x373e40,0x262f29,0xb2ec46,0x292d32,0x495543,0x779449],
  'gpt-revuelto': ['rev', 0x3f3838,0xbf532d,0xff7b2f,0x342d31,0x9d4225,0xc58050],
  'gpt-emira': ['em', 0x2f4549,0xb67841,0xffcf79,0x253738,0x976238,0xc4a370],
  'gpt-evija': ['ev', 0x2b3845,0x657686,0x5af9eb,0x313d4b,0x8fa3ac,0x56acae],
  'city-hatch': ['hatch', 0x535860,0x797676,0xff8068,0x45474c,0x393c42,0xc65547],
  'city-crossover': ['cross', 0x45535a,0xded3b9,0x76e3d5,0x414a50,0xc5bda8,0xbe9268],
}

export function interior(id) {
  const [name, top, pad, thread, rim, grip, trim] = Object.hasOwn(cabins,id) ? cabins[id] : cabins[defaultCar]
  return {name, top, pad, thread, rim, grip, trim}
}

// shell 使用眼点坐标。wheel 与 binnacle 使用局部 XY，正 Z 朝向驾驶员。
export function builder(local = false) {
  const position = [], color = [], index = []
  const tint = new Color(), a = new Vector3(), b = new Vector3(), c = new Vector3()
  function triangle(i,j,k,torus) {
    a.fromArray(position, i*3)
    b.fromArray(position, j*3).sub(a)
    c.fromArray(position, k*3).sub(a)
    b.cross(c)
    if (!b.lengthSq()) return
    // 单面法线预通道。完整环面的背面保留外法线，其他饰面朝向眼点。
    if (torus || (local ? b.z < 0 : b.dot(a) > 0)) index.push(i,k,j)
    else index.push(i,j,k)
  }
  function grid(cols,rows,point,torus = false) {
    for (let j=0;j<=rows;j++) for (let i=0;i<=cols;i++) {
      const [x,y,z,rgb,k=1] = point(i,j)
      const d = position.length/3
      position.push(x,y,z)
      tint.set(rgb)
      color.push(tint.r*k,tint.g*k,tint.b*k)
      if (i && j) {
        const p = d-cols-2
        triangle(p,p+1,d,torus)
        triangle(d,d-1,p,torus)
      }
    }
  }
  const point = local ? (x,y,z,rgb,k) => [x,y,z,rgb,k] : (x,y,z,rgb,k) => [-x*z,-y*z,z,rgb,k]
  // 均在投影前描述饰件轮廓。负 Z 为仪表台上的实际纵深。
  function line(x,y,X,Y,width,z,rgb,k=1,end=k) {
    const f = width*.5/Math.hypot(X-x,Y-y)
    grid(1,1,(u,v) => {
      const h = (2*v-1)*f
      return point((u ? X : x)-(Y-y)*h,(u ? Y : y)+(X-x)*h,z,rgb,u ? end : k)
    })
  }
  function plate(x,y,w,h,cut,layers,skew=0) {
    const outline = cut < 0 ? Array.from({length : -cut},(_,i) =>
      [Math.cos(i*tau/-cut),Math.sin(i*tau/-cut)]) :
      [[-1+cut,1],[1-cut,1],[1,1-cut],[1,cut-1],[1-cut,-1],[cut-1,-1],[-1,cut-1],[-1,1-cut]]
    grid(outline.length,layers.length-1,(i,j) => {
      const [u,v] = outline[i%outline.length]
      const [scale,z,rgb,k=1] = layers[j]
      return point(x+(u*w/2+v*skew)*scale,y+v*h/2*scale,z,rgb,k*(1+.38*v*scale))
    })
  }
  function finish() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(position,3))
    geometry.setAttribute('color',new Float32BufferAttribute(color,3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
  return {grid,point,line,plate,finish}
}
