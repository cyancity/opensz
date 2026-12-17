// 深南大道沿线，画幅 800 × 520。
function Grove({x,y,s=1}){
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-10 0L-6-117 -57-176 -9-140 0-224 10-139 70-191 9-110 12 0" fill="#684939"/>
    <path d="M-101-157Q-144-196-95-217Q-97-266-44-253Q-5-311 40-253Q108-271 93-219Q150-199 99-157L22-170 -18-183Z" fill="#176557"/>
    <path d="M-112-208Q-126-247-80-242Q-55-303-11-273Q22-316 55-262Q105-276 110-225Q72-236 52-201Q17-239-19-211Q-58-238-112-208" fill="#4e975d"/>
    <path d="M-77-246Q-63-286-23-274Q12-315 52-260Q17-271 4-246Q-41-263-77-246" fill="#a5c957"/>
  </g>
}

function Walker({x,y,s=1}){
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse rx="35" ry="5" fill="#304851" opacity=".25"/>
    <path d="M-8-60L-18-5H-8L3-41 15-6H27L14-62" fill="#203b51"/>
    <path d="M-19-5H-4M14-5H32" stroke="#fff5df" strokeWidth="9" strokeLinecap="round"/>
    <path d="M-14-55L-10-95Q6-112 16-88L19-53Z" fill="#fc994f"/>
    <rect x="-24" y="-93" width="19" height="36" rx="7" fill="#115268"/>
    <path d="M8-84L17-69 33-80" stroke="#f8bc85" strokeWidth="9" fill="none" strokeLinecap="round"/>
    <circle cy="-108" r="14" fill="#ffcf95"/>
    <path d="M-6-99Q-22-104-14-120Q0-135 15-114H3Z" fill="#263948"/>
    <path d="M-17-114Q-16-135 9-124L21-114" fill="#fff5df"/>
  </g>
}

function City({index}){
  return <>
    <defs>
      <linearGradient id="sv-sky" x2="0" y2="1"><stop stopColor="#70c4dd"/><stop offset="1" stopColor="#fff2cf"/></linearGradient>
      <pattern id="sv-glass" width="15" height="13" patternUnits="userSpaceOnUse"><rect width="12" height="10" fill="#4088a0"/></pattern>
    </defs>
    <rect width="800" height="520" fill="#f3dcb8"/>
    <rect width="800" height="265" fill="url(#sv-sky)"/>
    <circle cx="595" cy="81" r="52" fill="#fff4c5"/>
    <path fill="#fff9ea" opacity=".85" d="M50 102Q84 92 110 96Q135 51 166 87Q208 85 212 98L296 102ZM442 71L505 64Q542 22 575 60Q604 55 629 71Z"/>
    <g transform={`translate(${-index*54} 0)`}>
      {[112,154,87,134,104,161,91,143,77,125,167,91,145,122].map((y,i)=>
        <g key={i} transform={`translate(${i*77} ${y})`}>
          <rect width="70" height="190" fill={i%2?'#9cccd4':'#77acbf'}/>
          <rect x="6" y="8" width="57" height="165" fill="url(#sv-glass)" opacity=".55"/>
          <path d="M0 0H16V170H0Z" fill="#d3f2e3" opacity=".6"/>
        </g>)}
      <path d="M334 254L364 86 385 20 405 86 436 254Z" fill="#34708b"/>
      <path d="M340 252L366 86 385 20 385 252Z" fill="#bfe1dd"/>
      <path d="M366 86L385 20 359 252H348Z" fill="#60a5be"/>
    </g>
    {index>=2&&<g>
      <path fill="#f8ebca" d="M70 161H727V249H70Z"/>
      <path fill="url(#sv-glass)" d="M80 176H720V237H80Z"/>
      <path fill="#c85934" d="M294 116H353V243H294Z"/>
      <path fill="#e5aa37" d="M447 116H506V243H447Z"/>
      <path fill="#30556a" d="M17 118Q298 199 400 114Q513 199 783 118L725 165Q477 203 400 146Q307 205 76 165Z"/>
      <path fill="none" stroke="#f9edcf" strokeWidth="10" d="M17 118Q298 199 400 114Q513 199 783 118"/>
    </g>}
    {[28,92,178,603,685,775].map(x=><Grove key={x} x={x} y={248} s={.39+x%4*.05}/>)}
    <path fill="#57895a" d="M0 226H800V247H0Z"/>
    <path fill="#f4dbb6" d="M0 249H800V265H0Z"/>
    <path fill="#596b79" d="M0 265H800V409H0Z"/>
    <path stroke="#fff5da" strokeDasharray="74 58" strokeWidth="6" d="M0 334H800"/>
    <path stroke="#ffca55" strokeWidth="5" d="M0 385H800"/>
    <path stroke="#ceae90" strokeWidth="3" d="M0 469H800M185 410L106 520M335 410L290 520M473 410L510 520M613 410L722 520"/>
    <path fill="#adb0a1" d="M0 395H800V409H0Z"/>
    <path fill="#fef2da" d="M0 395H800V402H0Z"/>
    <path fill="#886940" opacity=".18" d="M0 428L800 495V520H0Z"/>
  </>
}

function Stop({phase}){
  return <>
    <path d="M35 447V127H526V447M222 447V127" stroke="#25485b" strokeWidth="15" fill="none"/>
    <rect x="42" y="141" width="474" height="234" fill="#ddfcf5" opacity=".55"/>
    <path d="M0 138L24 97H513L566 138Z" fill="#198278"/>
    <path d="M0 138H566" stroke="#113f50" strokeWidth="16"/>
    <rect x="52" y="169" width="153" height="220" rx="5" fill="#153e50"/>
    <rect x="62" y="179" width="133" height="200" fill="#f89868"/>
    <circle cx="128" cy="253" r="46" fill="#ffe69e"/>
    <path fill="#187783" d="M62 335L99 278 143 309 195 249V379H62Z"/>
    <text x="129" y="218" fontSize="26" fill="#20374a" textAnchor="middle">湾区漫游</text>
    <path d="M248 409H364M267 412V449M349 412V448" stroke="#38495a" strokeWidth="14"/>
    <Walker x={293} y={464} s={1.65}/>
    <rect x="476" y="337" width="24" height="131" fill="#214253"/>
    <rect x="371" y="133" width="236" height="243" rx="13" fill="#fff9df" stroke={phase?'#ffb839':'#163f4a'} strokeWidth="8"/>
    <path fill="#066456" d="M378 144H600V209H378Z"/>
    <rect x="394" y="155" width="35" height="37" rx="6" stroke="white" strokeWidth="4" fill="none"/>
    <path stroke="white" strokeWidth="5" d="M396 177H427M401 193V200M421 193V200"/>
    <text x="517" y="189" textAnchor="middle" fontSize="35" fill="white">投资大厦</text>
    <text x="489" y="262" textAnchor="middle" fontSize="44" fill="#164655">深南大道</text>
    {[293,324,355].map((y,i)=><g key={y}>
      <text x="392" y={y} fill="#11635e" fontSize="21">{['101','113','204'][i]}</text>
      <path d={`M449 ${y-8}h131`} stroke="#167172" strokeWidth="4"/>
      {[455,486,517,548,579].map(x=><circle key={x} cx={x} cy={y-8} r="6" fill={x===486?'#f67841':'#167172'}/>)}
    </g>)}
    <path d="M658 333H758L749 446H667Z" fill="#247f79"/>
    <rect x="651" y="325" width="114" height="34" rx="9" fill="#1a4255"/>
    <path stroke="#bee5d3" strokeWidth="7" d="M667 342H700M717 342H750"/>
  </>
}

function Guide({phase}){
  return <>
    <path d="M226 441V187M485 436V155" stroke="#374f5c" strokeWidth="16"/>
    <rect x="94" y="133" width="264" height="123" rx="8" fill="#14619a" stroke={phase?'#ffc251':'white'} strokeWidth="6"/>
    <text x="110" y="211" fontSize="36" fill="#fff">市民广场 →</text>
    <Grove x={42} y={441} s={1.56}/>
    <path d="M52 128L145 172 209 147" fill="none" stroke="#724934" strokeWidth="11"/>
    {[[147,162],[189,155],[171,191],[107,184],[132,207],[210,140]].map(([x,y],i)=>
      <path key={x} transform={`translate(${x} ${y}) rotate(${i*24})`} fill={i%2?'#6ca944':'#277952'} d="M0 0Q0-41 46-29Q34 7 0 0Q-28 39-43 0Q-17-18 0 0"/>)}
    <rect x="447" y="95" width="76" height="175" rx="24" fill="#152f40"/>
    {[133,183,233].map(y=><circle key={y} cx="485" cy={y} r="20" fill={y===233?'#4dedac':'#365467'}/>)}
    <path d="M674 320V456" strokeWidth="16" stroke="#264959"/>
    <rect x="592" y="255" width="164" height="117" rx="8" fill="#ab5035" stroke="#fff6d9" strokeWidth="6"/>
    <text x="674" y="324" fill="white" textAnchor="middle" fontSize="31">服务台</text>
    <Walker x={567} y={456} s={1.08}/>
    <circle cx="720" cy="76" r="56" fill="#183d50"/>
    <text x="720" y="68" fontSize="30" textAnchor="middle" fill="white">北</text>
    <path fill="#ffb74d" d="M720 75L738 112 720 103 702 112Z"/>
  </>
}

function Crossing({phase}){
  return <>
    <path fill="#596b79" d="M258 265H542L606 395H194Z"/>
    {Array.from({length:7},(_,i)=><path key={i} fill="#fff9de" d={`M${271+i*38} 265h24L${228+i*55+37} 395h-37Z`}/>)}
    <path d="M302 395H506L562 477H246Z" fill="#a78d77"/>
    <path d="M328 395H480L514 477H294Z" fill="#fff3d7"/>
    <path d="M317 455H492M326 432H483M334 410H475" stroke="#d5bda2" strokeWidth="6"/>
    <path stroke="#eeb345" strokeWidth="23" strokeDasharray="6 5" d="M337 485H475"/>
    <Walker x={246} y={254} s={.68}/>
    <Grove x={738} y={433} s={1.36}/>
    <path d="M584 398Q625 328 702 372Q750 341 800 374V416H586Z" fill="#498753"/>
    {[608,645,688,731,768].map(x=><circle key={x} cx={x} cy={375+x%26} r="11" fill="#ff8a75"/>)}
    <path d="M576 397H800V467H587Z" fill="#ba6346"/>
    <path d="M577 403H800" stroke="#f79964" strokeWidth="16"/>
    {phase>0&&<circle cx="405" cy="395" r="20" fill="#ffbd36" stroke="#152f40" strokeWidth="9"/>}
    {phase>=2&&<g>
      <path d="M405 395V265" stroke="#17384b" strokeWidth="34"/>
      <path d="M405 395V265" stroke="#ffc345" strokeWidth="24"/>
      <path d="M401 395V265" stroke="#17384b" strokeWidth="16" strokeDasharray="3 7.83"/>
      {[0,6,12].map(n=><g key={n} transform={`translate(430 ${395-n*130/12})`}>
        <rect y="-23" width="107" height="46" rx="8" fill="#123949"/>
        <text x="54" y="11" fontSize="32" textAnchor="middle" fill="white">{n} 米</text>
      </g>)}
    </g>}
  </>
}

function MapSheet({removed}){
  return <>
    <Walker x={736} y={387} s={1.25}/>
    <path d="M0 401H800V520H0Z" fill="#99573b"/>
    <g className="sv-map">
      <rect x="80" y="193" width="640" height="320" rx="15" fill="#204458"/>
      <rect x="93" y="205" width="614" height="295" rx="6" fill="#fff6dd"/>
      <text x="132" y="253" fontSize="30" fill="#183b47">步行足迹</text>
      <path d="M361 242h56" stroke="#138479" strokeWidth="9"/>
      <text x="430" y="253" fill="#124d4a" fontSize="28">已走</text>
      <path d="M535 242h56" stroke="#ac6547" strokeDasharray="12 6" strokeWidth="7"/>
      <text x="603" y="253" fill="#8e472f" fontSize="28">未走</text>
      <path d="M165 335H623" stroke="#138479" strokeWidth="13"/>
      {[165,397,623].map((x,i)=><g key={x}>
        <circle cx={x} cy="335" r="16" stroke="#138479" strokeWidth="9" fill="white"/>
        <text x={x} y="308" textAnchor="middle" fontSize="29" fill="#164553">{['公交站','益田路口','市民广场'][i]}</text>
      </g>)}
      {[397,623].map((x,i)=><g key={x} opacity={removed.includes(i*2+1) ? .34 : 1}>
        <path d={`M${x} 355v75`} stroke="#ac6547" strokeDasharray="13 7" strokeWidth="8"/>
        <text x={x} y="470" fontSize="30" textAnchor="middle" fill="#8e472f">{i?'商场':'地铁口'}</text>
      </g>)}
      <path d="M144 454l100-70 10 15-101 69-27 6Z" fill="#e89b39"/>
    </g>
  </>
}

function Bus(){
  return <g className="sv-bus">
    <rect x="0" y="130" width="800" height="280" rx="32" fill="#0a827b"/>
    <rect x="0" y="142" width="800" height="154" rx="23" fill="#153a50"/>
    {[14,167,320,473,626].map(x=><path key={x} transform={`translate(${x} 155)`} fill="#86c6d0" d="M0 0H137V125H0Z"/>)}
    <path fill="#ffedca" d="M0 322Q400 454 800 314V366Q400 463 0 350Z"/>
    {[141,653].map(x=><circle key={x} cx={x} cy="406" r="40" fill="#86a0a5" stroke="#172f40" strokeWidth="23"/>)}
  </g>
}

export default function Street({index,phase=0,intro=false,removed=[]}){
  return <svg viewBox="0 0 800 520" aria-hidden="true" fontWeight="bold">
    <City index={index}/>
    {index===0&&<Stop phase={phase}/>}
    {index===1&&<Guide phase={phase}/>}
    {index===2&&<Crossing phase={phase}/>}
    {index===3&&<MapSheet removed={removed}/>}
    {intro&&index<3&&<Bus/>}
  </svg>
}
