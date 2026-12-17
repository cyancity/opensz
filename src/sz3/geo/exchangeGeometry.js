// Architectural relief only. The city tile keeps its own continuous glass,
// roofs, opaque slab and ground contact. Local geometry is in metres.
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { perimeter } from './metricAxis.js'
import { exchangeAxes } from './exchangeLayout.js'

const silver=0xaeb4b5, steel=0x899296, lip=0xced4d3, steelDark=0x515e65
const graphite=0x2c363e, recess=0x18232e, truss=0x3c4349
const panes=[0x405462,0x3a4c59,0x415868,0x516b7b,0x3a5260]
const plates=[0x858c8f,0x878e92,0x92999c,0x81888b,0x8e9396]

function batch(name,cell,detail=false,lit=false) {
  const positions=[],colors=[],indices=[]
  const tint=new Color()
  function face(a,b,c,d,color,reverse=false) {
    const i=positions.length/3
    positions.push(...a,...b,...c,...d)
    if(reverse) indices.push(i,i+2,i+1,i,i+3,i+2)
    else indices.push(i,i+1,i+2,i,i+2,i+3)
    tint.setHex(color)
    const r=Math.round(255*tint.r),g=Math.round(255*tint.g),b1=Math.round(255*tint.b)
    for(let j=0;j<4;j++) colors.push(r,g,b1)
  }
  function finish() {
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new BufferAttribute(new Uint8Array(colors),3,true))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return {name,geometry,cell,detail,lit}
  }
  return {face,finish}
}

// Local +Z points outwards, +X follows the wall. Keep the backs of the
// strips open against the tile and put exposed reveals on separate planes.
function wall(batch,axis) {
  const {at}=axis,{face}=batch
  const pane=(a,b,y,h,z,c)=>face(at(a,y,z),at(b,y,z),at(b,y+h,z),at(a,y+h,z),c)
  const deck=(a,b,y,d,z,c,down=false)=>
    face(at(a,y,d),at(a,y,z),at(b,y,z),at(b,y,d),c,down)
  const end=(x,y,h,d,z,c,reverse)=>
    face(at(x,y,d),at(x,y+h,d),at(x,y+h,z),at(x,y,z),c,reverse)
  function band(a,b,y,h,d,z,c) {
    pane(a,b,y,h,z,c)
    deck(a,b,y,d,z,graphite,true)
    deck(a,b,y+h,d,z,lip)
  }
  function upright(x,w,y,h,d,z,c) {
    pane(x-w/2,x+w/2,y,h,z,c)
    end(x-w/2,y,h,d,z,steelDark,true)
    end(x+w/2,y,h,d,z,steelDark,false)
  }
  function diagonal(a,b,y,t,w,z,c) {
    face(at(a-w/2,y,z),at(a+w/2,y,z),at(b+w/2,t,z),at(b-w/2,t,z),c)
  }
  return {pane,band,deck,end,upright,diagonal}
}

function exchangeTower(shaft,plate,base,detail) {
  const edge=perimeter(shaft)
  const courses=39, pitch=(shaft.h-plate.h)/courses
  for(let i=0;i<4;i++) {
    const axis=edge(i),l=axis.length
    const q=wall(base,axis),s=wall(detail,axis)
    // The silver exoskeleton masks only the structural grid. Clear openings
    // continue to show the shared tile's environment and lit night windows.
    for(let k=0;k<=12;k++) {
      const w=k===0||k===12?0.82:1.26
      const x=k===0?w/2:k===12?l-w/2:k*l/12
      q.upright(x,w,plate.h+0.06,shaft.h-plate.h-0.11,0.18,0.79,silver)
      s.pane(x-w/2,x-w/2+0.10,plate.h+0.12,shaft.h-plate.h-0.25,0.86,lip)
    }
    for(let j=0;j<=courses;j++) {
      const h=j===0||j===courses ? 0.91 : 1.58
      const y=plate.h+j*pitch-(j===0?0:j===courses?h:h/2)
      q.band(0,l,y,h,0.16,0.65,j%4===0?0xb2b9bb:silver)
      // The deep head and sill read from the avenue below the tower.
      if(j>0) q.pane(0,l,y-0.31,0.31,0.32,graphite)
      if(j<courses) s.pane(0,l,y+h-0.27,0.105,0.72,steel)
    }
    // Heavy bracing in the shade below the cantilever. The lower edge
    // remains tight against the existing footprint at pedestrian height.
    for(let j=0;j<4;j++) {
      const a=1.5+j*(l-3)/4,b=1.5+(j+1)*(l-3)/4
      q.diagonal(j%2?a:b,j%2?b:a,0.62,plate.baseM-0.22,2.64,0.31,graphite)
    }
    for(let k=1;k<12;k++) q.pane(l*k/12-0.31,l*k/12+0.31,0.6,plate.baseM-1,0.19,steelDark)
    for(let j=1;j<8;j++) q.pane(0,l,j*plate.baseM/8-0.52,0.89,0.14,0x5a6469)
  }
}

function raisedPodium(plate,shaft,base,detail,ribbon) {
  const edge=perimeter(plate)
  const bottom=plate.baseM, height=plate.h-bottom
  const bands=[[0,0.17],[0.25,0.41],[0.49,0.56],[0.64,0.77],[0.85,1]]
  for(let i=0;i<4;i++) {
    const axis=edge(i),l=axis.length
    const q=wall(base,axis),s=wall(detail,axis),r=wall(ribbon,axis)
    // The truss is behind the rain screen, visible through four slots.
    // One dark portion near the top of each slit leaves the lower glass
    // exposed; no new wall spans the full thickness of the podium.
    const count=l>130?14:10,step=l/count
    for(let k=0;k<count;k++) {
      const x=k*step
      q.diagonal(x+0.84,x+step-0.84,bottom+0.74,plate.h-0.72,1.23,0.61,truss)
      q.diagonal(x+step-0.84,x+0.84,bottom+0.74,plate.h-0.72,1.23,0.51,graphite)
      q.pane(x+0.09,x+0.8,bottom+0.63,height-1.2,0.43,graphite)
    }
    for(let j=0;j<bands.length;j++) {
      const [lo,hi]=bands[j],y=bottom+height*lo,h=height*(hi-lo)
      q.band(-1.04,l+1.04,y,h,0.72,1.04,plates[j])
      if(j>0) q.pane(0,l,y-1.01,1.01,0.24,recess)
      // Alternate full-width and recessed openings on the long elevations.
      if(j===1 || j===3) for(const off of [0,l*0.82]) {
        const low=bottom+height*bands[j-1][1]
        q.pane(off,off+l*0.18,low,y-low,1.04,plates[j])
      }
      const modules=Math.round(l/1.95)
      for(let k=1;k<modules;k++) {
        const x=k*l/modules
        s.pane(x-0.033,x+0.033,y+0.04,h-0.08,1.105,k%3?steelDark:silver)
      }
      if(h>3.4) s.pane(0,l,y+h/2,0.073,1.115,steelDark)
    }
    q.pane(-0.89,l+0.89,bottom+0.14,1.37,1.14,0x301e25)
    r.pane(-0.88,l+0.88,bottom+0.49,0.65,1.22,0xd82333)
    r.deck(0,l,bottom-0.19,-0.41,0.84,0xab1724,true)
    q.deck(-1.04,l+1.04,bottom-0.12,0.15,1.17,graphite,true)
    for(let k=1;k<Math.floor(l/2);k++) {
      const x=k*2
      s.pane(x-0.036,x+0.036,bottom+0.51,0.62,1.29,0x611f2a)
    }
  }
  // A dark baffled soffit wraps, but does not enter, the ground core.
  const {at,halfWidth:w,halfDepth:d}=exchangeAxes(plate.p)
  const tower=exchangeAxes(shaft.p)
  const u=tower.halfWidth+0.4,v=tower.halfDepth+0.4
  function underside(batch,left,right,near,far,y,color) {
    batch.face(at(left,y,near),at(right,y,near),at(right,y,far),at(left,y,far),color)
  }
  for(const [a,b,c,e] of [[-w,w,-d,-v],[-w,w,v,d],[-w,-u,-v,v],[u,w,-v,v]]) {
    underside(base,a,b,c,e,bottom-0.13,0x41494e)
    for(let x=a+1.8;x<b-0.16;x+=2.24)
      underside(detail,x,x+0.09,c,e,bottom-0.23,0x272e32)
    for(let z=c+2.19;z<e-0.2;z+=4.48)
      underside(detail,a,b,z,z+0.14,bottom-0.30,0x232b31)
  }
}

// Four stacked glass volumes alternate with three sky gardens. The heights
// are visual subdivisions within the existing 208 m silhouette, not a new
// floor count. The solid original volume is retained in every shadow gap.
export function gardenSpans(height) {
  const pitch=(height-13.4)/39
  return [0,1,2].map(i=>({bottom:13.4+(6+11*i)*pitch,pitch}))
}
const terraces=[
  [[0,.24,3.7],[.28,.57,1.2],[.68,1,2.1]],
  [[.09,.33,1.6],[.42,.75,3.6],[.82,1,4.0]],
  [[0,.29,4.5],[.54,.78,1.3]],
  [[.22,.45,2.3],[.51,.71,4.6],[.74,1,2.6]],
  [[0,.16,2.5],[.31,.64,2.1],[.85,1,1.2]],
]
// In the southern elevation the office volumes crossing the terraces
// interrupt the horizontal reveals. Leave open intervals for those volumes
// instead of drawing a second facade in front of the balcony fronts.
const southBays=[[[.25,.43]],[[.58,.72]],[[.105,.255],[.576,.74]]]
function cutTerraces(entries,bays) {
  for(const [lo,hi] of bays) {
    entries=entries.flatMap(([a,b,z])=>{
      if(b<=lo||a>=hi) return [[a,b,z]]
      const pieces=[]
      if(lo-a>0.04) pieces.push([a,lo,z])
      if(b-hi>0.04) pieces.push([hi,b,z])
      return pieces
    })
  }
  return entries
}
function fundTower(fund,base,detail) {
  const edges=perimeter(fund)
  for(let side=0;side<4;side++) {
    const axis=edges(side), l=axis.length
    const q=wall(base,axis),s=wall(detail,axis)
    const gardens=gardenSpans(fund.h)
    const pitch=gardens[0].pitch
    for(let block=0;block<4;block++) {
      const y=13.4+11*block*pitch
      for(let j=0;j<=6;j++) {
        const h=j===6?0.71:0.35,t=y+j*pitch-h
        q.band(0,l,t,h,0.14,0.46,j===6?graphite:steelDark)
      }
      for(let j=0;j<=12;j++) {
        const w=j%4===0?0.31:0.12
        s.pane((l-w)*j/12,(l-w)*j/12+w,y,6*pitch-0.25,0.54,j%4?steel:graphite)
      }
      // One darker end bay follows the corner visible in the avenue photo.
      if(axis.v>0.95) {
        const x=l*0.74
        q.pane(x,l,y,6*pitch-0.75,0.24,0x304655)
        for(let k=1;k<6;k++) s.pane(x+k*l*0.043-0.051,x+k*l*0.043+0.051,
          y,6*pitch-0.76,0.38,0x5a6d77)
      }
    }
    for(const [index,{bottom}] of gardens.entries()) {
      const bays=axis.u>0.95 ? southBays[index] : []
      for(const [a,b] of bays) {
        const lo=l*a,hi=l*b,z=index===2?2.66:2.08,h=5*pitch-0.46
        q.pane(lo,hi,bottom+0.14,h,z,0x647986)
        q.end(lo,bottom+0.14,h,0.26,z,graphite,true)
        q.end(hi,bottom+0.14,h,0.26,z,steelDark,false)
        q.deck(lo,hi,bottom+0.14,0.26,z,graphite,true)
        q.deck(lo,hi,bottom+0.14+h,0.26,z,silver)
        for(let k=1;k<5;k++) s.pane(lo,hi,bottom+pitch*k,0.16,z+0.13,steel)
        s.pane((lo+hi)/2-0.05,(lo+hi)/2+0.05,bottom+0.16,h-0.04,z+0.07,steelDark)
      }
      for(let j=0;j<5;j++) {
        const y=bottom+pitch*j
        const seed=j+2*side+index
        q.pane(0,l,y,pitch-0.18,0.18,(j+index)%2?recess:0x20313d)
        q.band(0,l,y+0.06,0.21,0.26,0.61,steelDark)
        for(const [i,[a,b,z]] of cutTerraces(terraces[seed%5],bays).entries()) {
          const lo=l*a+0.05,hi=l*b-0.05
          const shade=panes[(i+seed)%panes.length]
          q.pane(lo,hi,y+0.41,pitch-0.73,z,shade)
          q.deck(lo,hi,y+0.41,0.24,z,graphite,true)
          q.end(lo,y+0.41,pitch-0.73,0.24,z,graphite,true)
          q.end(hi,y+0.41,pitch-0.73,0.24,z,steelDark,false)
          q.band(lo,hi,y+pitch-0.32,0.32,0.24,z+0.19,lip)
          // Narrow recessed bays and glazed side screens break up the
          // horizontal bands close to the building. No texture requests.
          const bays=Math.ceil((hi-lo)/3.75)
          for(let k=1;k<bays;k++){
            const x=lo+(hi-lo)*k/bays
            s.pane(x-0.075,x+0.075,y+0.45,pitch-0.82,z+0.088,graphite)
          }
          s.pane(lo,hi,y+0.45,0.43,z+0.081,steelDark)
          if((i+seed)%3===0 && j<4){
            const x=lo+0.17,b=hi-0.19
            s.pane(x,b,y+pitch,0.51,z+0.22,0x506442)
            s.pane(x,b-0.42,y+pitch+0.43,0.23,z+0.31,0x657950)
          }
        }
      }
    }
  }
}

// The two buildings sit wholly in separate streaming cells. If either
// footprint is unavailable, never place decorative geometry at the origin.
export function exchangeBatches(rows) {
  const byWay=id=>rows.find(row=>row.wayId===id)
  const shaft=byWay(529086136),plate=byWay(923157986),fund=byWay(529086137)
  const batches=[]
  if(shaft && plate?.role==='podium' && shaft.parentIndex===plate.sourceIndex) {
    const base=batch('SZSE · grid and truss','-2_-3')
    const detail=batch('SZSE · close seams','-2_-3',true)
    const ribbon=batch('SZSE · red ribbon','-2_-3',false,true)
    exchangeTower(shaft,plate,base,detail)
    raisedPodium(plate,shaft,base,detail,ribbon)
    batches.push(base.finish(),detail.finish(),ribbon.finish())
  }
  if(fund) {
    const base=batch('SBF · sky garden silhouettes','-1_-3')
    const detail=batch('SBF · terrace frames','-1_-3',true)
    fundTower(fund,base,detail)
    batches.push(base.finish(),detail.finish())
  }
  return batches
}

const closeRange=[120,185,285,365], mainRange=[470,640,810,1050]
// Called after tile culling. Measure distance to each actual envelope, so
// looking up from the pavement keeps details alive on even a 245 m tower.
export function updateExchangeVisibility(meshes,eye,horizon,tier,tiles,trimRange=Infinity) {
  let exchange=!tiles,fund=!tiles
  if(tiles) for(const t of tiles) {
    if(!t.visible) continue
    if(t.name.startsWith('City -2_-3 L')) exchange=true
    else if(t.name.startsWith('City -1_-3 L')) fund=true
    if(exchange && fund) break
  }
  for(const mesh of meshes) {
    const {detail,cell}=mesh.userData
    const cutoff=detail?Math.min(closeRange[tier],trimRange):mainRange[tier]
    const reach=Math.min(horizon,cutoff+(mesh.visible?24:0))
    mesh.visible=(cell==='-2_-3'?exchange:fund) &&
      mesh.geometry.boundingBox.distanceToPoint(eye)<reach
  }
}
