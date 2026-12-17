// Offline street shell. See expoStreet.md for measured dimensions and
// docs/look/expo/README.md for the north approach and aerial references.
import { perimeter } from './metricAxis.js'
import {
  EXPO, EXPO_PLAN, EXPO_BAYS, EXPO_NORTH, EXPO_APPROACH, EXPO_HALF, EXPO_SOIL,
  EXPO_FLIGHTS, EXPO_FLOOR, EXPO_LEVEL, EXPO_DOOR, EXPO_RAILS,
} from './expoLayout.js'

const aluminium=0xdce4e4, warm=0xf1efda, trim=0x8da1a5, charcoal=0x283b43, shade=0x455961
const silver=0xc3d0d1, stone=0x979690, pale=0xd5cfc2
const windows=[0x3f5d6a,0x496877,0x4c6874,0x415f6c,0x385361,0x466373]
const textile=[0xe4e8e7,0xe4e7e5,0xe7e8e7,0xdfe5e6]

// Orthogonal detail on a measured line. +Z faces away from the building.
// Boxes are centred, faces are positioned by the lower left corner.
function elements(batch,axis) {
  const {at}=axis
  function pane(x,y,z,w,h,color) {
    batch.quad(at(x,y,z),at(x+w,y,z),at(x+w,y+h,z),at(x,y+h,z),color)
  }
  function deck(x,y,z,w,d,color) {
    batch.quad(at(x,y,z),at(x,y,z+d),at(x+w,y,z+d),at(x+w,y,z),color)
  }
  function box(x,y,z,w,h,d,color) {
    const a=x-w/2,b=x+w/2,n=z-d/2,s=z+d/2,u=y-h/2,v=y+h/2
    deck(a,v,n,w,d,color)
    deck(a,u,s,w,-d,color)
    pane(a,u,s,w,h,color)
    pane(b,u,n,-w,h,color)
    batch.quad(at(a,u,s),at(a,v,s),at(a,v,n),at(a,u,n),color)
    batch.quad(at(b,u,n),at(b,v,n),at(b,v,s),at(b,u,s),color)
  }
  return {box,pane,deck}
}

// The curved metal roof is interrupted over the north forecourt and four
// loading bays. Translucent strips and twin standing seams follow its arc.
function covers(frame,glass) {
  const {at}=EXPO_PLAN
  const h=z=>35-5.66*(z/146)**2
  function top(batch,left,right,a,b,raise,color) {
    const pt=(x,z)=>at(x,h(z)+raise,z)
    batch.quad(pt(left,a),pt(left,b),pt(right,b),pt(right,a),color)
  }
  for(const [left,right,start,end,count] of EXPO_BAYS) {
    const pitch=(right-left)/count
    const axis=elements(frame,EXPO_PLAN)
    for (const z of [start,end]) {
      axis.box((left+right)/2,h(z)-0.7,z,right-left,1.65,0.78,aluminium)
      axis.box((left+right)/2,h(z)-1.53,z,right-left,0.16,0.86,shade)
    }
    if(start<-140) {
      // Rounded, split returns at the north eave. The projection begins
      // above the circulation level and stops short of every service gap.
      const mid=(left+right)/2
      axis.box(mid,28.63,start-1.24,right-left,0.8,2.39,silver)
      axis.box(mid,27.94,start-1.47,right-left,0.49,2.26,shade)
      axis.box(mid,27.27,start-2.21,right-left,0.34,0.41,aluminium)
      const turn=[[8.7,-0.3],[23.65,-1.09],[26.8,-2.64],[28.7,-2.75],
        [29.58,-1.53],[29.8,0.24]]
      for(let i=0;i<=count;i++) for(const d of [-1,1]) {
        const x=left+i*pitch+d*0.58
        if (x<left || x>right) continue
        for(let j=1;j<turn.length;j++) {
          const p=(k,w,dz=0)=>at(x+w,turn[k][0],start+turn[k][1]+dz)
          frame.quad(p(j-1,-0.37),p(j-1,0.37),p(j,0.37),p(j,-0.37),aluminium,true)
          frame.quad(p(j-1,d*0.37),p(j,d*0.37),p(j,d*0.37,0.48),p(j-1,d*0.37,0.48),trim,d<0)
        }
      }
    }
    // Align each transverse strip through the whole roof. Counting from
    // the recessed edges used to make adjacent skylights jump by 10 m.
    const points=[start]
    for (let z=-144;z<=144;z+=18) for(const k of [z-3,z+3]) {
      if(k>start+0.2 && k<end-0.2) points.push(k)
    }
    points.push(end)
    for (let j=1;j<points.length;j++) {
      const a=points[j-1],b=points[j]
      for (let i=0;i<count;i++) {
        const x=left+i*pitch
        const light=Math.abs((a+b)/2)>19 && b-a<6.1 && b-a>4
        top(frame,x,x+pitch,a,b,0,textile[(i*3+j)%4])
        if (light) {
          top(glass,x+1.27,x+pitch-1.27,a+0.16,b-0.16,0.10,0x899da6)
          top(frame,x+1.23,x+pitch-1.23,a+0.21,a+0.72,0.16,shade)
        } else if(Math.abs((a+b)/2)<14 && (left < -149 || left>147)) {
          top(glass,x+1.32,x+pitch-1.32,a,b,0.15,0x426679)
        }
        top(frame,x+0.23,x+0.86,a,b,0.53,aluminium)
        top(frame,x+pitch-0.86,x+pitch-0.23,a,b,0.53,aluminium)
        for (const dx of [0.3,pitch-0.24]) {
          const pt=(z,dy)=>at(x+dx,h(z)+dy,z)
          frame.quad(pt(a,0),pt(a,0.53),pt(b,0.53),pt(b,0),trim,dx<1)
        }
      }
    }
  }
}

function elevations(frame,glass,light) {
  const edge=perimeter(EXPO)
  // Survey nodes on collinear glass runs are retained in the collision
  // outline. One continuous curtain wall avoids seams between these nodes.
  const corners=[0,3,4,5,8,9,10,11,13,14,15,16,19,20,21,24,25,26,28,29,30,31,33,34,35]
  for(let j=0;j<corners.length-1;j++){
    const n=corners[j],edgeAxis=edge(n,corners[j+1])
    const {at,length:l}=edgeAxis
    const metal=elements(frame,edgeAxis), glow=elements(light,edgeAxis)
    const inside=n===10||n===13||n===11
    const openings=n===11||n===29
    const c=Math.max(2,Math.round(l/(inside?3.75:5.1)))
    const h=x=>{
      const [px,,pz]=at(x,0,0)
      const depth=pz*EXPO_PLAN.u-px*EXPO_PLAN.v
      return 35-5.66*(depth/146)**2
    }
    for(let i=0;i<c;i++) {
      const x=l*i/c,b=l*(i+1)/c
      const a=inside ? [0x26404d,0x2a4151,0x2c4658,0x324b5b][i%4] : windows[(i+n)%6]
      const y=h(x)-0.33,top=h(b)-0.33
      glass.quad(at(x,0,0),at(b,0,0),at(b,top,0),at(x,y,0),a)
      for(const [off,col] of [[0.1,aluminium],[0.22,trim]]) {
        const u=off===0.1?0.94:0.52
        frame.quad(at(x,y-u,off),at(b,top-u,off),at(b,top+0.41,off),at(x,y+0.41,off),col)
      }
      const w=i%6===0?0.69:0.16
      metal.pane(x-w/2,0,0.106,w,y-0.92,i%6===0?silver:shade)
      metal.pane((x+b)/2-0.026,0,0.075,0.052,(y+top)/2-1.2,trim)
      if(i%6===0) {
        metal.box(x,13.91,0.25,0.71,27.72,0.48,aluminium)
        glow.pane(x-0.065,3.8,0.52,0.13,21.9,silver)
      }
      if (inside) {
        // Clerestory and darker apron under the galleries at eye level.
        // Keep the graphic planes in centralPlazaModel in front of these.
        const panel=elements(glass,edgeAxis)
        panel.pane(x,7.91,0.043,b-x,3.83,i%3===0?0x344e56:0x3a555c)
        panel.pane(x,2.99,0.041,b-x,2.81,0x192e37)
        panel.pane(x,25.44,0.041,b-x,1.96,0x425b66)
      }
    }
    for(const y of [2.98,5.9,7.68,11.91,15.38,18.48,21.61,25.15,27.56]){
      metal.pane(0,y,0.154,l,y===7.68?0.43:0.155,shade)
      if(y===7.68||y===25.15) metal.box(l/2,y+0.04,0.26,l,0.24,0.27,silver)
    }
    metal.box(l/2,0.63,0.086,l,1.26,0.21,trim)
    if(openings) glow.pane(0,27.32,0.21,l,0.14,warm)
    if(inside) {
      for(const y of [9.55,13.45,16.99,20.01,23.37,26.48,28.88,30.25])
        metal.pane(0,y,0.14,l,0.081,trim)
    }
  }
}

function entry(frame,glass,light) {
  const m=EXPO_DOOR,y=EXPO_FLOOR+EXPO_LEVEL
  const {at}=EXPO_NORTH
  const steel=elements(frame,EXPO_NORTH), pane=elements(glass,EXPO_NORTH)
  const glow=elements(light,EXPO_NORTH)
  // Twin ribs run down the north lip of the roof above the recessed facade.
  // A dark soffit behind the lip separates the white roof from the entrance.
  steel.box(m,32.45,0.47,114.8,1.32,1.06,0x374755)
  steel.box(m,33.83,0.9,114.8,0.39,0.55,silver)
  steel.pane(m-57.4,32.6,1.05,114.8,0.18,trim)
  for(const x of [m-30,m,m+30]) for(const d of [-1,1]) {
    const a=x+d*0.76
    steel.box(a,33.16,1.18,0.76,2.48,0.68,aluminium)
    steel.box(a,31.96,1.46,0.89,0.54,1.15,silver)
    // Thin diagonal ties connect the top of the canopy to the curtain
    // frame without blocking either of the suspended screens.
    const base=a+d*2.01
    for(const dir of [-1,1]) {
      frame.quad(at(a-0.078,31.58,1.82),at(a+0.078,31.58,1.82),
        at(base+0.078,25.22,6.97),at(base-0.078,25.22,6.97),silver,dir>0)
    }
  }
  // Sheltered north service-hall entrance. Twin LED panels use the 12 m by
  // 8.4 m dimensions published by SZCEC. Their artwork is rendered locally.
  steel.box(m,24.13,3.43,79.6,0.6,7.28,0x293943)
  steel.box(m,24.75,7.03,79.6,1.28,0.31,trim)
  steel.pane(m-39.8,24.34,7.24,79.6,0.81,0x536978)
  steel.box(m,25.31,7.04,79.6,0.14,0.52,aluminium)
  for(let k=-19;k<=19;k++) steel.pane(m+k*2.06,24.34,7.31,0.073,0.81,silver)
  for(const z of [1.63,3.31,5.26,6.82]) steel.box(m,23.59,z,79.5,0.22,0.16,trim)
  for(let i=-9;i<=9;i++) {
    const x=m+4.12*i
    steel.box(x,23.74,3.49,0.28,0.31,7.38,silver)
    for(const z of [2.65,6.02]) glow.deck(x+0.26,23.73,z+0.21,0.55,-0.42,warm)
  }
  for(const d of [-1,1]) {
    const x=m+d*21.2
    steel.box(x,19.32,1.08,12.5,8.96,1.51,0x1c2932)
    pane.pane(x-6,15.12,1.86,12,8.4,0x125d78)
    for (const p of [-1,1]) {
      steel.box(x+p*6.14,19.32,1.89,0.16,8.72,0.17,trim)
      glow.box(x,19.32+p*4.27,1.89,12.32,0.09,0.17,silver)
    }
    for(const j of [-1,1]) {
      const col=m+d*33.1+j*0.65
      steel.box(col,15.73,0.54,0.66,15.95,0.7,aluminium)
      steel.pane(col-0.21,8,0.93,0.42,15.58,trim)
    }
  }
  steel.box(m,y+2.39,0.21,41.6,4.78,0.72,charcoal)
  for(let k=-6;k<=6;k++) {
    const x=m+k*3.14
    pane.pane(x-1.48,y,0.633,2.96,3.34,0x284353)
    pane.pane(x-1.48,y+3.48,0.636,2.96,0.99,0x608896)
    steel.pane(x-0.043,y,0.67,0.086,3.38,silver)
    steel.pane(x-1.47,y+1.34,0.684,2.94,0.085,warm)
    steel.pane(x-1.47,y+0.05,0.69,2.94,0.19,trim)
    for (const side of [-1,1]) steel.box(x+side*0.18,y+1.25,0.747,0.063,1.02,0.07,silver)
    steel.box(x+1.57,y+2.22,0.64,0.147,4.51,0.13,silver)
  }
  steel.box(m,y+4.71,0.56,41.9,0.37,0.65,silver)
  glow.box(m,y+4.43,0.77,41.44,0.12,0.14,warm)
  // A narrow shadow line, head track and threshold keep the door bank
  // legible below the separate sign layer, even with ambient occlusion off.
  steel.pane(m-20.7,y+3.31,0.73,41.4,0.13,charcoal)
  steel.deck(m-20.56,y+0.012,0.67,41.12,0.56,0x6a7779)
  for(let i=-6;i<=6;i++) {
    const x=m+i*3.14
    steel.pane(x-1.46,y+3.59,0.69,2.92,0.16,trim)
    steel.pane(x-0.23,y+3.57,0.76,0.46,0.25,0x202f36)
    glow.pane(x-0.08,y+3.62,0.78,0.16,0.055,0x9acfc5)
  }
}

// Both planting beds follow the rise *and* the level landings. A rectangular
// raised box at the high point made a 2.8 m blank wall at each lower tread.
// All detail stays within the existing retaining-wall footprints.
function plantedTerrace(frame,light,flight,d) {
  const {at}=EXPO_APPROACH
  const {start,end,landing,low,high}=flight
  const left=d>0 ? EXPO_HALF : -EXPO_HALF-EXPO_SOIL
  const right=left+EXPO_SOIL
  const y=EXPO_FLOOR+low, top=EXPO_FLOOR+high
  const height=x=>x<end ? y+(top-y)*(x-start)/(end-start) : top
  const section=(a,b,l,r,elevation,tint)=>{
    const p=height(a)+elevation,q=height(b)+elevation
    frame.quad(at(a,p,l),at(a,p,r),at(b,q,r),at(b,q,l),tint)
  }
  const endwall=(x,h,reverse)=>frame.quad(at(x,0,left),at(x,0,right),
    at(x,h,right),at(x,h,left),stone,reverse)
  if(low===0) endwall(start,y+0.34,false)
  if(high===EXPO_LEVEL) endwall(landing,top+0.34,true)
  for(const [a,b] of [[start,end],[end,landing]]) {
    const side=(batch,z,lo,hi,color,reverse)=>{
      const p=height(a),q=height(b)
      batch.quad(at(a,lo===null?0:p+lo,z),at(b,lo===null?0:q+lo,z),
        at(b,q+hi,z),at(a,p+hi,z),color,reverse)
    }
    for(const s of [-1,1]) {
      const z=s<0 ? left : right
      side(frame,z,null,0.26,0x8c8a80,s<0)
      side(frame,z,0.26,0.34,0xdad8c9,s<0)
      side(frame,z+s*0.014,0.126,0.19,shade,s<0)
      if (s===-d) side(light,z+s*0.026,0.14,0.174,warm,s<0)
      side(frame,z-s*0.56,0.34,0.49,0x374932,s<0)
    }
    section(a,b,left,right,0.34,pale)
    // A pale cross path breaks the planting into three separate lawns.
    const lo=a===start ? a+0.44 : a
    const hi=b===landing ? b-1.08 : b
    section(lo,hi,left+0.56,right-0.56,0.49,0x5b7940)
    for(const s of [-1,1]) {
      const l=s<0 ? left+0.56 : right-1.44
      section(lo,hi,l,l+0.88,0.52,0x435f36)
      for(let i=0;i<5;i++) {
        const p=lo+(hi-lo)*i/5,q=lo+(hi-lo)*(i+1)/5
        section(p,q,l+0.14,l+0.76,0.55,[0x6b8435,0x56723c,0x796032,0x74433b,0x607934][(i+(d+s+2))%5])
      }
    }
    for(let j=0;j<3;j++){
      const off=lo+(hi-lo)*(2*j+1)/7
      section(off,off+(hi-lo)/7,left+1.44,right-1.44,0.504,0x566f39)
    }
  }
}

function stairPlaza(frame,light) {
  const {at}=EXPO_APPROACH,stonework=elements(frame,EXPO_APPROACH)
  const {deck,box}=stonework
  const floor=EXPO_FLOOR
  const half=EXPO_HALF
  // Forecourt walkway w692087624. The neutral stone plane does not cover the
  // vehicle lanes or the two side stair exits north of it.
  const apron=64.6
  deck(-apron,floor-0.009,-35.9,apron,71.8,pale)
  for(let i=1;i<36;i++) deck(-1.8*i,floor+0.009,-35.7,0.035,71.4,stone)
  for(let j=-14;j<=14;j++) deck(-apron,floor+0.012,2.4*j,apron,0.039,stone)
  for(const d of [-1,1]) {
    const outer=d*34.4
    deck(-apron,floor+0.016,outer-0.2,apron,0.4,0x787d79)
    deck(-apron,floor+0.016,outer-0.65*d-0.045,apron,0.09,0x747574)
    // Paved passages along the outside of the gardens join the street-side
    // apron. Stop inside both gallery axes, clear of piers and stair exits.
    // The local OSM water outlines run to 39.5 m either side of this axis.
    const edge=41.6,end=EXPO_APPROACH.length-0.86
    const inside=half+EXPO_SOIL
    deck(-apron,floor-0.009,d<0?-edge:35.9,apron,edge-35.9,0xc4c1b8)
    deck(0,floor-0.009,d<0?-edge:inside,end,edge-inside,0xc4c1b8)
    for(let x=-apron+2.4;x<end-0.2;x+=2.4) {
      const a=x<0?35.9:inside
      deck(x,floor+0.007,d<0?-edge:a,0.039,edge-a,stone)
    }
    for(const line of [inside+0.33,edge-0.39]) {
      deck(-apron,floor+0.012,line*d-0.084,apron+end,0.168,0x7d817e)
      deck(-apron,floor+0.014,line*d+0.149,apron+end,0.056,0xd7d3c8)
    }
  }
  for(const x of [-62.4,-33.1,-1.17]){
    deck(x,floor+0.017,-35.71,0.21,71.42,0x6c7471)
    deck(x+0.44,floor+0.017,-35.71,0.085,71.42,0x737876)
  }
  for(const flight of EXPO_FLIGHTS) {
    const {start,end,landing,steps,low,high}=flight
    const y=floor+low,dy=(high-low)/steps,dx=(end-start)/steps
    const upper=floor+high
    for(let i=0;i<steps;i++) {
      const x=start+dx*i,h=y+i*dy
      const lip=h+dy-0.036
      frame.quad(at(x,h,-half),at(x,h,half),at(x,lip,half),at(x,lip,-half),i%3?0xa19f97:0x96948e)
      frame.quad(at(x,lip,-half),at(x,lip,half),at(x,h+dy,half),at(x,h+dy,-half),0xd4d1c7)
      deck(x,h+dy,-half,dx,2*half,i%3?0xd1cfc5:0xc8c6bd)
      deck(x,h+dy+0.008,-half,0.055,2*half,0xafab9d)
      // Paired, inset comb treads flank the existing stainless centre rail.
      // There is no automatic motion or extra obstacle in any walking lane.
      for(const z of EXPO_RAILS) {
        deck(x,h+dy+0.016,z-1.25,dx,2.5,0x4a5052)
        deck(x,h+dy+0.022,z-1.24,0.045,2.48,0xc8b484)
        frame.quad(at(x-0.014,h,z-1.25),at(x-0.014,h,z+1.25),
          at(x-0.014,h+dy,z+1.25),at(x-0.014,h+dy,z-1.25),0x343f45)
      }
    }
    deck(end,upper,-half,landing-end,2*half,pale)
    for(let j=-8;j<=8;j++) deck(end,upper+0.012,j*2.4,landing-end,0.035,stone)
    for(let x=end+1.8;x<landing-0.2;x+=1.8) deck(x,upper+0.009,-half,0.035,2*half,stone)
    for(const x of [end+0.83,landing-1.18]) {
      deck(x,upper+0.017,-half,0.14,2*half,0x696b67)
      deck(x+0.27,upper+0.017,-half,0.072,2*half,0x797e7a)
    }
    // Rail posts track actual risers. The player surface uses a smooth slope.
    for(const z of EXPO_RAILS) {
      const rise=x=>y+(x-start)/(end-start)*(high-low)
      const p=start-0.26,q=end+0.26
      deck(end,upper+0.018,z-1.25,0.76,2.5,trim)
      deck(start-0.76,y+0.018,z-1.25,0.76,2.5,trim)
      for(const s of [-1,1]) {
        const rail=(x,h)=>at(x,rise(x)+h,z+s*0.036)
        frame.quad(rail(p,0.91),rail(q,0.91),rail(q,0.99),rail(p,0.99),charcoal,s<0)
        frame.quad(rail(p,0.18),rail(q,0.18),rail(q,0.91),rail(p,0.91),0x84969a,s<0)
        frame.quad(rail(p,0.1),rail(q,0.1),rail(q,0.18),rail(p,0.18),silver,s<0)
      }
      frame.quad(at(p,rise(p)+0.99,z-0.036),at(p,rise(p)+0.99,z+0.036),
        at(q,rise(q)+0.99,z+0.036),at(q,rise(q)+0.99,z-0.036),aluminium)
      for(let i=0;i<=4;i++) {
        const x=start+(end-start)*i/4
        box(x,rise(x)+0.42,z,0.079,1.09,0.079,silver)
      }
    }

    for(const d of [-1,1]) plantedTerrace(frame,light,flight,d)
  }
}

export function addExpoEnvelope({frame,glass,light}) {
  covers(frame,glass)
  elevations(frame,glass,light)
  entry(frame,glass,light)
  stairPlaza(frame,light)
}

