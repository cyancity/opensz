// 美术变体（demo）：?art=real|cozy|neon。只在显式链接下生效，不写存档。
// 每个变体 = 光照关键帧 + 环境反射 + 材质处理 + 后期 + 界面皮肤。
import * as THREE from 'three'
const C=h=>new THREE.Color(h)

const raw=new URLSearchParams(location.search).get('art')
const alias={a:'real',b:'cozy',c:'neon'}
export const artName=['real','cozy','neon','bc'].includes(alias[raw]||raw)?(alias[raw]||raw):null

export const ART_LIST=[
  {id:'',label:'原版',short:'原版',sub:'现状'},
  {id:'bc',label:'B+C 推荐',short:'B+C',sub:'白天插画·夜晚霓虹'},
  {id:'real',label:'A 真·福田',short:'A 写实',sub:'写实电影感'},
  {id:'cozy',label:'B 深圳小日子',short:'B 插画',sub:'暖调插画'},
  {id:'neon',label:'C 不夜城',short:'C 霓虹',sub:'雨夜霓虹'},
]

// 深圳是不夜城：夜里整体比写实更亮，暗部不压成死黑。
const NIGHT={sun:C('#7f9cff'),si:.35,hc:C('#3a3f8a'),hg:C('#2a2350'),hi:.82,fog:C('#100b22'),neon:1}
export const TIMES=[
  {id:'morning',label:'上午',minute:600},
  {id:'afternoon',label:'下午',minute:900},
  {id:'dusk',label:'黄昏',minute:1105},
  {id:'night',label:'夜晚',minute:1290},
  {id:'cycle',label:'快进',minute:null},
]
const presets={
  // B+C：白天暖调插画，天黑后同一套卡通光影变成雨夜霓虹（湿地反光、亮窗、辉光）。
  bc:{
    dynamic:true,
    tone:THREE.NeutralToneMapping,
    exposure:[1.12,1.1],
    env:{top:'#9cc6ff',horizon:'#fff1dc',ground:'#c8b8a4',sun:'#fff6e0',sunPower:3,intensity:.35},
    envNight:{top:'#1c2452',horizon:'#3b2a68',ground:'#0d0c1c',sun:'#000000',sunPower:0,intensity:.9,neon:true},
    ambient:[.55,.28],ambientColor:['#d9c9ff','#7c84ff'],
    keys:[
      {m:0,...NIGHT},{m:300,...NIGHT},
      {m:360,sun:C('#ffc9a8'),si:1.4,hc:C('#b9a8e8'),hg:C('#8a7aa8'),hi:.85,fog:C('#e8c8d8'),neon:.35},
      {m:480,sun:C('#ffe7c4'),si:2.6,hc:C('#cfe3ff'),hg:C('#b9a2d6'),hi:1.05,fog:C('#ffe9d8'),neon:0},
      {m:720,sun:C('#fff1d8'),si:2.8,hc:C('#d6ebff'),hg:C('#b7a4dc'),hi:1.1,fog:C('#fdebe0'),neon:0},
      {m:960,sun:C('#ffe0b0'),si:2.6,hc:C('#d8e2ff'),hg:C('#c0a4d0'),hi:1.05,fog:C('#ffe2cc'),neon:0},
      {m:1080,sun:C('#ff9a6a'),si:2.1,hc:C('#c9a0d8'),hg:C('#8e6a9a'),hi:.92,fog:C('#f4a8a0'),neon:.22},
      {m:1150,sun:C('#b070c0'),si:.85,hc:C('#5a4a9a'),hg:C('#2a2040'),hi:.68,fog:C('#4a2f6a'),neon:.72},
      {m:1210,...NIGHT},{m:1440,...NIGHT},
    ],
    fog:[{near:.18,far:1.05},{near:.05,far:.8}],
    material:'toonpbr',
    ao:true,
    bloom:[{strength:.14,radius:.6,threshold:.95},{strength:.48,radius:.42,threshold:.9}],
    grade:[
      {sat:1.28,contrast:1.0,lift:[.035,.02,.05],gain:[1.05,1.0,.96],vignette:.16,grain:.015,outline:1.25,ca:0},
      {sat:1.16,contrast:1.15,lift:[.01,.005,.025],gain:[.98,.95,1.06],vignette:.34,grain:.026,outline:.55,ca:.0006},
    ],
    aoBlend:[.45,.7],
  },
  // A：晴天傍晚前的真实福田。物理感天光、环境反射、AO、电影调色。
  real:{
    minute:1000,
    tone:THREE.ACESFilmicToneMapping,exposure:1.12,
    env:{top:'#4f86d8',horizon:'#e8e2d6',ground:'#5c574f',sun:'#ffe2b8',sunPower:9,intensity:.5},
    ambient:.08,
    keys:[
      {m:0,sun:C('#8aaade'),si:.3,hc:C('#33507e'),hg:C('#232c40'),hi:.5,fog:C('#0a1224'),neon:1},
      {m:900,sun:C('#ffe6c4'),si:4.2,hc:C('#a9c4ec'),hg:C('#5e574c'),hi:.5,fog:C('#d6dde6'),neon:0},
      {m:1030,sun:C('#ffc98e'),si:4.0,hc:C('#b4c6e6'),hg:C('#5e5448'),hi:.48,fog:C('#e2d6c8'),neon:0},
      {m:1440,sun:C('#8aaade'),si:.3,hc:C('#33507e'),hg:C('#232c40'),hi:.5,fog:C('#0a1224'),neon:1},
    ],
    fog:{near:.14,far:1.15},
    material:'pbr',
    ao:true,bloom:{strength:.22,radius:.4,threshold:.92},
    grade:{sat:1.16,contrast:1.14,lift:[.0,.014,.028],gain:[1.06,1.0,.93],vignette:.32,grain:.02,outline:0,ca:0},
  },
  // B：暖调插画。卡通分阶光照、描边、粉彩色、淡紫阴影。
  cozy:{
    minute:590,
    tone:THREE.NeutralToneMapping,exposure:1.12,
    env:{top:'#9cc6ff',horizon:'#fff1dc',ground:'#c8b8a4',sun:'#fff6e0',sunPower:3,intensity:.35},
    ambient:.55,ambientColor:'#d9c9ff',
    keys:[
      {m:0,sun:C('#8aaade'),si:.3,hc:C('#33507e'),hg:C('#232c40'),hi:.6,fog:C('#0a1224'),neon:1},
      {m:500,sun:C('#ffe7c4'),si:2.6,hc:C('#cfe3ff'),hg:C('#b9a2d6'),hi:1.05,fog:C('#ffe9d8'),neon:0},
      {m:700,sun:C('#fff1d8'),si:2.8,hc:C('#d6ebff'),hg:C('#b7a4dc'),hi:1.1,fog:C('#fdebe0'),neon:0},
      {m:1440,sun:C('#8aaade'),si:.3,hc:C('#33507e'),hg:C('#232c40'),hi:.6,fog:C('#0a1224'),neon:1},
    ],
    fog:{near:.18,far:1.05},
    material:'toon',
    ao:false,bloom:{strength:.18,radius:.6,threshold:.95},
    grade:{sat:1.3,contrast:1.0,lift:[.035,.02,.05],gain:[1.05,1.0,.96],vignette:.16,grain:.015,outline:1.25,ca:0},
  },
  // C：雨后夜深南。湿地面反光、亮窗、强辉光、蓝紫调。
  neon:{
    minute:1270,
    tone:THREE.ACESFilmicToneMapping,exposure:1.35,
    env:{top:'#060914',horizon:'#2a1d4a',ground:'#05060b',sun:'#000000',sunPower:0,intensity:1.25,neon:true},
    ambient:.06,ambientColor:'#7c84ff',
    keys:[
      {m:0,sun:C('#7f9cff'),si:.35,hc:C('#2c2f70'),hg:C('#120e22'),hi:.5,fog:C('#100b22'),neon:1},
      {m:1440,sun:C('#7f9cff'),si:.35,hc:C('#2c2f70'),hg:C('#120e22'),hi:.5,fog:C('#100b22'),neon:1},
    ],
    fog:{near:.05,far:.8},
    material:'wet',
    ao:true,bloom:{strength:.85,radius:.5,threshold:.82},
    grade:{sat:1.12,contrast:1.12,lift:[.012,.0,.03],gain:[1.0,.97,1.06],vignette:.42,grain:.028,outline:0,ca:.0007},
  },
}

export const ART=artName?presets[artName]:null

// 手机/触屏走轻量后期：不做 AO 预通道、不开 MSAA，辉光降到 1/4 分辨率，描边只用深度
const nav=globalThis.navigator
const q=new URLSearchParams(location.search).get('artlite')
// 带触屏的电脑仍有鼠标悬停，不算手机
const mq=x=>!!globalThis.matchMedia?.(x).matches
export const artLite=q==='1'||(q!=='0'&&(mq('(pointer:coarse)')||(nav?.maxTouchPoints>0&&!mq('(hover:hover)'))))

// 时段：&t=morning|afternoon|dusk|night|cycle（只对 B+C 生效）。
// 开发期默认固定在下午，方便练车；要看昼夜快进用 &t=cycle。
const tq=new URLSearchParams(location.search).get('t')
export const artTime=TIMES.find(t=>t.id===tq)||TIMES.find(t=>t.id==='afternoon')
if(ART?.dynamic)ART.minute=artTime.minute

export const mix=(a,b,t)=>a+(b-a)*t
export function keyAt(minute,field){
  const K=ART.keys,m=Math.min(minute,K[K.length-1].m)
  let i=0
  while(i<K.length-2&&m>=K[i+1].m)i++
  const a=K[i],b=K[i+1],t=(m-a.m)/(b.m-a.m)
  return a[field]+(b[field]-a[field])*t
}
// B+C 卡通光影：只把直射光的漫反射分成两阶，保留 PBR 的粗糙度和环境反射，夜里才能出湿地倒影
if(artName==='bc'){
  const chunk=THREE.ShaderChunk.lights_physical_pars_fragment
  const from=/vec3 irradiance = dotNL \* directLight\.color;/
  if(from.test(chunk))THREE.ShaderChunk.lights_physical_pars_fragment=chunk.replace(from,
    'float toonNL = smoothstep( 0.0, 0.06, dotNL ) * 0.58 + smoothstep( 0.32, 0.40, dotNL ) * 0.42;\n\tvec3 irradiance = toonNL * directLight.color;')
}

// 界面：皮肤 class + 高分屏放大（4K 下原 HUD 只有 13px）
if(artName){
  const root=document.documentElement
  root.dataset.art=artName
  const scale=()=>root.style.setProperty('--ui-scale',String(Math.max(1,Math.min(2,Math.min(innerHeight/960,innerWidth/1700)))))
  scale();addEventListener('resize',scale)
}
