// 来了就是深圳人 v3：本地玩家控制器（第三/第一人称可切换）
// 比例约定：1u = 5m，人物总高 0.36u（1.8m），胶囊半径 0.07u
//  WASD 移动（相对相机朝向），Shift 跑，V 切换视角，E 交互
//  鼠标：直接拖动环顾，双击可锁定指针，Esc 恢复。
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {aimOnFoot} from './movement/aimOnFoot.js'
import {settlePitch} from './movement/cameraPitch.js'
import { makeLookSpring } from '../perf/look.js'
import {sz,useSz} from './store.js'
import { radial } from './avenue/streetKit.js'
import { SPAWN_YAW } from './streetData'
import {newPortrait} from './portrait.js'
import PlayerAvatar,{focusGesture,phoneLens} from './hand/PlayerAvatar.jsx'
import {eyeHeight} from './avatar/appearance.js'
import {keys,useFootInput} from './movement/useFootInput.js'
import {createWalker} from './movement/walker.js'

export default function Player({ onInteract }) {
  const st = useSz() // 响应式：cloth 换衣、camMode 切视角、panel 开面板时退出指针锁定
  const { gl, camera } = useThree()
  const EYE_Y=useMemo(()=>eyeHeight(st.appearance),[st.appearance])
  const HEAD_Y=EYE_Y-.02
  const shadowRef=useRef(null)
  const portrait=useMemo(newPortrait,[])
  const spring=useMemo(makeLookSpring,[])
  const framing=useMemo(()=>({mix:0,start:-1,turn:0,reduce:window.matchMedia('(prefers-reduced-motion: reduce)')}),[])

  const blob = useMemo(radial,[])
  useEffect(()=>()=>blob.dispose(),[blob])
  const camYawRef = useRef(sz.startYaw ?? SPAWN_YAW) // 相机偏航角（初始朝向会展中心+平安）
  const pitchRef = useRef(sz.startPitch??-.105)    // 相机俯仰角（默认略俯视，第三人称初始高度约 1.0u）
  const onInteractRef = useRef(onInteract)
  onInteractRef.current = onInteract

  const walker=useMemo(createWalker,[])
  useEffect(()=>walker.dispose,[walker])
  useFootInput({gl,portrait,spring,moves:walker.moves,camYawRef,pitchRef,onInteractRef})

  // 第一人称相机用欧拉角直接控制，顺序设为 YXZ（先偏航后俯仰）
  useEffect(() => {
    camera.rotation.order = 'YXZ'
  }, [camera])

  // 面板打开时退出指针锁定，否则玩家无法点击面板按钮
  useEffect(() => {
    if(st.panel||st.portrait)spring.reset()
    if(st.panel){
      for(const k in keys)keys[k]=false
      if(document.pointerLockElement)document.exitPointerLock()
    }
  }, [st.panel,st.portrait,st.camMode,spring])

  // ---- 主循环 ----
  const modelRef = useRef()
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1) // 钳制步长，防掉帧时穿墙
    const frame=walker.step(dt,camYawRef,pitchRef,EYE_Y)
    if(!frame){
      spring.reset()
      const m = modelRef.current
      if (m) m.visible = false
      if(shadowRef.current)shadowRef.current.visible=false
      return
    }
    const {state:s,motion,gesturePose,yaw,sy,cy,still,inspecting,surface}=frame
    sz.moving=!still
    sz.stepFloor=surface
    sz.stepPitch=pitchRef.current
    const [nx,nz]=sz.pos
    // ---- 玩家模型、相机与接触阴影共用铺装高度，跳跃高度只加一次 ----
    // visible 逐帧恢复：驾驶期间被命令式隐藏过，React 属性不变时不会自动重挂
    const model = modelRef.current
    const focus=focusGesture(framing,dt,performance.now(),sz.yaw,yaw,
      still&&!frame.cycling&&!motion.air&&!motion.stun&&!gesturePose.id&&!gesturePose.lean&&!gesturePose.slide&&!s.ride&&!inspecting&&!framing.reduce.matches&&
      s.camMode==='third'&&(!s.panel||s.panel==='phone'))
    if (model) {
      model.visible = !s.ride&&(phoneLens.active?phoneLens.selfie:(inspecting||s.camMode !== 'first'))
      model.position.set(nx,surface+motion.height,nz)
      model.rotation.x=motion.stun>0?Math.min(1,motion.stun*3)*.7:0
      model.rotation.y = sz.yaw + framing.turn*focus
    }

    aimOnFoot(camera,model,shadowRef,motion,nx,nz,surface,EYE_Y,HEAD_Y,framing,spring,rawDt,dt,sy,cy,yaw,portrait,inspecting,focus,s,pitchRef,sz)
    settlePitch(camera,phoneLens.active?(phoneLens.selfie?'selfie':'photo'):inspecting?'portrait':s.camMode,dt)
    walker.scanNearby(dt)
  })

  return (<>
      <mesh ref={shadowRef} rotation-x={-Math.PI/2} visible={st.camMode!=='first'}>
        <planeGeometry args={[.35,.26]} />
        <meshBasicMaterial map={blob} transparent depthWrite={false} color="#182535" opacity={.7}/>
      </mesh>
      <PlayerAvatar modelRef={modelRef} visible={st.camMode!=='first'} cloth={st.cloth} appearance={st.appearance}/>
  </>)
}
