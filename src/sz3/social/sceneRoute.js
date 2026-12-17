// Only live meetups cross scenes in the same page. An invite, a code or a
// resume ticket is never appended to a new scene URL.
let intercept=null
export function holdRoute(fn){
  intercept=fn
  return ()=>{if(intercept===fn)intercept=null}
}
export function changeScene(href){
  if(intercept?.(href))return true
  location.assign(href)
  return false
}
export function onSceneLink(event){
  if(!intercept||event.button||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return
  if(intercept(event.currentTarget.href))event.preventDefault()
}
