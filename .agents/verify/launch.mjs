import assert from 'node:assert/strict'
import {access} from 'node:fs/promises'
import {chromium} from 'playwright'
import {preview} from 'vite'

// Use a standalone preview without the developer's services, account or real save.
export async function launch({touch = false, mobile = 'desktop', faults, stats}) {
  const channel = process.env.CITY_CHANNEL || undefined
  assert.ok(!channel || channel === 'chrome', 'CITY_CHANNEL must be chrome or unset')
  await access('dist/index.html').catch(() => { throw Error('Run npm run build first') })
  let server, browser, context
  async function close() {
    try { await context?.close() }
    finally {
      try { await browser?.close() }
      finally { if (server) await server.close() }
    }
  }
  try {
    server = await preview({configFile:false, envFile:false, logLevel:'error',
      preview:{host:'127.0.0.1', port:0, strictPort:true, open:false}})
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port
    browser = await chromium.launch({channel, args:['--enable-unsafe-swiftshader',
      '--disable-background-networking','--disable-component-update']})
    const sizes = {desktop:[1280,720], portrait:[390,844], landscape:[844,390], tablet:[1180,820]}
    const [width,height] = sizes[mobile]
    context = await browser.newContext({viewport:{width,height}, hasTouch:touch, isMobile:touch,
      deviceScaleFactor:1, acceptDownloads:true, serviceWorkers:'block', locale:'zh-CN'})
    await context.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      stats.requests++
      if (url.origin !== origin || !['GET','HEAD'].includes(request.method()) ||
          /\/(?:npc-library|feedback|community-announcements)(?:\/|$)/.test(url.pathname)) {
        faults.push('network-policy')
        return route.abort()
      }
      return route.continue()
    })
    await context.routeWebSocket('**/*', s => { faults.push('websocket'); s.close() })
    const page = await context.newPage()
    page.on('crash', () => faults.push('renderer-crash'))
    page.on('pageerror', e => { faults.push('page-error'); console.error(e.message.slice(0,180)) })
    page.on('response', r => {
      if (r.status() >= 400 && new URL(r.url()).origin === origin) {
        faults.push('local-http-' + r.status())
        console.error(r.status(), new URL(r.url()).pathname.slice(0,160))
      }
    })
    page.on('console', m => {
      if (m.type() === 'error') {
        faults.push('console-error')
        console.error(m.text().slice(0,180))
      }
    })
    stats.browser = browser.version()
    stats.viewport = [width,height]
    // The doctor tests graphics independently so a broken host isn't marked as a game regression.
    const webgl = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      if (!gl) return false
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      return true
    })
    assert.ok(webgl,'WebGL 2 unavailable')
    const url = new URL('/', origin)
    url.search = new URLSearchParams({map:'sz', npc:'1', profile:'qa-cloud', touch:String(+touch)})
    return {page, close, url:url.href}
  } catch (error) {
    await close()
    throw error
  }
}
