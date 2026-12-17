import test from 'node:test'
import assert from 'node:assert/strict'
import { cityManifestUrl, subscribeManifest } from './cityManifest.js'
import { currentBoundary, loadBoundary } from '../sz3/mapBoundary/boundary.js'

const grid = ix => ({tileSize:100, tiles:[{ix, iz:0}]})
const response = data => ({ok:true, json:() => data})

function page(t, path) {
  const calls = []
  globalThis.document = {baseURI:'https://example.invalid/' + path + '/index.html?map=sz'}
  t.after(() => { delete globalThis.document })
  t.mock.method(globalThis, 'fetch', (url, options) => {
    // Deliberately ignore abort to exercise late replies and stuck body reads.
    const request = Promise.withResolvers()
    calls.push({url, ...options, ...request})
    return request.promise
  })
  return calls
}

test('a fast HUD query before the first tile mount uses one request for this street visit', async t => {
  const calls = page(t,'entry')
  const street = subscribeManifest(cityManifestUrl())
  const boundary = loadBoundary()
  const data = grid(1)
  calls[0].resolve(response(data))
  await boundary
  const tiles = subscribeManifest(cityManifestUrl())
  assert.equal(calls.length,1)
  assert.equal(await tiles.promise,data)
  tiles.release()
  street.release()
  const revisit = subscribeManifest(cityManifestUrl())
  assert.equal(calls.length,2)
  calls[1].resolve(response(grid(2)))
  assert.notEqual(await revisit.promise,data)
  revisit.release()
})

test('慢网下共用真实子目录和 JSON 解析，街景卸载不取消边界', async t => {
  const calls = page(t, 'slow')
  const city = subscribeManifest(cityManifestUrl())
  const body = Promise.withResolvers()
  let parses = 0
  calls[0].resolve({ok:true, json() { parses++; return body.promise }})
  await Promise.resolve()
  assert.equal(currentBoundary(), null)
  const boundary = loadBoundary()
  assert.equal(loadBoundary(), boundary)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url.href, 'https://example.invalid/slow/chunks/manifest.json')
  assert.equal(calls[0].cache, 'no-cache')
  city.release()
  city.release()
  assert.equal(await city.promise, null)
  assert.equal(calls[0].signal.aborted, false)
  body.resolve(grid(1))
  assert.ok((await boundary).contains(150, 50))
  assert.equal(parses, 1)
  assert.equal(currentBoundary(), await boundary)
  assert.equal(calls.length, 1)
})

test('严格模式同步重挂复用在途请求，最后退出才中止，迟到结果不影响重进', async t => {
  const calls = page(t, 'scene')
  const url = cityManifestUrl()
  const first = subscribeManifest(url)
  first.release()
  const second = subscribeManifest(url)
  assert.equal(await first.promise, null)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].signal.aborted, false)
  second.release()
  assert.equal(await second.promise, null)
  assert.equal(calls[0].signal.aborted, true)
  const third = subscribeManifest(url)
  let staleParses = 0
  calls[0].resolve({ok:true, json() { staleParses++; return grid(0) }})
  const data = grid(2)
  calls[1].resolve(response(data))
  assert.equal(await third.promise, data)
  assert.equal(staleParses, 0)
  assert.ok((await loadBoundary()).contains(250, 50))
  assert.equal(calls.length, 2)
  third.release()
})

test('同地址重进重验清单，新清单替换已有轮廓，预览版回退', async t => {
  const calls = page(t, 'deploy')
  for (const [index, data] of [grid(0), grid(1), {...grid(2), preview:true}].entries()) {
    const city = subscribeManifest(cityManifestUrl())
    assert.equal(currentBoundary(), null)
    const boundary = loadBoundary()
    assert.equal(calls.length, index + 1)
    calls[index].resolve(response(data))
    assert.equal(await city.promise, data)
    if (data.preview) assert.equal(await boundary, null)
    else assert.ok((await boundary).contains(index * 100 + 50, 50))
    city.release()
  }
})

test('切换部署路径释放旧边界，旧街景仍可完成，结果不覆盖新边界', async t => {
  const calls = page(t, 'v1')
  const old = loadBoundary()
  const city = subscribeManifest(cityManifestUrl())
  document.baseURI = 'https://example.invalid/v2/'
  const next = loadBoundary()
  assert.equal(await old, null)
  assert.equal(calls[0].signal.aborted, false)
  calls[1].resolve(response(grid(2)))
  assert.ok((await next).contains(250, 50))
  const data = grid(1)
  calls[0].resolve(response(data))
  assert.equal(await city.promise, data)
  city.release()
  assert.equal(currentBoundary(), await next)
})

test('HTTP、JSON、同步网络错误均可重试，旧订阅释放不干扰新请求', async t => {
  const calls = page(t, 'retry')
  const url = cityManifestUrl()
  const one = subscribeManifest(url)
  calls[0].resolve({ok:false})
  assert.equal(await one.promise, null)
  const two = subscribeManifest(url)
  one.release()
  calls[1].resolve({ok:true, json:async () => { throw Error('bad JSON') }})
  assert.equal(await two.promise, null)
  two.release()
  fetch.mock.mockImplementationOnce(() => { throw Error('offline') })
  const three = subscribeManifest(url)
  assert.equal(await three.promise, null)
  three.release()
  const four = subscribeManifest(url)
  const data = grid(0)
  calls[2].resolve(response(data))
  assert.equal(await four.promise, data)
  four.release()
})

test('读体超时结清所有订阅，边界退避 30 秒，街景可提前重试并共享', async t => {
  const calls = page(t, 'timeout')
  t.mock.timers.enable({apis:['Date','setTimeout']})
  const boundary = loadBoundary()
  const city = subscribeManifest(cityManifestUrl())
  const body = Promise.withResolvers()
  calls[0].resolve(response(body.promise))
  await Promise.resolve()
  t.mock.timers.tick(14999)
  assert.equal(calls[0].signal.aborted, false)
  t.mock.timers.tick(1)
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(await city.promise, null)
  assert.equal(await boundary, null)
  city.release()
  t.mock.timers.tick(29999)
  assert.equal(await loadBoundary(), null)
  assert.equal(calls.length, 1)
  t.mock.timers.tick(1)
  const retry = loadBoundary()
  calls[1].reject(Error('offline'))
  assert.equal(await retry, null)
  const fresh = subscribeManifest(cityManifestUrl())
  const next = loadBoundary()
  body.resolve(grid(0))
  calls[2].resolve(response(grid(1)))
  assert.ok((await next).contains(150, 50))
  assert.equal(calls.length, 3)
  fresh.release()
})
