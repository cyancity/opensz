// A light side-profile diagram. Length, height, wheelbase and tyre diameters
// are the current simulation's dimensions. No 3D model or image requests.
const styles = {
  hatch: ['M4 33L18 6Q22 1 60 1H94Q109 1 143 27', 'M17 28L25 8Q54 4 96 6Q104 7 134 27Z'],
  cross: ['M4 33L23 8Q42 0 67 1H98Q113 2 145 27', 'M18 26L33 9Q54 4 99 6L136 27Z'],
  coupe: ['M4 31L38 25Q69 -4 103 2Q116 4 144 28', 'M43 26Q70 1 103 7L136 27Z'],
  fastback: ['M4 33Q29 29 57 11Q78 -3 104 2Q115 4 142 28', 'M40 26Q77 2 103 7Q112 8 134 28Z'],
  wedge: ['M4 30L38 21L76 3Q89 -1 109 3L151 29', 'M47 25L79 7Q96 3 108 7L141 29Z'],
}

function Wheel({ x, r }) {
  return <g transform={'translate(' + x + ' ' + (63 - r) + ')'}>
    <circle r={r} fill="#141e2a" stroke="#435667" strokeWidth="1"/>
    <circle r={r * .7} fill="#344657" stroke="#d6e4ec" strokeWidth="1.4"/>
    {[0, 72, 144, 216, 288].map(a => <path key={a} transform={'rotate(' + a + ')'}
      d={'M0 0L-1 ' + (-r * .7) + 'L1 ' + (-r * .7) + 'Z'} fill="#c1d1db"/>)}
    <circle r="2.3" fill="#e4f0f7"/>
  </g>
}

export function Silhouette({ card }) {
  const [roof, glass] = styles[card.body]
  const width = card.length * 37, height = card.height * 37
  const axle = card.wheelbase * 37 * .5
  return <svg className="park-figure" viewBox="0 0 216 68" aria-hidden="true" focusable="false">
    <ellipse cx="108" cy="62" rx={width * .54} ry="3" fill="#050f1a" opacity=".5"/>
    <g transform={'translate(' + (108 - width / 2) + ' ' + (63 - height) + ') scale(' + width / 200 + ' ' + height / 64 + ')'}>
      <path d={roof + 'Q171 29 194 37L199 45L197 55L21 56L2 50Z'}
        fill={card.color} stroke="#f0ffff" strokeOpacity=".55" strokeWidth="1.1"/>
      <path d="M6 34L142 28L190 37L89 34Z" fill="white" opacity=".28"/>
      <path d="M4 44Q82 52 195 40L193 53L19 54L3 49Z" fill="#071833" opacity=".3"/>
      <path d={glass} fill="#132f44" stroke="#ffffff" strokeOpacity=".44" strokeWidth="1"/>
      <path d="M75 5L69 27H74L79 5Z" fill={card.color}/>
      <path d="M82 7L97 7L130 25L110 25Z" fill="#bcf6ff" opacity=".32"/>
      <path d="M81 31H92" stroke="#142838" strokeOpacity=".64" strokeWidth="2.4" strokeLinecap="round"/>
      <path d="M175 35L195 38L196 42L183 41Z" fill="#fff5cb"/>
      <path d="M3 33L24 32L17 37L3 39Z" fill="#f65b52"/>
    </g>
    <Wheel x={108 - axle} r={card.radius * 37}/>
    <Wheel x={108 + axle} r={card.frontRadius * 37}/>
  </svg>
}
