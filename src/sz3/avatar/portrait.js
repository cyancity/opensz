import * as T from 'three'
import { inkCoverage, fillInk, portraitFocus } from './portraitInk.js'
import { eyeLevel } from './appearance.js'

// The face is unwrapped in centimetres. Lids, lashes, iris, lip colour and
// the smallest highlights are painted into the skin, so no eye or eyebrow
// can detach from the skull in profile. The body samples a white texel.
const width=1024, pixel=width/20
export function portrait(p,scale=1){
  if (typeof document==='undefined') return null
  const canvas=document.createElement('canvas')
  canvas.width=width*scale; canvas.height=width*1.5*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  const female=p.gender==='female', tau=2*Math.PI
  let seed=87911
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  c.fillStyle=p.skin;c.fillRect(0,0,width,width*1.5)
  c.fillStyle='#ffffff';c.fillRect(0,0,26,26)
  // The strip below the chin is unused by the face. Run a small comb of
  // irregular fibres along each geometric hair lock in the same atlas.
  c.fillStyle='#cacaca'; c.fillRect(0,1440,width,96)
  for(let i=0;i<192;i++){
    const y=1440+rand()*96,v=Math.floor(95+158*rand())
    c.strokeStyle='rgba('+v+','+v+','+v+','+(.27+.58*rand())+')'
    c.lineWidth=.43+rand()*1.74
    c.beginPath(); c.moveTo(0,y)
    c.bezierCurveTo(322,y+rand()*5,760,y+rand()*4,width,y-3+rand()*7)
    c.stroke()
  }
  const gloss=c.createLinearGradient(0,1440,width,1536)
  for(const [t,k] of [[0,'#1414143a'],[.23,'#f5f5f511'],[.4,'#ffffff5e'],[.56,'#f7f7f70a'],[.9,'#1e1e1e14'],[1,'#1a1a1a35']])gloss.addColorStop(t,k)
  c.fillStyle=gloss;c.fillRect(0,1440,width,96)
  c.setTransform(pixel*scale,0,0,-pixel*scale,width/2*scale,182*pixel*scale)
  c.lineCap='round';c.lineJoin='round'
  const path=(d,fill,line,w)=>{
    const shape=new Path2D(d)
    if(fill){c.fillStyle=fill;c.fill(shape)}
    if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke(shape)}
    return shape
  }
  const dot=(x,y,r,color,h=r)=>{
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.fill()
  }
  function haze(x,y,w,h,rgb,alpha,slope=0){
    c.save()
    c.translate(x,y);c.rotate(slope);c.scale(w,h)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,rgb+'e8');g.addColorStop(.49,rgb+'68');g.addColorStop(1,rgb+'00')
    c.fillStyle=g;c.globalAlpha=alpha;c.fillRect(-1,-1,2,2);c.restore()
  }
  const gradient=(x0,y0,x1,y1,colors)=>{
    const g=c.createLinearGradient(x0,y0,x1,y1)
    for(const [s,v] of colors)g.addColorStop(s,v)
    return g
  }
  haze(0,165.36,7.47,10,'#fff4e4',.147)
  haze(0,171.44,4.3,2.82,'#ffedde',.184)
  haze(0,174.17,7.97,1.84,'#803c2d',.39)
  if(p.hair==='part'){
    haze(1.68,172.97,1.57,3.18,'#813c31',.31,.57)
    haze(-4.63,173.12,1.51,3.68,'#813c31',.28,-.15)
  }
  haze(0,156.09,2.59,1.14,'#fff3dc',.24)
  haze(0,158.17,1.61,.56,'#a54a43',.16)
  haze(0,161.91,1.86,.45,'#b25845',.19)
  haze(0,163.07,1.48,.91,'#f4827e',female?.25:.13)
  haze(-.09,163.15,.57,.327,'#fff9ec',.71)
  haze(0,165.27,.63,2.52,'#fffaf2',.36)
  haze(0,160.93,.36,.95,'#a35e49',.11)
  for(const side of [-1,1]){
    c.save()
    c.scale(side,1)
    haze(6.68,172.44,1.91,4.58,'#783627',.3,.46)
    haze(6.15,165.3,1.97,6.94,'#b86c56',.085,-.08)
    haze(4.66,164.45,3.46,1.97,'#ec7370',female?.29:.16,.18)
    haze(4.62,165,2.02,.61,'#fff2e0',.23,.12)
    haze(.91,165.14,.747,2.71,'#bd6c55',.18,.053)
    haze(1.53,162.82,.42,.59,'#bf665b',.23,.14)
    haze(.909,162.26,.646,.28,'#8a3e36',.28)
    path('M.432 162.19 Q.918 162.51 1.314 162.31 Q1.396 162.15 1.17 162.22 Q.91 162.29 .432 162.19',
      '#733b379e')
    haze(.61,160.88,.21,.67,'#fff7df',.38,.09)
    haze(2.08,159.48,.47,.29,'#a64f4a',.15)
    // Orbital planes, the supraorbital ridge and tear troughs.
    const x=female?3.29:3.43
    c.translate(x,eyeLevel)
    c.scale(female?1:.977,female?1:.854)
    haze(-.34,.64,3.13,1.49,'#a64e43',female?.285:.215,.125)
    haze(.46,.35,2.63,.93,'#ae574d',female?.37:.21,.13)
    haze(.18,-.55,2.2,.51,'#cb6550',.239,.059)
    haze(.07,-.777,1.79,.261,'#fff5df',.519,.037)
    haze(.046,-1.01,1.47,.19,'#bb6958',.18,.05)
    haze(-.46,1.31,1.92,.429,'#fff3d9',.31,.079)
    const whites=gradient(0,.79,0,-.54,[[0,'#a4837f'],[.3,'#ded1c7'],[.68,'#fff8ed'],[1,'#eadbd4']])
    const outline='M-1.78 -.136 C-1.36 .38 -.72 .783 .017 .791 C.81 .842 1.498 .564 1.88 .263 C1.52 -.15 .75 -.53 -.043 -.523 C-.807 -.533 -1.279 -.313 -1.78 -.136Z'
    const eye=path(outline,whites)
    c.save()
    c.clip(eye)
    const cx=-.077,cy=.139,r=female?.822:.779
    const iris=gradient(0,.76,0,-.54,[[0,'#151118'],[.37,'#261b1e'],[.77,'#60402e'],[1,'#955a36']])
    dot(cx,cy,r,'#261c21')
    dot(cx,cy,r-.093,iris)
    for(let i=0;i<41;i++){
      const a=rand()*tau,d=.36+rand()*.15
      c.beginPath()
      c.moveTo(cx+d*Math.cos(a),cy+d*Math.sin(a))
      c.lineTo(cx+(r-.12)*Math.cos(a+.037),cy+(r-.12)*Math.sin(a+.037))
      c.strokeStyle=i%2?'#c9833b3a':'#180e213f';c.lineWidth=.023;c.stroke()
    }
    haze(cx,-.24,.46,.24,'#e68d55',.42)
    dot(cx,cy,.369,'#18121a')
    dot(cx-side*.22,cy+.226,.143,'#fffaf4')
    dot(cx-side*.039,cy+.31,.059,'#fffceb')
    dot(cx+side*.316,cy-.291,.067,'#ffebca')
    path('M-1.83 -.151 L-1.51 .155 L-1.39 -.229Z','#cf887d99')
    c.restore()
    const eyeliner=female?'#332026':'#362327'
    const lash=female?
      'M-1.813 -.151 C-1.18 .639 -.68 .91 .041 .933 C1.06 1.041 1.55 .519 2.27 .467 Q1.99 .229 1.71 .089 C1.12 .769 .463 .808 -.018 .761 C-.833 .762 -1.337 .258 -1.813 -.151Z':
      'M-1.78 -.136 C-1.35 .535 -.628 .889 .032 .894 C.798 .94 1.532 .592 2.086 .384 Q1.856 .281 1.75 .147 C1.24 .688 .55 .785 .017 .751 Q-.981 .721 -1.78 -.136Z'
    path(lash,eyeliner)
    path('M-1.79 -.141 Q-1.33 .524 -.706 .844 Q.124 1.377 1.305 .864',null,'#82433788',.038)
    path('M-1.48 .396 C-.46 1.367 .625 1.36 1.633 .812',null,'#80463d9c',female?.055:.042)
    path('M-1.72 -.155 Q-.631 -.614 .241 -.511 Q1.031 -.471 1.78 .231',null,'#a15f57af',.05)
    path('M.774 -.42 Q1.41 -.243 1.87 .282',null,'#4a2a28d1',.053)
    path('M-1.28 -.34 Q-.84 -.539 -.33 -.513',null,'#fff5dba8',.045)
    if(female){
      for(let i=0;i<8;i++){
        const t=i/7, tx=.74+t*1.08, ty=.84-.49*t
        path('M'+tx+' '+ty+'q.21 .053 .278 .216',null,'#2b1b1dd9',.032+.009*t)
      }
      for(let i=0;i<4;i++){
        const x=1.02+.146*i,y=-.298+i*.09
        path('M'+x+' '+y+'l.135 -.129',null,'#63343094',.028)
      }
    }
    c.restore()
  }
  for(const side of [-1,1]){
    c.save()
    c.scale(side,1)
    c.translate(female?3.34:3.41,eyeLevel+(female?2.17:2.02)+(side===1?.043:0))
    const eyebrow=gradient(-2.35,0,2.56,0,[[0,'#50312e48'],[.21,'#49312dc8'],[.61,'#3b2827ef'],[1,'#392520c8']])
    const shape=female?
      'M-2.16 -.149 C-.95 .176 .29 .54 1.12 .448 Q1.62 .41 2.56 -.203 Q1.35 .177 .82 .133 Q-.44 .096 -1.92 -.39Z':
      'M-2.27 -.248 Q-.743 .247 .894 .461 Q1.377 .539 2.62 -.164 Q1.493 .127 1.051 -.08 Q-.441 -.16 -2.013 -.584Z'
    c.clip(path(shape,eyebrow))
    for(let i=0;i<62;i++){
      const t=i/61,x=t*3.81-2.107
      const y=(female?-.23:-.416)+(female?.456:.616)*Math.sin(t*Math.PI*.771)-.36*Math.max(0,t-.709)*4.1
      const slope=t<.28?.244:t>.71?-.066:.059
      const span=.25+rand()*.248
      c.beginPath()
      c.moveTo(x,y+(.24*(rand()-.5)))
      c.quadraticCurveTo(x+.14,y+.144+slope*.42,x+span,y+slope)
      c.strokeStyle=i%3===0?'#442722b3':'#281a1b7b'
      c.lineWidth=.018+rand()*.025
      c.stroke()
    }
    c.restore()
  }
  c.save()
  c.translate(0,159.377)
  c.scale(female?.983:1.064,female?1:.84)
  const upper=gradient(0,.61,0,-.12,[[0,female?'#e68278':'#d08b79bb'],[1,female?'#ae4147':'#aa5d52c7']])
  const lower=gradient(0,.062,0,-.723,[[0,female?'#c75c5f':'#be7064bf'],[.58,female?'#ee8881':'#de9481ab'],[1,female?'#d96e6e':'#cf8b7799']])
  const cut='M-2.33 .176 Q-1.47 -.031 -.434 .037 Q0 -.063 .398 .03 Q1.43 -.056 2.33 .249'
  path(cut+' C1.61 .201 .866 .526 .442 .544 Q0 .402 -.417 .542 Q-1.17 .405 -2.33 .176',upper)
  path(cut+' C1.31 -.203 1.118 -.693 .011 -.695 Q-.965 -.762 -1.61 -.164 Q-1.94 .064 -2.33 .176',lower)
  path(cut,null,'#79383bcd',.071)
  path('M-1.21 -.327 Q-.42 -.588 .426 -.464',null,'#ffe2cda3',.071)
  dot(.624,-.423,.114,'#ffe8d4a8',.045)
  c.restore()
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// Blink by compressing the eyelid colour towards a curved lash line, in
// face coordinates only. No texture is rebuilt during animation.
export function animateEyes(material,blink,p={}){
  const detail={value:new T.Vector3(0,p.gender==='female'?1:0,p.glasses?.7:1)}
  material.onBeforeCompile=shader=>{
    shader.uniforms.avatarBlink=blink
    shader.uniforms.portraitDetail=detail
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float avatarBlink;'+inkCoverage)
      .replace('#include <map_fragment>',`
        vec2 portraitUV=vMapUv;
        float faceX=abs((portraitUV.x-.5)*20.0);
        float faceY=portraitUV.y*30.0+152.0;
        float fromCentre=faceX-3.36;
        float lid=167.14+.074*fromCentre+.029*fromCentre*fromCentre;
        float gap=faceY-lid;
        bool eyePatch=avatarBlink>.001 && abs(gap)<1.27 && abs(fromCentre)<2.28;
        if (eyePatch) {
          float f=pow(abs(gap)/1.27,1.0-.88*avatarBlink);
          portraitUV.y=(lid+sign(gap)*1.27*f-152.0)/30.0;
        }
        vec4 portraitColor=texture2D(map,portraitUV);
        if (eyePatch) {
          // At full closure the upper lid covers the iris and its fold.
          // Reuse the skin just beneath the brow so colour matches any skin tone.
          float cover=smoothstep(.47,.86,avatarBlink)*(1.-smoothstep(1.87,2.28,abs(fromCentre)));
          float lidMask=smoothstep(-.18,.0,gap)*(1.-smoothstep(.96,1.27,gap));
          vec3 lidSkin=texture2D(map,vec2(portraitUV.x,(168.51-152.0)/30.0)).rgb;
          portraitColor.rgb=mix(portraitColor.rgb,lidSkin,cover*lidMask);
          float lash=(1.-smoothstep(1.58,1.91,abs(fromCentre)))*(1.-smoothstep(.015,.12,abs(gap)));
          portraitColor.rgb*=1.-.87*avatarBlink*lash;
        }
        ${fillInk}
        diffuseColor*=portraitColor;
      `)
  }
  return portraitFocus(detail,blink)
}
