import * as THREE from 'three'
import { PAVED_WALKS, SIDEWALK_W, Y, S, offsetPolyline } from '../streetData.js'
import { pavingLayout } from './pavingLayout.js'
import { STONE_REPEAT_M } from './surfaceTexture.js'

const unit=STONE_REPEAT_M*S

function mesh(faces,y,walls){
  const pos=[],uv=[],normals=[],idx=[]
  let guideStart
  for(const {p,kind} of faces){
    if(guideStart===undefined&&typeof kind!=='string')guideStart=idx.length
    const i=pos.length/3
    if(p[0][1]<p[1][1])idx.push(i,i+1,i+3)
    if(p[3][1]<p[2][1])idx.push(i+3,i+1,i+2)
    for(const [x,z] of p){
      pos.push(x,y,z)
      normals.push(0,1,0)
      if(typeof kind==='string')uv.push(x/unit,z/unit)
      else {
        // 只取导向砖那一行，凸棱沿路缘方向。贴图在拐点处共用同一收边。
        const {nx,nz,outer:[[u,v]]}=kind
        uv.push(((x-u)*nz-(z-v)*nx)/unit,.475+((x-u)*nx+(z-v)*nz-.8)/SIDEWALK_W)
      }
    }
  }
  if(walls)for(const {outer:[a,b],nx,nz} of walls){
    const i=pos.length/3
    for(const [x,z] of [a,b]){
      pos.push(x,Y.ground-.006,z,x,y,z)
      normals.push(-nx,0,-nz,-nx,0,-nz)
      const u=(x*nz-z*nx)/(2*unit)
      uv.push(u,.079,u,.005)
    }
    idx.push(i,i+1,i+2,i+1,i+3,i+2)
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  if(!walls&&idx.length){
    g.addGroup(0,guideStart??idx.length,0)
    if(guideStart!==undefined)g.addGroup(guideStart,idx.length-guideStart,1)
  }
  return g
}

// 独立条带保留弧长 UV。路网的各铺面在世界坐标中共用同一砖缝。
export function buildPavingGeo(walks=PAVED_WALKS){
  if(walks.length!==1||walks[0].road!=null){
    const {stone,guide}=pavingLayout(walks)
    return mesh(stone.concat(guide),Y.paving)
  }
  const pos=[],normals=[],uv=[],indices=[]
  for(const {pts} of walks){
    const a=offsetPolyline(pts,SIDEWALK_W/2), b=offsetPolyline(pts,-SIDEWALK_W/2)
    let length=0
    for(let i=0;i<pts.length;i++){
      if(i)length+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])
      const u=length/(STONE_REPEAT_M*S), j=pos.length/3
      pos.push(a[i][0],Y.paving,a[i][1], b[i][0],Y.paving,b[i][1])
      normals.push(0,1,0,0,1,0)
      uv.push(u,0,u,1)
      if(i)indices.push(j-2,j,j-1,j-1,j,j+1)
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  return geo
}

export function buildCurbGeo(walks=PAVED_WALKS){
  const {curb,strips}=pavingLayout(walks)
  return mesh(curb,Y.curb,strips)
}


// 扫描切点多于原始路带。只分配完整面，不在分块线重新插值。按相机距离
// 和视锥剔除远处地砖，顶点和脚底查询仍是同一份全城布局。
export function pavingBlocks(){
  const tiles=new Map(),layout=pavingLayout()
  for(const layer of ['stone','guide','curb','strips'])for(const s of layout[layer]){
    const [[x,z]]=s.p??s.outer
    const id=Math.floor(x/150)*4096+Math.floor(z/150)
    if(!tiles.has(id))tiles.set(id,{id,stone:[],guide:[],curb:[],strips:[]})
    tiles.get(id)[layer].push(s)
  }
  return [...tiles.values()].map(({id,stone,guide,curb,strips})=>{
    const paving=mesh(stone.concat(guide),Y.paving),edge=mesh(curb,Y.curb,strips)
    paving.computeBoundingBox()
    edge.computeBoundingBox()
    return {id,paving,edge,bounds:paving.boundingBox.clone().union(edge.boundingBox)}
  })
}
