// 切片与本地回退建筑共用立面着色器，昼夜亮度由场景传入同一份 uniform。
import { useState, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import osm from './futian-osm.json'
import poi from './futian-poi.json'
import CityTiles from '../perf/CityTiles.jsx'
import { EntryScene } from '../EntryLoading.jsx'
import { resolveLandmarkHeights } from '../sz3/geo/landmarkHeights.js'
import { clipFacadeEdges, buildFacadeGeometry } from '../sz3/geo/facadeEdges.js'
import { U_PER_METER as S } from '../sz3/geo/scale.js'
import { centroid, inBounds } from './futianGeometry.js'
import { FLAT_MAT_OPTS, tilingTex } from './futianSurface.js'
import { FutianRoads } from './FutianRoads.jsx'

// ---------- 建筑：玻璃塔楼 / 石材塔楼 / 标志高楼 3 桶合并 mesh，世界坐标程序化立面 ----------
// 立面全部在 shader 里按世界坐标生成（无需 UV）：
//  - 玻璃幕墙：竖梃 0.3u + 楼层线 0.7u（3.5m），按归一化高度做「顶部天空反光→底部深」假反射渐变，
//    每栋色调微差（vertex color 携带 type/seed/invH）；亮窗只在夜间（uNight）
//  - 石材面砖：米/灰石材 + 凹槽窗（punched window）
//  - 所有楼首层（y<0.9u≈4.5m）：深色店铺玻璃 + 竖框；0.9~1.06u 浅色石材门楣梁带
//  - 屋顶（法线朝上）：浅灰混凝土 + 分格噪


// 同一机位的开发版对照。正式构建只保留新夜窗，不读地址栏。
const compareWindows=import.meta.env.DEV&&new URLSearchParams(location.search).get('facadeNight')
const facadeKey=compareWindows==='0'?'facade-v2':compareWindows==='1'?'facade-v3':'facade-v4'
const skyReflection=compareWindows==='1'?'':`
            // 1u = 5m。按 320m 归一化后再取平方，160m 起渐隐，避免开方。
            vec3 glassEye = vViewPosition * .015625;
            float nearGlass = 1.0 - smoothstep(.25, 1.0, dot(glassEye,glassEye));
            // 只照近处未点灯的玻璃。沿用天光渐变，窗框和侧立面保留暗部。
            float skyAmount = nearGlass * (1.0 - lit) * (1.0 - roomFade) * uNight * uNight;
            float pane = (1.0 - .72 * mullion) * (.72 + .28 * an.z);
            gEmisAcc += (vec3(.008,.013,.024) + .052 * skyRef) * (skyAmount * pane);`
const glassLight=compareWindows==='0'?`
          float whash = fhash21(cellId + vec2(3.7, 9.1) + seed * 31.0);
          float wl = mix(step(1.0 - uLitRatio, whash),uLitRatio,farGrid);
          float wt = fhash21(cellId + vec2(11.3, 5.2) + seed * 13.0);
          vec3 wcol = mix(vec3(1.0, 0.8, 0.5), vec3(0.7, 0.85, 1.0), step(0.65, wt));
          gEmisAcc += mix(wcol,vec3(.9,.82,.68),farGrid) * wl * uNight * (1.0 - mullion) * uWinGain;
`:`
          if (uNight > 0.0) {
            // 同层相邻三扇玻璃共用一间办公室。楼层有明有暗，亮灯占比的期望值不变。
            float level = fhash21(vec2(cellId.y + 11.3, 5.2 + seed * 13.0));
            vec2 office = vec2(floor((cellId.x + floor(level * 3.0)) / 3.0), cellId.y);
            float whash = fhash21(office + vec2(3.7, 9.1) + seed * 31.0);
            float lit = step(1.0 - uLitRatio * (.36 + 1.28 * level), whash);
            float wt = fract(whash * 7.0 + level * 3.0 + seed);
            vec3 wcol = mix(vec3(1.0, 0.8, 0.5), vec3(0.7, 0.85, 1.0), step(0.65, wt));
            // 复用连续世界坐标的像素跨度。远处收敛到较暗的楼面平均光，避免单窗跳闪。
            float roomFade = smoothstep(.08,.50,max(.5 * fw.x, fw.y));
            float outputLevel = (.34 + .20 * level) * mix(.84 + .16 * pj, .92, farGrid);
            float wl = mix(lit * outputLevel, uLitRatio * .32, roomFade);
            gEmisAcc += mix(wcol,vec3(.9,.82,.68),roomFade) * wl * uNight * (1.0 - mullion) * uWinGain;${skyReflection}
          }
`

// 三类外墙在相同光照和渲染目标下共用一份程序，首次看见另一类楼时无需重编译。
// 亮窗比例、亮度随材质上传，只有日夜进度在三者之间共享。
function facadeShader({ litRatio = 0.45, winGain = 1.0 }, night) {
  return (sh) => {
    sh.uniforms.uNight = night
    sh.uniforms.uLitRatio = { value: litRatio }
    sh.uniforms.uWinGain = { value: winGain }
    sh.vertexShader = 'varying vec3 vFWp;\nvarying vec3 vFNm;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
        vFWp = (modelMatrix * vec4(position, 1.0)).xyz;
        vFNm = normalize(mat3(modelMatrix) * normal);`
    )
    sh.fragmentShader = `uniform float uNight;
uniform float uLitRatio;
uniform float uWinGain;
varying vec3 vFWp;
varying vec3 vFNm;
// 周期性窗框和细缝使用屏幕覆盖率，远小于像素时收敛到平均覆盖率。
float facadeBand(float coord, float pixel, float center, float span) {
  float d = abs(fract(coord-center+.5)-.5);
  float cover = 1.0 - smoothstep(.5*span-.5*pixel,.5*span+.5*pixel,d);
  return mix(cover,span,smoothstep(span*.8,max(span, .78),pixel));
}
float fhash21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
` + sh.fragmentShader.replace(
      // 立面全部计算挂进 emissivemap_fragment：它是 main() 里首个声明 totalEmissiveRadiance 的块，
      // diffuseColor 此时已是材质色，直接覆写即可（后续 map/color 乘法对白底材质无影响）
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 gEmisAcc = vec3(0.0);
        vec3 an = abs(normalize(vFNm));
        float sideX = step(an.z, an.x);
        float hu = mix(vFWp.x, vFWp.z, sideX); // 立面水平坐标（世界）
        float ftype = floor(vColor.r + 0.5);   // 0=石材 1=玻璃
        float seed = floor(vColor.g*1024.0 + .5)/1024.0;
        vec2 footprint = max(vec2(.00001),fwidth(vec2(hu,vFWp.y)));
        float ih = max(vColor.a, 0.005);        // 1/楼高(u)
        float yn = clamp(vFWp.y * ih, 0.0, 1.0);
        float j1 = fhash21(vec2(seed * 91.7, 3.1));
        float j2 = fhash21(vec2(seed * 47.3, 7.9));
        float j3 = fhash21(vec2(seed * 23.9, 1.7));
        vec3 col;
        if (an.y > 0.6) {
          // —— 屋顶：浅灰混凝土 + 分格噪 ——
          float rn = fhash21(floor(vFWp.xz * 1.7));
          col = vec3(0.55, 0.56, 0.58) * (0.82 + rn * 0.26) * (0.9 + j1 * 0.2);
        } else if (vFWp.y < 0.9) {
          // —— 首层商铺带：深色玻璃 + 竖向框梃（0.8u 间距）；夜里暖光橱窗 ——
          float sy = vFWp.y / 0.9;
          vec3 sg = mix(vec3(0.045, 0.06, 0.08), vec3(0.13, 0.17, 0.20), sy);
          float mull = facadeBand(hu/.8,footprint.x/.8,.96,.08);
          col = mix(sg, vec3(0.34, 0.35, 0.37), mull * 0.75);
          float shopCell = floor(hu / 2.4);
          float shopH = fhash21(vec2(shopCell, floor(seed * 53.0) + 0.5));
          float slit = step(1.0 - uLitRatio, shopH);
          gEmisAcc += vec3(1.0, 0.84, 0.58) * slit * uNight * (1.0 - mull) * (0.55 * uWinGain);
        } else if (vFWp.y < 1.06) {
          // —— 浅色石材门楣梁带 ——
          col = mix(vec3(0.72, 0.70, 0.65), vec3(0.80, 0.78, 0.72), j2);
          col *= 1.0 - facadeBand(hu/.8,footprint.x/.8,.965,.07) * 0.22;
        } else if (ftype > 0.5) {
          // —— 玻璃幕墙：竖梃 0.3u / 楼层 0.7u，假反射渐变（顶亮底深），面板亮度微差 ——
          float hu2 = hu / 0.3;
          float fy2 = vFWp.y / 0.7;
          vec2 cellId = vec2(floor(hu2), floor(fy2));
          vec2 frc = vec2(fract(hu2), fract(fy2));
          vec2 fw = footprint / vec2(.3,.7);
          float farGrid = smoothstep(.38,1.15,max(fw.x,fw.y));
          vec2 rim = smoothstep(vec2(.43,.395) - .5*fw,vec2(.43,.395)+.5*fw,abs(frc-.5));
          float mullion = mix(max(rim.x,rim.y),.25,smoothstep(.22,.9,max(fw.x,fw.y)));
          float pj = fhash21(cellId + seed * 17.0);
          vec3 skyRef = mix(vec3(0.08, 0.17, 0.25), vec3(0.35, 0.59, 0.78), pow(yn, 1.4));
          skyRef *= mix(0.86 + pj * .28,1.,farGrid);
          vec3 tintv = mix(vec3(0.64, 1.05, 1.10), vec3(1.31, 1.04, 0.82), j3);
          col = skyRef * tintv;
          col = mix(col, vec3(0.15, 0.18, 0.21), mullion * 0.85);
          ${glassLight}
          col = mix(col, col * 0.22, uNight * 0.85); // 夜间未亮灯玻璃转暗
        } else {
          // —— 石材/面砖：米色或灰色 + 凹槽窗，夜间部分窗亮灯 ——
          vec3 stoneBase = mix(vec3(0.74, 0.69, 0.60), vec3(0.62, 0.63, 0.66), step(0.5, j2));
          stoneBase *= 0.9 + j1 * 0.2;
          float tile = max(facadeBand(hu/.62,footprint.x/.62,.9825,.035),facadeBand(vFWp.y,footprint.y,.98,.04));
          col = stoneBase * (1.0 - tile * 0.12);
          float inwin = facadeBand(hu/.9,footprint.x/.9,.5,.5)*facadeBand(vFWp.y/.7,footprint.y/.7,.53,.5);
          float farGrid = smoothstep(.36,1.,max(footprint.x/.9,footprint.y/.7));
          col = mix(col, vec3(0.10, 0.12, 0.15), inwin * 0.85);
          vec2 pci = vec2(floor(hu / 0.9), floor(vFWp.y / 0.7));
          float ph = fhash21(pci + seed * 29.0);
          float pl = mix(step(1.0 - uLitRatio * .7, ph),uLitRatio*.7,farGrid);
          float pt = fhash21(pci + vec2(5.5, 2.2) + seed * 7.0);
          vec3 pcol = mix(vec3(1.0, 0.82, 0.52), vec3(0.75, 0.87, 1.0), step(0.7, pt));
          gEmisAcc += mix(pcol,vec3(.92,.82,.68),farGrid) * pl * uNight * inwin * (0.8 * uWinGain);
          col *= 1.0 - uNight * 0.45;
        }
        diffuseColor = vec4(col, 1.0);
        gEmisAcc += col * (0.14 - 0.095 * uNight);
        totalEmissiveRadiance += gEmisAcc;
      }`
    )
  }
}

// 立面参数写入 vertex color（rgba）：r=类型(0石材/1玻璃) g=种子 b=0 a=1/楼高
function writeFacadeAttr(geo, type, seed, invH) {
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    arr[i * 4] = type
    arr[i * 4 + 1] = seed
    arr[i * 4 + 3] = invH
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 4))
}

function useBuildingMaterials(night) {
  return useMemo(() => {
    const mk = (rough, metal, opts) => {
      const m = new THREE.MeshStandardMaterial({
        color: '#ffffff', vertexColors: true, roughness: rough, metalness: metal,
      })
      m.onBeforeCompile = facadeShader(opts, night)
      m.customProgramCacheKey = () => facadeKey
      return m
    }
    return {
      glass: mk(0.22, 0.42, { litRatio: 0.34, winGain: 1.0 }),
      stone: mk(0.78, 0.06, { litRatio: 0.42, winGain: 0.9 }),
      sig: mk(0.16, 0.5, { litRatio: 0.55, winGain: 1.3 }),
    }
  }, [night])
}

export function StreamingDistrict({ night }) {
  const [failed,fail]=useState(false)
  const [ready,show]=useState(false)
  const base=useBuildingMaterials(night)
  const materials=useMemo(()=>{
    const asphalt=tilingTex('asphaltTexture'),walk=tilingTex('sidewalkTexture')
    const surface=(map,color,roughness)=>new THREE.MeshStandardMaterial({map:map||null,color,roughness,...FLAT_MAT_OPTS})
    return {
      ...base, minor:surface(asphalt,asphalt?'#ffffff':'#464e58',.92),
      major:surface(asphalt,asphalt?'#ffffff':'#444e59',.9),
      walk:surface(walk,walk?'#ffffff':'#beb9af',.9),
      yellow:new THREE.MeshBasicMaterial({color:'#c8a838',toneMapped:false,...FLAT_MAT_OPTS,polygonOffsetUnits:-2}),
      dash:new THREE.MeshBasicMaterial({color:'#cfd4c8',toneMapped:false,...FLAT_MAT_OPTS,polygonOffsetUnits:-2}),
      crown:new THREE.MeshStandardMaterial({color:'#cfe6ff',emissive:'#9fc8ff',emissiveIntensity:1.6})
    }
  },[base])
  useLayoutEffect(()=>()=>{for(const m of Object.values(materials))m.dispose()},[materials])
  return <>
    <EntryScene ready={ready||failed}/>
    {failed ? <><FutianBuildings night={night}/><FutianRoads/></>
      : <CityTiles materials={materials} onReady={()=>show(true)} onFail={()=>fail(true)}/>}
  </>
}

function FutianBuildings({ night }) {
  const data = useMemo(() => {
    const glass = [] // 玻璃幕墙塔楼（h>60m 或非常高）
    const stone = [] // 石材/面砖低层楼
    const sig = []   // 标志性高楼单独一桶：更高亮灯率、更通透的玻璃
    const crowns = []
    // 显示、行走碰撞和天际线核验共用同一份已校准的楼体数据。
    const buildings = resolveLandmarkHeights(osm.buildings,poi.buildings).filter(b=>b.h*S>=.6&&inBounds(b.p)&&(b.n!=='皇庭广场'))
    for (const b of clipFacadeEdges(buildings)) {
      const hm=b.h, h=hm*S
      const geo=buildFacadeGeometry(b,S)
      if(!geo.attributes.position.count){geo.dispose();continue}
      // 确定性种子（同楼同 seed，跨 build 稳定）
      const seed = ((Math.abs(b.p[0][0] * 13.7 + b.p[0][1] * 7.3) % 100) / 100)
      const invH = 1 / h
      // 标志楼规则：真实/估算高度 h>150m 的超高层，或有名字且 h>80m 的地标楼
      const hmEff = hm
      if (hmEff > 150 || (b.n && hmEff > 80)) {
        writeFacadeAttr(geo, 1, seed, invH) // 玻璃
        sig.push(geo)
      } else if (hmEff > 60) {
        writeFacadeAttr(geo, 1, seed, invH) // 高塔 → 玻璃幕墙
        glass.push(geo)
      } else {
        writeFacadeAttr(geo, 0, seed, invH) // 低层 → 石材/面砖
        stone.push(geo)
      }
      if (b.crown!==false && h > 20) {
        const [cx, cz] = centroid(b.p)
        crowns.push({ x: cx * S, z: cz * S, y: h, h })
      }
    }
    const mergeList = (list) => {
      if (!list.length) return null
      const g = mergeGeometries(list)
      list.forEach((x) => x.dispose())
      return g
    }
    return { glass: mergeList(glass), stone: mergeList(stone), sig: mergeList(sig), crowns }
  }, [])

  const materials = useBuildingMaterials(night)

  return (
    <>
      {data.glass && <mesh geometry={data.glass} material={materials.glass} castShadow receiveShadow matrixAutoUpdate={false} matrixWorldAutoUpdate={false} />}
      {data.stone && <mesh geometry={data.stone} material={materials.stone} castShadow receiveShadow matrixAutoUpdate={false} matrixWorldAutoUpdate={false} />}
      {data.sig && <mesh geometry={data.sig} material={materials.sig} castShadow receiveShadow matrixAutoUpdate={false} matrixWorldAutoUpdate={false} />}
      <Crowns list={data.crowns} />
    </>
  )
}

// 高层发光顶冠：instanced 细环盒
function Crowns({ list }) {
  const ref = useRef()
  const geo = useMemo(() => {
    const mk = (x, z, w, d) => {
      const g = new THREE.BoxGeometry(w, 0.5, d)
      g.translate(x, 0.25, z)
      return g
    }
    const parts = [mk(0, -1.9, 4.6, 0.5), mk(0, 1.9, 4.6, 0.5), mk(-1.9, 0, 0.5, 3.4), mk(1.9, 0, 0.5, 3.4)]
    const g = mergeGeometries(parts)
    parts.forEach((p) => p.dispose())
    return g
  }, [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    list.forEach((c, i) => {
      o.position.set(c.x, c.y, c.z)
      const s = Math.min(2.2, 0.7 + c.h / 60)
      o.scale.set(s, 1, s)
      o.rotation.set(0, 0, 0)
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  }, [list])
  if (!list.length) return null
  return (
    <instancedMesh ref={ref} args={[geo, undefined, list.length]} frustumCulled={false}>
      <meshStandardMaterial color="#cfe6ff" emissive="#9fc8ff" emissiveIntensity={1.6} toneMapped />
    </instancedMesh>
  )
}
