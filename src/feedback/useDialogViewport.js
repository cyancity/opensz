import {useLayoutEffect} from 'react'

// Mobile keyboards can shrink the visual viewport while 100dvh stays unchanged.
// Keep the active dialog inside it without affecting the game canvas or zoom.
export function useDialogViewport(ref) {
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const el = ref.current
    if (!viewport || !el) return
    function fit() {
      if (viewport.scale !== 1 || viewport.height <= 0) {
        el.style.removeProperty('--dialog-height')
        el.style.removeProperty('--dialog-top')
        el.removeAttribute('data-short-viewport')
        return
      }
      const height = Math.floor(viewport.height) + 'px'
      const resized = height !== el.style.getPropertyValue('--dialog-height')
      el.style.setProperty('--dialog-height',height)
      el.style.setProperty('--dialog-top',Math.max(0,Math.floor(viewport.offsetTop)) + 'px')
      el.toggleAttribute('data-short-viewport',viewport.height < 280)
      const field = document.activeElement
      if (resized && viewport.height < window.innerHeight * .8 &&
          el.contains(field) && field?.matches('textarea,input')) {
        field.scrollIntoView({block:'nearest',inline:'nearest'})
      }
    }
    fit()
    viewport.addEventListener('resize',fit)
    viewport.addEventListener('scroll',fit)
    return () => {
      viewport.removeEventListener('resize',fit)
      viewport.removeEventListener('scroll',fit)
    }
  },[ref])
}
