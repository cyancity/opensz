// A schematic of the selected JSON content, rendered without loading any
// files, textures or city data. The player faces the top edge of the map.
export default function WorkPlan({mod,mission}){
  const points=mod.missions[mission]?.steps||[]
  let x0=-3,x1=3,z0=-4,z1=1
  for(const p of [...mod.objects,...points]){
    const r=p.w?Math.hypot(p.w,p.d)/2:.4
    x0=Math.min(x0,p.x-r);x1=Math.max(x1,p.x+r)
    z0=Math.min(z0,p.z-r);z1=Math.max(z1,p.z+r)
  }
  const k=Math.min(192/(x1-x0),88/(z1-z0))
  const x=v=>112+(v-(x0+x1)/2)*k
  const z=v=>60+(v-(z0+z1)/2)*k
  return <svg viewBox="0 0 224 120" className="mod-plan" role="img" aria-label="作品平面图，箭头表示你的起点">
    <g stroke="#e2f6ff" strokeWidth=".65" opacity=".1">
      {Array.from({length:16},(_,i)=><path key={i} d={`M${i*16} 0V120 M0 ${i*16}H224`}/>)}
    </g>
    {mod.objects.map((o,i)=>{
      const w=Math.max(1.6,o.w*k),h=Math.max(1.6,o.d*k)
      return <g key={i} transform={`translate(${x(o.x)} ${z(o.z)}) rotate(${-o.yaw*180/Math.PI})`} fill={o.color} stroke="#f7ffff80" strokeWidth=".65">
        {o.kind==='tree'?<ellipse rx={w*.5} ry={h*.5}/>:<rect x={-w*.5} y={-h*.5} width={w} height={h} rx={Math.min(2,h*.16)}/>}
      </g>
    })}
    {!!points.length&&<polyline fill="none" stroke="#eefae2" strokeWidth="1.3" strokeDasharray="3 3" points={[{x:0,z:0},...points].map(p=>x(p.x)+','+z(p.z)).join(' ')}/>}
    {points.map((p,i)=><circle key={i} cx={x(p.x)} cy={z(p.z)} r="3" stroke="#effffc" fill="#1b666c"/>)}
    <path d="M0-6 5 5 0 3-5 5Z" fill="#85ffe5" stroke="#164146" transform={`translate(${x(0)} ${z(0)})`}/>
  </svg>
}
