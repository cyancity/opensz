import { sweepAt } from './world.js'

// 约 1 mm 的分离距离，避免下一帧把与墙相切的起点判成已嵌入。单次移动不分配临时向量。
const SKIN = .0002
const contact = { shape:null, nx:0, nz:0 }

// 从真实接触点到最近边界点的方向。圆柱和凸角的法线随位置连续变化。
export function normalAt(s, x, z, out=contact) {
  let nx, nz
  if (s.r) {
    nx = x - s.x
    nz = z - s.z
  } else {
    let nearest = Infinity
    const p = s.p
    for (let i = 0, j = p.length-1; i < p.length; j = i++) {
      const ax = p[j][0], az = p[j][1], ex = p[i][0]-ax, ez = p[i][1]-az
      const u = x-ax, v = z-az, l2 = ex*ex + ez*ez
      const t = l2 ? Math.max(0, Math.min(1, (u*ex + v*ez)/l2)) : 0
      const dx = u - t*ex, dz = v - t*ez, d2 = dx*dx + dz*dz
      if (d2 < nearest) {
        nx = dx
        nz = dz
        nearest = d2
      }
    }
  }
  const len = Math.sqrt(nx*nx + nz*nz)
  if (!(len > 1e-9)) return false
  out.nx = nx/len
  out.nz = nz/len
  return true
}

// 旧地图格边和动态车身仍按实时占用检查，任何分量回退也不能绕开静态扫掠。
function fallback(out, x, z, dx, dz, r, foot, free) {
  out[0] = x
  out[1] = z
  if (dx && free(x+dx,z,foot) && sweepAt(x,z,x+dx,z,r,foot) === 1) out[0] += dx
  else if (dz && free(x,z+dz,foot) && sweepAt(x,z,x,z+dz,r,foot) === 1) out[1] += dz
}

// 向前到首个接触点，再把剩余位移投到切线。第二、三次扫掠处理凹角和相邻物体。
export function slideStep(out, x, z, dx, dz, r, foot, free, assist = true) {
  for (let pass = 0; pass < 3; pass++) {
    const t = sweepAt(x,z,x+dx,z+dz,r,foot,foot,contact)
    if (t === 1) {
      if (!free(x+dx,z+dz,foot)) return fallback(out,x,z,dx,dz,r,foot,free)
      x += dx
      z += dz
      break
    }
    const s = contact.shape
    const len = Math.sqrt(dx*dx + dz*dz)
    if (len < 1e-8 || !normalAt(s,x+t*dx,z+t*dz)) break
    const step = Math.max(0, t-SKIN/len)
    if (step && !free(x+step*dx,z+step*dz,foot)) return fallback(out,x,z,dx,dz,r,foot,free)
    x += dx*step
    z += dz*step
    const {nx,nz} = contact
    if (nx*dx + nz*dz >= 0) break
    let tangent = -nz*dx + nx*dz
    // 擦过窄柱时保留一定顺势位移。正面直撞不强制选边，受击时只使用物理投影。
    if (assist && (s.r <= .125 || Math.max(s.x1-s.x0,s.z1-s.z0) < .36)) {
      const fraction = Math.abs(tangent)/len
      if (fraction > .01 && fraction < .46) {
        tangent = Math.sign(tangent)*len*Math.min(.46, fraction*4)
      }
    }
    tangent *= 1-step
    if (Math.abs(tangent) < 1e-8) break
    dx = -nz*tangent
    dz = nx*tangent
  }
  out[0] = x
  out[1] = z
}
