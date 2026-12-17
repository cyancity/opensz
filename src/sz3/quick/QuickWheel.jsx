import {useLayoutEffect,useState} from 'react'

const icons={
  cycle:'M5 18a4 4 0 1 1 0-8a4 4 0 0 1 0 8M19 18a4 4 0 1 1 0-8a4 4 0 0 1 0 8M5 14L9 7L12 14H5M12 14L16 7H9L8 5M6 5H10M19 14L15 4H19',
  lift:'M5 21a4 4 0 1 1 0-8a4 4 0 0 1 0 8M19 16a4 4 0 1 1 0-8a4 4 0 0 1 0 8M5 17L7 9L12 14L5 17M12 14L14 6L7 9M19 12L14 6M19 5V1M16 4L19 1L22 4',
  radio:'M3 7L20 2M3 7H21V21H3ZM6 11H18M6 16H9M6 18H9M19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  song:'M5 4L16 12 5 20ZM19 4V20',
  talk:'M5 4H19Q22 4 22 7V15Q22 18 19 18H11L5 22V18Q2 18 2 15V7Q2 4 5 4ZM7 11H7.3M12 11H12.3M17 11H17.3',
  help:'M4 5Q8 3 12 6Q16 3 20 5V20Q16 18 12 21Q8 18 4 20ZM12 6V21',
  gesture:'M9 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M3 7l5 4 6-1 6-6M12 11l-2 5-6 5m6-5 5 1 3 5',
  phone:'M7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20V4Q5 2 7 2ZM10 5H14M11 19H13',
  map:'M2 5L9 3L15 5L22 3V19L15 21L9 19L2 21ZM9 3V19M15 5V21',
  settings:'M3 7H6M12 7H21M3 17H12M18 17H21M6 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  trial:'M3 11L6 5H18L21 11V18H3ZM3 11H21M6 14.5H8M16 14.5H18M6 18V20M18 18V20',
  board:'M11 3H21V21H11M3 12H15M10 7L15 12L10 17',
  exit:'M13 3H3V21H13M9 12H21M16 7L21 12L16 17',
  horn:'M3 10H7L15 5V19L7 14H3ZM6 14L8 20H11L9 15M18 10Q20 12 18 14M20 7Q24 12 20 17',
  view:'M2 12Q12-3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0'
}

function point(angle,r){
  return [210+r*Math.sin(angle),210-r*Math.cos(angle)]
}
function sector(angle,half){
  const left=angle-half,right=angle+half
  return 'M'+point(left,202)+'A202 202 0 0 1 '+point(right,202)+
    'L'+point(right,83)+'A83 83 0 0 0 '+point(left,83)+'Z'
}
function keypress(e,action){
  if(e.key==='Enter'||e.key===' '){
    e.preventDefault()
    if(!e.repeat)action()
  }
}

export default function QuickWheel({dialog,kind,items,aimed,choose,cancel}){
  const [hot,hover]=useState(null)
  const current=items.find(item=>item.id===hot)
  const name=kind==='walk'?'步行':kind==='bicycle'?'骑行':'驾驶'
  useLayoutEffect(()=>{dialog.current?.querySelector('svg')?.focus({preventScroll:true})},[dialog])
  return <dialog ref={dialog} open className="sz-quick-wheel" aria-label={name+'快捷轮盘'}
    onClick={e=>{if(!e.target.closest('[role="button"]'))cancel()}}>
    <svg viewBox="0 0 420 420" tabIndex={-1} role="group" aria-label="方向键选择，Enter 确认，Esc 取消">
      <circle cx="210" cy="210" r="206" className="sz-quick-rim"/>
      {items.map(({id,label,key,reason},index)=>{
        const half=Math.PI/items.length,angle=2*index*half
        const [x,y]=point(angle,144)
        const select=()=>{if(!reason)choose(id)}
        return <g key={id} data-quick={id} data-aimed={id===aimed?'':undefined}
          className="sz-quick-sector" role="button" tabIndex={reason?-1:0}
          aria-disabled={!!reason} aria-label={label+(reason?'，'+reason:key?'，'+key:'')}
          onPointerEnter={()=>hover(id)} onPointerLeave={()=>hover(null)}
          onFocus={()=>hover(id)} onBlur={()=>hover(null)}
          onClick={select} onKeyDown={e=>keypress(e,select)}>
          <path className="sz-quick-slice" d={sector(angle,half)}/>
          <g transform={'translate('+x+' '+y+')'} pointerEvents="none">
            <path className="sz-quick-icon" transform="translate(-12 -35)" d={icons[id]}/>
            <text y="10">{label}</text>
            {reason?<text className="sz-quick-reason" y="30">{reason}</text>:
              key&&<g><rect x="-17" y="17" width="34" height="18" rx="6"/><text y="31" className="sz-quick-code">{key}</text></g>}
          </g>
        </g>
      })}
      <g className="sz-quick-center" role="button" tabIndex={0} aria-label="取消" aria-keyshortcuts="Escape"
        onClick={cancel} onKeyDown={e=>keypress(e,cancel)}>
        <circle cx="210" cy="210" r="74"/>
        <text x="210" y="195" className="sz-quick-mode">{name}</text>
        <text x="210" y="220">{current?.reason||current?.label||'点击或方向键'}</text>
        <text x="210" y="245" className="sz-quick-code">Enter 选 · Esc 取消</text>
      </g>
    </svg>
  </dialog>
}
