const colors=['#dd6757','#efb456','#76b098','#5388a4','#746689','#f6f2e8']

export function Frame({person}){
  return <svg viewBox="0 0 144 66" width="144" height="66" role="img" aria-label={person?'有清晰正脸':'无人空镜'}>
    <path fill="#90c8c7" d="M0 0H144V66H0z"/>
    <path fill="#f8ce87" d="M0 0H118V60H0z"/>
    <path fill="#326074" d="M6 21H56V60H6zM61 21H111V60H61z"/>
    <path fill="#fff2cc" opacity=".4" d="M6 21H32L6 47ZM61 21H99L61 50Z"/>
    <path fill="#eff1cf" d="M0 0H118L124 16H0z"/>
    {[0,1,2,3,4].map(i=><path key={i} fill="#c85344" transform={`translate(${i*25} 0)`} d="M0 0H12l4 16H3z"/>)}
    <path fill="#485858" d="M0 59H144V66H0z"/>
    {person&&<g transform="translate(85 33)">
      <circle r="20" fill="#302b34"/><path d="M-27 33Q-25 8 0 10Q25 8 27 33" fill="#ff8357"/>
      <circle cy="1" r="16" fill="#ffcb99"/><path d="M-17 0Q-19-20 0-18Q17-17 17-2Q10-3 2-11Q-4-4-17 0" fill="#302b34"/>
      <circle cx="-6" cy="1" r="2"/><circle cx="6" cy="1" r="2"/><path d="M-4 8Q0 11 4 8" fill="none" stroke="#933f31" strokeWidth="2"/>
    </g>}
  </svg>
}

function DeskProp({prop,progress}){
  const labels={rights:'©  /  04',sku:'A–D   06',proof:'RGB',invoice:'SZ-48',contract:'Q  /  03',calendar:'FRI   15–17',boxes:'A–H   08',street:'EXT.  04',cost:'¥  26,800',archive:'RAW + PSD'}
  return <g transform="translate(260 303) rotate(-6)">
    <rect x="5" y="6" width="133" height="91" rx="6" fill="#603b38" opacity=".36"/>
    <rect width="133" height="91" rx="6" fill={prop==='archive'?'#9cd1bd':'#fff2d5'}/>
    <text x="11" y="24" fontWeight="bold" fontSize="17" fill="#303942">{labels[prop]}</text>
    {prop==='street'?<g transform="translate(10 29) scale(.78)"><Frame person={progress===0}/></g>
      :prop==='calendar'||prop==='proof'?colors.map((c,i)=><rect key={c} x={12+i%3*37} y={31+Math.floor(i/3)*25} width="33" height="21" fill={prop==='proof'?c:i<progress?'#489781':'#ced3c4'}/>)
      :prop==='sku'||prop==='boxes'?Array.from({length:26},(_,i)=><rect key={i} x={12+i*4} y="37" width={i%3?2:4} height="38" fill="#263745"/>)
      :<path d="M12 36H116M12 48H97M12 60H106M12 72H64" stroke="#b3b4a9" strokeWidth="5"/>}
    {progress>0&&<g transform="translate(112 68) rotate(12)" fill="none" stroke="#ce4e38" strokeWidth="4">
      <circle r="20"/><path d="M-10 0l7 7L11-8"/>
    </g>}
  </g>
}

function Light({x,flip}){
  return <g transform={`translate(${x} 0) scale(${flip?-1:1} 1)`}>
    <path d="M0 95V255M-34 276L0 228L35 276M0 244V284" fill="none" stroke="#222b38" strokeWidth="6"/>
    <rect x="-7" y="178" width="14" height="18" rx="3" fill="#293544"/>
    <g transform="translate(0 96) rotate(22)">
      <path fill="#23313e" d="M-25-14H0L40-54H72V54H40L0 14H-25Z"/>
      <path fill="#445467" d="M-21-9L36-40L45-16L-21 0Z"/>
      <ellipse cx="66" rx="27" ry="54" fill="#fff6de" stroke="#192737" strokeWidth="5"/>
      <path className="st-light" fill="url(#st-beam)" d="M66-50L310-65V128L66 50Q36 0 66-50"/>
    </g>
  </g>
}

export default function Studio({prop,progress=0}){
  return <svg className="st-art" viewBox="0 0 620 422" aria-hidden="true">
    <defs>
      <linearGradient id="st-wall" x2="0" y2="1"><stop stopColor="#304659"/><stop offset="1" stopColor="#739193"/></linearGradient>
      <linearGradient id="st-paper" x2="0" y2="1"><stop stopColor="#d98662"/><stop offset=".69" stopColor="#ffce97"/><stop offset="1" stopColor="#ea996e"/></linearGradient>
      <linearGradient id="st-beam"><stop stopColor="#fffac4" stopOpacity=".36"/><stop offset="1" stopColor="#fff4b3" stopOpacity="0"/></linearGradient>
      <pattern id="st-slats" width="620" height="26" patternUnits="userSpaceOnUse">
        <rect width="620" height="26" fill="#273746"/><path d="M0 1H620" stroke="#4d6476" strokeWidth="3"/>
      </pattern>
    </defs>
    <path fill="url(#st-wall)" d="M0 0H620V422H0z"/>
    <path fill="#fab788" d="M0 18H620V212H0z"/>
    <circle cx="541" cy="71" r="34" fill="#ffe8ad"/>
    <path fill="#9a8983" d="M0 125H33V76H60V140H96V107H142V208H0ZM435 130H536V114H554V151H575V91H620V212H435Z"/>
    <path fill="#526976" d="M0 161H60V150H119V219H0ZM452 216V145H479L502 29L522 144H543V174H587V128H620V220Z"/>
    <path stroke="#2b4050" strokeWidth="9" d="M0 103H620M88 17V219M557 17V219M0 216H620"/>
    <path fill="#697a77" d="M0 243H620V352H0z"/>
    <path fill="url(#st-paper)" d="M149 38H445V206Q445 249 520 288H66Q149 242 149 206Z"/>
    <rect x="133" y="27" width="328" height="16" rx="8" fill="#273344"/>
    <rect x="146" y="29" width="302" height="13" rx="6" fill="#ffcc94"/>
    <path d="M142 34H451" stroke="#fff1cc" strokeWidth="3"/>
    <Light x={54}/><Light x={536} flip/>
    <ellipse cx="304" cy="249" rx="106" ry="15" fill="#ad685c" opacity=".5"/>
    <path fill="#fff1cb" d="M226 183H341V248H226Z"/><path fill="#d59a75" d="M341 183L368 176V239L341 248Z"/>
    <path fill="#fffbe7" d="M226 183L254 176H368L341 183Z"/>
    <g className="st-set">
      <ellipse cx="287" cy="177" rx="39" ry="5" fill="#c78966"/>
      <path d="M283 117V169" stroke="#6a4540" strokeWidth="8"/>
      <path d="M255 175Q258 162 283 162T311 175Z" fill="#206365"/>
      <path d="M228 120A55 55 0 0 1 338 120Z" fill="#267c76"/>
      <path d="M238 109Q242 84 263 78" fill="none" stroke="#79c4a7" strokeLinecap="round" strokeWidth="6"/>
      <ellipse cx="283" cy="120" rx="55" ry="6" fill="#fff2ad"/>
      <path d="M319 145H353L347 179H325Z" fill="#cb593f"/>
      <path d="M337 146Q308 138 310 116Q336 120 337 146Q337 114 368 107Q372 136 337 146" fill="#3c7359"/>
    </g>
    <g transform="translate(179 193)">
      <path d="M-43 104L0 17L44 104M0 17V111" stroke="#1a2530" strokeWidth="8" fill="none"/>
      <rect x="-39" y="-22" width="80" height="53" rx="7" fill="#202b38"/>
      <path d="M-16-20L-10-32H12L18-20" fill="#1a2431"/>
      <rect x="-29" y="-12" width="46" height="31" rx="3" fill="#ecaa77"/>
      <path d="M-21 7A14 14 0 0 1 7 7Z" fill="#397871"/><circle cx="29" cy="-9" r="4" fill="#ff6842"/>
    </g>
    <path fill="#b37457" d="M0 287H620V422H0Z"/><path d="M0 303H620M0 377H620" stroke="#9f604a" strokeWidth="3"/>
    <path d="M122 281V313M73 316H171" stroke="#30394a" strokeWidth="14"/>
    <rect x="18" y="176" width="181" height="116" rx="9" fill="#172635"/>
    <rect x="27" y="185" width="163" height="94" rx="3" fill="#36495a"/>
    <rect x="42" y="192" width="79" height="80" fill="#ffd4a1"/>
    <path fill="#27736b" d="M52 234A29 29 0 0 1 110 234H84V254H97V260H64V254H78V234Z"/>
    {colors.map((c,i)=><rect key={c} x="132" y={195+i*13} width={32+i*3} height="7" rx="2" fill={c}/>)}
    <path d="M48 338H184L203 375H24Z" fill="#283949"/>
    {[0,1,2].map(i=><path key={i} d={`M${53-5*i} ${346+10*i}h${125+10*i}`} stroke="#819092" strokeWidth="6" strokeDasharray="9 3"/>)}
    <DeskProp prop={prop} progress={progress}/>
    <g transform="translate(184 305) rotate(13)">
      <rect width="63" height="57" fill="#232c39" rx="3"/>
      {colors.map((c,i)=><rect key={c} x={6+i%3*18} y={6+Math.floor(i/3)*24} width="15" height="20" fill={c}/>)}
    </g>
    <g>
      <path fill="#e79765" d="M474 205L477 261L504 274L540 257L526 207Z"/>
      <path fill="#ffbc89" d="M453 158Q472 109 523 144L537 206L508 225Q458 247 454 209L441 205L452 186Z"/>
      <path fill="#232835" d="M444 169Q423 130 471 122Q502 95 540 128Q580 157 538 222L514 230L491 188L482 157Z"/>
      <circle cx="500" cy="186" r="13" fill="#f7ae7c"/>
      <path d="M487 178L463 182" stroke="#242736" strokeWidth="4"/>
      <circle cx="455" cy="186" r="12" fill="none" stroke="#23303c" strokeWidth="4"/>
      <path fill="#f1a840" d="M473 231Q513 254 534 223Q614 234 620 293V422H449Q409 289 473 231Z"/>
      <path fill="#ffbb89" d="M483 332L427 367L386 349Q358 336 351 355L376 370L419 401Q460 409 514 362Z"/>
      <path fill="#ffce69" d="M510 251Q459 251 445 339L509 376Q565 283 510 251"/>
      <path fill="#233643" d="M620 285Q580 270 559 309L516 422H620Z"/>
    </g>
    <g className="st-door"><rect width="620" height="422" fill="url(#st-slats)"/><rect x="250" y="374" width="120" height="16" rx="8" fill="#91abae"/></g>
    <rect className="st-flash" width="620" height="422" fill="#fffbea"/>
  </svg>
}
