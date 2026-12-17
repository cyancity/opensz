import { useId } from 'react'

const skies = [
  ['#273e64','#5e7593','#172940'],
  ['#896dbe','#ffad91','#ffd489'],
  ['#47b6bc','#cce6bd','#ffdc85'],
  ['#ec7787','#ffc692','#f7e3a4'],
  ['#536ac1','#a3ace9','#ffd79e'],
]

function City({ ink = '#25344d', alpha = .5 }) {
  return <path fill={ink} opacity={alpha}
    d="M0 67V42H7V38H16V53H20V34H31V49H36V43H52V56H64V38H69V35H74V55H84V47H91V55H103V37H114V42H124V50H130V41H138V29H145V32H150V48H154V38H164V79H0Z"/>
}

function Roof() {
  return <>
    <circle cx="53" cy="32" r="16" fill="#fff4bf"/>
    <City ink="#674f78" alpha=".33"/>
    <path d="M0 65V35H13V41H20V55H27V48H39V61H51V46H62V57H67V40H82V53H94V60H113V42H123V30H137V51H146V47H164V78H0Z" fill="#5c557c"/>
    <path d="M93 63L94 36L101 6L109 36L110 63Z" fill="#333756"/>
    <path d="M101 7L105 36L105 62H108L107 36ZM101 7L96 36L95 62H98L98 36Z" fill="#afa0bb"/>
    <path d="M94 38H108M94 47H109M94 56H109" stroke="#eed1b7" opacity=".66"/>
    <path d="M2 46H10M69 46H79M69 50H77M125 35H134M125 39H134M125 43H134M32 53H37" stroke="#ffe393" strokeWidth="1.4"/>
    <path d="M0 57V80L164 77V58H150V56H139V65H120V60H100V68H74V57H61V62H44V54H24V65H14V57Z" fill="#353355"/>
    <path d="M25 16Q35 21 47 16T62 14M12 24Q19 28 30 23T42 21M121 18Q128 22 138 18T153 15"
      fill="none" stroke="#fff7dc" opacity=".87" strokeWidth="1.4" strokeLinecap="round"/>
    <path d="M0 83L164 76V96H0Z" fill="#141f3a"/>
    <path d="M0 72L164 67M12 72V86M46 71V83M80 70V81M114 69V80M148 68V78"
      stroke="#222743" strokeWidth="2.7"/>
    <path d="M0 70L164 65" stroke="#ffcb96" strokeWidth="1.5"/>
    <path d="M22 86Q14 81 14 64Q26 71 22 86M26 87Q22 72 35 63Q34 80 26 87M24 88Q31 78 43 83Q35 91 24 88"
      fill="#548c83"/>
    <path d="M13 83H34L31 94H16Z" fill="#ce7767"/>
  </>
}

function Ride() {
  return <>
    <circle cx="126" cy="26" r="15" fill="#fff4b9"/>
    <City ink="#326f7a" alpha=".33"/>
    <path d="M20 57V17H45V57ZM94 62V33H101V15H122V39H127V56H121V62Z" fill="#327483"/>
    <path d="M22 18H30V44H22ZM102 17H107V33H102ZM95 34H101V48H95Z" fill="#b9d1ad"/>
    <path d="M7 45L49 43L58 47V53H7Z" fill="#164e65"/>
    <path d="M7 52H58" stroke="#f68e62" strokeWidth="1.7"/>
    <path d="M35 20V41M39 20V41M43 20V41M113 16V32M118 16V32" stroke="#93c3b7" strokeWidth="1.2"/>
    <path d="M0 61Q15 47 30 56Q41 60 50 57Q73 47 85 54Q105 49 116 54Q136 49 164 55V69H0Z" fill="#345f58"/>
    <path d="M0 67H164V96H0Z" fill="#376c72"/>
    <path d="M0 70L164 67M0 86L164 80" stroke="#8cc6ae" strokeWidth="3"/>
    <path d="M141 67Q133 39 147 19M11 64Q14 48 9 33" stroke="#183c47" fill="none" strokeWidth="3"/>
    <path d="M144 24Q150 5 164 10Q157 18 146 24Q166 16 164 34L148 25Q159 39 153 44L144 26Q127 30 124 37Q124 23 140 23Q128 15 116 18Q122 8 143 21Q136 3 140 2Q147 5 144 24M9 36L-6 39V25Q6 24 9 34Q11 20 24 27L13 33Q26 32 26 44Z" fill="#225954"/>
    <ellipse cx="79" cy="89" rx="47" ry="3" fill="#204b5d"/>
    {[56,102].map(x => <g key={x}>
      <circle cx={x} cy="72" r="15" fill="#65b6ac88" stroke="#173647" strokeWidth="3.7"/>
      <circle cx={x} cy="72" r="13.2" fill="none" stroke="#e8dfbd" strokeWidth="1.4"/>
    </g>)}
    <path d="M56 72L68 52L89 53L76 72ZM76 72L64 46M102 72L87 43H95" stroke="#ffbd38"
      strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
    <path d="M59 45H70M92 42H97M72 73L79 78H83" stroke="#17374a" strokeWidth="3" strokeLinecap="round" fill="none"/>
    <path d="M94 48H111L109 57H98Z" fill="#ffe299" stroke="#513e33" strokeWidth="1"/>
  </>
}

function Tea() {
  return <>
    <circle cx="45" cy="31" r="16" fill="#ffe9a7"/>
    <City ink="#aa5368" alpha=".3"/>
    <path d="M-2 82V50Q57 19 165 40V78Z" fill="#864458"/>
    <path d="M4 47Q45 32 99 34Q50 38 4 59Z" fill="#b56c66"/>
    <path d="M12 58Q57 34 110 51V74H12Z" fill="#344052"/>
    <path d="M24 53V73M38 48V73M52 45V73M66 43V73M80 45V73M94 48V73" stroke="#bd9690" strokeWidth="1.8"/>
    <path d="M-2 64Q40 27 106 47Q53 20-2 50M164 41Q113 29 69 37Q115 37 164 64Z" fill="#ffe1b3"/>
    <path d="M-2 63Q43 27 107 47M71 37Q121 36 164 64" fill="none" stroke="#fff6cf" strokeWidth="2.5"/>
    <path d="M0 75H164V96H0Z" fill="#60334f"/>
    <path d="M0 80H104M0 87H62" stroke="#c27f77" opacity=".6"/>
    <path d="M139 36L148 12" stroke="#ce4d69" strokeWidth="5" strokeLinecap="round"/>
    <path d="M100 35H149L143 87Q124 92 106 87Z" fill="#f8cba3" stroke="#fff2cc" strokeWidth="2.5"/>
    <path d="M104 52Q119 46 145 51L141 85Q124 89 108 85Z" fill="#d6733b"/>
    <path d="M107 52Q129 57 145 51" stroke="#ffe6c1" fill="none" strokeWidth="2"/>
    <path d="M96 31Q123 24 153 31L154 37H96Z" fill="#fff5d3"/>
    <circle cx="118" cy="68" r="8" fill="#ffe1cd"/><circle cx="132" cy="75" r="7" fill="#f9bdac"/>
    <path d="M134 56Q149 54 143 43Q129 45 134 56M106 48L112 76" stroke="#fff1cd" fill="#759b55" strokeWidth="1.6"/>
    <path d="M0 94V64L19 46L28 66L57 51L61 70L79 79L75 97Z" fill="#314e4c"/>
    {[[12,54],[33,68],[55,57],[73,80],[18,84]].map(([x,y]) => <g key={x} transform={'translate('+x+' '+y+')'}>
      <path d="M0 0Q-14 3-15-9Q-4-10 0 0M0 0Q-5-12 3-16Q13-7 0 0" fill="#cc2c66"/>
      <path d="M0 0Q5-10 15-5Q12 5 0 0M0 0Q13 5 3 11Q-3 7 0 0" fill="#f56390"/>
      <circle r="2.3" fill="#ffdb8f"/>
    </g>)}
  </>
}

function Walk() {
  return <>
    <circle cx="125" cy="23" r="13" fill="#ffe8b0"/>
    <City ink="#344578" alpha=".54"/>
    <path d="M0 63H164V96H0Z" fill="#303d69"/>
    <path d="M23 73L42 64H122L141 73ZM18 76H146L152 80H12Z" fill="#65709b"/>
    <path d="M6 44H158L144 62H20Z" fill="#29365e"/>
    <path d="M19 51H145V63H19Z" fill="#ffc385"/>
    {Array.from({length:17},(_,i) => <path key={i} d={'M'+(20+i*7.75)+' 48v15'} stroke="#393663" strokeWidth="2.5"/>)}
    <path d="M-1 38Q45 44 82 27Q119 44 165 38L159 49Q123 58 82 41Q40 58 5 49Z" fill="#cee0e6"/>
    <path d="M-1 38Q45 44 82 27Q119 44 165 38M5 48Q40 57 82 40Q123 57 159 48" fill="none"
      stroke="#ffefd7" strokeWidth="2.5"/>
    <path d="M41 49Q66 40 82 25Q98 40 123 49Z" fill="#536396"/>
    <path d="M46 48L63 36L82 24L101 36L118 48ZM82 25V46" stroke="#ffefd7" strokeWidth="1.8" fill="none"/>
    <path d="M72 51H92V65H72ZM0 61V51L13 56L20 61L11 69H0ZM164 61V51L151 56L144 61L153 69H164Z" fill="#162d54"/>
    <path d="M56 93L72 78M81 93V78M107 93L90 78" stroke="#afb7f9" strokeWidth="2" opacity=".4"/>
    {[33,131].map(x => <g key={x}>
      <path d={'M'+x+' 54v29'} stroke="#193453" strokeWidth="2.2"/>
      <circle cx={x} cy="55" r="8" fill="#ffd8a6" opacity=".35"/>
      <circle cx={x} cy="55" r="3.4" fill="#fff5ce"/>
      <ellipse cx={x} cy="86" rx="6" ry="1.5" fill="#ffdaab"/>
    </g>)}
  </>
}

function Back() {
  return <>
    <City/>
    <path d="M0 74L46 63L85 69L123 60L164 72V96H0Z" fill="#162942"/>
    <path d="M44 55Q83 15 118 50" stroke="#c6f9e8" fill="none" strokeWidth="2.5" strokeDasharray="2 7" strokeLinecap="round"/>
    <circle cx="44" cy="55" r="7" fill="#b5f8dc"/><circle cx="118" cy="50" r="7" fill="#ffb48c"/>
    <path d="M82 13L85 24L95 27L85 30L82 41L79 30L68 27L79 24Z" fill="#fff1c6"/>
  </>
}

const panels = [Back, Roof, Ride, Tea, Walk]
export default function CardArt({ id = 0 }) {
  const token = useId(), [top, mid, low] = skies[id], Picture = panels[id]
  return <svg viewBox="0 0 164 96" aria-hidden="true" className="cc-scene" focusable="false">
    <defs><linearGradient id={token} x1=".3" y1="0" x2=".65" y2="1">
      <stop stopColor={top}/><stop offset=".52" stopColor={mid}/><stop offset="1" stopColor={low}/>
    </linearGradient></defs>
    <rect width="164" height="96" fill={'url(#'+token+')'}/>
    <Picture/>
  </svg>
}
