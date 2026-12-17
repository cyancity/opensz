import {useEffect,useRef} from 'react'
import {LOCS} from '../locations.js'
import {getState,sz,set} from '../store.js'
import {targetOf} from '../life/navigation.js'
import {blitBase,worldToScreen} from '../MapRender.js'
import {pilot} from '../autopilot/runtime.js'
import {pilotPath} from '../autopilot/mapLine.js'
import CityMap from '../CityMap.jsx'
import {drawCalledCar} from './markers.js'

const FONT = '"PingFang SC","Microsoft YaHei",sans-serif'
const TYPE_COLOR = { job: '#4f9dff', shop: '#52c67a', home: '#ffd23a' }

// ---- 玩法标记（大小地图共用）：LOCS 地点 / 外卖目标 / 玩家箭头 ----
function drawGameplay(ctx, view, delivery, big,labels,shopPins) {
  // 外卖目的地：闪烁标记
  if (delivery) {
    const [dx, dy] = worldToScreen(view, delivery.pos[0], delivery.pos[1])
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 160)
    ctx.save()
    ctx.globalAlpha = pulse
    ctx.strokeStyle = '#ff5a4e'
    ctx.lineWidth = big ? 3 : 2
    const r0 = big ? 13 : 7
    ctx.beginPath(); ctx.arc(dx, dy, r0, 0, Math.PI * 2); ctx.stroke()
    ctx.beginPath(); ctx.arc(dx, dy, r0 * 0.45, 0, Math.PI * 2); ctx.stroke()
    ctx.restore()
    ctx.fillStyle = '#ff5a4e'
    ctx.beginPath(); ctx.arc(dx, dy, big ? 4.5 : 2.5, 0, Math.PI * 2); ctx.fill()
    if (big) {
      ctx.font = `bold 12px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.strokeText('🛵 ' + delivery.name, dx, dy - 20)
      ctx.fillStyle = '#c0392b'
      ctx.fillText('🛵 ' + delivery.name, dx, dy - 20)
    }
  }
  // 地点标记：大地图 emoji 圆牌 + 名称，小地图彩色圆点
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const loc of LOCS) {
    const [x, y] = worldToScreen(view, loc.pos[0], loc.pos[1])
    const color = TYPE_COLOR[loc.type] || loc.color || '#fff'
    if (!big) {
      ctx.fillStyle = color
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      continue
    }
    if (shopPins && loc.front) {
      if(!shopPins.has(loc.id))continue
    } else if(labels&&!labels.place(x,y-9,Math.min(140,loc.name.split('·')[0].length*12+8),40))continue
    // 圆牌
    ctx.fillStyle = color
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    if (loc.icon) {
      ctx.font = `11px ${FONT}`
      ctx.fillStyle = '#fff'
      ctx.fillText(loc.icon, x, y + 0.5)
    }
    // 名称
    ctx.font = `11px ${FONT}`
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(255,255,255,0.88)'
    const label = loc.name.split('·')[0]
    ctx.strokeText(label, x, y - 19)
    ctx.fillStyle = '#2c2c28'
    ctx.fillText(label, x, y - 19)
  }
  const state=getState()
  const goal=targetOf(state)
  if(goal){
    const [tx,ty]=worldToScreen(view,...goal.pos)
    ctx.save()
    ctx.lineWidth=big?3:2;ctx.strokeStyle='#007c75'
    if(!pilotPath(pilot)){
      ctx.setLineDash([5,4])
      ctx.beginPath();ctx.moveTo(...worldToScreen(view,...sz.pos))
      if(state.route)for(const p of state.route.path.slice(state.route.index))ctx.lineTo(...worldToScreen(view,...p))
      ctx.lineTo(tx,ty);ctx.stroke()
    }
    ctx.setLineDash([]);ctx.fillStyle='#ffb648'
    ctx.beginPath();ctx.arc(tx,ty,big?8:5,0,Math.PI*2);ctx.fill();ctx.stroke()
    if(big){ctx.fillStyle='#03415b';ctx.font='bold 14px '+FONT;ctx.fillText(goal.name,tx,ty+19)}
    ctx.restore()
  }
  if(!big)drawCalledCar(ctx,view,sz.calledVehicle,worldToScreen)
  // 玩家：蓝色箭头，朝向 sz.yaw，前方 = (sin·yaw, cos·yaw)
  const [x, y] = worldToScreen(view, sz.pos[0], sz.pos[1])
  const a = Math.atan2(Math.cos(sz.yaw), Math.sin(sz.yaw)) // 箭头旋转角（相对 +x 轴）
  const r = big ? 11 : 11.5
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  ctx.fillStyle = '#2a7fff'
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(r, 0)
  ctx.lineTo(-r * 0.62, r * 0.62)
  ctx.lineTo(-r * 0.28, 0)
  ctx.lineTo(-r * 0.62, -r * 0.62)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// ---- 小地图：180 单位圆形画布，北向固定，跟随玩家，半径约 120u ----
const MINI_CSS = 180
const MINI_RADIUS_U = 120

function drawMini(canvas, delivery) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = canvas.width / MINI_CSS // 高清屏放大倍数
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, MINI_CSS, MINI_CSS)
  ctx.save()
  ctx.beginPath()
  ctx.arc(MINI_CSS / 2, MINI_CSS / 2, MINI_CSS / 2 - 1, 0, Math.PI * 2)
  ctx.clip()
  const view = {
    cx: sz.pos[0], cz: sz.pos[1],
    pxPerU: (MINI_CSS / 2) / MINI_RADIUS_U,
    w: MINI_CSS, h: MINI_CSS,
  }
  blitBase(ctx, view)
  drawGameplay(ctx, view, delivery, false)
  ctx.restore()
}

export default function HudMap({hidden,menu,delivery,mapOpen}){
  const showMini=!hidden&&!menu.quiet&&menu.drawer!=='menu'
  const setMapOpen=value=>set({panel:(typeof value==='function'?value(getState().panel==='map'):value)?'map':null})
  const miniRef = useRef(null)

  useEffect(()=>{
    if(!showMini)return
    const draw=()=>{if(!document.hidden)drawMini(miniRef.current,delivery)}
    draw()
    const t=setInterval(draw,200)
    return ()=>clearInterval(t)
  },[delivery,showMini])

  // 键盘：M 开/关大地图，Esc 关闭
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      if ((e.key === 'm' || e.key === 'M') && (!getState().panel || getState().panel==='map')) setMapOpen((v) => !v)
      else if (e.key === 'Escape' && getState().panel==='map') setMapOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <>
      <button type="button" className="szhud-minimap lens" hidden={!showMini}
        aria-label="打开大地图" title="城市地图 · M" onClick={()=>!getState().panel&&setMapOpen(true)}>
        <canvas ref={miniRef} width={360} height={360} aria-hidden="true"/>
        <span className="city-north" aria-hidden="true">N</span>
      </button>

      {/* 大地图：全屏遮罩 + 圆角矩形面板（缩放/平移） */}
      {mapOpen && (
        <div className="szhud-overlay" onClick={() => setMapOpen(false)}>
          <CityMap delivery={delivery} paint={drawGameplay}/>
        </div>
      )}
  </>
}
