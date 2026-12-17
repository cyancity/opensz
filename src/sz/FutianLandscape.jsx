import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import osm from './futian-osm.json'
import { streetGround, streetGroundMap } from '../sz3/geo/wongteeGround.js'
import { filterByView } from '../perf/streetVisibility.js'
import { U_PER_METER as S } from '../sz3/geo/scale.js'
import { CX0 as RCX, CZ0 as RCZ, HX as RX, HZ as RZ } from '../maps/streetGrid.js'
import { onAvenue } from '../sz3/avenue/axis.js'
import { inBounds, inPoly } from './futianGeometry.js'
import { Y, FLAT_MAT_OPTS, tilingTex } from './futianSurface.js'

// ---------- 地面 ----------
export function Ground() {
  const surface = useMemo(() => streetGround(RCX, RCZ, RX, RZ), [])
  const paving = useMemo(() => streetGroundMap(RX,RZ), [])
  useEffect(() => () => { surface.dispose(); paving.dispose() }, [surface,paving])
  return (
    <mesh rotation-x={-Math.PI / 2} position={[RCX, Y.ground, RCZ]} receiveShadow>
      <primitive object={surface} attach="geometry" />
      <meshStandardMaterial map={paving} color="#f6f5f4" roughness={0.93} />
    </mesh>
  )
}

// 将地表轮廓转到 Shape 坐标系，旋转到地面时保持 x、z 朝向。
function toShape(p) {
  const pts = p.map(([x, z]) => new THREE.Vector2(x * S, -z * S))
  if (pts.length > 2) {
    const a = pts[0], b = pts[pts.length - 1]
    if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) pts.pop()
  }
  if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse()
  return new THREE.Shape(pts)
}

// ---------- 公园绿地（草地贴图）+ 实例化树；水面金属感 ----------
function flatPoly(p, y) {
  const shape = toShape(p)
  const g = new THREE.ShapeGeometry(shape, 1)
  g.rotateX(-Math.PI / 2)
  g.translate(0, y, 0)
  return g
}

export function ParksAndWater() {
  const data = useMemo(() => {
    const parkGeos = []
    const waterGeos = []
    const treeSpots = []
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (const pk of osm.parks) {
      if (!inBounds(pk.p, 20)) continue
      try { parkGeos.push(flatPoly(pk.p, Y.park)) } catch { continue }
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9
      for (const [x, z] of pk.p) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x)
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
      }
      const area = (maxX - minX) * (maxZ - minZ)
      const tries = Math.min(90, Math.max(16, Math.floor(area / 2600)))
      let placed = 0
      for (let i = 0; i < tries && placed < 5 && treeSpots.length < 56; i++) {
        const x = minX + rnd() * (maxX - minX)
        const z = minZ + rnd() * (maxZ - minZ)
        if (Math.abs(x * S - RCX) > RX || Math.abs(z * S - RCZ) > RZ) continue
        if (onAvenue(x*S, z*S, .7) || !inPoly(pk.p, x, z)) continue
        treeSpots.push({ x: x * S, z: z * S, s: 0.75 + rnd() * 0.6 })
        placed++
      }
    }
    for (const w of osm.water) {
      if (!inBounds(w.p, 20)) continue
      try { waterGeos.push(flatPoly(w.p, Y.water)) } catch { continue }
    }
    const merge = (list) => {
      if (!list.length) return null
      const g = mergeGeometries(list)
      list.forEach((x) => x.dispose())
      return g
    }
    return { parks: merge(parkGeos), water: merge(waterGeos), treeSpots }
  }, [])

  const grass = useMemo(() => tilingTex('grassTexture'), [])
  const waterTex = useMemo(() => tilingTex('waterTexture'), [])

  return (
    <>
      {data.parks && (
        <mesh geometry={data.parks} receiveShadow matrixAutoUpdate={false} matrixWorldAutoUpdate={false}>
          <meshStandardMaterial
            color={grass ? '#9fb887' : '#2e4a2c'} roughness={0.95}
            map={grass || null} {...FLAT_MAT_OPTS}
          />
        </mesh>
      )}
      {data.water && (
        <mesh geometry={data.water} matrixAutoUpdate={false} matrixWorldAutoUpdate={false}>
          {/* 水波感：深蓝绿 + 高金属低粗糙 + 轻微透明；半透明色块禁 depthWrite */}
          <meshStandardMaterial
            color={waterTex ? '#9fc4d8' : '#16384a'}
            map={waterTex || null}
            metalness={0.85} roughness={0.18}
            transparent opacity={0.88} depthWrite={false}
            emissive="#0e2a3a" emissiveIntensity={0.35}
            polygonOffset polygonOffsetFactor={0} polygonOffsetUnits={-1}
          />
        </mesh>
      )}
      <Trees spots={data.treeSpots} />
    </>
  )
}

function Trees({ spots }) {
  const trunkRef = useRef()
  const leafRef = useRef()
  const trunkGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.14, 0.2, 1.4, 5)
    g.translate(0, 0.7, 0)
    return g
  }, [])
  const leafGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(1.1, 2.6, 6)
    g.translate(0, 2.6, 0)
    return g
  }, [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    spots.forEach((t, i) => {
      o.position.set(t.x, Y.park, t.z)
      o.scale.setScalar(t.s)
      o.rotation.set(0, t.x * 3.1, 0)
      o.updateMatrix()
      trunkRef.current.setMatrixAt(i, o.matrix)
      leafRef.current.setMatrixAt(i, o.matrix)
    })
    trunkRef.current.instanceMatrix.needsUpdate = true
    leafRef.current.instanceMatrix.needsUpdate = true
    filterByView(trunkRef.current);filterByView(leafRef.current)
  }, [spots])
  if (!spots.length) return null
  return (
    <>
      <instancedMesh ref={trunkRef} args={[trunkGeo, undefined, spots.length]} frustumCulled={false}>
        <meshStandardMaterial color="#4a3a28" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[leafGeo, undefined, spots.length]} frustumCulled={false}>
        <meshStandardMaterial color="#2f5d33" roughness={0.85} />
      </instancedMesh>
    </>
  )
}
