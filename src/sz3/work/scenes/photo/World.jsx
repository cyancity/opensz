// 3D 现场道具：在玩家开工位置前方摆出摄影棚/结算桌道具（1u = 5m）
// 纯 Three.js 基础几何体，零外部纹理/模型加载。
export function World({ scene }) {
  const anchor = scene?.anchor
  if (!anchor) return null
  const [ax, az] = anchor
  const yaw = Number.isFinite(scene?.yaw) ? scene.yaw : 0
  const idx = scene?.index ?? 0
  // 摆在玩家面前约 1.8m（0.36u）处
  const px = ax + Math.sin(yaw) * 0.36
  const pz = az + Math.cos(yaw) * 0.36

  if (idx === 2) {
    // 环节 2（平安金融中心对接区）：选片桌 + 笔记本 + 成片文件夹
    return (
      <group position={[px, 0, pz]} rotation={[0, yaw + Math.PI, 0]}>
        {/* 桌面 */}
        <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.26, 0.014, 0.16]} />
          <meshStandardMaterial color="#3c4657" roughness={0.6} />
        </mesh>
        {/* 桌腿 */}
        {[[-0.11, -0.06], [0.11, -0.06], [-0.11, 0.06], [0.11, 0.06]].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.075, z]}>
            <cylinderGeometry args={[0.007, 0.007, 0.15, 6]} />
            <meshStandardMaterial color="#232a36" metalness={0.5} roughness={0.5} />
          </mesh>
        ))}
        {/* 笔记本机身 + 屏幕 */}
        <mesh position={[-0.03, 0.161, 0.01]}>
          <boxGeometry args={[0.085, 0.006, 0.06]} />
          <meshStandardMaterial color="#cfd7e3" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position={[-0.03, 0.188, -0.018]} rotation={[-0.22, 0, 0]}>
          <boxGeometry args={[0.085, 0.056, 0.005]} />
          <meshStandardMaterial color="#1f2c3f" emissive="#4fa8d8" emissiveIntensity={0.45} />
        </mesh>
        {/* 结算单与样片叠 */}
        <mesh position={[0.068, 0.16, 0.012]} rotation={[0, 0.18, 0]}>
          <boxGeometry args={[0.058, 0.008, 0.074]} />
          <meshStandardMaterial color="#f5efe3" roughness={0.85} />
        </mesh>
      </group>
    )
  }

  // 环节 0 / 1（购物公园品牌店）：小型静物拍摄台 + 织物样品 + 柔光灯箱 + 相机三脚架
  return (
    <group position={[px, 0, pz]} rotation={[0, yaw + Math.PI, 0]}>
      {/* 白色无影拍摄台 */}
      <mesh position={[0, 0.145, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.014, 0.17]} />
        <meshStandardMaterial color="#f1ede6" roughness={0.8} />
      </mesh>
      {/* 无影背板 */}
      <mesh position={[0, 0.24, -0.1]}>
        <boxGeometry args={[0.24, 0.19, 0.008]} />
        <meshStandardMaterial color="#ece8e0" roughness={0.9} />
      </mesh>
      {/* 台腿 */}
      {[[-0.1, -0.09], [0.1, -0.09], [-0.1, 0.05], [0.1, 0.05]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.072, z]}>
          <cylinderGeometry args={[0.006, 0.006, 0.145, 6]} />
          <meshStandardMaterial color="#2a2f3a" metalness={0.4} roughness={0.6} />
        </mesh>
      ))}
      {/* 织物展品 */}
      <mesh position={[0, 0.18, -0.02]} rotation={[0, 0.25, 0]}>
        <boxGeometry args={[0.085, 0.055, 0.06]} />
        <meshStandardMaterial color="#7a5e8c" roughness={0.9} />
      </mesh>
      {/* 左侧柔光灯架 + 柔光箱 */}
      <mesh position={[-0.18, 0.18, 0.03]}>
        <cylinderGeometry args={[0.006, 0.01, 0.36, 6]} />
        <meshStandardMaterial color="#1f232c" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[-0.17, 0.35, 0.03]} rotation={[0.28, 0.65, -0.22]}>
        <boxGeometry args={[0.095, 0.095, 0.04]} />
        <meshStandardMaterial color="#202530" roughness={0.6} />
      </mesh>
      <mesh position={[-0.155, 0.345, 0.038]} rotation={[0.28, 0.65, -0.22]}>
        <planeGeometry args={[0.082, 0.082]} />
        <meshStandardMaterial color="#fff8e3" emissive="#ffd990" emissiveIntensity={1.1} />
      </mesh>
      {/* 前方相机三脚架 */}
      <mesh position={[0.04, 0.13, 0.15]}>
        <cylinderGeometry args={[0.006, 0.009, 0.26, 6]} />
        <meshStandardMaterial color="#20242d" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0.04, 0.265, 0.15]}>
        <boxGeometry args={[0.044, 0.032, 0.03]} />
        <meshStandardMaterial color="#181c24" roughness={0.4} />
      </mesh>
      <mesh position={[0.04, 0.265, 0.13]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.022, 10]} />
        <meshStandardMaterial color="#11151d" metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  )
}
