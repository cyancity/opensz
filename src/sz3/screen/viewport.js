// Full visual viewport dimensions in CSS pixels, not 1% units.
export function watchViewport(win, onPortrait) {
  const { documentElement: root } = win.document
  const view = win.visualViewport
  const keys = ['--sz-vw', '--sz-vh', '--sz-vv-left', '--sz-vv-top']
  const original = keys.map(key => root.style.getPropertyValue(key))
  let frame, portrait
  function measure() {
    frame = undefined
    const width = view?.width || win.innerWidth || root.clientWidth
    const height = view?.height || win.innerHeight || root.clientHeight
    if (!(width > 0 && height > 0)) return
    const values = [width, height, view?.offsetLeft || 0, view?.offsetTop || 0]
    keys.forEach((key, i) => {
      const px = values[i] + 'px'
      if (root.style.getPropertyValue(key) !== px) root.style.setProperty(key, px)
    })
    if (portrait !== (height >= width)) {
      portrait = height >= width
      onPortrait?.(portrait)
    }
  }
  function schedule() {
    if (frame === undefined) frame = win.requestAnimationFrame(measure)
  }
  const events = [
    [view, 'resize'], [view, 'scroll'], [win, 'resize'], [win, 'orientationchange'],
    [win.screen?.orientation, 'change'], [win, 'pageshow'],
    [win.document, 'fullscreenchange'], [win.document, 'webkitfullscreenchange'],
  ]
  measure()
  for (const [target, name] of events) target?.addEventListener?.(name, schedule)
  return () => {
    for (const [target, name] of events) target?.removeEventListener?.(name, schedule)
    if (frame !== undefined) win.cancelAnimationFrame(frame)
    keys.forEach((key, i) => {
      if (original[i]) root.style.setProperty(key, original[i])
      else root.style.removeProperty(key)
    })
  }
}
