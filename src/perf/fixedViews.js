// 固定验收镜位。街景坐标为 u，屋顶是米。仅在显式调试链接下启用。
import {districtViews} from './districtViews.js'
export const fixedViews = {
  avenue: {name:'福田站 · 深南大道',pos:[-91.55,.419,-195.51],yaw:-1.046,pitch:.038,fov:66},
  pingan: {name:'平安金融中心 · 塔下',pos:[-70.2,.402,-57.1],yaw:1.009,pitch:.704,fov:86},
  civic: {name:'市民广场 · 北望莲花山',pos:[-2.2,.402,-242.2],yaw:.015,pitch:.084,fov:65},
  skyline: {name:'福田核心区 · 高空',pos:[-32,114,34],yaw:.125,pitch:-.59,fov:60},
  showroom: {name:'天台展厅 · 主车',pos:[4.65,2.17,6.14],yaw:.648,pitch:-.175,fov:34},
  roof: {name:'山姆会员店 · 天台',pos:[9.48,3.7,-15.59],yaw:-.78,pitch:-.374,fov:63},
}
export const inspectionViews={...fixedViews,...districtViews}
export function frameView(camera,view){
  camera.position.set(...view.pos)
  camera.rotation.set(view.pitch,view.yaw,0,'YXZ')
  if(camera.fov!==view.fov){camera.fov=view.fov;camera.updateProjectionMatrix()}
  camera.updateMatrixWorld()
}
