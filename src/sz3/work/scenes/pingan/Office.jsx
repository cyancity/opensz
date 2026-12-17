import {memo} from 'react'

const towers=[[-12,150,65],[51,206,43],[97,118,58],[159,182,32],[194,200,64],[257,163,52],[306,211,48],[345,93,66],[420,166,45],[465,125,64]]

export default memo(function Office({fixed=false}){
  const signal=fixed?'#63f0ba':'#ff8162'
  return <svg className="pa-office" viewBox="0 0 520 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="pa-night" x2="0" y2="1">
        <stop stopColor="#0c153b"/><stop offset=".6" stopColor="#40569c"/><stop offset="1" stopColor="#fc967f"/>
      </linearGradient>
      <linearGradient id="pa-wood" x2=".25" y2="1">
        <stop stopColor="#855060"/><stop offset="1" stopColor="#261f3a"/>
      </linearGradient>
      <radialGradient id="pa-light"><stop stopColor="#ffc26c" stopOpacity=".8"/><stop offset="1" stopColor="#ffa363" stopOpacity="0"/></radialGradient>
      <pattern id="pa-windows" width="40" height="34" patternUnits="userSpaceOnUse">
        <path fill="#fcd193" d="M3 4h6v3H3zm10 0h6v3h-6zm10 16h6v3h-6z"/>
        <path fill="#83a8df" d="M3 12h6v3H3zm20 0h16v3H23zm10 16h6v3h-6zm-20-8h6v3h-6z"/>
      </pattern>
    </defs>
    <rect width="520" height="640" fill="#10142a"/>
    <path fill="url(#pa-night)" d="M0 0h520v310H0z"/>
    <circle cx="177" cy="103" r="52" fill="url(#pa-light)" opacity=".55"/>
    <circle cx="177" cy="103" r="21" fill="#ffe8b6"/>
    <path stroke="#ffe8b6" strokeWidth="2" strokeDasharray="2 38 4 81" d="M20 85h450M61 55h390M5 120h350"/>
    <path d="M0 136l221-19-114 15 89-3-196 20zm280-24 240-29v11z" fill="#d6b8ef" opacity=".23"/>
    {towers.map(([x,y,w],i)=><g key={x}>
      <path stroke="#1c2750" strokeWidth="3" d={`M${x+w/2} ${y}v-21`}/>
      <circle cx={x+w/2} cy={y-21} r="2" fill="#ff7566"/>
      <rect x={x} y={y} width={w} height={320-y} fill={i%2?'#162144':'#29396b'}/>
      <rect x={x+3} y={y+6} width={w-8} height={314-y} fill="url(#pa-windows)" opacity={i%3===0?.8:.5}/>
      <path stroke="#79dcff" strokeWidth="2" d={`M${x} ${y+4}h${w}`}/>
    </g>)}
    <path fill="#10172f" d="M70 0h12v315H70zm215 0h10v310h-10zm158 0h13v313h-13zM0 247h520v9H0z"/>
    <path fill="#a4c3ff" opacity=".08" d="M88 0h88L0 233v-119zM321 0h23L149 251h-23z"/>
    <path fill="url(#pa-wood)" d="M0 395h520v125H0z"/>
    <path stroke="#b06b65" strokeWidth="5" d="M0 514h520"/>
    <ellipse cx="441" cy="431" rx="136" ry="68" fill="url(#pa-light)"/>
    {/* 两块侧屏向内收，右屏显示实时告警。 */}
    <path fill="#090f21" stroke="#657aab" strokeWidth="3" d="M19 267l139 13v122L19 386zM352 277l121-12v124l-121 13zM132 248h237v148H132z"/>
    <path fill="#142947" d="M25 275l101 10v106L25 380zm351 8 90-10v109l-90 10zM140 256h221v131H140z"/>
    <path stroke="#6be1e1" strokeWidth="3" d="M151 267h39m5 0h10M34 289l46 5"/>
    {Array.from({length:9},(_,i)=><g key={i}>
      <rect x={154+(i%3)*9} y={280+i*11} width={25+i%4*13} height="4" fill={['#e590ab','#8be6ff','#b8a4ff'][i%3]}/>
      <rect x={238+i%2*20} y={280+i*11} width={70-i%4*10} height="4" fill={i===2?signal:'#427598'}/>
      <path d={`M35 ${304+i*8}l${40+i%3*15} 5`} stroke={i%4===1?signal:'#4d88aa'} strokeWidth="3"/>
    </g>)}
    <circle className="pa-led" cx="391" cy="301" r="5" fill={signal}/>
    <path d="M386 365l71-7m-71-15 71-7m-71-15 71-7" stroke="#315273"/>
    <path fill="none" stroke={signal} strokeWidth="3" d={fixed?'M386 355l14-4 13 3 16-5 12 2 16-4':'M386 358l12-5 9 3 9-27 8 18 12-38 11 22 10-27'}/>
    <path fill="#0b132b" d="M88 392h12v22h25v6H65v-6h23zm316 0h11v20h19v5h-50v-5h20zM146 429h181l18 32H126z"/>
    <path stroke="#577b9d" strokeWidth="4" strokeDasharray="8 3" d="M148 436h173m-177 8h181m-189 8h196"/>
    {/* 台灯、咖啡与便签 */}
    <path d="M490 421l17-156-72-55" fill="none" stroke="#111832" strokeWidth="10"/>
    <circle cx="506" cy="265" r="10" fill="#eb9774"/>
    <path d="M448 240l-94-23q24-49 67-33 29 9 27 56" fill="#f99363"/>
    <path fill="#ffe3a4" d="M361 219q30 39 79 19z"/>
    <circle cx="399" cy="233" r="84" fill="url(#pa-light)"/>
    <ellipse cx="420" cy="461" rx="43" ry="8" fill="#4b3144"/>
    <path d="M438 433q26-5 14 12l-14 4" fill="none" stroke="#ffdaac" strokeWidth="6"/>
    <path d="M401 424h40l-4 34q-17 7-32 0z" fill="#ffcf95"/>
    <ellipse cx="421" cy="425" rx="19" ry="4" fill="#633b40"/>
    <path className="pa-steam" d="M416 417q7-6 0-12t1-13m10 26q-6-6 1-15" stroke="#ffe6c4" opacity=".6" fill="none" strokeWidth="3"/>
    <path d="M374 476l43 5-9 17-48-6zM34 428l47-3 12 23-51 6z" fill="#fcc675"/>
    {/* 背对镜头的夜班工程师 */}
    <path d="M126 498q-5-60 57-84l26-18h54l33 16q45 6 64 36l10 59-36 57H122" fill="#245872" stroke="#71cec9" strokeWidth="4"/>
    <path d="M285 416q51 24 40 98l35-31-1-34q-22-29-74-33" fill="#397c88"/>
    <path d="M360 448q8-14 17-10t9 20l-24 3" fill="#ffb083"/>
    <path d="M204 379h62v48h-62z" fill="#c67566"/>
    <path d="M173 417q21-22 42-10t58-3q35-6 39 32l-56 51-80-41z" fill="#3a8d97"/>
    <path d="M180 426q50 37 115-7l-37 46z" fill="#1e425f"/>
    <path d="M186 358q-21-49 7-68l-14-6 39-3-8-11 40 8q47 0 44 62l-9 36-22 22-57-7z" fill="#10152c" stroke="#638ac1" strokeWidth="3"/>
    <path d="M270 293q29 10 21 51l-7-26z" fill="#ec9576"/>
    <path d="M185 349q-5-66 51-66t55 63" stroke="#8296c1" strokeWidth="8" fill="none"/>
    {[177,275].map(x=><rect key={x} x={x} y="336" width="22" height="38" rx="10" fill="#303455" stroke="#f3a171" strokeWidth="4"/>)}
    <path d="M99 640l2-122q1-45 47-46h138q42 0 41 46l-4 122" fill="#10172e" stroke="#374067" strokeWidth="6"/>
    <path stroke="#283253" strokeWidth="8" d="M138 507h148m-149 18h148m-150 18h148"/>
  </svg>
})
