import osm from '../../sz/futian-osm.json' with {type:'json'}
import {U_PER_METER as S} from '../geo/scale.js'
import {junctionRadius, junctionZones} from '../geo/junctionZones.js'

// 以实铺局部分区为准，保留老交点索引和原相位。道路或投影数据更换后，
// 四个节点算出的中心必须仍与同名铺装区相符，才能改变进口或启用新方向。
export function surfacedSite(site,center=site,tolerance=junctionRadius) {
  return junctionZones.some(q=>q.roads[site.nameA] && q.roads[site.nameB] &&
    (center.x-q.x)**2+(center.z-q.z)**2<tolerance**2)
}

// 仅取核准路口 90 米内、两端真实接上两条不同具名道路的地面转向线。
// 包括接入较低等级道路的支路，不把它当作新的主路信号方向。
export function turningLinks(site) {
  const a=new Set(),b=new Set(),possible=[],links=[]
  const id=p=>p[0]+','+p[1]
  const local=([x,z])=>(x*S-site.x)**2+(z*S-site.z)**2<=junctionRadius**2
  for(const r of osm.roads) {
    if(r.bridge || r.tunnel || r.layer || r.p.length<2) continue
    const points=r.n===site.nameA?a:r.n===site.nameB?b:null
    if(points) {
      for(const p of r.p) if(local(p)) points.add(id(p))
    } else if(!r.n && ['primary','secondary','tertiary','trunk'].includes(r.t) &&
              local(r.p[0]) && local(r.p.at(-1))) possible.push(r.p)
  }
  for(const pts of possible) {
    const start=id(pts[0]),end=id(pts.at(-1))
    if(!(a.has(start)&&b.has(end) || b.has(start)&&a.has(end))) continue
    for(let i=1;i<pts.length;i++) {
      const [x,z]=pts[i-1], [u,v]=pts[i]
      if(u!==x || v!==z) links.push({x:x*S,z:z*S,u:u*S,v:v*S})
    }
  }
  return links
}

function distance2(segments,x,z) {
  let best=Infinity
  for(const s of segments) {
    const dx=s.u-s.x,dz=s.v-s.z,px=x-s.x,pz=z-s.z
    const t=Math.max(0,Math.min(1,(px*dx+pz*dz)/(dx*dx+dz*dz)))
    best=Math.min(best,(px-t*dx)**2+(pz-t*dz)**2)
  }
  return best
}

// 不把曲线和 OSM 引用复制给导航。这里只为有真实弯道的几个进口保留索引。
const bends=new WeakMap()

// 已驶入右侧弯道且保持当前方向会绕过白条时，取消直行提醒和辅助制动。
// 不改变真正的越线判定，左右小修正和仍在直行道的车辆也保留原提示。
export function exitsBeforeStop(stop,x,z,fx,fz,d) {
  if(d>5) return false
  const paths=bends.get(stop)
  if(!paths) return false
  const lateral=fz*stop.fx-fx*stop.fz
  if(lateral<=.04) return false
  const offset=(z-stop.z)*stop.fx-(x-stop.x)*stop.fz
  const forward=fx*stop.fx+fz*stop.fz
  if(offset+lateral*d/forward<=stop.length/2+.08) return false
  return distance2(paths.links,x,z)<distance2(paths.main,x,z)
}

// OSM 的概略路宽有重叠。沿白条查找直行与转向中心线等距处，只裁掉
// 支路一侧的外端，保留停止线里程、车行方向、灯相及靠中线的端点。
export function throughBar(stop,approach,links) {
  if(!stop || !links?.length) return stop
  const {x,z,fx,fz,length}=stop
  const main=approach.filter(a=>!a.r.bridge && !a.r.layer && a.tx*fx+a.tz*fz>.75)
  if(!main.length) return stop
  bends.set(stop,{main,links})
  function through(d) {
    const u=x-fz*d,v=z+fx*d
    return distance2(main,u,v)<=distance2(links,u,v)
  }
  let lo=-length/2,hi=length/2
  if(through(hi) || !through(lo)) return stop
  for(let i=0;i<14;i++){
    const mid=(lo+hi)/2
    if(through(mid)) lo=mid
    else hi=mid
  }
  const trim=length/2-lo
  if(length-trim<.4) return null
  stop.x+=fz*trim/2
  stop.z-=fx*trim/2
  stop.length-=trim
  return stop
}
