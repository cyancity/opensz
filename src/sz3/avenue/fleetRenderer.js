import * as T from 'three'
import { roadView } from './trafficView.js'
import { quality } from '../../perf/settings.js'
import { ROAD_Y, START } from './axis.js'
import { TYPES, trafficPose } from './trafficFlow.js'
import { makeAtlas } from './fleetAtlas.js'
import { fleetShape, PART } from './fleetShapes.js'

// Render budgets only. All eight physical queues remain in place when a
// player changes presets, including traffic immediately behind the camera.
const DETAIL = [5.5, 10, 21, 36], FAR = [27, 39, 58, 80]
const DISTANCE = [32, 46, 65, 80], CONTACT = [7, 13, 24, 36], BEAMS = [0, 9, 19, 36]

// One material covers paint, glazing, tyres and self-lit trim. Each instance
// supplies its livery and four numbers: brakes, plate, destination + doors, roll.
function coachwork(atlas, night) {
  const mat = new T.MeshStandardMaterial({
    map: atlas, vertexColors: true, metalness: 0.15, roughness: 0.41,
  })
  mat.onBeforeCompile = shader => {
    shader.uniforms.uRoadNight = night
    shader.vertexShader = `
      attribute float finish;
      attribute vec3 iPaint;
      attribute vec4 iMotion;
      varying vec2 vFinish;
      uniform float uRoadNight;
    ` + shader.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      vFinish = vec2(0.0);
      if (finish == ${PART.paint}.0) {
        vColor.rgb *= iPaint;
        vFinish.x = 0.27;
      } else if (finish == ${PART.glass}.0) {
        vFinish.x = 1.0;
        vFinish.y = 0.27 * uRoadNight;
      } else if (finish == ${PART.head}.0) {
        vFinish.y = 0.54 + 3.0 * uRoadNight;
      } else if (finish == ${PART.tail}.0) {
        vFinish.y = 0.25 + 0.45 * uRoadNight + 1.9 * iMotion.x;
      } else if (finish == ${PART.led}.0) {
        vFinish.y = 0.65 + 0.45 * uRoadNight;
      } else if (finish == ${PART.plate}.0) {
        vMapUv.y -= iMotion.y * (64.0 / 1024.0);
        vFinish.y = 0.22 * uRoadNight;
      } else if (finish == ${PART.route}.0) {
        vMapUv.y -= floor(iMotion.z) * (96.0 / 1024.0);
        vFinish.y = 0.95 + 0.45 * uRoadNight;
      } else if (finish >= ${PART.wheel}.0 && finish < ${PART.leftDoor}.0) {
        float wheel = finish - ${PART.wheel}.0;
        vec2 pivot = vec2(wheel < 2.0 ? 0.375 : 0.625, 0.4375);
        float roll = iMotion.w * (1.0 - 2.0 * mod(wheel, 2.0));
        float s = sin(roll), c = cos(roll);
        vMapUv = pivot + mat2(c, s, -s, c) * (vMapUv - pivot);
      }
      // Warm pools under the avenue's luminaires, spaced 9.6 units apart.
      float px = dot(vec3(instanceMatrix[0].x,instanceMatrix[1].x,instanceMatrix[2].x),position)
        + instanceMatrix[3].x - (${START.toFixed(1)});
      float underLamp = max(0.0, -cos(px * 0.65449847));
      vFinish.y += uRoadNight * (0.047 + 0.15 * underLamp * underLamp);
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float slide = 1.16 * fract(iMotion.z);
      if (finish == ${PART.leftDoor}.0) transformed.z -= slide * (uv.x * 1024.0 - 771.0) / 122.0;
      if (finish == ${PART.rightDoor}.0) transformed.z += slide * (1021.0 - uv.x * 1024.0) / 122.0;
    `)
    shader.fragmentShader = `
      varying vec2 vFinish;
      uniform float uRoadNight;
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vFinish.y;
      if (vFinish.x > 0.0) {
        vec3 eye = normalize(vViewPosition);
        vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye, normal), viewMatrix);
        float grazing = 1.0 - abs(dot(eye, normal));
        float sky = smoothstep(-0.08, 0.32, ray.y);
        vec3 sheen = mix(vec3(0.017,0.032,0.044), vec3(0.29,0.47,0.66), sky);
        sheen *= (0.11 + 0.61 * grazing * grazing) * (1.0 - 0.82 * uRoadNight);
        totalEmissiveRadiance += vFinish.x * sheen;
      }`)
  }
  return mat
}

// Soft projections under the entire fleet cost two draws at night, one by day.
// A tapered pair of beams replaces hundreds of dynamic spotlights.
function projection(beam) {
  const w = 64, h = 96
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = Math.abs(2 * x / (w - 1) - 1), v = 1 - y / (h - 1)
    const p = (y * w + x) * 4
    if (beam) {
      const d = (u - 0.235) / (0.191 + v * 0.53)
      data[p] = 219; data[p + 1] = 234; data[p + 2] = 255
      data[p + 3] = 255 * Math.exp(-d * d) * (1 - v) ** 1.9 * (1 - Math.exp(-18 * v))
    } else {
      const r = u ** 4 + (2 * v - 1) ** 4
      data[p + 3] = 222 * Math.max(0, 1 - r) ** 2
    }
  }
  const map = new T.DataTexture(data, w, h)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false, map,
    blending: beam ? T.AdditiveBlending : T.NormalBlending,
  })
}

function batch(geometry, material, count) {
  const mesh = new T.InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = mesh.matrixAutoUpdate = false
  mesh.count = 0
  return mesh
}

function matrix(m, sn, cs, x, y, z, width, height, length) {
  return m.set(
    cs * width, 0, sn * length, x,
    0, height, 0, y,
    -sn * width, 0, cs * length, z,
    0, 0, 0, 1,
  )
}

export function createFleetRenderer(flow, night) {
  const group = new T.Group()
  group.name = '深南大道 · 通勤车流'
  const atlas = makeAtlas(), surface = coachwork(atlas, night)
  const counts = {}, near = {}, far = {}
  let total = 0
  for (const row of flow.lanes) for (const car of row.cars) {
    counts[car.kind] = (counts[car.kind] || 0) + 1
    car.color = new T.Color(car.tint)
    total++
  }
  for (const kind in counts) {
    const count = counts[kind]
    for (const lod of [near, far]) {
      const g = fleetShape(kind, lod === near)
      g.setAttribute('iPaint', new T.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage))
      g.setAttribute('iMotion', new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage))
      const mesh = batch(g, surface, count)
      mesh.receiveShadow = lod === near
      mesh.name = kind + (lod === near ? ' · near' : ' · far')
      group.add(mesh)
      lod[kind] = mesh
    }
  }
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const shadows = batch(plane, projection(false), total), beams = batch(plane, projection(true), total)
  shadows.renderOrder = 2
  beams.renderOrder = 3
  group.add(shadows, beams)
  const all = group.children
  const m = new T.Matrix4(), frustum = new T.Frustum()
  const pitch = new T.Matrix4()
  const sphere = new T.Sphere()
  const point = {}
  function draw(camera) {
    const { x: cx, y: cy, z: cz } = camera.position
    const dusk = night.value
    const projected=roadView.current
    const range = Math.min(FAR[quality.traffic], DISTANCE[quality.distance])
    const detail2 = DETAIL[quality.traffic] ** 2
    const contact2 = CONTACT[quality.effects] ** 2
    const beam2 = dusk > 0.04 ? BEAMS[quality.effects] ** 2 : 0
    beams.material.opacity = dusk * 0.39
    for (let i = 0; i < all.length; i++) all[i].count = 0
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (let j = 0; j < flow.lanes.length; j++) {
      const { dir, lane, cars } = flow.lanes[j]
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i]
        const passenger=projected?.positions.get(car)
        if (Math.abs(cx - (passenger?.x??car.x)) > range) continue
        const groundY = car.road?.groundY ?? ROAD_Y
        const { x, z, yaw } = passenger??trafficPose(car, dir, lane, point)
        if(projected&&!passenger){
          const distance=(x-projected.x)**2+(z-projected.z)**2
          if(distance<projected.range2 ||
             (distance<=projected.edge2 && projected.occupied(car,x,z,yaw)))continue
        }
        const d2 = (x - cx) ** 2 + (z - cz) ** 2 + cy ** 2
        if (d2 > range * range) continue
        sphere.center.set(x, groundY + 0.25, z)
        sphere.radius = car.half + (d2 < beam2 ? 2.6 : 0.45)
        if (!frustum.intersectsSphere(sphere)) continue
        const spec = TYPES[car.kind]
        const mesh = (d2 <= detail2 ? near : far)[car.kind]
        const { iPaint, iMotion } = mesh.geometry.attributes
        const t = mesh.count++, tint = car.color
        const sn = Math.sin(yaw), cs = Math.cos(yaw), scale = 0.2 * car.scale
        matrix(m, sn, cs, x, groundY, z, scale, scale, scale)
        if (!passenger && car.shock > 0) m.multiply(pitch.makeRotationX(0.023 * car.shock * Math.sin(car.shock * 8) / car.half))
        mesh.setMatrixAt(t, m)
        iPaint.setXYZ(t, tint.r, tint.g, tint.b)
        const plate = car.kind === 'taxi' || car.kind === 'bus' ? car.plate % 12 : car.plate
        const motion=passenger??car
        iMotion.setXYZW(t, motion.brake, plate, (dir > 0 ? 0 : 1) + 0.5 * motion.door, motion.spin)
        if (d2 > contact2) continue
        shadows.setMatrixAt(shadows.count++, matrix(m, sn, cs, x, groundY + 0.005, z,
          (spec.width + 1.44) * scale, 1, (spec.length + 1.94) * scale))
        if (d2 < beam2) {
          const forward = car.half + 1.12
          beams.setMatrixAt(beams.count++, matrix(m, sn, cs, x + sn * forward, groundY + 0.006,
            z + cs * forward, car.kind === 'bus' ? 1.4 : 1.08, 1, 2.48))
        }
      }
    }
    for (let i = 0; i < all.length; i++) {
      const mesh = all[i]
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      const { iPaint, iMotion } = mesh.geometry.attributes
      if (iPaint) iPaint.needsUpdate = iMotion.needsUpdate = true
    }
  }
  function dispose() {
    for (const mesh of all) {
      mesh.dispose()
      if (mesh.geometry !== plane) mesh.geometry.dispose()
    }
    plane.dispose()
    for (const mat of [surface, shadows.material, beams.material]) {
      mat.map.dispose()
      mat.dispose()
    }
  }
  return { group, draw, dispose }
}
