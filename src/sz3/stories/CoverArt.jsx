function City(){
  return <path d="M0 66V37h9V29h4V26h3v3h5v10h7V21h8v12h7V17h3v-4h7v4h3v26h6V31h7v-4h5v4h6v-6l4-1 2-15 2 15 4 1v9h7V20h12v15h9v31" fill="#56788b" opacity=".42"/>
}
function Morning(){
  return <>
    <rect width="120" height="84" fill="#ffc391"/>
    <circle cx="82" cy="29" r="18" fill="#fff5d9"/>
    <City/>
    <path d="M0 47h120v37H0" fill="#487575"/>
    <path d="M0 51h120v27H0" fill="#395165"/>
    <path d="M0 68h120" stroke="#fcdfa2" strokeDasharray="15 6" strokeWidth="1.2"/>
    <g fill="#103a43"><path d="M21 36h31c3 0 5 12 5 15v9H17V40q0-4 4-4"/>
      <circle cx="25" cy="59" r="4"/><circle cx="48" cy="59" r="4"/></g>
    <path d="M20 37h32l2 3H19zM17 51h40v7H17" fill="#7af0cc"/>
    <path d="M20 42h8v7h-8zm10 0h8v7h-8zm13 0h10l2 7H43" fill="#bae1dc"/>
    <path stroke="#1d3941" strokeWidth="2" d="M9 61V28h8m-3 1v6"/>
    <g stroke="#fff5d9" strokeWidth="2.8" strokeLinecap="round">
      {[4,10,6,15,8,4,10,4,2,7].map((h,i)=><path key={i} d={'M'+(66+i*5)+' '+(53-h)+'v'+(2*h)}/>)}
    </g>
  </>
}
function Curtain(){
  return <>
    <rect width="120" height="84" fill="#243665"/><circle cx="93" cy="19" r="12" fill="#ffeab5"/>
    <City/>
    <path d="M27 10L4 75h107ZM86 10L98 75H18Z" fill="#e9d8ac" opacity=".34"/>
    <path d="M0 60h120v25H0" fill="#19274a"/>
    <path d="M12 54h96v7H12zM26 47h68v6H26zM40 42h40v4H40z" fill="#f8b887"/>
    <path d="M52 15a4 4 0 1 0 1 0M49 40l4-15 4 8 5 6m-17-9 8-5 7-3" strokeWidth="3.2" stroke="#1c233d" fill="#1c233d" strokeLinecap="round"/>
    <path d="M6 66h108M18 72h84" stroke="#99b4d4" strokeOpacity=".64"/>
  </>
}
function Petal(){
  return <>
    <rect width="120" height="84" fill="#e9af95"/>
    <path d="M0 70V34Q60-13 120 34v36Z" fill="#ffefce"/>
    <path d="M0 70h120v14H0" fill="#dc8865"/>
    <path d="M58 55Q19 50 17 22q23-5 41 33M66 61Q87 12 103 31Q89 59 66 61" fill="#397e68"/>
    {[[58,24],[77,35],[43,38]].map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
      {[0,60,120,180,240,300].map(a=><ellipse key={a} cx="0" cy="7" rx="6" ry="9" fill={['#ec6457','#fa9679','#b4415d'][i]} transform={'rotate('+a+')'}/>)}
      <circle r="4" fill="#ffeeb0"/>
    </g>)}
    <path d="M53 79 28 45l39 9 28-8-25 33" fill="#99ddc2"/>
    <path d="M53 79 28 45l39 9Z" fill="#34796a"/>
    <path d="m46 61 30 4" stroke="#ffede1" strokeWidth="4"/>
  </>
}
function Trail(){
  return <>
    <rect width="120" height="84" fill="#cae8b8"/>
    <path d="M0 44h120M26 0v84M71 0v84M0 74h120M0 14h120" fill="none" stroke="#fff1d9" strokeWidth="6"/>
    <path d="m0 48q37 28 72-1t48-17v17Q80 78 48 72T0 63" fill="#66c5de"/>
    <path d="M11 74h15V14h46v29h31" fill="none" stroke="#16675f" strokeWidth="3" strokeDasharray="6 3"/>
    <circle cx="11" cy="74" r="6" fill="#16675f"/>
    <path d="M103 46Q82 25 92 16q9-9 19 0t-8 30" fill="#ff714d"/><circle cx="102" cy="22" r="5" fill="#fff"/>
  </>
}
function Gate(){
  return <>
    <rect width="120" height="84" fill="#f5a675"/>
    <circle cx="79" cy="30" r="16.5" fill="#ffedaa"/>
    <path fill="#f48c66" d="M0 33h20l14 8 10-5 17 7h59v41H0"/>
    <City/>
    <path fill="#0d4050" d="M0 53h120v31H0"/>
    <path d="M0 72h120" stroke="#91c8ae" strokeWidth="2"/>
    <path fill="#2a6473" d="M10 56V39l13-2 23-12 6-6 6 6 24 12 13 2v17"/>
    <path d="M9 39q26-4 43-20 18 16 43 20M15 41v16h74V41" stroke="#ffeed6" strokeWidth="3" fill="none"/>
    <path d="M21 42v12m8-14v14m8-17v17m30-17v17m8-13v13m8-11v11" stroke="#aadccf" strokeWidth="3"/>
    <path fill="#102d43" d="M43 43h18v13H43"/>
    <path fill="#ffd986" d="M46 45h5v10h-5zm7 0h5v10h-5z"/>
    <path d="M31 61h42m-49 5h54" stroke="#66bbb3" strokeWidth="2.5"/>
    <path stroke="#fff6d0" strokeWidth="3" d="M93 34v40"/>
    <rect x="78" y="20" width="30" height="25" rx="4" fill="#007e74" stroke="#fff6d0" strokeWidth="2"/>
    <path fillRule="evenodd" fill="#fff6d0" d="M86 25h7a8 8 0 0 1 0 16h-7zm4 3v10h3a5 5 0 0 0 0-10z"/>
    <path d="M63 85 36 78l5-8 28 7m6 6 4-5 18 5" fill="#e6a372"/>
  </>
}
function LemonTea(){
  return <>
    <rect width="120" height="84" fill="#ffce83"/>
    <path d="M0 45 63 0h57v84H0" fill="#ffe7aa"/>
    <path d="M14 36Q11 9 35 6q5 11-2 20 10-8 22-3Q40 42 14 36" fill="#519762"/>
    <path d="m0 56 120-13v41H0" fill="#68b59a"/>
    <path d="m0 79 120-24v29H0" fill="#12665f"/>
    <ellipse cx="64" cy="71" rx="43" ry="6" fill="#13403d" opacity=".45"/>
    <g transform="rotate(8 69 38)">
      <path d="M76 27 82 6" stroke="#197774" strokeWidth="5" strokeLinecap="round"/>
      <path d="M46 22h45l-6 46q-2 7-33 3Z" fill="#fff9e1"/>
      <path d="M50 28h37l-5 38q-13 3-27 2Z" fill="#e89432"/>
      <path d="M53 29h12v9H53zm15 1h12v10H68zm-8 11h10v8H60z" fill="#ffe7af"/>
      <path d="M50 42h37l-2 16H52z" fill="#1e8275"/>
      <path d="M49 22h40" stroke="#fff9e1" strokeWidth="9" strokeLinecap="round"/>
      <path d="M49 26h40" stroke="#954719" strokeOpacity=".35" strokeWidth="2"/>
      <path d="M65 54q-6-9 8-9 4 10-8 9" fill="#ffe493"/>
    </g>
    <g transform="translate(35 58)">
      <circle r="17" fill="#fffad6" stroke="#618e39" strokeWidth="3"/>
      {Array.from({length:8},(_,i)=><path key={i} d="M-4-13Q0-15 4-13L0-3Z" fill="#f2b725" transform={'rotate('+45*i+')'}/>)}
    </g>
    <path d="M99 12v11m-5-5h10M19 44v9m-4-4h8" stroke="#fffaf0" strokeWidth="2.4" strokeLinecap="round"/>
  </>
}
const covers={soundwalk:Morning,cardstage:Curtain,flower:Petal,narrative:Gate,teaclose:LemonTea}
export default function CoverArt({kind}){
  const Illustration=covers[kind]??Trail
  return <svg viewBox="0 0 120 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <Illustration/>
  </svg>
}
