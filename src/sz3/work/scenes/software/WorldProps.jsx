// 3D 现场道具（1u = 5m）：在玩家开工脚前摆出一张便携验收小桌，含笔记本、测试机底座和二维码立牌。
export function WorldProps({ scene }) {
  const anchor = scene?.anchor
  if (!Array.isArray(anchor) || anchor.length < 2) return null
  const yaw = Number.isFinite(scene?.yaw) ? scene.yaw : 0
  const dist = 0.24
  const x = anchor[0] + Math.sin(yaw) * dist
  const z = anchor[1] + Math.cos(yaw) * dist
  const isTower = scene?.index === 2
  const screenColor = isTower ? '#f87171' : '#34d399'

  return (
    <group position={[x, 0, z]} rotation={[0, yaw + Math.PI, 0]}>
      {/* 便携折叠测试桌（宽 1.1m / 高 0.75m / 深 0.55m） */}
      <mesh position={[0, 0.145, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.22, 0.012, 0.11]} />
        <meshStandardMaterial color={isTower ? '#26344a' : '#8b684c'} roughness={0.65} />
      </mesh>
      {[
        [-0.095, 0.07, -0.042],
        [0.095, 0.07, -0.042],
        [-0.095, 0.07, 0.042],
        [0.095, 0.07, 0.042],
      ].map(([lx, ly, lz], i) => (
        <mesh key={i} position={[lx, ly, lz]}>
          <boxGeometry args={[0.012, 0.14, 0.012]} />
          <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.4} />
        </mesh>
      ))}

      {/* 左侧笔记本电脑（带微亮屏幕） */}
      <group position={[-0.045, 0.154, 0]}>
        <mesh>
          <boxGeometry args={[0.075, 0.006, 0.052]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.025, -0.025]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.075, 0.048, 0.004]} />
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.025, -0.022]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.068, 0.041, 0.001]} />
          <meshStandardMaterial color={screenColor} emissive={screenColor} emissiveIntensity={0.65} />
        </mesh>
      </group>

      {/* 右侧手机测试架 */}
      <group position={[0.032, 0.165, 0.008]} rotation={[-0.35, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.022, 0.038, 0.004]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.0025]}>
          <boxGeometry args={[0.018, 0.032, 0.001]} />
          <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={0.45} />
        </mesh>
      </group>

      {/* 右角商户小程序立牌 */}
      <group position={[0.08, 0.175, -0.015]} rotation={[0, -0.25, 0]}>
        <mesh>
          <boxGeometry args={[0.032, 0.046, 0.006]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.012, 0.0035]}>
          <boxGeometry args={[0.026, 0.012, 0.001]} />
          <meshStandardMaterial color="#07c160" emissive="#07c160" emissiveIntensity={0.35} />
        </mesh>
      </group>
    </group>
  )
}
