const directions=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
export const actions=[['hello','打招呼'],['route','问路'],['chat','聊天'],['friend','交朋友']]

export function modified(e) {
  return e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.nativeEvent?.isComposing||
    e.keyCode===229||e.nativeEvent?.keyCode===229
}

export function messageKey(e,send) {
  if(e.key!=='Enter'||e.shiftKey||modified(e)||e.defaultPrevented)return
  e.preventDefault()
  if(!e.repeat)send()
}

export function streetKey(e) {
  if(modified(e))return null
  const code=e.code||e.key
  if(directions.includes(code)||code==='Tab')return code
  if(e.repeat)return 'hold'
  if(/^Key[WASD]$/.test(code))return 'walk'
  if(code==='Escape')return 'back'
  if(code==='KeyL'||code==='KeyE')return 'close'
  if(code==='KeyK')return 'contacts'
  if(['Enter','NumpadEnter','Space',' '].includes(code))return 'press'
  const shortcut=/^(?:Digit|Numpad)?([1-4])$/.exec(code)
  if(shortcut&&!e.shiftKey)return actions[Number(shortcut[1])-1][0]
  // Suppress gameplay keys while the bubble owns focus. Keep OS and browser shortcuts.
  return /^(?:Key[A-Z]|Digit\d|Numpad\d|ShiftLeft|ShiftRight)$/.test(code)?'hold':null
}

export function nextChoice(index,key,count,grid=false,shift=false) {
  if(count<1)return -1
  if(index<0)return key==='ArrowUp'||key==='ArrowLeft'||shift?count-1:0
  if(grid&&count>=4&&(key==='ArrowUp'||key==='ArrowDown')){
    if(index===4)return key==='ArrowUp'?2:0
    if(count===5&&((index>=2&&key==='ArrowDown')||(index<2&&key==='ArrowUp')))return 4
    return (index+2)%4
  }
  const delta=key==='ArrowLeft'||key==='ArrowUp'||key==='Tab'&&shift?-1:1
  return (index+delta+count)%count
}

export function bindStreetKeys(win,root,stage,onAction,touchSession){
  function handler(e){
    const key=streetKey(e)
    if(!key)return
    // Drive input uses an earlier capture handler for arrows / Space.
    win.dispatchEvent(new Event('sz-controls-release'))
    // Let the original *new* press reach the walking controller. A held
    // key from before the card opened must never cancel a scan.
    if(key==='walk'){onAction('close');return}
    e.preventDefault()
    e.stopImmediatePropagation()
    if(key==='hold'||!root)return
    touchSession()
    const buttons=[...root.querySelectorAll('[data-nearby]')]
    const active=win.document.activeElement
    if(key==='Tab')buttons.push(root.querySelector('.nearby-close'))
    if(key==='Tab'||key.startsWith('Arrow')){
      const index=nextChoice(buttons.indexOf(active),key,buttons.length,stage==='talk',e.shiftKey)
      buttons[index]?.focus()
    }else if(key==='press'){
      const button=root.contains(active)&&active.tagName==='BUTTON'?active:buttons[0]
      button?.click()
    }else if(['back','close','contacts'].includes(key)||stage==='talk')onAction(key)
  }
  const capture={capture:true}
  win.addEventListener('keydown',handler,capture)
  return ()=>win.removeEventListener('keydown',handler,capture)
}

// Leave scrolling to the focused log. Its buttons still participate in navigation.
export function dialogKey(e) {
  if(modified(e)||!directions.includes(e.key))return false
  const target=e.target
  if(target.matches('textarea,[contenteditable=true],select,[role="log"]'))return false
  const isInput=target.matches('input')
  if(isInput&&e.key!=='ArrowDown'&&e.key!=='ArrowUp')return false
  const isContact=target.closest('.szd-contacts')
  const vertical=e.key==='ArrowDown'||e.key==='ArrowUp'
  const pane=isContact?'.szd-contacts':'.szd-chat'
  const query=isContact&&vertical?'.szd-results button:enabled':pane+' button:enabled'
  const options=[...e.currentTarget.querySelectorAll(query)].filter(el=>el.getClientRects().length>0)
  if(!options.length)return false
  const option=options[nextChoice(options.indexOf(target),e.key,options.length)]
  e.preventDefault()
  option.focus()
  return true
}
