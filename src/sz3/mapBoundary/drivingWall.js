import {U_PER_METER} from '../geo/scale.js'
import {Y} from '../geo/surfaceLevels.js'

export const reachM=40
export const heightM=1.45

export function makeWall(){
  const positions=new Float32Array(4*4*3)
  const indices=new Uint16Array(4*6)
  for(let i=0;i<4;i++){
    const k=i*4
    indices.set([k,k+1,k+2,k,k+2,k+3],i*6)
  }
  return {positions,indices}
}

// 只画朝向城内的一面，跟车相机退到界外时，背面不会挡住车辆。
function quad(p,n,x0,z0,x1,z1){
  const x=x0*U_PER_METER,z=z0*U_PER_METER
  const u=x1*U_PER_METER,v=z1*U_PER_METER
  const top=Y.ground+heightM*U_PER_METER
  let i=n*12
  p[i++]=x;p[i++]=Y.outer;p[i++]=z
  p[i++]=u;p[i++]=Y.outer;p[i++]=v
  p[i++]=u;p[i++]=top;p[i++]=v
  p[i++]=x;p[i++]=top;p[i]=z
}

// 车队传给物理的 bound 是米制外沿。物理已为车心内收碰撞半径，
// 这里画的是接触面，不再内收，也不把地图缺片当成障碍。
export function writeWall(p,drive){
  const v=drive.vehicle
  if(drive.mode!=='drive'||drive.bicycle||drive.photoActive||!v?.driving||v.paused||
    (v.kind!=='car'&&v.kind!=='moto')||!v.bound)return 0
  const {x,z,bound:{xmin,xmax,zmin,zmax}}=v
  if(!Number.isFinite(x)||!Number.isFinite(z)||!(xmin<xmax&&zmin<zmax))return 0
  if(Math.min(Math.abs(x-xmin),Math.abs(x-xmax),
    Math.abs(z-zmin),Math.abs(z-zmax))>=reachM)return 0

  // 在车旁截取局部矩形，角点两侧共用端点。径向柔化在片元中完成。
  const a=Math.max(xmin,x-reachM),b=Math.min(xmax,x+reachM)
  const c=Math.max(zmin,z-reachM),d=Math.min(zmax,z+reachM)
  if(a>=b||c>=d)return 0
  let count=0
  if(a===xmin)quad(p,count++,a,d,a,c)
  if(b===xmax)quad(p,count++,b,c,b,d)
  if(c===zmin)quad(p,count++,a,c,b,c)
  if(d===zmax)quad(p,count++,b,d,a,d)
  return count*6
}

// 随街景雾色连续调整，夜间暗背景和第一人称都少叠一层亮度。
export function wallOpacity(drive,green){
  const first=drive.vehicle?.kind==='moto'?drive.motoFirstPerson!==false:drive.carView==='seat'
  const day=Math.min(1,Math.max(0,green*1.8))
  return (.115+.065*day)*(first ? .55 : 1)
}
