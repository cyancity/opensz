import * as T from 'three'
import { prefab } from './shapes.js'
import { roads, intervals, crossings, crossingGap, half, roadXY, seeded } from './streets.js'

const q = Math.PI / 2

function palmGeometry() {
  const rng = seeded(1238)
  const tree = prefab(part => {
    function bark(r1,r2,h,tint,y) {
      const trunk = new T.CylinderGeometry(r1,r2,h,7)
      trunk.attributes.uv.array.fill(.5)
      part(trunk,tint,0,y,0)
    }
    bark(.116,.236,6.54,0x876b53,3.27)
    bark(.215,.126,.95,0x738851,6.45)
    // Curved pinnate fronds with a lighter upright layer and drooping tips.
    for (let i = 0; i < 17; i++) {
      const g = new T.PlaneGeometry(1,1,1,12)
      const p = g.attributes.position
      const length = 1.42 + .068 * i + rng() * .34
      const drop = 1.73 - i * .21
      for (let n = 0; n < p.count; n++) {
        const t = .5 - p.getY(n)
        const w = Math.pow(Math.sin(t * Math.PI), .46) * (.8 + .35 * rng())
        p.setXYZ(n, p.getX(n) * w, 1.06 * Math.sin(t * Math.PI) + t * drop, t * length)
      }
      g.computeVertexNormals()
      part(g, i < 5 ? 0x8ca864 : i < 12 ? 0x459161 : 0x235f51,0,6.79,0,i * 2.406)
    }
  })
  tree.name='palm'
  return tree
}
function banyanGeometry() {
  const rng = seeded(502)
  const tree = prefab(part => {
    part(new T.CylinderGeometry(.167,.31,4.6,7),0x70594c,0,2.3,0)
    for (let i = 0; i < 10; i++) {
      const a = 2.4 * i, x = Math.sin(a), z = Math.cos(a)
      const g = new T.DodecahedronGeometry(1.41 + .71 * rng())
      g.scale(1,.66 + .21 * rng(),1)
      part(g, [0x31745b,0x428c6d,0x38705f,0x709750][i%4],x*(2-i*.18), 4.17 + i*.24, z*(2-i*.18),a,.12,.25)
      if (i<4) part(new T.CylinderGeometry(.056,.13,2.52,5),0x574b41,x*.82,3.45,z*.82,a,.679)
    }
  })
  tree.name='banyan'
  return tree
}

function lightMasts(props, bulbs) {
  const {box, pole} = props
  for (const r of roads) {
    if (r.key === 'access') continue
    for (const cross of crossings(r)) {
      if (cross.key === 'access') continue
      for (const sign of [-1, 1]) {
        const stop = cross.at - sign * (half(cross) + 3.36)
        const w = half(r)
        const [x,z] = roadXY(r,stop,sign*(w+.9))
        pole(0x8e9da6,x,2.98,z,.117,5.96)
        const [cx,cz] = roadXY(r,stop,sign*(w*.5+.89))
        box(0x778da1,cx,5.9,cz,w+.11,.19,.16,r.ns ? q : 0)
        for (const lane of [.67,r.lanes-1]) {
          const v = sign * (r.median + lane * r.lane)
          const [sx,sz] = roadXY(r,stop,v)
          box(0x101821,sx,5.57,sz,1.68,.68,.27,r.ns ? q : 0)
          for (let slot = 0; slot < 3; slot++) {
            const [bx,bz] = roadXY(r,stop-sign*.161,v+sign*.52*(slot-1))
            bulbs.push({position:[bx,5.57,bz],ns:r.ns,slot})
          }
        }
      }
    }
  }
}

export function streetscape(props, sign, bulbs) {
  const { box, pole, put, leaves, gleam } = props
  const rand = seeded(698)
  const palm = palmGeometry(), banyan = banyanGeometry()
  const tree = (x,z,isPalm) => {
    const scale = .8 + rand() * .38
    put(isPalm ? palm : banyan,0xffffff,x,.14,z,scale,scale,scale,rand()*Math.PI*2)
  }
  const shrubs = (x,z,angle,length,width,bloom) => {
    box(0x224837,x,.53,z,length,.77,width,angle)
    const dx = Math.cos(angle), dz = -Math.sin(angle)
    for (let i = .63; i < length; i += 1.68) {
      const d = i - length/2 + rand()*.22
      const x0 = x+dx*d, z0 = z+dz*d
      leaves(rand()>.5 ? 0x3d6e4a : 0x537853,x0,.89,z0,1.29,.35+rand()*.22,width*.52,angle)
      if (Math.max(Math.abs(x0),Math.abs(z0))>127) continue
      const n = width>3 ? 4 : 3
      for (let j=0;j<n;j++) {
        const s = (j%2 ? 1 : -1) * width * (.17+.19*rand())
        const along = j<2 ? -.43 : .46
        const color = bloom && rand()>.38 ? (rand()<.7 ? 0xc74577 : 0xf2798d) : 0x30684e
        leaves(color,x0+along*dx-s*dz,1.12+rand()*.24,z0+along*dz+s*dx,
          .53+rand()*.31,.21+rand()*.17,Math.min(.86,width*.34),angle+rand()*.6)
      }
    }
  }
  for (const r of roads) {
    const w = half(r), angle = r.ns ? 0 : -q
    for (const [a,b] of intervals(r)) {
      const length = b - a, u = (a+b)/2
      const [x,z] = roadXY(r,u)
      if (r.lanes > 1) {
        const span=length-2*crossingGap
        box(0x87949c,x,.13,z,span,.26,r.median*2,angle)
        shrubs(x,z,angle,span-1.27,r.median*2-.21,r.key!=='qiaoxiang')
        if (r.key === 'shennan') for (let d=a+6;d<b-4;d+=10.5) tree(...roadXY(r,d),true)
      }
      for (const side of [-1,1]) {
        const [cx,cz] = roadXY(r,u,side*(w+.13))
        box(0xaeb2b8,cx,.1,cz,length-2*crossingGap,.2,.28,angle)
      }
    }
    for (const [a,b] of intervals(r,4)) {
      for (const side of [-1,1]) {
        for (let d=a+1; d<b; d+=8.7) {
          if (r.key==='nonglin' && ((side===1 && d>-48 && d<-26) || (side===-1 && d>22 && d<38))) continue
          if (r.key==='nonglin' && side===-1 && Math.abs(d+46.19)<3.3) continue
          if (r.key==='shennan' && d>1 && d<13) continue
          const [x,z] = roadXY(r,d,side*(w+1.37))
          box(0x263747,x,.076,z,2.42,.152,1.79,angle)
          tree(x,z,r.lanes>1 && (r.key==='shennan' || Math.floor(d*3)%3!==0))
        }
        for (let d=a+5; d<b; d+=18) {
          const [x,z] = roadXY(r,d,side*(w+.49))
          const [ax,az] = roadXY(r,d,side*(w-.53))
          const [lx,lz] = roadXY(r,d,side*(w-1.67))
          pole(0x6a7d91,x,3.9,z,.092,7.8)
          box(0x92a1a8,ax,7.77,az,.128,.119,2.25,angle)
          box(0x627383,lx,7.78,lz,.46,.17,1.26,angle)
          box(0xfff0c0,lx,7.649,lz,.43,.099,1.11,angle)
          gleam(0xffcd8b,lx,7.57,lz)
        }
      }
    }
  }
  lightMasts(props,bulbs)

  // Bus stop with a solar canopy and a pair of backlit timetables.
  for (const x of [25.15,29.82,34.49]) pole(0x9da7b9,x,1.71,-50,.094,3.43)
  box(0x214c58,29.82,1.74,-50.2,9.86,2.72,.26)
  box(0x337f80,29.82,3.56,-49.1,10.28,.25,2.68)
  box(0xbafdea,29.82,3.43,-47.75,10.36,.17,.18)
  box(0xced4d9,29.82,.53,-49.53,7.5,.18,.59)
  for (let i = 0; i < 6; i++) box(0x162c44,26.04 + i*1.5,3.72,-49.1,1.32,.07,2.35)
  sign('印力中心','公交站   BUS STOP',27.5,1.97,-50.034,4.25,1.55,0,'#126e66')
  sign('农林路','NONGLIN RD',32.16,1.97,-50.034,4.25,1.55,0,'#1e516b')

  // Qiaoxiang metro canopy at the corner of the commercial block.
  box(0x2b3f57,-37,.145,-21.64,13.32,.29,5.43)
  box(0x151e2b,-37,.3,-21.64,10.64,.02,4.42)
  for (let i = 0; i < 8; i++) box(0x6e7d8b,-40.9+i*.45,.31,-21.64,.37,.028,4.1)
  for (const s of [-1,1]) {
    for (const x of [-42.83,-37.13,-31.43]) pole(0xb9c9cf,x,1.89,-21.64+s*2.35,.107,3.79)
    box(0x36576d,-37.13,.68,-21.64+s*2.35,11.69,.81,.12)
    box(0x1c8976,-37.13,3.51,-21.64+s*2.56,12.49,.73,.29)
    box(0xbeffe5,-37.13,3.12,-21.64+s*2.56,12.47,.083,.25)
  }
  box(0x2d6d7c,-37.13,3.75,-21.64,12.54,.16,5.34)
  for (let i = 0; i < 8; i++) box(0x83bdc2,-43.11+i*1.7,3.86,-21.64,.095,.08,5.42)
  sign('侨香站   A','QIAOXIANG   ·   METRO',-37.13,3.9,-21.64,8,2.11,0,'#008775','#f1ffef',-q)
  sign('侨香站   A','QIAOXIANG',-30.77,3.33,-21.64,5.32,1.07,q,'#008775')
  box(0x11403b,-46,2.67,-23.2,.79,5.34,.72)
  box(0x1e9975,-46,4.96,-23.2,3.32,1.19,.31)
  sign('侨香   A','QIAOXIANG',-46,4.96,-23.02,3.26,1.17,0,'#008775')
  // Direction boards face the approaching drivers on either side of Nonglin.
  for (const s of [-1,1]) {
    const x = s>0 ? 37.4 : -46.19, z = -36 + s*6.12
    pole(0x8293a2,x,4.48,-36+s*11.42,.162,8.96)
    box(0x748b9c,x,8.01,z,.19,.2,11.1)
    box(0x263c50,x,7.46,z,.29,3.27,10.24)
    sign(s>0 ? '↑  深南大道' : '↑  侨香路',s>0 ? 'SHENNAN BLVD' : 'QIAOXIANG RD',x-s*.17,7.46,z,10.06,3.16,-s*q)
    box(0xf0d499,x-s*.21,9.16,z,.45,.08,10.15)
  }

  // Planted pedestrian bridge spanning both carriageways, with ramps down
  // to the park edge. The roadway remains clear all the way below it.
  const z = 6.4
  box(0x98a4b0,78.36,6.76,z,46.62,.58,4.24)
  box(0x4d6176,78.36,7.09,z,46.55,.14,3.89)
  for (const x of [56.1,79,100.48]) {
    pole(0x8996a6,x,3.33,z,.66,6.66)
    for (const d of [-1,1]) pole(0x8596a1,x+d*1.41,5.06,z,.34,3.97,0,-d*.69)
  }
  for (const s of [-1,1]) {
    const zs=z+s*2.05
    box(0x9cabb5,78.36,7.68,zs,46.58,1.34,.14)
    box(0xffdaa4,78.36,6.47,zs,46.58,.15,.25)
    box(0x285844,78.36,7.92,zs,46.43,.53,.83)
    for (let i=0;i<101;i++) {
      const x=55.48+i*.454
      leaves(i%4 ? (i%3 ? 0xdc5681 : 0x942d4e) : 0x3a8350,x,8.16+rand()*.144,zs+rand()*.29-.15,.46,.26+rand()*.23,.393,rand())
    }
    for (let i=0;i<=6;i++) gleam(0xffdb8a,56.4+i*7.54,6.32,zs)
    const x=s===1 ? 99.86 : 56.72
    box(0x627389,x,3.31,-2.48,2.91,.5,15.17,0,-.472)
    pole(0x72828a,x,1.68,-2.48,.31,3.36)
    for (const d of [-1,1]) box(0xf6cb95,x+d*1.42,4.66,-2.5,.142,.1,15.32,0,-.472)
    for (let step=0;step<28;step++) {
      const height = 7.14-step*.25
      box(0x7e8b99,x,height-.153,z-2.3-step*.49,2.85,.3,.52)
      for (const d of [-1,1]) box(0x567888,x+d*1.42,height+.39,z-2.3-step*.49,.11,1.03,.52)
    }
    sign('深南大道','SHENNAN BLVD',79,7.44,zs+s*.166,11,1.51,s<0 ? Math.PI : 0,'#175597')
  }
  box(0x23547c,55,7.13,z,.34,2.17,6.54)
  sign('深南大道','SHENNAN BLVD',54.8,7.13,z,6.47,2.1,-q)

  // A pocket park in the setback between the mall and Shennan.
  for (const x of [28.2,51.7]) for (const z0 of [-15.6,-7.2,1.1,14.46]) tree(x,z0,x===51.7)
  for (const z0 of [-17.27,17.22]) for (const x of [32.8,41,46.25]) tree(x,z0,false)
  for (const x of [31.6,48]) {
    shrubs(x,-7.6,q,15.13,1.24,true)
    shrubs(x,12,q,4,1.24,true)
    for (const z0 of [3.62,9.16]) {
      pole(0x9c9aa1,x,1.98,z0,.091,3.97)
      box(0xffe4ba,x,4.1,z0,.41,.53,.41)
      gleam(0xffcc86,x,4.11,z0)
    }
  }
  for (const z0 of [2.6,10.44]) for (const x of [29.6,43.2]) {
    box(0x965637,x,.63,z0,3.45,.156,.67)
    box(0xa56941,x,1.04,z0+(z0<5?-.34:.34),3.45,.63,.09)
    for(const d of [-1,1]) box(0x33445b,x+d*1.34,.29,z0,.132,.58,.59)
  }
  for (const [radius,y,color] of [[4.7,.164,0x8f9dad],[4.32,.26,0x409da5],[4.11,.32,0x26647c]]) pole(color,42.8,y,-5.24,radius,.32)
  for (let i=0;i<11;i++) {
    const a=i*Math.PI*2/11, x=42.8+Math.cos(a)*3, z0=-5.24+Math.sin(a)*3
    pole(0x9deafa,x,1.26,z0,.064,1.61)
    gleam(0x76d2ff,x,.65,z0)
  }
}
