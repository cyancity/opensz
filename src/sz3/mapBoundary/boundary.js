import { buildBoundary } from './geometry.js'
import { queryBoundary, sceneBoundary } from './approach.js'
import { SCENE_BOUNDS, METERS_PER_U } from '../geo/scale.js'
import { outwardLimit } from './velocity.js'
import { activeManifestVersion, cityManifestUrl, subscribeManifest } from '../../perf/cityManifest.js'
export { queryBoundary }

let base, url, state

// 每帧查询只复用轮廓。街景重进时，即使 URL 不变，也要跟随新一轮清单。
function ensureBoundary() {
  if (typeof document === 'undefined') return
  const nextBase = document.baseURI
  if (base !== nextBase) {
    base = nextBase
    const next = cityManifestUrl()
    if (next.href !== url?.href) {
      state?.release?.()
      state = null
      url = next
    }
  }
  const version = activeManifestVersion(url)
  if (state && (!version || version === state.version) &&
      (!state.retryAt || Date.now() < state.retryAt)) return state

  const { promise, release, version: id } = subscribeManifest(url)
  const request = { version: id, release, area: null, retryAt: 0 }
  state = request
  request.pending = promise
    .then(buildBoundary)
    .catch(() => null)
    .then(result => {
      release()
      request.release = null
      if (state !== request) return null
      request.area = result
      if (!result) request.retryAt = Date.now() + 30000
      return result
    })
  return request
}

export function loadBoundary() {
  return ensureBoundary()?.pending ?? Promise.resolve(null)
}

export function currentBoundary() {
  return ensureBoundary()?.area ?? null
}

// 每次接近只提醒一次。分片边缘按原来的 50 m 提示，回到内侧 100 m 后重置。
// 缺片深处依然可能有可通行地形，离开较远的分片边缘后，实际地图尽头也应提示。
export function createBoundaryHint(notify, getBoundary = currentBoundary, clock = () => performance.now()) {
  let armed=true, warnedLimit=false, previous=Infinity, timestamp=0, rearmAt=100
  let lastX,lastZ,lastArea
  const {xmin,xmax,zmin,zmax}=SCENE_BOUNDS
  return (x,z)=>{
    if(!Number.isFinite(x)||!Number.isFinite(z)) return
    const area=getBoundary()??sceneBoundary
    if(x===lastX && z===lastZ && area===lastArea) return
    lastX=x;lastZ=z;lastArea=area
    const gap=Math.min(x-xmin,xmax-x,z-zmin,zmax-z)*METERS_PER_U
    let early=false
    if(gap>=0 && gap<=130){
      // 高速临近时在渐进减速前留出反应时间。排除传送、切后台和静止。
      const now=clock(), elapsed=now-timestamp
      if(previous<Infinity && elapsed>=4 && elapsed<=200 && gap>50){
        const speed=(previous-gap)*1000/elapsed
        early=speed>10 && speed<125 && speed>outwardLimit(gap-23-speed*.55)
      }
      previous=gap
      timestamp=now
    }else previous=Infinity
    if(gap>rearmAt) warnedLimit=false
    if(!warnedLimit && (early || gap>=0 && gap<=50)){
      warnedLimit=true
      rearmAt=Math.max(100,gap+10)
      const message=early?'前方待开发 · 请减速回转':armed?'前方待开发':'街景边缘 · 请转向返回'
      armed=false
      notify(message)
      return
    }
    if(!armed){
      if(gap>rearmAt && area.contains(x,z) && !area.within(x,z,20)){
        armed=true
        warnedLimit=false
      }
    }else if(area.within(x,z,10)){
      armed=false
      warnedLimit=gap<=130
      rearmAt=warnedLimit?Math.max(100,gap+10):100
      notify('前方待开发')
    }
  }
}
