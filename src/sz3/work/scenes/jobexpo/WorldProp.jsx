// 3D 现场道具：在开工锚点旁摆出「1 号馆临时工作站」（签到台 + 易拉宝 + 展品纸箱）
// 1u = 5m，全部使用原生几何体，零外部资源依赖。

export function WorldProp({ scene }) {
  const anchor = scene?.anchor
  if (!anchor || anchor.length < 2) return null
  const [x, z] = anchor
  const yaw = typeof scene.yaw === 'number' ? scene.yaw : 0

  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* 摆在玩家前方的临时签到接待台 */}
      <group position={[0, 0, -0.46]}>
        {/* 桌体（深蓝会展桌布） */}
        <mesh position={[0, 0.085, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.17, 0.14]} />
          <meshStandardMaterial color="#1d4ed8" roughness={0.78} />
        </mesh>
        {/* 浅白桌面 */}
        <mesh position={[0, 0.176, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.36, 0.014, 0.16]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
        </mesh>
        {/* 桌前橙色会展横条 */}
        <mesh position={[0, 0.11, 0.072]}>
          <boxGeometry args={[0.28, 0.042, 0.006]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.5} />
        </mesh>
        {/* 桌上的三色手环盒 */}
        <mesh position={[-0.09, 0.195, 0]}>
          <boxGeometry args={[0.04, 0.022, 0.04]} />
          <meshStandardMaterial color="#3b9eff" roughness={0.4} />
        </mesh>
        <mesh position={[-0.04, 0.195, 0]}>
          <boxGeometry args={[0.04, 0.022, 0.04]} />
          <meshStandardMaterial color="#f58c38" roughness={0.4} />
        </mesh>
        <mesh position={[0.01, 0.195, 0]}>
          <boxGeometry args={[0.04, 0.022, 0.04]} />
          <meshStandardMaterial color="#f2c94c" roughness={0.35} />
        </mesh>
        {/* 桌右一摞展会资料袋 */}
        <mesh position={[0.1, 0.21, 0]}>
          <boxGeometry args={[0.06, 0.052, 0.05]} />
          <meshStandardMaterial color="#e87b35" roughness={0.65} />
        </mesh>

        {/* 左侧橙蓝易拉宝立牌 */}
        <group position={[-0.27, 0, 0.02]} rotation={[0, 0.25, 0]}>
          <mesh position={[0, 0.012, 0]}>
            <boxGeometry args={[0.18, 0.024, 0.045]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.35} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.21, 0]} castShadow>
            <boxGeometry args={[0.16, 0.37, 0.01]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.31, 0.007]}>
            <boxGeometry args={[0.14, 0.09, 0.004]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.45} />
          </mesh>
        </group>

        {/* 右侧两只待搬运的展品纸箱 */}
        <group position={[0.26, 0, 0.01]}>
          <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.11, 0.11, 0.11]} />
            <meshStandardMaterial color="#b4834c" roughness={0.85} />
          </mesh>
          <mesh position={[0.01, 0.15, -0.005]} rotation={[0, 0.18, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.09, 0.085, 0.09]} />
            <meshStandardMaterial color="#c6955a" roughness={0.85} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
