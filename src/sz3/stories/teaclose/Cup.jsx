import React from 'react'

export function Lemon({x,y,r=11,angle=0}) {
  return <g transform={'translate('+x+' '+y+') rotate('+angle+') scale('+r/11+')'}>
    <circle r="11" fill="#fdcc42"/><circle r="9.6" fill="#fff6be"/>
    {Array.from({length:8},(_,i)=>
      <path key={i} d="M.5 -1.5L.5 -8.6Q3 -9 5.5 -6.6L1.3 -.9Z" transform={'rotate('+i*45+')'}
        fill={i%3 ? '#ffde54' : '#ffc733'}/>)}
    <ellipse rx=".6" ry="1.4" cx="3" cy="-.9" fill="#faefb5" transform="rotate(-8)"/>
  </g>
}

export function Flower({x=0,y=0,r=1}) {
  return <g transform={'translate('+x+' '+y+') scale('+r+')'}>
    <path d="M0 4Q-6 -7 -13 -2Q-9 7 0 4M0 4Q5 -3 12 1Q12 8 0 4" fill="#3e8771"/>
    {[0,120,240].map((a,i)=>
      <path key={i} transform={'rotate('+a+')'} d="M0 0C-7 -2 -4 -7 0 -11Q7 -5 0 0Z"
        fill={['#ff98ad','#eb4467','#c8255b'][i]}/>)}
    <circle r="1.8" fill="#fff8b5"/>
  </g>
}

export function Bus({x=0,y=0,r=1}) {
  return <g transform={'translate('+x+' '+y+') scale('+r+')'}>
    <path d="M-16 -6H12Q14 -6 15 -3L17 6H-17V-3Q-17 -6 -16 -6" fill="#ffe3a6"/>
    <path d="M-17 2H16L17 6H-17Z" fill="#e58a44"/>
    <path d="M-15 -4H-9V1H-15ZM-8 -4H-2V1H-8ZM-1 -4H5V1H-1ZM6 -4H12L14 1H6Z" fill="#236074"/>
    {[-11,10].map(i=><g key={i}><circle cx={i} cy="6" r="3" fill="#15383f"/>
      <circle cx={i} cy="6" r="1.5" fill="#ffd882"/></g>)}
    <rect x="14" y="3" width="2.5" height="1.5" fill="#fffbd2"/>
  </g>
}

const cubes = [[-15,-70,14],[9,-63,-17],[16,-77,22],[-3,-75,-18],[-11,-56,26]]
const iceCount = {none:0,few:2,full:5}
const teaColor = {none:'#fbce59',half:'#e9a141',usual:'#c56c24'}

function Sleeve({kind}) {
  return <g className="tc-paper">
    <path d="M-29 -45Q0 -41 29 -45L26 -15Q0 -11 -26 -15Z" fill={kind === 'bus' ? '#126160' : '#ffeac8'}/>
    <path d="M-28 -42Q0 -38 28 -42M-25 -18Q0 -14 25 -18" stroke={kind === 'bus' ? '#90bdaa' : '#e5b68c'}
      strokeDasharray="2 2" strokeWidth=".95" fill="none"/>
    {kind === 'bus' ? <Bus y={-29} r={.85}/> : <>
      <Flower x={-3} y={-28} r={1.03}/><Flower x={8} y={-32} r={.62}/>
    </>}
  </g>
}

export function Cup({cup,x=0,y=0,scale=1}) {
  const count = iceCount[cup.ice] || 0
  return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
    <ellipse cy="1" rx="33" ry="4.4" fill="#73371c" opacity=".46"/>
    <path d="M-32 -87H32L24 -4Q24 2 0 2Q-24 2 -24 -4Z" fill="#d6fff7" fillOpacity=".43"
      stroke="#fff9db" strokeWidth="1.6"/>
    <path d="M-30 -76Q-2 -81 30 -76L23 -5Q0 0 -23 -5Z" fill={teaColor[cup.sugar]||'#e7bc5e'}/>
    <path d="M-30 -76Q-3 -81 30 -76Q-3 -71 -30 -76" fill="#ffdc91"/>
    <path d="M-25 -33Q-3 -46 26 -37L23 -5Q0 0 -23 -5Z" fill="#9f3a1a" opacity=".17"/>
    <path d="M-6 -20L17 -104L30 -108" stroke="#237664" strokeWidth="5.8" strokeLinejoin="round" fill="none"/>
    <path d="M-6 -20L17 -104L30 -108" stroke="#bff3b7" strokeWidth="1.2" strokeLinejoin="round" fill="none"/>
    <Lemon x={-8} y={-48} r={16} angle={-7}/><Lemon x={8} y={-28} r={13} angle={15}/>
    <g key={count} className="tc-cubes">
      {cubes.slice(0,count).map(([cx,cy,a],i)=>
        <g key={i} transform={'translate('+cx+' '+cy+') rotate('+a+')'}>
          <rect x="-7" y="-6" width="15" height="12" rx="3" fill="#d0f7f4" fillOpacity=".66"
            stroke="#fff8d9" strokeWidth="1.2"/>
          <path d="M-4 1V-3H1" stroke="white" strokeWidth="1.4" fill="none"/>
        </g>)}
    </g>
    <g fill="#fffef3">
      <path d="M-28 -81H-24L-19 -10H-22Z" opacity=".64"/>
      <path d="M23 -78H27L21 -13H19Z" opacity=".51"/>
      {[[19,-45,1.8],[-21,-61,1.6],[-13,-13,1.2],[9,-9,1.5],[20,-38,1],[3,-54,1.8]].map(([cx,cy,r],i)=>
        <circle key={i} cx={cx} cy={cy} r={r} opacity=".8"/>)}
    </g>
    {['bus','flower'].includes(cup.sleeve) && <Sleeve key={cup.sleeve} kind={cup.sleeve}/>}
    <path d="M-34 -85V-89Q-34 -92 0 -92Q34 -92 34 -89V-85Q0 -81 -34 -85" fill="#ffe9c3"/>
    <path d="M-32 -88Q0 -85 32 -88" stroke="#fffdf4" strokeWidth="2.5" fill="none"/>
  </g>
}
