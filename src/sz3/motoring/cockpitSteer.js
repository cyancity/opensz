// 992.1 GT3 PDK，2021 年 2 月技术表第 2 页。原厂公布的是中位和外侧
// 转向比、360 mm 轮径。曲线形状、锁到锁圈数和其他车型均为游戏标定。
// https://newsroom.porsche.com/dam/jcr%3A15fa49de-7fc3-4770-a09d-1b8bf451ddbd/PAG-992-911GT3-PDK-EN.pdf#page=2
const ratios = {
  'gpt-992-gt3':       [14.2, 11.2],
  'gpt-964-rs':        [15.5, 13.0],
  'gpt-m4-f82':        [14.1, 11.8],
  'gpt-aventador-svj': [13.6, 10.9],
  'gpt-revuelto':      [13.4, 10.6],
  'gpt-emira':         [14.0, 11.6],
  'gpt-evija':         [13.3, 10.8],
  'city-hatch':        [15.0, 13.5],
  'city-crossover':    [14.9, 12.8],
}

// wheelAngle 是左右轮进行阿克曼差角分配前的实际前轴等效转角。
// 驾驶员眼中逆时针为正，与车辆左转同号。倒车时方向盘也不反转。
const centre = .12, lock = .60, span = lock - centre
export function cockpitAngle(id, wheelAngle) {
  if (!Number.isFinite(wheelAngle) || !wheelAngle) return 0
  const ratio = Object.hasOwn(ratios,id) ? ratios[id] : ratios['gpt-992-gt3']
  const x = Math.min(lock, Math.abs(wheelAngle))
  const u = Math.max(0, (x - centre) / span)
  // 从 .12 rad 开始平滑降低局部传动比，对 smoothstep 积分得到累积角。
  // GT3 普通满舵 .55 rad 约 1.15 圈，漂移 .60 rad 约 1.24 圈（单侧）。
  const arc = ratio[0] * x - (ratio[0] - ratio[1]) * span * u*u*u * (1 - .5*u)
  return wheelAngle < 0 ? -arc : arc
}

export function stepCockpitAngle(current, target, dt) {
  if (!Number.isFinite(current)) return target
  if (!(dt>0) || !Number.isFinite(dt)) return current
  // 普通转向已有物理阻尼，直连前轴。急反打才限速，长帧下也不跨过半圈，
  // 始终沿有符号的完整行程回盘，不能按四元数最短路径或对 2π 取模。
  // 游戏漂移可在一帧内将前轴反向。60 Hz 下从满舵到过中最多 4 帧，
  // 低帧率单次至多 150°，保留 30° 的辨向余量。
  const travel = Math.min(Math.PI * 5/6, 120 * dt)
  const delta = target - current
  return Math.abs(delta) <= travel ? target : current + Math.sign(delta) * travel
}
