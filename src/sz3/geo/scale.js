// 直接复用导入器保存的原点与经纬度比例。地图层、碰撞、导航和脚本都以米制数据为准。
// 只接收 WGS84。其他坐标系须先变换，避免把地图服务的偏移量带进街区。
import poi from '../../sz/futian-poi.json' with {type:'json'}
import {XMIN,XMAX,ZMIN,ZMAX} from '../../maps/streetGrid.js'
export const ORIGIN=Object.freeze({...poi.origin})
export const METERS_PER_U=5
export const U_PER_METER=1/METERS_PER_U
export const SCENE_BOUNDS=Object.freeze({xmin:XMIN,xmax:XMAX,zmin:ZMIN,zmax:ZMAX})
export const SCALE=Object.freeze({
  metersPerU:METERS_PER_U,metersPerDegLat:ORIGIN.mz,metersPerDegLon:ORIGIN.mx,
  worldWidthMeters:(SCENE_BOUNDS.xmax-SCENE_BOUNDS.xmin)*METERS_PER_U,
  worldHeightMeters:(SCENE_BOUNDS.zmax-SCENE_BOUNDS.zmin)*METERS_PER_U
})
export const metersToScene=(x,z)=>({x:x*U_PER_METER,z:z*U_PER_METER})
export const sceneToMeters=(x,z)=>({x:x*METERS_PER_U,z:z*METERS_PER_U})
export function wgs84ToScene(lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw new RangeError('无效经纬度')
  return metersToScene((lon-ORIGIN.lon)*ORIGIN.mx,(ORIGIN.lat-lat)*ORIGIN.mz)
}
export function sceneToWgs84(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw new RangeError('无效场景坐标')
  return {lat:ORIGIN.lat-z*METERS_PER_U/ORIGIN.mz,lon:ORIGIN.lon+x*METERS_PER_U/ORIGIN.mx}
}
export function inSceneBounds(x,z,pad=0){
  const b=SCENE_BOUNDS
  return x>=b.xmin-pad&&x<=b.xmax+pad&&z>=b.zmin-pad&&z<=b.zmax+pad
}
export const sceneDistanceMeters=(x,z,u,v)=>Math.hypot(u-x,v-z)*METERS_PER_U
export const sceneBearingDeg=(x,z,u,v)=>(Math.atan2(u-x,z-v)*180/Math.PI+360)%360
export const cameraYawToBearing=yaw=>((-yaw*180/Math.PI)%360+360)%360
export const bearingToCameraYaw=deg=>-deg*Math.PI/180
export const formatDistance=m=>Number.isFinite(m)?m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m':'—'
export const formatBearing=angle=>['北','东北','东','东南','南','西南','西','西北'][Math.round(((angle%360)+360)%360/45)%8]
