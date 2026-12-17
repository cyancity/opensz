// Facade skins over the street tiles, using the same local-metre footprint.
// The estimates and photographs are listed in docs/look/wongtee/README.md.
import {Batch,plane} from './mallMesh.js'
import {perimeter} from './metricAxis.js'
import {hotelBase,hotelTower,hotelMonument,hotelCanopy,hotelColumns,hotelTrees} from './wongteeLayout.js'

const pearl='#dbdcd4',steel='#a2b1b2',iron='#313d48',slate='#293845',cornice='#899392'
const bronze='#9c8057',light='#ffdc99',warm='#d8ac66'
const panes=['#426179','#577284','#455e73','#586e84','#657c8e','#50677a','#4c657b','#486578']
const cell=(i,n)=>Math.abs(Math.imul(i+127,82127)^Math.imul(n+73,74717))%1847
const bottom=hotelBase.h,top=hotelTower.h
const pitch=(top-bottom-4.18)/20
const cap=top-4.18

function wall(b,e){
  const {box,rect,point}=plane(...e.a,e.yaw)
  return {box,rect,point,length:e.length}
}

// Continuous mullions, set-back spandrels, two horizontal joints per room.
// Tall fins shift by half a bay on each storey (the characteristic staircase).
function longFace(b,e,east,tiles) {
  const {box,rect,length:l}=wall(b,e)
  const n=13,w=l/n
  rect(b.frame,l/2,(top+bottom)/2,.115,l+.25,top-bottom,slate)
  for(let i=0;i<20;i++) {
    const base=bottom+i*pitch
    const offset=i%2?w*.5:0
    for(let j=-1;j<n;j++){
      const x0=Math.max(0,j*w+offset),x1=(j+1)*w+offset
      const span=Math.min(l,x1)-x0
      if(span<.20)continue
      const x=x0+span/2,seed=cell(i,j+(east?2:23))
      const level=seed%11<2&&i>1
      rect(b.glass,x,base+pitch*.503,.148,span-.057,pitch-.08,panes[seed%8])
      if(level){
        const open=seed%4===0?.84:.46
        const center=x+span*((seed%3-1)*.22)*(1-open)
        rect(b.lighting,center,base+pitch*.503,.169,span*open,pitch*.52,seed%2?warm:'#e8bb7e')
        rect(b.detail,x,base+pitch*.33,.182,span-.155,.093,iron)
        rect(b.detail,center+span*.12,base+pitch*.5,.182,.099,pitch*.57,slate)
      }
      if(x0>.02){
        // East elevation has a dark, offset ladder of recessed joints.
        // A half bay of horizontal return ties one storey to the next.
        rect(b.frame,x0,base+pitch/2,.234,east?.264:.118,pitch+.034,east?'#1b3042':steel)
        if(east){
          const step=Math.min(w*.5,l-x0)
          rect(b.frame,x0+step/2,base+.066,.243,step,.174,'#273c49')
          rect(b.detail,x0+.135,base+pitch/2,.248,.043,pitch-.01,'#b3c3cc')
        }
      }
      for(let k=1;k<4;k++){
        rect(b.detail,x0+span*k/4,base+pitch/2,.202,.038,pitch-.009,iron)
      }
      if(east&&i>=10&&i%3===0&&seed%3!==0){
        rect(b.lighting,x0+.106,base+.135,.285,.18,.18,seed%5?'#e2f4ff':'#78cee9')
      }
    }
    rect(b.frame,l/2,base+.031,.251,l,.071,east?'#526879':steel)
    rect(b.detail,l/2,base+pitch*.762,.209,l,.061,'#303f4f')
    rect(b.detail,l/2,base+pitch*.183,.207,l,.046,'#364451')
  }
  for(const u of [0,l])box(b.frame,u,(top+bottom)/2,.133,.457,top-bottom,.59,pearl)
  box(b.frame,l/2,top-.172,.138,l+.12,.344,.56,pearl)
  for(let j=0;j<n*2;j++){
    rect(b.frame,(j+.5)*w/2,cap+1.88,.157,w/2-.056,3.7,'#344453')
  }
  if(east)rect(b.faces,l*.322,cap+1.96,.302,l*.58,3.68,'#ffffff',tiles.hotel)
}

// The street end has a vertically ribbed service wall. The north end uses
// much paler cladding and one narrow, dark vent on the observed upper face.
function endWall(b,e,south,tiles) {
  const {rect,box,length:l}=wall(b,e)
  const signWidth=south?6.34:0,slots=south?13:11,w=(l-signWidth)/slots
  const mid=(bottom+top)/2,h=top-bottom
  rect(b.frame,l/2,mid,.113,l+.19,h,south?'#696c6a':'#b2b5b3')
  for(let i=0;i<slots;i++){
    const x=(i+.5)*w
    rect(b.frame,x,mid,.146,w-.054,h,(i%3===0?'#babbb2':'#cdcec7'))
    if(south) {
      box(b.frame,x-w/2,mid,.391,.205,h,.568,'#d1d1c8')
      for(let k=0;k<20;k++){
        const y=bottom+(k+.525)*pitch
        rect(b.glass,x,y,.186,w*.605,pitch*.623,cell(k,i)%3?'#263441':'#364655')
        if(k>6&&cell(k,i)%4===1)rect(b.lighting,x-w*.49,y,.705,.112,.21,'#acdbe9')
      }
    }
  }
  if(south)for(let i=0;i<slots;i++){
    rect(b.frame,i*w+.156,mid,.206,.113,h,'#635f55')
    rect(b.frame,i*w+.087,mid,.683,.047,h,'#f1f1e9')
  }
  for(let i=1;i<=39;i++)rect(b.detail,(l-signWidth)/2,bottom+h*i/40,.164,l-signWidth,.047,cornice)
  if(south){
    rect(b.frame,l-signWidth/2,mid,.224,signWidth,h,'#454d59')
    rect(b.faces,l-signWidth/2,top-9.49,.251,signWidth*.92,16.61,'#fcffff',tiles.hotelCN)
    rect(b.frame,l-signWidth+.14,mid,.347,.23,h,steel)
  }else rect(b.frame,l*.77,top-14,.189,1.04,21.6,iron)
  box(b.frame,l/2,top-.172,.198,l,.344,.61,pearl)
}

function podiumWall(b,e){
  const {rect,box,length:l}=wall(b,e)
  const n=Math.round(l/2.19),w=l/n
  rect(b.frame,l/2,bottom/2,.098,l+.18,bottom,iron)
  for(let i=0;i<n;i++){
    const x=(i+.5)*w
    const key=cell(i,n)
    rect(b.glass,x,3.04,.148,w-.052,5.4,panes[key%4])
    rect(b.glass,x,9.95,.16,w-.052,8.1,panes[(key+2)%5])
    rect(b.detail,x,8.5,.201,w,.067,slate)
    rect(b.detail,x,12.67,.201,w,.081,slate)
    rect(b.detail,x,4.33,.191,w,.085,steel)
    if(i%3===1)rect(b.lighting,x,3.68,.201,w-.12,.138,'#efd9ac')
    if(i%3===2)box(b.frame,x-w/2,7.41,.217,.217,13.968,.532,steel)
    else rect(b.frame,x-w/2,7.39,.238,.108,13.95,iron)
  }
  rect(b.frame,l/2,5.848,.244,l,.335,steel)
  box(b.frame,l/2,bottom-.199,.221,l,.437,.516,pearl)
  rect(b.lighting,l/2,bottom-.411,.495,l,.066,light)
  box(b.frame,l/2,.407,.083,l,.218,.398,'#665e56')
}

function lobby(b,tiles) {
  // Southern stone sign has flanking returns and recessed uplights. The
  // temporary event hoarding is omitted. Both street faces have glazed doors.
  const m=hotelMonument
  const q=plane(m.x,m.z,.014)
  q.box(b.frame,0,1.754,0,m.w,2.84,m.d,'#a19f96')
  q.box(b.frame,0,.816,0,m.w+.28,.976,m.d+.28,'#87857b')
  q.rect(b.faces,0,2.215,.597,m.w-.33,1.803,'#dddfdb',tiles.stoneSign)
  for(const d of [-1,1])q.box(b.frame,d*(m.w/2-.095),2.237,.01,.198,1.873,m.d+.12,'#b9b4a5')
  for(const y of [.61,.95])q.rect(b.detail,0,y,.726,m.w+.24,.028,'#625d56')
  for(let i=-3;i<=3;i++){
    q.box(b.frame,i*1.581,1.249,.675,.374,.074,.133,iron)
    q.box(b.lighting,i*1.581,1.291,.676,.298,.038,.111,light)
  }
  const c=hotelCanopy
  b.frame.box(c.x,5.877,c.z,c.w,.65,c.d,'#734c2e')
  b.frame.box(c.x,5.58,c.z,c.w+.068,.12,c.d+.061,bronze)
  b.lighting.box(c.x,5.989,c.z,c.w+.081,.137,c.d+.08,'#e89448')
  for(let i=0;i<14;i++){
    b.detail.box(c.x-6.15+.94*i,5.481,c.z,.151,.083,c.d-.51,'#9d7950')
    for(let j=0;j<4;j++){
      const z=c.z+4.982-j*3.344
      if(i>4&&j>1)continue
      b.lighting.pole(c.x-6.15+.94*i,5.426,z,.083,.083,.033,'#fff3ce',7)
    }
  }
  for(const [x,z] of hotelColumns){
    b.frame.pole(x,.335,z,.304,.304,5.24,'#827055',12)
    b.frame.pole(x,.34,z,.371,.315,.527,'#8a8c88',12)
    b.lighting.pole(x,5.242,z,.317,.317,.054,'#f5c583',12)
  }
  for(const [x,z,yaw] of [[-204.12,-238.22,.014],[-208.68,-242.62,-Math.PI/2+.013]]){
    const t=plane(x,z,yaw)
    t.rect(b.faces,0,2.94,.341,8.67,5.26,'#fff7de',tiles.hotelDoor)
    t.box(b.frame,0,4.778,.405,8.82,.108,.119,bronze)
    for(let k=-3;k<=3;k++)t.box(b.detail,k*1.412,2.79,.416,.085,4.936,.126,'#dbc381')
    for(let k=-3;k<=3;k++)t.box(b.frame,k*1.412,9.72,.409,.182,8.227,.39,'#8c8c81')
    t.rect(b.detail,0,1.454,.453,8.39,.057,'#e9dac4')
  }
  // The southwest return is recessed behind a grille above the service doors.
  const west=plane(-208.79,-251.44,-Math.PI/2+.013)
  west.rect(b.frame,0,9.75,.545,7.67,8.06,'#253338')
  for(let i=-13;i<=13;i++)west.box(b.detail,i*.285,9.75,.642,.071,8.05,.183,'#5a6466')
  west.rect(b.faces,0,2.951,.537,7.52,5.13,'#d1d2c3',tiles.hotelDoor)
  const x=-204.04,z=-237.94
  for(const [y,r,h] of [[.348,1.39,.068],[3.46,1.458,.29],[3.78,1.487,.07]])b.frame.pole(x,y,z,r,r,h,bronze,24)
  for(let i=0;i<12;i++){
    const a=(i-5.5)*Math.PI/12
    const t=plane(x,z,a)
    if(i>3&&i<8)continue
    t.rect(b.veil,0,1.927,1.37,.36,3.112,'#c6dcde')
    if(i%2===1)t.box(b.detail,-.138,1.924,1.359,.04,3.126,.054,'#e3bf78')
  }
  for(const a of [0,1.047,-1.047]){
    const t=plane(x,z,a)
    t.rect(b.veil,.664,1.93,0,1.328,3.12,'#b5c1bc')
    t.box(b.detail,1.311,1.936,0,.046,3.155,.049,bronze)
  }
}

// Three planted terraces sit on the eastern setback above the podium.
// Keep a clear edge between the hotel and north office; those two towers
// are separate OSM buildings. The lower link is visually estimated.
function terrace(b,plant) {
  const gx=-196.84,gz=-335.1
  b.glass.box(gx,bottom+6.35,gz,25.12,12.69,57.04,'#456773')
  b.frame.box(gx,bottom+12.7,gz,25.49,.36,57.21,steel)
  for(const d of [-1,1]) {
    const x=gx+d*12.652
    for(let i=0;i<30;i++)b.detail.box(x,bottom+6.31,gz-27.55+i*1.901,.21,12.76,.105,steel)
    for(let i=1;i<=3;i++)b.detail.box(x,bottom+i*3.965,gz,.194,.097,57,iron)
  }
  for(let k=0;k<3;k++){
    const z=-254.96-21.59*k,base=bottom+.13+k*.48
    b.frame.box(-167.7,(base+bottom)*.5,z,18.82,base-bottom,21.3,'#b7ac9b')
    b.frame.box(-161.14,base+.29,z,3.6,.58,19.4,'#616d5e')
    b.frame.box(-161.14,base+.643,z,3.34,.29,19.09,'#477342')
    for(let i=-1;i<=1;i++)plant(b.greens,-161.58,base+.63,z+i*6.82,4.43+.67*Math.cos(k*3+i),k+i,true)
    for(let i=0;i<5;i++){
      b.detail.box(-169.61,base+.279,z-8.44+i*4.18,4.33,.49,.94,'#a0927b')
    }
    for(let i=0;i<=8;i++){
      b.detail.pole(-158.6,base,z-10+i*2.5,.052,.052,1.22,steel,6)
    }
    b.frame.box(-158.6,base+1.171,z,.108,.095,21.24,steel)
    b.veil.box(-158.6,base+.588,z,.072,.933,21.1,'#a5d7de')
  }
  for(let k=0;k<6;k++){
    const z=-311.62-8.59*k
    b.frame.box(-169.9,bottom+.344,z,18,.675,7.52,k%2?'#5b884f':'#477047')
    plant(b.greens,-164.3,bottom+.61,z,5.9+.34*Math.sin(k),k+.81,true)
  }
}

export function fourSeasonsGeometry(tiles,plant) {
  const batches=Object.fromEntries(['frame','glass','faces','detail','lighting','greens','veil'].map(k=>[k,new Batch()]))
  const edge=perimeter(hotelTower),base=perimeter(hotelBase)
  longFace(batches,edge(1),true,tiles)
  longFace(batches,edge(3),false,tiles)
  endWall(batches,edge(0),true,tiles)
  endWall(batches,edge(2),false,tiles)
  for(const [a,c] of [[0,4],[4,5],[5,7],[7,9],[9,10],[10,12]])podiumWall(batches,base(a,c))
  lobby(batches,tiles)
  terrace(batches,plant)
  for(const [x,z] of hotelTrees){
    batches.frame.box(x,.394,z,1.94,.127,1.94,'#666b65')
    plant(batches.greens,x,.4,z,7.65+.6*Math.sin(z),x+z,true)
  }
  return Object.fromEntries(Object.entries(batches).map(([key,b])=>[key,b.bake()]))
}
