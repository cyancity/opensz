import {siteRequest} from './services.js'

const maxBytes = 512 * 1024
const imagePrefix = 'data:image/jpeg;base64,'
// Only the server's five published categories can leave the local draft.
export const reportTopics=Object.freeze(['行车碰撞','地图场景','操作界面','加载性能','其他'])

export function diagnostics(input) {
  const output = {}
  for (const key of ['x','z','yaw','speed','fps']) {
    const n = input?.[key]
    if (Number.isFinite(n) && Math.abs(n) <= 1e6) output[key] = Math.round(n * 100) / 100
  }
  if (typeof input?.driving === 'boolean') output.driving = input.driving
  return output
}

export function report({text,screenshot,diagnostics:stats}) {
  if (typeof text !== 'string' || text.length > 1500) throw new Error('请将说明缩短到 1500 字内。')
  text = text.trim().replace(/[\x00-\x08\x0b-\x1f]/g,'')
  if (screenshot != null && (typeof screenshot !== 'string' ||
      screenshot.length > imagePrefix.length + Math.ceil(maxBytes / 3) * 4 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(screenshot))) {
    throw new Error('截图格式无效，请重新截取。')
  }
  if (!text && !screenshot) throw new Error('请填写说明或附上截图。')
  return {text,screenshot:screenshot ?? null,diagnostics:stats ? diagnostics(stats) : null}
}

export async function publicIntakeAvailable(signal) {
  const response = await siteRequest('/feedback/options',{signal})
  return response.ok && !response.redirected && (await response.json())?.publicIntake === true
}

export async function sendReport(data,consent,signal) {
  if (consent !== true) throw new Error('请先确认要发送的内容。')
  const topic=data?.topic
  if(topic!=null&&topic!==''&&!reportTopics.includes(topic))throw new Error('请选择有效的公开工单分类。')
  const body = JSON.stringify({consent:true,...report(data),...(topic?{topic}:{})})
  const response = await siteRequest('/feedback',{method:'POST',signal,
    headers:{'Content-Type':'application/json'},body})
  if (!response.ok || response.redirected) throw new Error()
  const {id,issue} = await response.json()
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new Error()
  if(topic){
    const number=Number.isSafeInteger(issue)?String(issue):issue
    return id+(typeof number==='string'&&/^[0-9A-Z]{1,32}$/.test(number)?'，Gitee 工单 '+number:'，未确认公开工单，维护者已收到反馈')
  }
  return id
}

export async function readNews(signal) {
  const response = await siteRequest('/community-announcements',{signal})
  if (!response.ok || response.redirected) throw new Error()
  const {items} = await response.json()
  if (!Array.isArray(items)) throw new Error()
  return items.slice(0,6).filter(item => ['id','title','body','date'].every(k => typeof item?.[k] === 'string'))
    .map(({id,title,body,date}) => ({id:id.slice(0,48),title:title.slice(0,50),body:body.slice(0,400),date:date.slice(0,10)}))
}

export function helpShortcut(e, panel) {
  return e.key === 'Tab' && !panel && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
    !e.defaultPrevented && !e.repeat && !e.isComposing && !e.target?.isContentEditable &&
    !/^(INPUT|BUTTON|TEXTAREA|SELECT|SUMMARY|A)$/.test(e.target?.tagName)
}

// Only the game's WebGL canvas enters the image. Hide the multiplayer
// nameplates and chat sprites for the render, restoring each original flag.
export function hideLabels(scene,report=false) {
  const visible = []
  scene.traverse(node => {
    if (node.visible && (node.isSprite || node.isTroikaText || report && node.userData?.companionLayer)) {
      visible.push(node)
      node.visible = false
    }
  })
  return () => {for (const node of visible) node.visible = true}
}

// The copy must happen before the WebGL drawing buffer can be discarded.
// Encoding is asynchronous. No permanent framebuffer or second scene render.
export async function canvasJpeg(canvas,format) {
  const {width}=canvas
  const height=format==='square'?Math.min(width,canvas.height):canvas.height
  if (!width || !height) throw new Error('没有画面。')
  const ratio = Math.min(1,1280 / Math.max(width,height))
  const copy = document.createElement('canvas')
  copy.width = Math.max(1,Math.round(width * ratio))
  copy.height = Math.max(1,Math.round(height * ratio))
  try {
    const context=copy.getContext('2d',{alpha:false})
    if(height===canvas.height)context.drawImage(canvas,0,0,copy.width,copy.height)
    else context.drawImage(canvas,0,(canvas.height-height)/2,width,height,0,0,copy.width,copy.height)
    for (const quality of [.84,.67,.48]) {
      const blob = await new Promise(resolve => copy.toBlob(resolve,'image/jpeg',quality))
      if (!blob || blob.type !== 'image/jpeg' || blob.size > maxBytes) continue
      return await new Promise((resolve,reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
    }
    throw new Error('截图过大。')
  } finally { copy.width = copy.height = 0 }
}
