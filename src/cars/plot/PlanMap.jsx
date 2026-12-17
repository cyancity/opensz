import { useId } from 'react'
import { CENTRE_X, PAD_SIZE, SLOTS } from './plotData.js'
import { describe, palette } from './proposal.js'

function Plant({ x, y, r = 6 }) {
  return <g transform={'translate(' + x + ' ' + y + ') scale(' + r / 6 + ')'}>
    <ellipse cx="1.5" cy="2.5" rx="6" ry="5.6" fill="#18312e65"/>
    <circle r="6" fill="#3e8664"/><circle cx="-1" cy="-1" r="4.9" fill="#75af70"/>
    <circle cx="-2" cy="-2.4" r="2.8" fill="#a6c96c"/>
  </g>
}

function Lounge({ color, villa }) {
  const h = villa ? 43 : 56
  return <>
    <rect x="-41" y="-34" width="82" height="71" rx="2" fill={color}/>
    <path d="M-41 29H41M-41 33H41M-41 25H41M-41 21H41M-41 17H41M-41 13H41" stroke="#6c4c373f"/>
    <rect x="-39" y="-32" width="81" height={h + 4} fill="#3c302a65"/>
    <rect x="-42" y="-35" width="84" height={h} rx="2" fill={color} stroke="#fff4d7" strokeWidth="2.5"/>
    <rect x="-31" y="-27" width="41" height={h - 21} rx="1" fill="#29455b" stroke="#f6f1db" strokeWidth="2.5"/>
    <path d="M-30-26H8L-30 4Z" fill="#8fc5cf" opacity=".73"/>
    <path d="M-17-26V1M-3-26V1M-31-13H10" stroke="#fff6da" strokeWidth="1.4"/>
    <path d="M19-27H34M19-24H34M19-21H34M19-18H34M19-15H34" stroke="#39373284" strokeWidth="1.8"/>
    {villa && <>
      <path d="M-4 13V34M1 13V34M6 13V34M11 13V34M16 13V34M21 13V34M26 13V34M31 13V34" stroke="#774733" strokeWidth="2.4"/>
      <path d="M-38 32V37H38V12" fill="none" stroke="#ddf9ff" strokeWidth="1.8"/>
      <rect x="-34" y="14" width="22" height="9" rx="2" fill="#fff3e3"/>
      <Plant x={-36} y={28}/>
    </>}
    <Plant x={-26} y={29} r={7}/><Plant x={34} y={30} r={5}/>
  </>
}

function Pavilion({ entry }) {
  const color = palette(entry).color
  switch (entry.type) {
    case 'garden': return <>
      <rect x="-44" y="-44" width="88" height="88" rx="5" fill={color}/>
      <path d="M-42-10H42M-42-18H42M-42-26H42M-42-34H42M-42-2H42M-42 6H42" stroke="#24322742"/>
      <rect x="-18" y="8" width="59" height="32" rx="4" fill="#277b96" stroke="#e9ecd3" strokeWidth="3"/>
      <rect x="-15" y="11" width="56" height="29" rx="3" fill="#46bbbc"/>
      <path d="M0 17Q6 15 11 17T24 17M23 29Q29 27 35 29" stroke="#b5f2de" fill="none" strokeWidth="1.7"/>
      <path d="M-20-32H12V-16M-20-27H7V-16" fill="none" stroke="#765736" strokeWidth="3"/>
      <circle cx="-7" cy="-12" r="6" fill="#fdf2d7"/><circle cx="12" cy="-7" r="7" fill="#e7e0ca"/>
      <Plant x={-31} y={-29} r={13}/><Plant x={-23} y={-13} r={8}/><Plant x={30} y={-28} r={12}/>
      <Plant x={31} y={-13}/><Plant x={-33} y={14} r={8}/><Plant x={-30} y={30} r={10}/>
    </>
    case 'studio': return <>
      <rect x="-43" y="-39" width="86" height="77" rx="3" fill={color}/>
      {[-35, -4].map(y => <g key={y} transform={'translate(0 '+y+')'}>
        <rect x="-39" y="0" width="78" height="30" fill="#385569"/>
        <path d="M-39 6H39V27H-39Z" fill="#90b9c0"/>
        <path d="M-39 6H39V20L-39 7Z" fill="#c0d7cb"/>
        {[-34,-23,-12,0,12,23,34].map(x => <path key={x} d={'M'+x+' 2v26'} stroke="#fff7da" strokeWidth="2"/>)}
      </g>)}
      <Plant x={-34} y={33}/><Plant x={36} y={33} r={5}/>
    </>
    case 'parking': return <>
      <rect x="-44" y="-44" width="88" height="88" rx="4" fill="#465362"/>
      <path d="M-22 36V-31H22V36" stroke="#fff1cc" fill="none" strokeWidth="2.6"/>
      <path d="M-39-36H39M-37-30V32M37-30V32" stroke={color} strokeWidth="6"/>
      <path d="M-7 15V-10H2Q11-10 11-2T2 6H-5" stroke="#faf1d7" strokeWidth="5" fill="none"/>
      <path d="M-15-22H-4M4-22H15" stroke="#f6cb84" strokeWidth="4"/>
    </>
    default: return <Lounge color={color} villa={entry.type === 'villa'}/>
  }
}

// 北向朝上。坐标和平台尺寸直接来自三维地块，车位只画停车线，不读取车辆或玩家资产。
export default function PlanMap({ layout, title, active = '', missing = '', changed = '' }) {
  const uid = useId()
  const size = PAD_SIZE * 13
  return <svg className="pt-map" viewBox="0 0 260 252" role="img"
    aria-label={title + '。' + SLOTS.map(t => t.id + ' 区 ' + describe(layout[t.id])).join('。')}>
    <defs>
      <linearGradient id={uid+'glow'} x1="0" y1="0" x2="1" y2=".9">
        <stop stopColor="#27495b"/><stop offset="1" stopColor="#112b3b"/>
      </linearGradient>
      <pattern id={uid+'grid'} width="12" height="12" patternUnits="userSpaceOnUse">
        <path d="M0 12V0H12" fill="none" stroke="#89dfed" opacity=".28"/>
      </pattern>
    </defs>
    <rect width="260" height="252" rx="19" fill={'url(#'+uid+'glow)'}/>
    <rect x="6" y="6" width="248" height="240" rx="14" stroke="#8aa8b87a" fill={'url(#'+uid+'grid)'}/>
    <path d="M130 28V233M14 126H246" stroke="#93b3b977" strokeWidth="1.8" strokeDasharray="4 8" strokeLinecap="round"/>
    <path d="M130 5L124 20L130 16L136 20Z" fill="#eefbff"/>
    {SLOTS.map(({ id, x, z }) => {
      const item = layout[id], chosen = active.includes(id), locked = missing.includes(id)
      const stroke = locked ? '#ffc489' : chosen ? '#97ffe2' : changed.includes(id) ? '#c0dafa' : '#7e9cac'
      return <g key={id} transform={'translate(' + (130 + (x-CENTRE_X)*13) + ' ' + (126+z*13) + ')'}>
        <rect x={-size/2} y={-size/2} width={size} height={size} rx="7"
          stroke={stroke} strokeDasharray={locked?'5 3':undefined} strokeWidth={chosen||locked?3:1.4}
          fill={item?'#14232f':chosen?'#244f56':'#153342'}/>
        {item ? <g transform={'rotate('+(-90*item.rotation)+')'} opacity={locked ? .52 : 1}>
          <Pavilion entry={item}/>
          <path d="M-9 41H9L0 50Z" fill={stroke} stroke="#192c35" strokeWidth="1.7"/>
        </g> : <path d="M-12 0H12M0-12V12" stroke={stroke} strokeWidth="2" strokeLinecap="round"/>}
        <circle cx="-42" cy="-42" r="12.5" fill={stroke} stroke="#1a3547" strokeWidth="1.5"/>
        <text x="-42" y="-36.5" fontSize="16" fontWeight="750" textAnchor="middle" fill="#0c2533">{id}</text>
        {locked && <path d="M32 36H46V47H32ZM35 36V33A4 4 0 0 1 43 33V36" fill="#ffcd92" stroke="#453c35" strokeWidth="2"/>}
      </g>
    })}
  </svg>
}
