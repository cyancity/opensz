// 600 × 400 mm 错缝铺装。世界坐标 UV 已按 4.8 m 缩放，每张 8 列、12 排。
// 每块只移动整列或半张（6 排，256 texel）。保留相位、石缝、奇偶和细部比例。
// 用未跳变的 UV 算 mip 梯度，避免在分格边缘错误采到整张纹理的平均色。
const marker='#include <map_fragment>'
const sample=`
#ifdef USE_MAP
  vec2 szDx=dFdx(vMapUv),szDy=dFdy(vMapUv);
  float szRow=floor(vMapUv.y*12.0);
  float szCol=floor(vMapUv.x*8.0+0.5*mod(szRow,2.0));
  vec2 szTile=floor(mod(vec2(szCol,szRow)+0.25,vec2(37.0,41.0)));
  float szKey=floor(mod(szTile.x*(szTile.x+13.0+11.0*szTile.y)+szTile.y*(3.0*szTile.y+7.0)+0.25,127.0));
  vec2 szShift=vec2(mod(szKey,8.0)*0.125,mod(floor(szKey*0.125),2.0)*0.5);
  diffuseColor*=textureGrad(map,vMapUv+szShift,szDx,szDy);
#endif
`

// 只为会展街区石材更换一次贴图采样。无 WebGL2、高精度不足、图案改变时
// 保留 Three 的标准采样。共享的贴图、几何和其它街区的材质不变。
export function varyPaving(mat){
  const map=mat.map
  if(map?.name!=='street-stone'||map.image?.width!==512||map.image.height!==512)return
  mat.onBeforeCompile=(shader,renderer)=>{
    const caps=renderer?.capabilities
    if(!caps?.isWebGL2||caps.precision!=='highp')return
    shader.fragmentShader=shader.fragmentShader.replace(marker,sample)
  }
  mat.customProgramCacheKey=()=>'core-stone-phase-1'
}
