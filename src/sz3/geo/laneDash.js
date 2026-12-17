import {PlaneGeometry} from 'three'

// 延用 6.75 m 长的实例。路漆只保留朝上的面，不让法线预通道给 35 mm
// 厚盒的侧壁描黑边。实际高度由解码器和后备道路统一放到 Y.dash。
export function laneDashGeometry(){
  const geo=new PlaneGeometry(.047,1.35).rotateX(-Math.PI/2)
  // 消除 cos(π/2) 的浮点余量，让烘焙和后备模板都严格共面。
  const {position,normal}=geo.attributes
  for(let i=0;i<position.count;i++){
    position.setY(i,0)
    normal.setXYZ(i,0,1,0)
  }
  return geo
}
