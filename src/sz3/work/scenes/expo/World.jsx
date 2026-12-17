// 展会签到与引导 · 现场 3D 道具（放在玩家开工处 anchor=[x,z] 前方，1u = 5m）
import { resolveStep } from './logic.js'

export default function World({ scene }) {
  const anchor = scene?.anchor
  if (!Array.isArray(anchor) || anchor.length < 2) return null
  const [x, z] = anchor
  const yaw = Number.isFinite(scene?.yaw) ? scene.yaw : 0
  const { index } = resolveStep(scene)

  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* 便携签到台 / 服务台：前方约 2m (0.42u) */}
      <group position={[0, 0, 0.44]}>
        {/* 桌体 */}
        <mesh position={[0, 0.095, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.19, 0.14]} />
          <meshStandardMaterial color="#183454" roughness={0.6} />
        </mesh>
        {/* 白色台面 */}
        <mesh position={[0, 0.195, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.36, 0.018, 0.16]} />
          <meshStandardMaterial color="#e6effa" roughness={0.35} />
        </mesh>
        {/* 会展蓝桌裙饰带 */}
        <mesh position={[0, 0.11, -0.072]}>
          <boxGeometry args={[0.32, 0.045, 0.008]} />
          <meshStandardMaterial color="#27c5dc" emissive="#156c80" emissiveIntensity={0.45} />
        </mesh>
        {/* 桌面倾斜的签到平板 */}
        <mesh position={[-0.04, 0.222, 0.01]} rotation={[-0.42, 0, 0]}>
          <boxGeometry args={[0.07, 0.05, 0.008]} />
          <meshStandardMaterial color="#102036" emissive="#2fd3e8" emissiveIntensity={0.55} />
        </mesh>
        {/* 桌面台卡 */}
        <mesh position={[0.08, 0.225, -0.01]} rotation={[0.18, -0.25, 0]}>
          <boxGeometry args={[0.06, 0.045, 0.006]} />
          <meshStandardMaterial color={index === 2 ? '#f5b041' : '#36d4e6'} />
        </mesh>
      </group>

      {/* 右侧易拉宝展架 */}
      <group position={[0.32, 0, 0.46]} rotation={[0, -0.28, 0]}>
        <mesh position={[0, 0.015, 0]}>
          <boxGeometry args={[0.17, 0.03, 0.06]} />
          <meshStandardMaterial color="#b4c4d8" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[0.16, 0.38, 0.012]} />
          <meshStandardMaterial color="#132c4a" emissive="#1c5c7c" emissiveIntensity={0.28} />
        </mesh>
        <mesh position={[0, 0.34, -0.008]}>
          <boxGeometry args={[0.13, 0.06, 0.006]} />
          <meshStandardMaterial color={index === 1 ? '#f5b041' : '#34d2e6'} />
        </mesh>
      </group>

      {/* 环节 1 与 2 摆出两侧伸缩隔离带柱 */}
      {index >= 1 && (
        <group position={[-0.32, 0, 0.36]}>
          {[0, 0.28].map(dz => (
            <group key={dz} position={[0, 0, dz]}>
              <mesh position={[0, 0.008, 0]}>
                <cylinderGeometry args={[0.042, 0.048, 0.016, 12]} />
                <meshStandardMaterial color="#8fa5bf" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.1, 0]}>
                <cylinderGeometry args={[0.011, 0.011, 0.18, 10]} />
                <meshStandardMaterial color="#cbd8e8" metalness={0.65} roughness={0.3} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.165, 0.14]}>
            <boxGeometry args={[0.008, 0.018, 0.28]} />
            <meshStandardMaterial color="#27c5dc" />
          </mesh>
        </group>
      )}
    </group>
  )
}
