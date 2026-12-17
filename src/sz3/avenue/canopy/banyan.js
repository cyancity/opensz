import * as T from 'three'

const tau = 2 * Math.PI
const point = (angle, radius, y) => new T.Vector3(Math.cos(angle)*radius, y, Math.sin(angle)*radius)
const green = hex => new T.Color(hex)
const shade = green('#246250'), jade = green('#4c964a'), sun = green('#97c955')
const wood = green('#795944'), bark = green('#493830')

// One indexed surface per LOD. Coordinates are relative to the original crown socket.
export function banyanGeometry(level) {
  const positions = [], normals = [], colors = [], indices = []
  function vertex(p, n, c) {
    positions.push(p.x, p.y, p.z)
    n.normalize()
    normals.push(n.x, n.y, n.z)
    colors.push(Math.round(255*c.r), Math.round(255*c.g), Math.round(255*c.b))
    return positions.length/3 - 1
  }

  // Two offset, scalloped rings. The light-facing rim is yellow-green,
  // with cooler bounced light underneath and darker seams between pads.
  function pad(origin, a, w, h, depth, sides, tone) {
    const lower = [], upper = []
    function sample(u, y, r) {
      const dx = Math.cos(u)*r, dz = Math.sin(u)*r
      const p = point(a, w*(dx + .14*y), h*(y - .16*dx))
        .add(point(a + Math.PI/2, depth*dz, 0)).add(origin)
      const n = point(a+u, r, y*1.2 + .21)
      const t = T.MathUtils.clamp(.37 + p.y*.61 + y*.25 + dx*.085, 0, 1)
      const c = t < .55 ? shade.clone().lerp(jade, t/.55) : jade.clone().lerp(sun, (t-.55)/.45)
      return vertex(p, n, c.multiplyScalar(tone))
    }
    const base = sample(0,-1,0), top = sample(0,1,0)
    for (let i=0; i<sides; i++) {
      const u = i*tau/sides
      lower.push(sample(u,-.35+.11*Math.sin(u*2+a), .91+.09*Math.cos(3*u+a)))
      upper.push(sample(u+.43,.46+.14*Math.cos(u*2-a), .88+.1*Math.sin(3*u+a)))
    }
    for (let i=0; i<sides; i++) {
      const j = (i+1)%sides
      indices.push(base,lower[i],lower[j], lower[i],upper[i],lower[j],
        upper[i],upper[j],lower[j], upper[i],top,upper[j])
    }
  }

  // Open tapered sections. Ends disappear inside the trunk, a fork or a pad.
  function limb(start, end, r0, r1) {
    const axis = end.clone().sub(start).normalize()
    const side = axis.clone().cross(new T.Vector3(1,0,0)).normalize()
    const first = positions.length/3
    for (let i=0; i<3; i++) {
      const n = side.clone().applyAxisAngle(axis, i*tau/3)
      vertex(start.clone().addScaledVector(n,r0), n, bark)
      vertex(end.clone().addScaledVector(n,r1), n, wood)
      const k = first+i*2, j = first+(i+1)%3*2
      indices.push(k,j,k+1, j,j+1,k+1)
    }
  }

  // Paired, pointed leaflets along a bowed shoot. Open gaps survive the
  // depth/outline pass. Bend the underside normals skyward to fake thin-leaf
  // transmission with the scene's own lights (also dims at night).
  function spray(root, a, length, dip, phase) {
    const tip = root.clone().add(point(a,length,dip))
    const elbow = root.clone().lerp(tip,.53)
    elbow.y += .04
    limb(root,elbow,.008,.005)
    limb(elbow,tip,.005,.002)
    for (let i=0; i<5; i++) {
      const s = i%2 ? -1 : 1
      const p = i<2 ? root.clone().lerp(elbow,.45+i*.24)
        : elbow.clone().lerp(tip,(i-2)*.5)
      const f = a + (i===4 ? .08 : s*(.89+.19*Math.cos(phase+i)))
      const v = point(f,.082+.02*Math.sin(i+phase), -.038+.033*Math.sin(phase-i*2))
      const wing = point(f+Math.PI/2,.031,s*.023)
      const m = p.clone().addScaledVector(v,.45)
      m.y += .014
      const n = wing.clone().cross(v).normalize()
      const c = jade.clone().lerp(sun,.29+.25*Math.sin(i+phase)+.2*p.y)
      const light = c.clone().lerp(sun,.58)
      const dark = c.clone().lerp(shade,.42)
      const blade = [p,m.clone().add(wing),p.clone().add(v),m.clone().sub(wing)]
      for (const front of [true,false]) {
        const normal = front ? n : new T.Vector3(-n.x,.46,-n.z)
        const k = vertex(blade[0],normal,dark)
        vertex(blade[1],normal,c)
        vertex(blade[2],normal,light)
        vertex(blade[3],normal,dark)
        if (front) indices.push(k,k+1,k+2,k,k+2,k+3)
        else indices.push(k,k+2,k+1,k,k+3,k+2)
      }
    }
  }

  if (level === 'far') {
    pad(point(0,0,.056),.32,.746,.47,.72,5,1)
  } else {
    // Unequal lateral scaffolds, a high offset leader and a broad low skirt.
    pad(point(2,.075,.228),2,.51,.298,.48,5,1.03)
    const skirts = [
      [0,.38,.028,.345,.27], [1.22,.31,.112,.35,.31], [2.63,.405,-.005,.30,.24],
      [3.74,.34,.095,.34,.295], [5.11,.375,.012,.32,.25],
    ]
    for (const [i,[a,r,y,w,h]] of skirts.entries()) {
      const center = point(a,r,y)
      pad(center,a,w,h,.38,4,.91+.045*(i%3))
      const fork = point(a,.014,-.395+.009*i)
      const joint = point(a,.21,y-.164)
      if (level !== 'near') {
        limb(fork,center,.048,.023)
        continue
      }
      // Forked boughs and short hanging aerial roots on the older limbs.
      limb(fork,joint,.048,.032)
      limb(joint,point(a+.32,r,y),.032,.015)
      limb(joint,point(a-.42,r+.046,y-.05),.023,.009)
      if (i%2===0) {
        for (let j=0; j<3; j++) {
          const start = fork.clone().lerp(joint,.74+.1*j)
          limb(start,start.clone().add(point(a-.41,.012,-.072-.043*((j+i)%3))),.006,.001)
        }
      }
      for (let j=0; j<3; j++) {
        const b = a+(j-1)*.49
        const anchor = point(b,.483+.038*Math.cos(i+j),y+(j===1?.089:-.076))
        pad(anchor,b,.184,.137,.187,4,.96+.06*j)
        spray(anchor,b+.12,.19,-.101+.045*Math.sin(i+j),2*i+j)
        spray(anchor,b-.42,.143,.074+.024*Math.cos(i-j),i+2*j)
      }
      const bud = point(a,.287+.037*Math.sin(i*2),.343+.05*Math.cos(i*3))
      pad(bud,a,.175,.145,.205,4,1.08)
      spray(bud,a,.164,.103,2*i)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geometry.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true))
  geometry.setIndex(indices)
  return geometry
}
