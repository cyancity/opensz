import {Color,ShaderLib,ShaderChunk} from 'three'

// 只针对中心四路、五路的四条 14 米支臂。其它路段的标线仍用原来独立的面。
export const dashSpec=Object.freeze({half:7,width:.15,paint:3.3,period:8,color:'#f1f2ec'})
const {half,width,paint,period,color}=dashSpec
const white=new Color(color).toArray().map(x=>x.toFixed(8)).join(',')
const marker='#include <color_fragment>'

// 沥青已有一份白色顶点色。仅在这四条支臂中改存横距、首段起点相对纵距、负的总长度。
// 在连续坐标上求屏幕像素的跨度。导数在分支和周期折返之前求，避免虚线端部闪动。
// 纵向用分段积分求相交长度，保留每 8 m 的 3.3 m 实漆与不足整段的末尾。
const applyCoverage=`
#ifdef USE_COLOR
  vec2 szSpan=max(abs(dFdx(vColor.rg)),abs(dFdy(vColor.rg)));
  if(vColor.b<0.0){
    szSpan=max(szSpan,vec2(0.0001));
    float szEdge=abs(abs(vColor.r)-${(half/3).toFixed(8)})-${width/2};
    if(szEdge<0.5*szSpan.x){
      vec2 szBounds=clamp(vColor.g+vec2(-0.5,0.5)*szSpan.y,0.0,-vColor.b);
      vec2 szCycle=floor(szBounds*${1/period});
      vec2 szRest=min(szBounds-szCycle*${period.toFixed(1)},vec2(${paint}));
      float szLength=(szCycle.y-szCycle.x)*${paint}+szRest.y-szRest.x;
      float szCross=min(min(szSpan.x,${width}),0.5*szSpan.x-szEdge);
      float szCover=clamp((szLength*szCross)/(szSpan.x*szSpan.y),0.0,1.0);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${white}),szCover);
    }
  }else{
    #include <color_fragment>
  }
#else
  #include <color_fragment>
#endif
`

// 先选着色器、再构造几何。没有合适的材质时始终保留原 3D 标线与普通顶点色。
// 插画档会把标准材质替换成 ToonMaterial，保留原有转换路径。
export function installDashCoverage(material,caps,style,enabled=true){
  if(!enabled||style==='toon'||!caps?.isWebGL2||caps.precision!=='highp')return false
  if(!material?.isMeshStandardMaterial||!material.vertexColors||material.map?.name!=='street-asphalt'||
     Object.hasOwn(material,'onBeforeCompile'))return false
  const src=ShaderLib.standard.fragmentShader
  if(!src.includes(marker)||!ShaderChunk.color_fragment.includes('vColor')||
     !src.includes('#include <map_fragment>')||src.indexOf('#include <map_fragment>')>src.indexOf(marker))return false
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace(marker,applyCoverage)
  }
  material.customProgramCacheKey=()=>'core-branch-dashes-1'
  return true
}
