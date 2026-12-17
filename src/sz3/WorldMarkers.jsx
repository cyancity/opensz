import { useMemo, useRef } from 'react'
import {phoneLens} from './hand/state.js'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as THREE from 'three'
import { LOCS, markerVisible } from './locations'
import { useSz, getState, sz, toast } from './store'
import {locationLayouts, locationRingsVisible} from './life/waypointLayout.js'
import StreetAudio from './StreetAudio.jsx'
import Waypoint from './life/Waypoint'
import GuideProjection from './guide/GuideProjection.jsx'
import {createBoundaryHint} from './mapBoundary/boundary.js'

// ================= 地点招牌 + 地面发光圈（3D 合并渲染） =================
// ---- 地点招牌全部 3D 化（不再用 drei <Html>：每个 Html 一棵独立 React root，
//      24 个地点 = 24 棵 root，还是控制台 createRoot 刷屏的温床）----
// 实现：所有招牌文字画进一张 canvas 图集，每块牌子 uv 烘焙后连同位置变换合并成
// 所有标记合批，按摄像机朝向和距离决定可见性与屏幕大小。
const SIGN_ATLAS = (() => {
  const CW = 256, CH = 72, cols = 4
  const rows = Math.ceil(LOCS.length / cols)
  const c = document.createElement('canvas')
  c.width = cols * CW; c.height = rows * CH
  const ctx = c.getContext('2d')
  const rects = []
  LOCS.forEach((loc, i) => {
    const col = i % cols, row = Math.floor(i / cols)
    const x0 = col * CW, y0 = row * CH
    ctx.fillStyle = 'rgba(10,16,26,0.86)'
    ctx.beginPath()
    ctx.roundRect(x0 + 3, y0 + 3, CW - 6, CH - 6, 12)
    ctx.fill()
    ctx.strokeStyle = loc.color
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const text = `${loc.icon} ${loc.name}`
    let fs = 30
    ctx.font = `bold ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`
    while (ctx.measureText(text).width > CW - 24 && fs > 10) {
      fs -= 2
      ctx.font = `bold ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`
    }
    ctx.fillText(text, x0 + CW / 2, y0 + CH / 2 + 1)
    rects.push([(col * CW) / c.width, 1 - ((row + 1) * CH) / c.height, ((col + 1) * CW) / c.width, 1 - (row * CH) / c.height])
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return { tex, rects }
})()

function LocSigns({places}) {
  const merged = useMemo(() => {
    const signGeos = []
    const ringGeos = []
    const col = new THREE.Color()
    for (let i = 0; i < LOCS.length; i++) {
      const loc = LOCS[i]
      const g = new THREE.PlaneGeometry(1,.28125)
      const uv = g.getAttribute('uv')
      const [u0, v0, u1, v1] = SIGN_ATLAS.rects[i]
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0))
      const {ground,ring}=places[i]
      const anchor=new Float32Array(16)
      for(let j=0;j<4;j++)anchor.set([loc.pos[0],ground+(loc.front?1.47:.81),loc.pos[1],0],j*4)
      g.setAttribute('anchor',new THREE.BufferAttribute(anchor,4))
      signGeos.push(g)
      if(!ring)continue
      const rg=new THREE.RingGeometry(...ring.args)
      rg.applyMatrix4(ring.matrix)
      col.set(loc.color)
      const n = rg.getAttribute('position').count
      const carr = new Float32Array(n * 3)
      for (let k = 0; k < n; k++) { carr[k * 3] = col.r; carr[k * 3 + 1] = col.g; carr[k * 3 + 2] = col.b }
      rg.setAttribute('color', new THREE.BufferAttribute(carr, 3))
      ringGeos.push(rg)
    }
    const merge = (list) => {
      if (!list.length) return null
      const g = mergeGeometries(list)
      list.forEach((x) => x.dispose())
      return g
    }
    return { sign: merge(signGeos), ring: merge(ringGeos) }
  }, [places])
  const markerRoot=useRef()
  useFrame(({camera})=>{
    markerRoot.current.visible=locationRingsVisible(getState())&&!document.body.classList.contains('photo-mode')
    if(!markerRoot.current.visible)return
    const {x,y,z}=camera.position,anchors=merged.sign.getAttribute('anchor')
    let dirty=false
    for (let i=0;i<LOCS.length;i++){
      const loc=LOCS[i]
      const mode=markerVisible(loc,x,z,Math.max(.04,y-.075))?(loc.front?2:1):0
      if(anchors.getW(i*4)===mode)continue
      for(let j=0;j<4;j++)anchors.setW(i*4+j,mode)
      dirty=true
    }
    if(dirty)anchors.needsUpdate=true
  })
  const signMat=useMemo(()=>new THREE.ShaderMaterial({
    uniforms:{atlas:{value:SIGN_ATLAS.tex}},
    transparent:true,toneMapped:false,depthTest:true,depthWrite:false,
    vertexShader:`
      attribute vec4 anchor;
      varying vec2 vLabel;
      varying float vVisibility;
      void main(){
        vec4 mv=modelViewMatrix*vec4(anchor.xyz,1.);
        float d=length(mv.xyz);
        float nearFade=anchor.w>1.5?smoothstep(5.,7.5,d):smoothstep(1.2,2.55,d);
        vVisibility=step(.5,anchor.w)*nearFade*(1.-smoothstep(12.,19.,d));
        mv.xy+=position.xy*clamp(d*.188,.32,2.05);
        gl_Position=projectionMatrix*mv;
        vLabel=uv;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 vLabel;
      varying float vVisibility;
      void main(){
        if(vVisibility<=.004)discard;
        vec4 c=texture2D(atlas,vLabel);
        gl_FragColor=vec4(c.rgb,c.a*vVisibility);
        #include <colorspace_fragment>
      }`
  }),[])
  return (
    <group ref={markerRoot}>
      {merged.sign && (
        <mesh frustumCulled={false} geometry={merged.sign} material={signMat} matrixAutoUpdate={false} matrixWorldAutoUpdate={false} renderOrder={5} />
      )}
      {merged.ring && (
        <mesh geometry={merged.ring} matrixAutoUpdate={false} matrixWorldAutoUpdate={false} renderOrder={4}>
          <meshBasicMaterial vertexColors transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

// ================= 外卖目的地光柱 =================
// 送餐点 3D 文字牌：文字画进 canvas 贴图，双面片绕 Y 面向相机（轻量 billboard，无 React root）
const _blEuler = new THREE.Euler()
function BeaconLabel({ name }) {
  const ref = useRef()
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 96
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'rgba(255,210,58,0.92)'
    ctx.beginPath()
    ctx.roundRect(4, 6, 504, 84, 16)
    ctx.fill()
    ctx.strokeStyle = '#fff2b0'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = '#1a1400'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const text = `🛵 送餐点 · ${name}`
    let fs = 44
    ctx.font = `bold ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`
    while (ctx.measureText(text).width > 480 && fs > 14) {
      fs -= 2
      ctx.font = `bold ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`
    }
    ctx.fillText(text, 256, 50)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [name])
  useFrame(({ camera }) => {
    if (!ref.current) return
    // 只取相机的水平朝向，牌子绕 Y 面向相机（保持竖直不翻滚）
    _blEuler.setFromQuaternion(camera.quaternion, 'YXZ')
    ref.current.rotation.y = _blEuler.y
  })
  return (
    <mesh ref={ref} position={[0, 24.5, 0]}>
      <planeGeometry args={[4.4, 0.83]} />
      <meshBasicMaterial map={tex} transparent side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

function DeliveryBeacon() {
  const delivery = useSz().delivery
  const colRef = useRef()
  useFrame(({ clock }) => {
    if (!colRef.current) return
    const t = clock.elapsedTime
    colRef.current.position.y = 11 + Math.sin(t * 1.8) * 1.4 // 上下浮动
    colRef.current.rotation.y = t * 0.9
  })
  if (!delivery) return null
  const [x, z] = delivery.pos
  return (
    <group position={[x, 0, z]}>
      {/* 细高半透明发光柱 */}
      <mesh ref={colRef}>
        <cylinderGeometry args={[1.1, 1.1, 22, 18, 1, true]} />
        <meshBasicMaterial color="#ffd23a" transparent opacity={0.34} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.12}>
        <ringGeometry args={[1.4, 2.6, 40]} />
        <meshBasicMaterial color="#ffd23a" transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 3D 文字牌：canvas 贴图双面片（绕 Y 对齐相机，替代旧 drei Html） */}
      <BeaconLabel name={delivery.name} />
    </group>
  )
}

export default function WorldMarkers(){
  const checkBoundary=useMemo(()=>createBoundaryHint(toast),[])
  const places=useMemo(()=>locationLayouts(LOCS),[])
  const navigation=useRef(null)
  useFrame(()=>{
    const traveling=getState().panel==='scenic'
    if(!traveling)checkBoundary(sz.pos[0],sz.pos[1])
    navigation.current.visible=!traveling&&!phoneLens.active&&!document.body.classList.contains('photo-mode')
  })
  return <>
    <group ref={navigation}>
      <LocSigns places={places}/>
      <DeliveryBeacon/>
      <Waypoint places={places}/>
      <GuideProjection/>
    </group>
    <StreetAudio/>
  </>
}
