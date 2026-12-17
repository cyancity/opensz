import { Path, Shape, ShapeGeometry, Vector2 } from 'three'
import { courts } from './wongteeSurvey.js'
import { U_PER_METER as S } from './scale.js'
import { STONE_REPEAT_M, surfaceTexture } from './surfaceTexture.js'

// 两层地面在共同中心对齐。模型 UV 仍是 0..1，大尺寸由纹理矩阵处理。
export function streetGroundMap(rx,rz) {
  const repeatU=STONE_REPEAT_M*S
  const map=surfaceTexture('stone',2*rx/repeatU,2*rz/repeatU)
  map.offset.set(-rx/repeatU,-rz/repeatU)
  return map
}

// Identical local plane, winding and 0–1 UV domain to PlaneGeometry(2*rx,2*rz).
// The caller still rotates -π/2 around X and translates by (cx, baseY, cz).
export function streetGround(cx,cz,rx,rz) {
  const outline=new Shape([[-rx,-rz],[rx,-rz],[rx,rz],[-rx,rz]].map(([x,y])=>new Vector2(x,y)))
  for(const {wall} of courts) {
    outline.holes.push(new Path(wall.map(([x,z])=>new Vector2(x*S-cx,cz-z*S))))
  }
  const g=new ShapeGeometry(outline)
  const {position,uv}=g.attributes
  for(let i=0;i<uv.count;i++) {
    uv.setXY(i,.5+position.getX(i)/(2*rx),.5+position.getY(i)/(2*rz))
  }
  return g
}
