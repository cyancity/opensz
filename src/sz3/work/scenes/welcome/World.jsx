// 福田站迎宾 · 3D 现场道具（1u = 5m，按 scene.anchor 与地面高度摆放服务台 / 路口引导棚）
import { useMemo } from 'react'
import { streetFloorAt } from '../../../geo/streetFloor.js'

export default function World({ scene }) {
  const anchor = scene?.anchor
  const yaw = Number.isFinite(scene?.yaw) ? scene.yaw : 0
  const index = scene?.index === 1 ? 1 : 0

  const placement = useMemo(() => {
    if (!Array.isArray(anchor) || anchor.length < 2) return null
    const [ax, az] = anchor
    if (!Number.isFinite(ax) || !Number.isFinite(az)) return null
    // 摆在玩家前方约 1.8m（0.36u）处，避免穿模且能一眼看到现场布置。
    const px = ax + Math.sin(yaw) * 0.36
    const pz = az + Math.cos(yaw) * 0.36
    const py = streetFloorAt(px, pz)
    return { x: px, y: py, z: pz, rotY: yaw }
  }, [anchor?.[0], anchor?.[1], yaw])

  if (!placement) return null

  return (
    <group position={[placement.x, placement.y, placement.z]} rotation={[0, placement.rotY, 0]}>
      {index === 0 ? (
        // 环节 0：福田站出行服务台 + 三叠色标卡片 + 立式导向牌
        <group>
          {/* 服务台主体 */}
          <mesh position={[0, 0.11, 0]}>
            <boxGeometry args={[0.38, 0.22, 0.16]} />
            <meshStandardMaterial color="#16354d" roughness={0.6} />
          </mesh>
          {/* 木纹台面 */}
          <mesh position={[0, 0.23, 0]}>
            <boxGeometry args={[0.41, 0.025, 0.19]} />
            <meshStandardMaterial color="#e0c7a4" roughness={0.5} />
          </mesh>
          {/* 三叠卡片（橙 / 青绿 / 珊瑚） */}
          <mesh position={[-0.11, 0.258, 0]}>
            <boxGeometry args={[0.065, 0.032, 0.048]} />
            <meshStandardMaterial color="#e88b3a" />
          </mesh>
          <mesh position={[0, 0.262, 0]}>
            <boxGeometry args={[0.068, 0.04, 0.05]} />
            <meshStandardMaterial color="#0ea89d" emissive="#095c56" emissiveIntensity={0.25} />
          </mesh>
          <mesh position={[0.11, 0.258, 0]}>
            <boxGeometry args={[0.065, 0.032, 0.048]} />
            <meshStandardMaterial color="#d95b66" />
          </mesh>
          {/* 立式蓝绿指引灯牌 */}
          <mesh position={[0.27, 0.22, 0]}>
            <boxGeometry args={[0.12, 0.44, 0.03]} />
            <meshStandardMaterial color="#0d6e78" />
          </mesh>
          <mesh position={[0.27, 0.34, 0]}>
            <boxGeometry args={[0.105, 0.12, 0.036]} />
            <meshStandardMaterial color="#5be8de" emissive="#18b7ad" emissiveIntensity={0.45} />
          </mesh>
        </group>
      ) : (
        // 环节 1：益田路口遮阳引导棚 + 交接桌 + 卡片盒与文件夹
        <group>
          {/* 四根支架立柱 */}
          {[[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.14], [0.22, 0.14]].map(([cx, cz]) => (
            <mesh key={`${cx},${cz}`} position={[cx, 0.23, cz]}>
              <cylinderGeometry args={[0.01, 0.01, 0.46, 8]} />
              <meshStandardMaterial color="#738ba1" metalness={0.35} roughness={0.5} />
            </mesh>
          ))}
          {/* 青蓝色引导台顶棚 */}
          <mesh position={[0, 0.47, 0]}>
            <boxGeometry args={[0.5, 0.045, 0.34]} />
            <meshStandardMaterial color="#0d8f8b" roughness={0.55} />
          </mesh>
          {/* 交接台 */}
          <mesh position={[0, 0.1, 0]}>
            <boxGeometry args={[0.32, 0.2, 0.14]} />
            <meshStandardMaterial color="#15354c" />
          </mesh>
          <mesh position={[0, 0.205, 0]}>
            <boxGeometry args={[0.34, 0.02, 0.16]} />
            <meshStandardMaterial color="#edf4f9" />
          </mesh>
          {/* 卡片托盘与交接单 */}
          <mesh position={[-0.06, 0.23, 0]}>
            <boxGeometry args={[0.09, 0.034, 0.06]} />
            <meshStandardMaterial color="#17b5aa" />
          </mesh>
          <mesh position={[0.08, 0.222, 0]}>
            <boxGeometry args={[0.075, 0.014, 0.09]} />
            <meshStandardMaterial color="#faf3dc" />
          </mesh>
        </group>
      )}
    </group>
  )
}
