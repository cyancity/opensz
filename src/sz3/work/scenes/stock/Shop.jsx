const row = Array.from({length:8}, (_,i)=>i)

export function Milk({bad=false, fresh=false}) {
  const blue = fresh ? '#168976' : '#2874af'
  return <svg width="66" height="100" viewBox="0 0 66 100" aria-hidden="true">
    <path fill="#fffef3" stroke="#b6d7d5" d="M3 23 14 9h37l12 14v70l-16 5H3Z"/>
    <path fill="#c0e3ec" d="M14 9h37l12 14H3Zm33 14h16v70l-16 5Z"/>
    <path fill={blue} d="M13 3h39v8H13ZM3 64q15-14 30 0t30-5v34l-16 5H3Z"/>
    <path fill="#143d58" opacity=".28" d="M47 23h16v70l-16 5Z"/>
    <path fill={blue} d="M25 27q-14 16 0 16t0-16Z"/>
    <text x="25" y="57" fontWeight="900" fontSize="16" textAnchor="middle" fill={blue}>鲜奶</text>
    <text x="25" y="86" fontWeight="bold" fontSize="10" textAnchor="middle" fill="white">250 mL</text>
    {bad&&<g fill="#ff7048"><path d="m42 3-9 13 7 1-8 18 17-21-8-2 8-9Z"/><path d="M56 33q-15 21 0 21t0-21"/></g>}
  </svg>
}

function Cabinet({x}) {
  return <g transform={`translate(${x} 7)`}>
    <rect width="202" height="183" rx="8" fill="#244659"/>
    <rect x="7" y="7" width="188" height="169" rx="5" fill="#82b5c2"/>
    <rect x="9" y="9" width="184" height="7" fill="#edffff"/>
    {[28,83,138].map((y,k)=><g key={y} transform={`translate(0 ${y})`}>
      {row.map(i=><g key={i} transform={`translate(${16+i*22} 0)`}>
        <path d="M4 0h9v8l4 5v24H0V13l4-5Z" fill={['#faf5d7','#ffad57','#d8fcf2'][(k+Math.floor(i/4))%3]}/>
        <path d="M3 0h11v5H3ZM0 16h17v14H0Z" fill={['#4981aa','#d9684b','#138775'][k]}/>
      </g>)}
      <path fill="#def6ed" d="M7 37h188v7H7Z"/><path fill="#ffd365" d="M24 37h25v7H24Zm92 0h25v7h-25Z"/>
    </g>)}
    <path fill="white" opacity=".17" d="M65 7h40L36 176H7v-20Zm70 0h15L81 176H66Z"/>
    <path stroke="#244659" strokeWidth="6" d="M101 6v172"/>
  </g>
}

export function Counter({index}) {
  return <svg className="stk-counter" viewBox="0 0 800 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="800" height="200" fill="#ffe1ac"/>
    <path fill="#ecaa83" d="M0 180V68h50v34h50V30h80v90h55V71h45v109Z"/>
    <circle cx="170" cy="45" r="29" fill="#fff9c5"/>
    <path fill="#f7f0da" d="M0 0h800v24H0Zm89 0h12v168H89Zm198 0h513v177H287Z"/>
    <path fill="#209280" d="M0 98h287v14H0Z"/>
    <Cabinet x={304}/><Cabinet x={518}/><Cabinet x={732}/>
    <g transform="translate(268 10)">
      <path fill="#234052" d="M-45 95q-8-89 45-85t46 89Z"/>
      <path fill="#1c8075" d="M-70 164q-3-68 70-68t70 68Z"/>
      <path fill="#ffba84" d="M-13 86h26v21l-13 13-13-13Z"/>
      <rect x="-38" y="26" width="76" height="73" rx="33" fill="#ffcca0"/>
      <path fill="#23364d" d="M-38 63V26h76v38L12 40Q0 60-38 63"/>
      <path fill="#16a088" d="M-42 40Q-41 4 0 4t42 36Z"/>
      <path fill="#ffcf64" d="M-45 37h89q-4 12-50 10t-39-10"/>
      <circle cx="-13" cy="69" r="3"/><circle cx="16" cy="69" r="3"/>
      <path d="M-5 80q7 7 14 0" fill="none" stroke="#863f39" strokeWidth="2.5" strokeLinecap="round"/>
      <path fill="#fff6d4" d="M15 124h26v13H15Z"/>
    </g>
    <path fill="#f7c590" d="M0 168h800v32H0Z"/>
    <path fill="#bf804c" d="M0 192h800v8H0Z"/>
    <g fill="#234052"><path d="M115 135h25v38h40v9H75v-9h40Z"/><rect x="55" y="78" width="138" height="80" rx="7"/></g>
    <rect x="62" y="85" width="124" height="66" rx="4" fill="#146963"/>
    <text x="124" y="113" textAnchor="middle" fill="#e2fff0" fontSize="18" fontWeight="bold">好邻居</text>
    <text x="124" y="138" textAnchor="middle" fill="#ffdd75" fontSize="15">早班 · 0{index+1}</text>
    <g className="stk-cargo">
      {[0,1,2,3,4,5].map(i=><g key={i} transform={`translate(${438+i*39} 84) scale(.59)`}><Milk fresh={i>2}/></g>)}
      <rect x="423" y="130" width="262" height="54" rx="5" fill="#117467"/>
      <path stroke="#41b49b" strokeWidth="8" d="M415 130h278"/>
      <text x="554" y="165" fill="#fff8da" fontSize="21" fontWeight="bold" textAnchor="middle">鲜奶 · 冷藏</text>
    </g>
  </svg>
}

function Arrival() {
  return <svg viewBox="0 0 800 330" aria-hidden="true">
    <rect width="800" height="330" fill="#ffdbac"/>
    <circle cx="171" cy="114" r="70" fill="#fff8c3"/>
    <path fill="#e8ad91" d="M0 250V90h78v92h60v-49h87L252 9l29 127h77v114Z"/>
    <path fill="#627d87" d="M0 270h800v60H0Z"/>
    <path fill="#ffedb8" d="M0 309h151v6H0Zm210 0h222v6H210Zm280 0h240v6H490Z"/>
    <rect x="323" y="25" width="477" height="245" fill="#fffae0"/>
    <rect x="311" y="32" width="489" height="55" fill="#108575"/>
    <path stroke="#ffae40" strokeWidth="8" d="M311 92h489"/>
    <text x="554" y="72" textAnchor="middle" fill="white" fontSize="37" fontWeight="900">好邻居便利店</text>
    <rect x="337" y="109" width="451" height="152" fill="#334e62"/>
    {[350,539,668].map(x=><g key={x} transform={`translate(${x} 139) scale(.63)`}><Cabinet x={0}/></g>)}
    {[-1,1].map(d=><g key={d} className="stk-door" style={{'--slide':d*81+'px'}}>
      <rect x={d<0?477:564} y="110" width="87" height="154" fill="#92d9e4" fillOpacity=".81" stroke="#315867" strokeWidth="5"/>
      <rect x={d<0?477:564} y="187" width="87" height="15" fill="#168975"/>
    </g>)}
    <g className="stk-truck">
      <rect x="35" y="122" width="243" height="147" rx="8" fill="#fffaf0"/>
      <path fill="#12897e" d="M35 234h243v31H35Zm249-62h73l50 58v47H284Z"/>
      <path fill="#305163" d="M297 184h54l34 43h-88Z"/>
      <path fill="#fff59b" d="M389 242h18v14h-18Z"/>
      <g transform="translate(57 139) scale(.82)"><Milk/></g>
      <text x="124" y="195" fontSize="30" fill="#12645d" fontWeight="bold">每日鲜送</text>
      {[94,335].map(x=><g key={x}><circle cx={x} cy="273" r="28" fill="#22374a"/><circle cx={x} cy="273" r="14" fill="#bfcbd0"/></g>)}
    </g>
  </svg>
}

export function Intro({scene:{index,step}}) {
  return <div className="stk-film">
    {index===0?<Arrival/>:<Counter index={index}/>}
    <small>好邻居便利店　/　早班 0{index+1}</small>
    <h2>{step.title}</h2>
    <p>{['送货车到了！先看看这批鲜奶有没有漏液。','司机等着签单，记得扣掉退回的鲜奶。','第一批客人快到了，按剩余保质期整理冷柜。'][index]}</p>
  </div>
}

export function Outro({scene,result}) {
  return <div className="stk-film">
    <Counter index={scene.index}/>
    <small>{result.bonus?'✓ 一次做对':'✓ 已完成'}　/　早班 0{scene.index+1}</small>
    <h2>{result.title}</h2><p>{result.note}</p>
  </div>
}

