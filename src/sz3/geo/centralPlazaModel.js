// Central district details, in metres. Source notes in centralPlaza.md.
import { PanelBatch, side, tree } from './plazaGeometry.js'
import { EXPO_DOOR, EXPO_NORTH } from './expoLayout.js'
import { LINK_RING, LINK_SEGMENTS, clearGardenWalk } from './linkGarden.js'
import { EXPO_SIDE_STEPS, PLAZA_BRIDGES, stairSegments, perimeter, plazaAxis, plazaFronts } from './centralPlazaLayout.js'

const pearl = 0xe4e9e6, stone = 0xd8d1bd, steel = 0xb8c7c9, slate = 0x53616a
const bronze = 0xa08b6f, ink = 0x192637, amber = 0xffdfa0, chalk = 0xfff3cd
const windows = [0x526c7b,0x506375,0x6c8893,0x445868,0x658092,0x688797,0x537684]
const blue = [0x334959,0x334257,0x425568,0x526672,0x3a5066,0x44657c]
const cell = (i,k) => Math.abs(Math.imul(i+31,157733) ^ Math.imul(k+27,6775219)) % 1873
const glow = n => n % 8 < 2 ? -0.29-0.058*(n%7) : -0.01

function layers(letters) {
  const body = new PanelBatch(), detail = new PanelBatch()
  return { body, detail, wall: a => side(a,body,letters), fine: a => side(a,detail,letters) }
}

// Stainless mullions, pairs of bronze or glass doors, handles, safety strip,
// luminous canopy and a name on its fascia. The approach stays open underneath.
function entrance(zone, axis, middle, span, name) {
  const q = zone.wall(axis), trim = zone.fine(axis)
  const luxury = name==='lobby'
  const frame = luxury ? bronze : steel
  const l = middle-span/2, n = Math.max(2,Math.round(span/3.5)), w = span/n
  q.face(l,0,span,4.64,0.41,ink)
  q.box(l-0.38,4.42,0.05,span+0.76,0.31,2.61,frame)
  q.box(l-0.18,4.39,0.14,span+0.36,0.08,2.35,0xead5a4,0.32)
  q.box(l-0.4,4.69,0.05,span+0.8,1.74,2.65,name==='link'?pearl:luxury?0x413933:0x273745,
    name==='link'?0.46:0.07)
  q.face(l-0.4,4.71,span+0.8,0.1,2.72,amber,1)
  q.face(l-0.4,6.33,span+0.8,0.1,2.72,frame)
  q.sign(name,middle,4.81,Math.min(span-0.45,luxury?11.5:name==='hall'?4.9:7.92),1.52,2.77)
  for (let k=0;k<n;k++) {
    const x=l+k*w
    q.face(x+0.09,0.04,w-0.18,3.33,0.46,luxury?0x403b38:0x253948,glow(6*k+1))
    q.face(x+0.09,3.45,w-0.18,0.83,0.46,0x55616a,-0.21)
    trim.face(x+0.09,0.14,w-0.18,0.17,0.51,frame)
    trim.face(x+0.09,1.36,w-0.18,0.075,0.51,pearl)
    trim.face(x+w/2-0.044,0.17,0.088,3.24,0.54,frame)
    for (const d of [-1,1]) trim.face(x+w/2+d*0.162-0.033,0.93,0.066,0.88,0.58,pearl)
  }
  for (const d of [-1,1]) {
    const x=middle+d*span/2
    q.box(x-0.21,0,-0.08,0.42,4.48,0.68,frame)
    q.face(x-0.05,0.59,0.10,3.45,0.62,amber,0.73)
  }
}

function tower(zone, row, hotel) {
  const edge = perimeter(row)
  for (let i=0;i<row.p.length-1;i++) {
    const axis=edge(i), q=zone.wall(axis), fine=zone.fine(axis)
    const w=q.length, start=row.baseM, end=row.h, height=end-start
    const west=hotel ? i===7 : i===3
    const corner=hotel ? i===6 : i===2
    const cap = west || corner
    const last = cap ? end-7.6 : end-3.35
    const floorCount = cap ? 21 : 22
    const pitch=(last-start)/floorCount
    const slots=Math.max(1,Math.round(w/(hotel?3.1:3.65)))
    const step=w/slots
    q.face(-0.04,start,w+0.08,height,0.09,hotel?0x867f79:0x324453)
    for (let k=0;k<floorCount;k++) {
      const y=start+k*pitch, sill=hotel?0.92:0.39
      const shades = hotel ? blue : windows
      for (let j=0;j<slots;j++) {
        const key=cell(i*31+j,k)
        q.face(j*step+0.041,y+sill,step-0.082,pitch-sill-0.1,0.145,
          shades[key%shades.length],glow(key))
      }
      q.face(0,y,w,sill,0.18,hotel?(k%3===0?0x958d83:0x948f90):0x72929e)
      q.face(0,y+sill-0.05,w,0.09,0.215,hotel?0xc4b8a0:steel)
      if (!hotel && w > 18) {
        for (let r=1;r<=3;r++) fine.face(0,y+pitch*r/4,w,0.095,0.28,
          r===1?0xe0e5e5:0x95b3ba)
      }
    }
    for (let j=0;j<=slots;j++) {
      const u=j*step
      const light=!hotel && j%3===0
      q.face(u-0.055,start,0.11,last-start,0.234,light?steel:slate)
      if (j<slots) fine.face(u+step/2-0.027,start,0.054,last-start,0.249,hotel?slate:0x9fb7bf)
      if (light) fine.face(u-0.04,start,0.08,last-start,0.31,steel,0.08)
    }
    q.face(0,last,w,end-last,0.19,hotel?steel:slate)
    q.box(-0.12,start,-0.12,0.41,height,0.51,pearl)
    q.box(w-0.27,start,-0.12,0.41,height,0.51,pearl)
    if (!cap) {
      q.face(0,end-3.0,w,2.18,0.27,hotel?steel:0x46586a)
      for (let v=0;v<6;v++) fine.face(0,end-2.83+v*0.33,w,0.09,0.35,slate)
      q.box(-0.21,end-0.85,-0.17,w+0.42,0.85,0.76,pearl)
      continue
    }

    // Silver inverted eaves frame a darker vertical service bay in the north
    // office and a pale stone hotel blade to the south. Nothing exceeds 100 m.
    const width = hotel ? (west ? w*0.24 : w*0.36) : w*0.185
    const x = west ? w-width : 0
    if (hotel) {
      q.box(x,start,0.21,width,height,0.32,0xdbe1df)
      for (let y=start+1.53;y<end;y+=1.56) fine.face(x,y,width,0.036,0.56,0x9eadae)
      for (let n=1;n<6;n++) fine.face(x+n*width/6,start,0.037,height,0.57,0xb6c1c2)
      q.face(west ? x-0.13 : width, start, 0.16,height-2.1,0.59,pearl,0.33)
    } else if (west) {
      q.face(x,start,width,height-4,0.349,0x1e3444,-0.018)
      for (let k=0;k<floorCount;k++) q.face(x,start+k*pitch,width,0.31,0.403,steel)
      q.face(x,start,0.3,height-4,0.43,pearl)
    }
    const slope = hotel ? -3.7 : 2.8
    const y = last+(hotel?4.4:0.62)
    q.slope(0,y,w,slope,0.62,end-0.41,end-0.41,hotel?0xdde2df:0xbbced7)
    q.slope(0,y-0.32,w,slope,0.66,y+0.03,y+slope+0.03,pearl,0.18)
    q.box(-0.41,end-0.6,-0.1,w+0.82,0.6,0.97,pearl,0.19)
    q.box(west ? w-0.67 : -0.18,start,0.22,0.82,height-0.32,0.6,pearl,0.21)
    if (hotel) {
      const sw=west?Math.min(18,w*0.56):Math.min(21,w*0.46)
      const mid=west?w-sw/2-0.73:sw/2+0.8
      q.face(mid-sw/2,last-0.26,sw,6.64,0.72,pearl,0.36)
      q.sign('hotel',mid,last+0.19,sw*0.91,3.15,0.79)
      q.face(mid-0.59,last+3.99,1.18,1.18,0.79,0x293f53)
    } else {
      const mid=west?w*0.405:w*0.54
      q.face(mid-10.6,last-5.28,21.2,5.55,0.58,0x34434d)
      q.sign('galaxy',mid,last-5.12,17.8,5.18,0.65)
      q.face(mid-10.14,last-3.77,1.57,2.54,0.65,0xb33520,0.73)
    }
  }
}

function gallery(zone, base) {
  const edge=perimeter(base)
  for (const {axis,face,entries} of plazaFronts(base,false)) {
    const q=zone.wall(axis), fine=zone.fine(axis)
    const w=q.length, top=base.h
    const dark=face==='hotel'||face==='south'
    const count=Math.round(w/3.42), pitch=w/count
    q.face(-0.08,0,w+0.16,top,0.075,dark?bronze:0x405360)
    for (const [y,h] of [[0.22,4.05],[4.52,4.12],[8.92,4],[13.21,4.2]]) {
      for (let k=0;k<count;k++) {
        const n=cell(k,Math.round(y))
        q.face(k*pitch+0.066,y,pitch-0.132,h,0.138,(dark?blue:windows)[n%6],
          n%3===2?-0.134:glow(n))
      }
      q.face(0,y+h,w,0.21,0.18,steel)
      fine.face(0,y+h*0.58,w,0.078,0.21,dark?bronze:steel)
    }
    // Two adjoining sections on the west share a boundary post.
    const posts=face==='office'||face==='garden'?count:count+1
    for (let k=0;k<posts;k++) q.face(k*pitch-0.084,0,0.168,top,0.236,dark?bronze:steel)
    q.box(-0.18,top-0.65,-0.18,w+0.36,0.65,0.91,pearl)
    q.face(0,top-0.79,w,0.138,0.39,chalk,0.48)
    q.face(0,0,w,0.4,0.26,slate)
    if (face==='east') continue
    if (face==='garden') {
      // Upper-level skybridge lands 39.5 metres from the north tower.
      const mid=39.49
      q.face(mid-3.38,10.61,6.76,4.99,0.34,ink)
      q.face(mid-2.75,10.82,5.5,4.11,0.39,0x4e5960,-0.13)
      q.box(5.9,7.45,0.2,1.16,10.54,0.68,pearl)
      q.box(6.95,16.81,0.2,w-6.8,1.17,0.65,pearl,0.27)
      for (const x of [0.32,0.71,1.1]) q.face(x,7.45,0.16,10.54,0.35,steel,0.16)
      q.face(9.4,12.45,23.4,3.97,0.54,0x314450)
      q.sign('centre',21.1,12.52,16.67,3.77,0.613)
    } else if (dark) {
      const border=Math.min(6.7,w*0.16)
      for (const x of [0,w-border]) q.box(x,0,-0.08,border,top,0.42,stone)
    }
    for (const entry of entries) entrance(zone,axis,...entry)
  }
  // Planted terrace in the recess between the two real tower footprints.
  const west = edge(6,8)
  const q=zone.wall(west)
  const top=base.h
  q.top(0.9,top+0.09,69.6,-56.3,55.8,0x9c9e88)
  // The developer's west-facing elevation shows a setback garden with
  // dense planting between the towers. There is no verified rooftop pool.
  q.box(1.2,top+0.11,-2.6,67.9,0.39,1.5,0x638756)
  q.box(1.1,top+0.08,-0.52,68.2,1.09,0.11,0x58727a,-0.075)
  q.box(1.1,top+1.16,-0.57,68.2,0.12,0.19,steel)
  for (const [x,z,w,d] of [[1,6,28,17],[34,6,35,13],[35,19,16,8],
    [2,29,17,25],[19,29,11,12],[36,32,30,21]]) {
    q.box(x,top+0.12,-z-d,w,0.37,d,0x54774b)
    for(let i=0;i<Math.floor(w/5);i++) for(let j=0;j<Math.floor(d/5);j++) {
      const k=cell(x+i,z+j)
      tree(zone.body,west.at(x+2.2+i*5+k%9/6,top+0.41,-z-2.4-j*5-k%5/3),
        3.25+k%11*0.331,k,k%13===0)
    }
  }
}

export function makeGalaxy(rows, letters) {
  const zone=layers(letters)
  const base=rows.find(b=>b.wayId===193923327)
  const office=rows.find(b=>b.wayId===776141684)
  const hotel=rows.find(b=>b.wayId===776141683)
  if (!base||!office||!hotel) return null
  gallery(zone,base)
  tower(zone,office,false)
  tower(zone,hotel,true)
  return zone
}

function mallFacade(zone,row) {
  for (const {a,axis,face,marker,entries} of plazaFronts(row,true)) {
    const q=zone.wall(axis), fine=zone.fine(axis), length=q.length
    const upper=face!=='south'
    const bays=upper ? 14 : 12
    const size=length/bays
    q.face(-0.19,0,length+0.38,row.h,0.205,0x29333b)
    for (let i=0;i<bays;i++) {
      const l=i*size, m=l+size/2
      // Windows set between stone piers. The warm interior is behind a cool
      // transom so the second floor stays legible from across Fuhua Road.
      for (let k=0;k<5;k++) {
        const w=size/5, x=l+k*w, seed=cell(i*43,k)
        q.face(x+0.047,0.26,w-0.094,3.12,0.25,blue[seed%6],-0.074-0.037*(seed%6))
        q.face(x+0.047,5.27,w-0.094,2.86,0.25,windows[seed%7],glow(seed))
        fine.face(x+0.035,0.3,0.085,3.08,0.296,slate)
        fine.face(x+0.05,1.39,w-0.10,0.075,0.32,steel)
        fine.face(x+0.087,3.11,w-0.16,0.09,0.344,amber,0.82)
      }
      q.face(l+0.2,3.43,size-0.4,1.21,0.35,i%4===0?0x463f38:ink)
      const isEntry=entries.some(([u,span])=>Math.abs(m-u)<(size+span)/2)
      if (!isEntry && (i%3===1||i===7||i===9) && (!marker||Math.abs(m-marker)>size/2+2.8)) {
        const kind = face==='south'?'windowBar':face==='east'||(face==='west'&&i===9)?'windowGym':'windowDining'
        q.sign(kind,m,0.34,size-0.6,2.98,0.281)
        for (let k=1;k<=4;k++) q.face(l+k*size/5-0.06,0.31,0.12,3.1,0.326,slate)
      }
      q.face(l+0.52,4.01,size-1.04,0.065,0.363,amber,0.23)
      q.box(l+0.02,4.74,0.11,size-0.04,0.5,1.12,pearl)
      q.face(l+0.41,5.29,size-0.82,0.91,0.71,0x4d6c73,-0.011)
      q.face(l+0.38,6.22,size-0.76,0.074,0.86,steel)
      if ((i+a)%3!==0) {
        q.box(l+0.46,5.2,0.64,size-0.92,0.46,0.65,0x697671)
        q.box(l+0.58,5.64,0.68,size-1.16,0.43,0.5,0x52784c)
        for (let k=0;k<7;k++) {
          const n=cell(i,k), w=(size-1.3)/7
          fine.face(l+0.66+k*w,5.69,w,0.42+n%9*0.036,1.24,n%3?0x428456:0x689044)
        }
      }
      q.box(l+0.02,8.32,0.062,size-0.04,row.h-8.32,1.06,i%2?0xe1d8c8:0xe7e0d1)
      q.face(l,8.29,size,0.08,1.05,amber,0.62)
      for (const y of [8.92,9.54,10.16]) fine.face(l,y,size,0.023,1.146,0xb8b5ad)
      q.box(l-0.2,0,-0.09,0.4,row.h-0.01,0.62,pearl)
      q.box(l-0.135,5.15,0.47,0.27,3.38,0.69,steel)
      if (i%2===0) fine.face(m-0.6,0.95,0.052,0.99,0.34,pearl)
    }
    q.face(0,0,length,0.22,0.32,slate)
    q.face(0,row.h-0.14,length,0.14,1.17,pearl)
    // South is flanked by the two bridges. Leave both landing strips open.
    if (face==='south') {
      // This POI is on the actual outer face. Interior mall POIs do not
      // supply a floor or shopfront, so never move those onto a facade.
      q.sign('tap',100.9,3.45,8.4,1.24,0.429)
      for (const [l,h] of [[0,9.1],[21.9,110.15],[145.4,length-145.4]]) {
        q.box(l,row.h-0.02,-0.39,h,0.56,1.59,stone)
      }
    } else {
      q.box(marker-2.71,0,0.18,5.42,13.74,1.1,pearl,0.25)
      q.face(marker-2.57,0.5,5.14,6.52,1.33,0x243c49)
      q.sign('garden',marker,0.62,4.91,6.21,1.405)
      q.face(marker-2.57,6.98,5.14,0.13,1.36,amber,0.69)
      q.sign('mark',marker,10.61,3.53,2.4,1.42)
      q.sign('name',marker,7.53,4.29,2.86,1.42)
    }
    for (const entry of entries) entrance(zone,axis,...entry)
  }
}

function garden(zone, row) {
  const top=row.h
  const south=perimeter(row)(4,14), q=zone.wall(south)
  const ring=LINK_RING
  q.top(0.28,top+0.075,157.98,-178.5,178.4,0xc8bba6)
  for (const [a,b,c,d] of [[21,31,112,61],[21,101,112,58],[6,26,10,135],[139,22,12,139]]) {
    q.top(a,top+0.141,c,-b-d,d,0x648553)
  }
  // Use the entire mapped elevated path network. Set the paths above the
  // soil and use alternating elevations at their intersections.
  for(let index=0;index<LINK_SEGMENTS.length;index++) {
    const segment=LINK_SEGMENTS[index]
    if(segment.id===775171595) continue
    const line=zone.wall(segment),len=segment.length
    const y=top+0.203+index*0.0014
    line.top(0,y,len,-1.73,3.46,0xc1b69f)
    for(const d of [-1,1]) line.top(0,y+0.005,len,d*1.69-0.04,0.08,0xe1d5b8)
  }
  // The perimeter trees are grouped densely along the sides, leaving a central
  // north-south clearing and free roof approaches at both southern corners.
  for (const [z,num] of [[12,20],[28,17],[47,17],[70,16],[91,13],[109,17],[138,16],[152,14],[169,17]]) {
    for (let i=0;i<num;i++) {
      const n=cell(i,z)
      const x=5+(i+0.2+n%6/13)*145/num
      const dz=z-3.5+(n%15)*0.47
      if (Math.abs(x-81)<9 || (z<16 && (x<23 || x>132))) continue
      if (z<110 && (x-81)**2/2300 + (dz-63)**2/1450 < 1) continue
      // Leave the skylight and the two access lanes clear of trunks.
      if (dz>11 && dz<24 && x>52 && x<109) continue
      const point=south.at(x,top+0.12,-dz)
      if (!clearGardenWalk(point)) continue
      const h=7+(n%13)*0.48
      q.top(x-h*0.29,top+0.192,h*0.58,-dz-h*0.235,h*0.47,0x55724a)
      tree(zone.body,point,h,n,n%14===0)
      const shrub=south.at(x+1.8,top+0.19,-dz+2.2)
      if (n%4!==0&&clearGardenWalk(shrub)) tree(zone.detail,shrub,h*0.61,n+1)
    }
  }
  const cx=-8.2, cz=-533.5
  function around(i,r,y) {
    const p=ring[i]
    return [cx+(p[0]-cx)*r,top+y,cz+(p[1]-cz)*r]
  }
  for (let i=0;i<ring.length-1;i++) {
    const n=cell(i,7)
    for (const [outer,inner,y,c] of [[0.69,0.54,0.18,0xa3a28d],[0.54,0.01,0.19,0x65804a]]) {
      zone.body.quad(around(i,outer,y),around(i,inner,y),around(i+1,inner,y),around(i+1,outer,y),c)
    }
    for (const [size,y,tint] of [[1.12,0.19,0xa3a08b],[1.08,5.24,i%3?0x829da3:0xa8b9b7],[1.092,5.28,pearl],[0.917,5.29,steel]]) {
      const width=size===1.12?0.25:size===1.08?0.17:0.021
      zone.body.quad(around(i,size,y),around(i,size-width,y),around(i+1,size-width,y),
        around(i+1,size,y),tint,size===1.08?-0.022:0)
    }
    const [x,,z]=around(i,0.917,0)
    const rib=zone.wall(plazaAxis([x,z],ring[i+1]))
    rib.box(-0.095,top+0.07,-0.11,0.19,5.21,0.22,pearl)
    const inside=around(i,0.902,5.20),outside=around(i,1.084,5.20)
    const brace=zone.wall(plazaAxis([inside[0],inside[2]],[outside[0],outside[2]]))
    brace.box(0,top+5.20,-0.07,brace.length,0.16,0.14,steel)
    const key=around(i,0.74,0.17)
    if (Math.abs(key[0]-cx)>5.8&&clearGardenWalk(key)) tree(zone.body,key,6.8+n%9*0.37,n,i%3!==0)
  }
  // Aedas' aerial view shows a shallow curved skylight behind the south entry.
  const near=zone.wall(plazaAxis([-32,-491],[16,-491]))
  for (let k=0;k<16;k++) {
    const step=3, rise=t=>0.4+1.24*(1-(t/8-1)**2)
    const a=rise(k), b=rise(k+1)
    zone.body.quad(near.at(k*step,top+a,0),near.at(k*step,top+a,7.4),
      near.at((k+1)*step,top+b,7.4),near.at((k+1)*step,top+b,0),0x628d99,-0.08)
    near.box(k*step-0.075,top+a,-0.1,0.15,0.14,7.67,pearl)
    near.slope(k*step,top,step,0,7.4,top+a,top+b,0x526f7a,-0.03)
  }
}

export function makeCentralWalk(rows,roads,letters) {
  const row=rows.find(b=>b.wayId===193921212)
  if (!row) return null
  const zone=layers(letters)
  mallFacade(zone,row)
  garden(zone,row)
  return zone
}

export function makeArcades(letters) {
  const zone=layers(letters)
  // Measured recessed entrance at n6496420840 and SZCEC's twin 12×8.4 m
  // screens. No labels or canopy remain at the former solid-box entrance.
  const entry=zone.wall(EXPO_NORTH)
  entry.box(EXPO_DOOR-17.8,12.86,0.47,35.6,1.9,0.24,0x193849)
  entry.sign('north',EXPO_DOOR,12.94,8.9,1.69,0.8)
  entry.face(EXPO_DOOR-14,16.23,28,4.57,0.61,0x15384b)
  entry.sign('expo',EXPO_DOOR,16.35,26.42,4.29,0.7)
  for(const d of [-1,1]) {
    const center=EXPO_DOOR+d*21.2
    entry.sign(d<0?'expoName':'expoWelcome',center,16.97,10.88,4.26,1.91)
    entry.face(center-5.68,16.55,11.36,0.09,1.93,0x5de8c6,0.74)
    entry.face(center-5.68,21.44,11.36,0.07,1.93,0x88daf8,0.87)
  }
  for (const bridge of PLAZA_BRIDGES) {
    const q=zone.wall(bridge), fine=zone.fine(bridge)
    const {length:l, width:w, deck:y, rails, covered, split, lip} = bridge
    q.box(-0.3,y-1.45,-w/2,l+0.3+lip,1.32,w,0xbac4c3)
    q.box(-0.29,y-0.14,-w/2,l+0.28+lip,0.14,w,0xd1c8b3)
    const support=zone.wall(bridge.axis)
    for (const [x,z] of bridge.piers) {
      const deck=bridge.deckAt(x)
      support.box(x-0.46,0,z-0.46,0.92,deck-1.12,0.92,0xc5c5ba)
      support.box(x-0.68,deck-2.1,z-0.6,1.36,0.72,1.2,0x969f9d)
    }
    const spacing=l/Math.round(l/3.31)
    for (let k=0;k<l-0.2;k+=spacing) {
      fine.top(k,y+0.012,0.059,-w/2,w,0x9a968b)
      fine.box(k,y-1.52,-w/2,0.22,0.12,w,slate)
    }
    for (const d of [-1,1]) {
      const z=d*(w/2-0.1)
      q.box(0,y-0.6,z-0.16,l,0.61,0.32,pearl)
      q.box(0,y-0.21,z-0.19,l,0.12,0.38,chalk,0.86)
      q.box(0,y+1.16,d*rails-0.09,l,0.106,0.18,steel)
      if (!split) {
        q.box(0,y+0.57,d*rails-0.031,l,0.06,0.062,steel)
        q.box(0,y+0.15,d*rails-0.042,l,0.07,0.084,steel)
      }
      for (let k=0;k<l-0.2;k+=spacing) {
        q.box(k,y,d*rails-0.065,0.129,covered?3.49:1.19,0.13,steel)
      }
      if (split) {
        q.box(1.02,y,d*(w/2-0.61)-0.43,l-2.04,0.55,0.86,stone)
        for (let i=0;i<24;i++) {
          const c=cell(i,d), delta=(l-2.04)/24
          q.box(1.02+i*delta,y+0.541,d*(w/2-0.61)-0.41,delta-0.017,0.37+c%5*0.084,0.82,
            c%4===0?0x6a9348:0x55824a)
        }
      }
    }
    if (covered) {
      q.box(0,y+3.47,-w/2,l,0.24,w,0x71919e,-0.063)
      for (const d of [-1,1]) {
        q.box(0,y+3.41,d*(w/2-0.12)-0.12,l,0.46,0.24,pearl)
        q.box(0,y+3.38,d*(w/2-0.17)-0.035,l,0.13,0.07,amber,0.97)
      }
      for (let k=0;k<l-0.2;k+=spacing) q.box(k,y+3.68,-w/2,0.148,0.47,w,pearl)
    } else if (split) {
      q.box(1.5,y,-1.63,l-3,0.58,3.26,0x7199a7,-0.032)
      for (const d of [-1,1]) q.box(1.5,y+0.57,d*1.59-0.06,l-3,0.09,0.12,pearl)
      for (let k=1.53;k<l-1.5;k+=spacing/2) q.box(k,y+0.57,-1.63,0.104,0.09,3.26,pearl)
    }
  }
  for (const stair of EXPO_SIDE_STEPS) sideStairs(zone,stair)
  return zone
}

function sideStairs(zone,s) {
  const q=zone.wall(s),fine=zone.fine(s),w=s.width
  for (const {start,end,top,low} of stairSegments(s)) {
    const run=end-start, drop=top-low, n=drop>0 ? 15 : 1
    // Keep the low end above the street surface. The upper end is flush
    // with the bridge. No terrain heights are inferred below this deck.
    const y0=0.34+top*(s.height-0.34)/s.height
    const y1=0.34+low*(s.height-0.34)/s.height
    for (let i=0;i<n;i++) {
      q.box(start+run*i/n,y0+(y1-y0)*i/n-0.68,-w/2,run/n,0.68,w,0xc0bdb1)
      fine.top(start+run*(i+1)/n-0.046,y0+(y1-y0)*i/n+0.009,0.046,-w/2,w,steel)
    }
    const sloped=zone.wall({...s,at:(x,y,z)=>s.at(x,y+(x-start)*(y1-y0)/run,z)})
    for(const d of [-1,1]) {
      sloped.box(start,y0-0.73,d*w/2-0.083,run,0.88,0.166,pearl)
      sloped.box(start,y0+1.02,d*(w/2-0.1)-0.061,run,0.102,0.122,steel)
      sloped.box(start,y0+0.62,d*(w/2-0.1)-0.04,run,0.064,0.08,steel)
      for(let i=0;i<n;i+=5) sloped.box(start+i*run/n,y0-0.14,d*(w/2-0.1)-0.05,0.1,1.23,0.1,steel)
    }
  }
}

export function buildPlazaBatches(rows,roads) {
  const letters = new PanelBatch()
  const batches=[]
  for (const [name,zone] of [
    ['Galaxy Center',makeGalaxy(rows,letters)],
    ['Link CentralWalk',makeCentralWalk(rows,roads,letters)],
    ['Arcades',makeArcades(letters)],
  ]) {
    if (!zone) continue
    batches.push({ name,geometry:zone.body.finish() })
    batches.push({ name: name+' trim',geometry:zone.detail.finish(), detail:true })
  }
  if (letters.position.length) batches.push({ name:'Entrance lettering',geometry:letters.finish(), labels:true })
  return batches
}
