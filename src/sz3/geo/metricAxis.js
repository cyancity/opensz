// Local +X follows the measured line. Local +Z is its right-hand normal in plan.
export function plazaAxis(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const u = (b[0] - a[0]) / length, v = (b[1] - a[1]) / length
  // +X follows a -> b, +Z points out of a facade. X cross Y = Z.
  return {
    length, yaw: -Math.atan2(v, u), a, b, u, v,
    at(x, y, z) { return [a[0] + x*u - z*v, y, a[1] + x*v + z*u] },
  }
}

export function perimeter(row) {
  const p = row.p
  let sum = 0
  for (let i=1;i<p.length;i++) sum += p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1]
  return (i,j=i+1) => sum < 0 ? plazaAxis(p[i],p[j]) : plazaAxis(p[j],p[i])
}
