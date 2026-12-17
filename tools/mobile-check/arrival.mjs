// Serialized by page.evaluate. Keep all browser helpers inside this function.
export function watchArrival() {
  function visible(el) {
    if (!el?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 &&
      r.right <= visualViewport.width && r.bottom <= visualViewport.height
  }

  function inspectKey(result) {
    result.hit = false
    const key = document.querySelector(
      '.sz-touch-actions button[data-slot="car"][data-key="KeyF"][aria-label="上车"]:enabled')
    if (!visible(key)) return
    const rect = key.getBoundingClientRect()
    result.hit = key.contains(document.elementFromPoint(rect.left + rect.width/2, rect.top + rect.height/2))
    // The CSS ring is on ::after. An already mounted button may instead
    // replay the pulse with a Web Animations box-shadow on the button.
    const pulse = key.getAnimations({ subtree: true }).find(a =>
      a.playState === 'running' && (a.animationName === 'sz-enter-pulse' ||
        (!a.animationName && !a.transitionProperty && a.effect?.target === key &&
          a.effect.getKeyframes().some(k => k.boxShadow))))
    if (pulse) {
      const timing = pulse.effect.getTiming()
      result.iterations = timing.iterations
      result.durationMs = timing.duration
    }
  }

  window.__mobileArrival = null
  window.addEventListener('sz-car-arrived', event => {
    const start = performance.now()
    const result = { id: event.detail?.vehicle?.id, icon: false, hit: false }
    function observe() {
      const tip = document.querySelector('.sz-guide-tip[data-id="arrival"]')
      const marker = document.querySelector('.sz-guide-marker[data-kind="car"]')
      const edge = marker?.hasAttribute('data-edge')
      if (result.arrivalMs === undefined && visible(tip) && visible(marker) &&
          (!edge || visible(marker.querySelector('svg + svg')))) {
        result.arrivalMs = performance.now() - start
        result.tip = tip.innerText
        result.marker = marker.innerText
        result.edge = edge
      }
      inspectKey(result)
      // The map redraws on its own timer. Preserve the first common
      // tip/marker frame independently of the button and map samples.
      result.icon = window.__cityQA.p0.read().trialIcon === true &&
        visible(document.querySelector('.szhud-minimap canvas'))
      if ((result.arrivalMs !== undefined && result.icon && result.hit && result.iterations !== undefined) ||
          performance.now() - start >= 2000) {
        window.__mobileArrival = result
      } else requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
  }, { once: true })
}
