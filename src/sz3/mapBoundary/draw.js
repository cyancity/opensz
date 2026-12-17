// 全部使用视野的 CSS 像素。保留调用方的 DPR 变换和小地图圆形裁剪。
import {p0Sample} from '../qualityProbe/samples.js'
export function drawBoundary(ctx, view, area, labels) {
  const { cx, cz, pxPerU: scale, w, h } = view
  const x = u => (u-cx)*scale + w/2
  const y = v => (v-cz)*scale + h/2
  const visible = ([l,t,r,b]) => x(l) <= w+5 && x(r) >= -5 && y(t) <= h+5 && y(b) >= -5
  const edges = area.edges.filter(visible)
  if (!edges.length && area.contains(cx,cz)) return

  ctx.save()
  ctx.beginPath()
  ctx.rect(0,0,w,h)
  for (const [l,t,r,b] of area.rows.filter(visible)) {
    ctx.rect(x(l), y(t), x(r)-x(l), y(b)-y(t))
  }
  ctx.clip('evenodd')
  ctx.globalCompositeOperation = 'saturation'
  ctx.fillStyle = '#808080'
  ctx.fillRect(0,0,w,h)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(30,34,44,.23)'
  ctx.fillRect(0,0,w,h)
  ctx.beginPath()
  const gap = labels ? 12 : 9
  const offset = (x(0)+y(0)) % gap
  for (let i = offset-gap; i < w+h; i += gap) {
    ctx.moveTo(i,0)
    ctx.lineTo(i-h,h)
  }
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(54,65,78,.18)'
  ctx.stroke()
  ctx.restore()

  ctx.save()
  if (edges.length) {
    ctx.beginPath()
    for (const [l,t,r,b] of edges) {
      ctx.moveTo(x(l),y(t))
      ctx.lineTo(x(r),y(b))
    }
    ctx.setLineDash(labels ? [7,5] : [5,4])
    ctx.lineWidth = labels ? 2 : 2.5
    ctx.strokeStyle = '#117b91'
    ctx.shadowColor = '#64faff'
    ctx.shadowBlur = 5
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.setLineDash([])
  }
  if (labels) {
    const count=drawDistricts(ctx,view,area,labels)
    if(import.meta.env?.DEV)p0Sample?.map({chunks:area.rows.length,segments:edges.length,labels:count,hatched:true})
  }
  ctx.restore()
}

// 从可见的空白区域寻找能完整放下文字的位置。仅标方向，不把分片当成行政区界。
function drawDistricts(ctx, {cx,cz,pxPerU,w,h}, area, labels) {
  const width = 100, height = 36
  const dx = width/2/pxPerU, dz = height/2/pxPerU
  const west = Math.min(...area.rows.map(row => row[0]))
  const east = Math.max(...area.rows.map(row => row[2]))
  const placed = new Set()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#f3f5f6db'
  ctx.fillStyle = '#465461'
  const line = (text,x,y) => {
    ctx.strokeText(text,x,y)
    ctx.fillText(text,x,y)
  }
  // 矮横屏在署名和任务栏上方也各尝试一次。
  const columns = [w*.16,w*.84,w*.26,w*.74,w*.5,width/2+6,w-width/2-6]
  const bottom = h-30-height/2-3
  for (const y of [h*.68,h*.5,h*.8,bottom,bottom-46,h*.32,h*.2,h*.9,h*.1]) {
    const v = cz+(y-h/2)/pxPerU
    for (const x of columns) {
      const u = cx+(x-w/2)/pxPerU
      const name = u < west+(east-west)*.3 ? '南山方向' : u > east-(east-west)*.3 ? '罗湖方向' : ''
      if (placed.has(name) || (!name && placed.size)) continue
      if (area.rows.some(([l,t,r,b]) => u+dx >= l && u-dx <= r && v+dz >= t && v-dz <= b)) continue
      if (!labels.place(x,y,width,height)) continue
      placed.add(name)
      ctx.font = 'bold 13px system-ui,sans-serif'
      if (name) line(name,x,y-8)
      ctx.font = '11px system-ui,sans-serif'
      line('待开发 · 即将开放',x,y+(name ? 9 : 0))
    }
  }
  return placed.size
}
