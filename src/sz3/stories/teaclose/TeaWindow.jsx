import React,{useId} from 'react'
import {Bus,Cup,Flower,Lemon} from './Cup.jsx'
import {caption,guests} from './orders.js'

const town = 'M0 131V87H16V66H33V78H40V51H65V89H84V71H95V84H126V60H146V73H156V43H171V81H215V68H241V49L252 39L263 49V79H278V69H306V53H333V72H344V131Z'
const spire = 'M180 116L185 71L191 52L198 18L204 52L211 71L217 116'
function Evening({id,end}) {
  return <>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#224b65"/><stop offset=".57" stopColor="#e89868"/><stop offset="1" stopColor="#fcd596"/>
      </linearGradient>
    </defs>
    <rect width="344" height="206" fill={'url(#'+id+')'}/>
    <circle cx="285" cy="44" r="27" fill="#ffd086" opacity=".24"/>
    <circle cx="285" cy="44" r="19" fill="#ffe9a7"/>
    <path d={town} fill="#496478"/>
    <path d={spire} fill="#244857"/>
    <path d="M198 21L192 69L188 116M198 31L204 69L208 116M198 46V116" fill="none"
      stroke="#9ac2b3" strokeWidth="1.2"/>
    <path d="M0 118V92H27V81H55V109H111V76H131V99H149V91H179V116H211V103H227V84H253V99H286V88H308V73H344V126Z"
      fill="#173d4e"/>
    <g stroke="#ffd588" strokeDasharray="3 3" strokeWidth="2" opacity=".83">
      <path d="M42 58h18M48 65h14M114 79h12M161 47h9M156 55h10M241 61h22M249 68h12M114 88h15M304 96h20M287 104h31"/>
      <path d="M4 101h33M27 88h25M159 98h14M230 93h18M309 60h17M321 68h13"/>
    </g>
    <rect y="116" width="344" height="30" fill="#34616a"/>
    <path d="M0 124H344" fill="none" stroke="#dfa367" strokeWidth="2.5" strokeDasharray="17 10"/>
    {end && <g className="tc-last-bus"><Bus x={-36} y={112} r={2}/></g>}
    <path d="M0 136H344V206H0Z" fill="#c78043"/>
    <path d="M0 136H344V141H0ZM0 186H344V191H0Z" fill="#f4b65e"/>
    <path d="M0 191H344V206H0Z" fill="#72432c"/>
    <path d="M0 161H344M42 137L12 184M128 137L121 184M216 137L226 184M302 137L332 184"
      stroke="#7c3d24" strokeWidth="1.3" opacity=".47"/>
    <g className={end?'tc-awning':''}>
      {Array.from({length:16},(_,i)=>
        <path key={i} transform={'translate('+i*21.5+' 0)'} d="M0 -22H21.5V11Q10.75 28 0 11Z"
          fill={i%2 ? '#fce7b3' : '#197570'}/>)}
      <path d="M0 4H344" stroke="#fae9b9" opacity=".46" strokeWidth="1.8"/>
      {[25,111,240,326].map(x=><g key={x}>
        <path d={'M'+x+' 16v11'} stroke="#163d42" strokeWidth="1.8"/>
        <circle className="tc-bulb" r="4.4" cx={x} cy="28" fill="#fff2ad"/>
        <circle className="tc-halo" r="12" cx={x} cy="28" fill="#ffe17d" opacity=".26"/>
      </g>)}
    </g>
    {end&&<g className="tc-shut">
      <path d="M143 28v14m56-14v14" stroke="#534238" strokeWidth="1.8" fill="none"/>
      <rect x="134" y="40" width="74" height="24" rx="4" fill="#633527" opacity=".45"/>
      <rect x="135" y="38" width="74" height="24" rx="4" fill="#a74038" stroke="#ffe4aa" strokeWidth="1.6"/>
      <g fill="#ffe5ac"><circle cx="143" cy="44" r="1.5"/><circle cx="199" cy="44" r="1.5"/></g>
      <text x="172" y="55" textAnchor="middle" fill="#fff3c6" fontSize="15" fontWeight="700">收 摊</text>
    </g>}
  </>
}

// The three fictional customers are drawn here. No character or room data is used.
function Guest({index,reply}) {
  const skin = ['#f6b47b','#f0b88b','#cb895b'][index], ink = '#231f33'
  const hair = index === 2 ? '#405263' : '#232739'
  return <g transform="translate(85 78)">
    {index === 0 && <circle cx="-21" cy="-25" r="12" fill={hair}/>}
    <path d="M-43 58Q-38 22 -5 22Q34 21 42 58" fill={guests[index].color}/>
    <path d="M-11 21L-8 10H8L11 21Q0 41 -11 21" fill={skin}/>
    <path d="M-26 -4Q-27 -31 -1 -31Q27 -29 23 -3V17H-25Z" fill={hair}/>
    <g fill={skin}>
      <circle cx="-21" cy="3" r="5.4"/><circle cx="22" cy="3" r="5.4"/>
      <path d="M-21 -4Q-21 -26 3 -23Q24 -22 22 4Q20 22 4 23Q-18 22 -21 7Z"/>
    </g>
    <path d={index === 0 ? 'M-24 1Q-25 -31 -1 -30Q21 -30 23 -9Q5 -13 -4 -22Q-7 -12 -24 1' :
      index === 1 ? 'M-23 0Q-29 -27 -4 -31Q22 -32 27 -8L14 -12L8 -8L7 -15Q-7 -3 -23 0' :
        'M-22 -11Q-10 -30 1 -29Q20 -31 25 -12L12 -18Q3 -13 -3 -15L-1 -19Z'} fill={hair}/>
    {index === 2 && <>
      <path d="M-24 -14L-23 -25Q-6 -40 18 -29L25 -17L30 -14Z" fill="#1a555c"/>
      <path d="M-22 -17Q6 -21 32 -13L28 -10L-22 -13Z" fill="#a6d6bf"/>
      <path d="M-12 35L0 29L14 36L13 24L28 27L11 46L0 31L-9 45L-25 27L-13 23Z" fill="#ffefbd"/>
    </>}
    {index !== 2 && <path d="M-14 27L1 53L15 27" stroke="#21565d" strokeWidth="3" fill="none"/>}
    {index === 0 && <path d="M-29 32L-14 58M27 33L15 58" stroke="#f9cb60" strokeWidth="6"/>}
    {index === 1 && <path d="M-36 32L-28 27L23 58H6Z" fill="#ffe4ba"/>}
    <g fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round">
      {reply ? <path d="M-9 2q3 -5 6 0M9 2q3 -5 6 0M-3 10Q3 17 10 9"/> :
        <path d="M-6 0v2M11 0v2M0 11Q4 13 8 10"/>}
      {index === 1 && <><circle cx="-6" cy="1" r="7"/><circle cx="12" cy="1" r="7"/><path d="M1 0h4"/></>}
    </g>
    <ellipse cx="-12" cy="8" rx="4" ry="1.9" fill="#f1745f" opacity=".7"/>
    <ellipse cx="17" cy="8" rx="3.5" ry="1.9" fill="#f1745f" opacity=".7"/>
    <path d="M-43 58Q-33 48 -24 57Q-17 69 -30 66H-41Q-48 66 -43 58" fill={skin}/>
    <g className={reply?'tc-reach':''}>
      <path d="M23 56L36 45L55 57L49 65Z" fill={guests[index].color}/>
      <ellipse cx="55" cy="61" rx="12" ry="6.5" fill={skin}/>
    </g>
    {reply&&<g className="tc-spark" stroke="#fff8bc" strokeWidth="2.5" strokeLinecap="round">
      <path d="M30 -26l4 -9M35 -18l9 -4M37 -10l8 1"/>
    </g>}
  </g>
}

function Tray({cups}) {
  return <>
    <ellipse cx="172" cy="164" rx="141" ry="18" fill="#754726" opacity=".68"/>
    <ellipse cx="172" cy="159" rx="141" ry="19" fill="#744b39"/>
    <ellipse cx="172" cy="157" rx="135" ry="16" fill="#2f7667"/>
    {cups.map((cup,i)=><g className={'tc-arrive tc-n'+i} key={i}>
      <Cup cup={cup} x={84+i*88} y={i===1?166:154} scale={i===1?.92:.78}/>
    </g>)}
    <g className="tc-petals"><Flower x={226} y={176} r={1.3}/><Flower x={208} y={181} r={.68}/></g>
    <Lemon x={44} y={178} angle={10}/>
  </>
}

export default function TeaWindow({cup, index=0, reply=false, cups, closing=false}) {
  const id = 'tc' + useId().replace(/[^a-zA-Z0-9_-]/g,'')
  const label = cups ? (closing?'收摊，末班车经过三杯柠檬茶':'三杯柠檬茶在茶档等候') :
    guests[index].name + (reply?'接过柠檬茶，':'的柠檬茶，') + caption(cup)
  return <svg className={'tc-window'+(closing?' tc-ending':'')} role="img" aria-label={label}
    viewBox="0 0 344 206" xmlns="http://www.w3.org/2000/svg">
    <Evening id={id} end={closing}/>
    {cups?<Tray cups={cups}/>:<>
      <Guest index={index} reply={reply}/>
      <g className={reply?'tc-pass':''}><Cup cup={cup} x={238} y={173} scale={1.23}/></g>
      <path d="M13 160Q42 167 70 160L62 176Q42 182 22 176Z" fill="#e5edd4"/>
      <Lemon x={30} y={154} angle={18}/><Lemon x={48} y={154} r={13} angle={-17}/>
      <path d="M14 160Q42 165 70 160" stroke="#fbf4dd" strokeWidth="5" strokeLinecap="round"/>
      <Flower x={306} y={174} r={1.4}/>
    </>}
  </svg>
}
