// 交换游戏名片的过场时间线。纯数据，不碰 DOM、存储或通讯录。
// 扫码 → 盖章（只有本机确认保存成功才进入）→ 成为好友 → 回到卡片。
// 过场只负责表现：保存仍由卡片在按下「模拟扫码」的那一刻发起，且只发起一次。

export const timing=Object.freeze({
  full:Object.freeze({scan:1450,stamp:1150,friend:1900,wait:1600}),
  // 减少动态效果：不推镜头、不飞卡片，只做短暂淡入淡出。
  reduced:Object.freeze({scan:350,stamp:750,friend:1100,wait:1600}),
})
// 防止双击「模拟扫码」或按住 Enter 的第二下立刻把过场跳掉。
export const SKIP_GUARD=180

const frozen=scene=>Object.freeze(scene)
const times=scene=>timing[scene.reduced?'reduced':'full']

export function beginScene(now,reduced=false,card=null){
  return frozen({phase:'scan',start:now,since:now,reduced:!!reduced,outcome:'pending',skipped:false,card})
}

export const playing=scene=>!!scene&&scene.phase!=='done'

function finish(scene,now,skipped=false){
  return frozen({...scene,phase:'done',since:now,skipped})
}

// 卡片在保存期间显示 pending；成功后进入 saved；其余（编号被占、失败、
// 会话结束）都不该出现「已交换」的印章。
export function cardOutcome(card){
  if(!card)return 'failed'
  if(card.stage==='saved')return 'saved'
  return card.pending?'pending':'failed'
}

// 开场那一帧的卡片还没收到 pending，忽略它，只看之后的变化。
export function settleScene(scene,card,now){
  if(!playing(scene)||scene.outcome!=='pending'||card===scene.card)return scene
  const outcome=cardOutcome(card)
  if(outcome==='pending')return scene
  if(outcome==='failed')return finish(frozen({...scene,outcome}),now)
  return frozen({...scene,outcome})
}

export function stepScene(scene,now){
  if(!playing(scene))return scene
  const t=times(scene),elapsed=now-scene.since
  if(scene.outcome==='failed')return finish(scene,now)
  if(scene.phase==='scan'){
    if(elapsed<t.scan)return scene
    if(scene.outcome==='saved')return frozen({...scene,phase:'stamp',since:now})
    return elapsed>=t.scan+t.wait?finish(scene,now):scene
  }
  if(scene.phase==='stamp')return elapsed<t.stamp?scene:frozen({...scene,phase:'friend',since:now})
  return elapsed<t.friend?scene:finish(scene,now)
}

export function skipScene(scene,now){
  if(!playing(scene)||now-scene.start<SKIP_GUARD)return scene
  return finish(scene,now,true)
}

// 下一次需要重新计算的时间（毫秒）。结束后返回 null。
export function sceneWake(scene,now){
  if(!playing(scene))return null
  const t=times(scene),elapsed=now-scene.since
  if(scene.phase==='scan'){
    if(elapsed<t.scan)return t.scan-elapsed
    return scene.outcome==='saved'?0:Math.max(0,t.scan+t.wait-elapsed)
  }
  return Math.max(0,t[scene.phase]-elapsed)
}

// 手机和徽标放在街坊的另一侧，别挡住对方的脸。参数是街坊头部的 NDC 横坐标。
export function overlaySide(ndcX){
  return Number.isFinite(ndcX)&&ndcX<-.08?'right':'left'
}

// 镜头只在完整模式下推近。减少动态效果时镜头保持原样。
export const cameraPush=scene=>playing(scene)&&!scene.reduced

// 「模拟扫码」只在扫码页、且上一次核对已结束时开场。过场期间卡片上的
// 任何动作都不转交，避免重复保存或误开聊天。
export function sceneGate(scene,action,card,now,reduced){
  if(playing(scene))return {forward:false,scene}
  if(action==='scan'&&card?.stage==='scan'&&!card.pending)
    return {forward:true,scene:beginScene(now,reduced,card)}
  return {forward:true,scene}
}

export function prefersReducedMotion(win=globalThis.window){
  try{return !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
  catch{return false}
}

const skipKeys=new Set(['Escape','Enter','NumpadEnter','Space'])
export function sceneKey(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.keyCode===229)return null
  const code=e.code||(e.key===' '?'Space':e.key)
  if(skipKeys.has(code))return e.repeat?'hold':'skip'
  // 其余游戏按键在过场期间一律吞掉，玩家和街坊都站住。
  return 'hold'
}

// 过场占用键盘：先于步行与驾驶输入释放已按住的键，再拦下这次按键。
export function bindSceneKeys(win,skip,touch=()=>{}){
  function handler(e){
    const key=sceneKey(e)
    if(!key)return
    win.dispatchEvent(new Event('sz-controls-release'))
    e.preventDefault()
    e.stopImmediatePropagation()
    touch()
    if(key==='skip')skip()
  }
  const capture={capture:true}
  win.addEventListener('keydown',handler,capture)
  return ()=>win.removeEventListener('keydown',handler,capture)
}
