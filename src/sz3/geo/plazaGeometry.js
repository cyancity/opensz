// Meter-space static batches. Every panel faces outwards by construction.
// The label atlas is drawn locally, independent of map tiles and images.
import * as T from 'three'
import { plazaAxis } from './centralPlazaLayout.js'

const ink = new T.Color()
const labels = {
  galaxy: ['星 河 控 股', 'GALAXY HOLDINGS', '#fff8e8'],
  centre: ['星 河 中 心', 'GALAXY CENTER', '#fff9ef'],
  hall: ['大 堂', 'LOBBY', '#fff9ef'],
  hotel: ['THE RITZ-CARLTON', '', '#153048'],
  lobby: ['深圳星河丽思卡尔顿酒店', 'THE RITZ-CARLTON, SHENZHEN', '#f8e3b0'],
  link: ['领 展 中 心 城', 'Link CentralWalk', '#422178'],
  name: ['领展', '中心城', '#452580'],
  mark: ['Link', '', '#ffffff', '#e82274'],
  tap: ['THE BREW', '', '#fff5d6'],
  windowBar: [], windowGym: [], windowDining: [],
  garden: [],
  expo: ['深 圳 会 展 中 心', 'SHENZHEN CONVENTION & EXHIBITION CENTER', '#fffaea'],
  expoWelcome: ['欢迎光临', 'WELCOME', '#efffff'],
  expoName: ['SZCEC', 'SHENZHEN', '#efffff'],
  north: ['北 入 口', 'NORTH ENTRANCE', '#f0f4f4'],
}
const names = Object.keys(labels)
const cols = 2, rows = Math.ceil(names.length/cols)
const cellW = 512, cellH = 160

// Backlit shop displays in a single atlas. The outer, raised mullions and
// granite apron are separate geometry, also visible at grazing angles.
function windowDisplay(ctx,variant) {
  const fill=(colour,x,y,w,h)=>{ctx.fillStyle=colour; ctx.fillRect(x,y,w,h)}
  const gym=variant==='windowGym', cafe=variant==='windowDining'
  const back=ctx.createLinearGradient(0,0,0,160)
  back.addColorStop(0,'#151922')
  back.addColorStop(0.37,gym?'#6c7e88':cafe?'#ad8052':'#996b48')
  back.addColorStop(1,gym?'#354550':'#4d372c')
  fill(back,0,0,512,160)
  fill('#282731',0,129,512,5)
  for (let k=0;k<8;k++) {
    const x=14+k*64
    fill(gym?'#b9fff2':'#fae7bd',x,11,30,2.6)
    if (gym) {
      fill('#222e3b',x,47,56,81)
      fill('#465467',x+3,49,50,71)
      fill('#1e252d',x+6,89,6,40)
      fill('#212c33',x+2,82,20,12)
      fill('#728ca1',x+4,84,16,4)
      fill('#1f303f',x-3,122,54,10)
      fill('#9bc8c1',x,121,43,1.4)
    } else {
      fill('#453327',x,49,59,56)
      for(let l=0;l<3;l++) {
        const base=65+l*17
        fill('#c29a6b',x,base,59,2)
        for(let v=0;v<7;v++) {
          const level=5+(v*13+k*5+l*7)%8
          fill(['#cb9f55','#695542','#bda37c','#9c7865','#737b63'][(v+l*k)%5],x+3+v*8,base-level,5,level)
        }
      }
      fill('#24232a',x+10,18,1.7,30)
      ctx.fillStyle='#ffddb4'
      ctx.beginPath()
      ctx.arc(x+11,49,5.3,0,Math.PI*2)
      ctx.fill()
    }
  }
  if (!gym) {
    fill('#332f36',39,105,430,29)
    fill(cafe?'#d09652':'#866148',42,105,424,28)
    for (let j=0;j<84;j++) fill('#572d234d',43+j*5,106,2,27)
    fill('#eed6b6',35,101,438,5)
  }
  const reflection=ctx.createLinearGradient(0,0,436,153)
  for (const [stop,intensity] of [[0,0.21],[0.27,0.04],[0.28,0.19],[0.44,0.08],[0.88,0.24],[1,0.09]])
    reflection.addColorStop(stop,'rgba(137,184,208,'+intensity+')')
  fill('#1a354744',0,0,512,160)
  fill(reflection,0,0,512,160)
}

export function makeLabelAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = cellW * cols
  canvas.height = cellH * rows
  const ctx = canvas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < names.length; i++) {
    const [title, sub, colour, bg] = labels[names[i]]
    const x = i % cols * cellW, y = Math.floor(i/cols)*cellH
    if (!title) {
      ctx.save()
      ctx.translate(x,y)
      ctx.beginPath()
      ctx.rect(0,0,cellW,cellH)
      ctx.clip()
      if (names[i]==='garden') {
        // The vertical sign is narrower on the building than its atlas cell.
        ctx.scale(4,1)
        ctx.fillStyle='#16584e'
        ctx.fillRect(0,0,128,160)
        for(let j=0;j<9;j++){
          ctx.fillStyle=['#2f9176','#a3af43','#205f5b','#63a05e'][j%4]
          ctx.beginPath()
          ctx.arc(15+j*14,135+Math.cos(j*6.8)*12,28,0,Math.PI*2)
          ctx.fill()
        }
        ctx.fillStyle='#fff8de'
        ctx.font='bold 21px "Microsoft YaHei",sans-serif'
        ctx.fillText('屋顶花园',64,44)
        ctx.font='bold 10px Arial'
        ctx.fillText('ROOF GARDEN',64,65)
        ctx.fillStyle='#f9de80'
        ctx.fillRect(47,80,34,1.6)
      } else windowDisplay(ctx,names[i])
      ctx.restore()
      continue
    }
    if (bg) {
      ctx.fillStyle = bg
      ctx.fillRect(x, y, cellW, cellH)
    }
    ctx.fillStyle = colour
    const hotel = names[i] === 'hotel'
    ctx.font = hotel ? 'bold 57px Georgia,serif' :
      '700 ' + (sub ? 82 : 92) + 'px "Microsoft YaHei","PingFang SC",Arial,sans-serif'
    ctx.fillText(title, x+cellW/2, y+(sub ? 62 : 84), cellW-30)
    if (!sub) continue
    ctx.font = names[i] === 'name' ? '700 48px "Microsoft YaHei",sans-serif' :
      '600 33px Arial,sans-serif'
    ctx.fillText(sub, x+cellW/2, y+125, cellW-40)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function plazaMaterials(night, atlas) {
  const body = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.21 })
  body.onBeforeCompile = shader => {
    shader.uniforms.uPlazaNight = night
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute float accent;
      attribute vec2 pane;
      varying vec2 vPane;
      varying float vPlazaAccent;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vPlazaAccent = accent;
      vPane = pane;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform float uPlazaNight;
      varying float vPlazaAccent;
      varying vec2 vPane;
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec2 pixel = fwidth(vPane);
      if (vPlazaAccent < 0.0) {
        vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        // Sky gradient, reflected skyline and a recessed window reveal. Keep
        // the tint in linear space, fading fine edging before it aliases.
        float view = ray.x*9.3 + ray.z*11.2;
        float tier = fract(floor(view)*0.354 + 0.413);
        float sky = smoothstep(-0.05, 0.45, ray.y);
        float reflection = (1.0-smoothstep(0.12*tier, 0.12*tier+0.035, ray.y))
           * smoothstep(0.01,0.07,abs(fract(view)-0.5));
        vec2 inset = min(vPane, vec2(1.0)-vPane);
        float openPane = min(inset.x*1.2,inset.y);
        float nearEdge = smoothstep(0.0,0.066,openPane);
        float sharp = 1.0-smoothstep(0.08,0.38,max(pixel.x,pixel.y));
        float paneLight = (abs(vPlazaAccent)-0.01) *
           (0.61+0.32*vPane.y+0.22*smoothstep(0.82,0.9,vPane.y));
        float edging = 1.0 - sharp*0.55*(1.0 - nearEdge);
        vec3 sheen = vec3(0.088,0.166,0.216) * (0.24 + 0.81*sky);
        diffuseColor.rgb *= edging*(1.0-0.26*reflection);
        totalEmissiveRadiance += edging*mix(sheen*(1.0-0.55*reflection),
          vec3(0.009,0.022,0.038) + vec3(1.0,0.62,0.31)*paneLight,uPlazaNight);
      } else {
        totalEmissiveRadiance += diffuseColor.rgb *
          (vPlazaAccent*(0.13+1.58*uPlazaNight)+0.037*uPlazaNight);
      }
    `)
  }
  body.customProgramCacheKey = () => 'futian-plaza-glass-v1'
  const signs = new T.MeshBasicMaterial({ map: atlas, alphaTest: 0.38, toneMapped: false })
  return { body, signs }
}

// Positive accent is an illuminated strip. Negative is a reflective pane,
// whose magnitude also controls the brightness of its interior at night.
export class PanelBatch {
  position = []
  color = []
  accent = []
  indices = []
  uv = []
  quad(a,b,c,d,tint,accent = 0) {
    const i = this.position.length/3
    this.position.push(...a,...b,...c,...d)
    ink.setHex(tint)
    for (let k=0;k<4;k++) this.color.push(ink.r,ink.g,ink.b)
    this.accent.push(accent,accent,accent,accent)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  text(a,b,c,d,name) {
    const id = names.indexOf(name)
    if (id === -1) throw Error('unknown plaza label ' + name)
    const i = this.position.length/3
    const x = id%cols/cols, y = 1-(Math.floor(id/cols)+1)/rows
    const left = x+0.004, right = x+1/cols-0.004, top = y+1/rows-0.006, bottom = y+0.006
    this.position.push(...a,...b,...c,...d)
    this.uv.push(left,bottom,right,bottom,right,top,left,top)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
    g.setIndex(this.indices)
    if (this.uv.length) g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    else {
      const pane = new Uint8Array(this.position.length/3*2)
      const tile = [0,0,255,0,255,255,0,255]
      for (let i=0;i<pane.length;i+=8) pane.set(tile,i)
      g.setAttribute('pane',new T.Uint8BufferAttribute(pane,2,true))
      g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
      g.setAttribute('accent',new T.Float32BufferAttribute(this.accent,1))
      g.computeVertexNormals()
    }
    g.computeBoundingSphere()
    return g
  }
}

export function side(axis, body, letters) {
  const { at, length } = axis
  const face = (x,y,w,h,z,c,e) => body.quad(at(x,y,z),at(x+w,y,z),at(x+w,y+h,z),at(x,y+h,z),c,e)
  const sign = (name,m,y,w,h,z) => letters.text(at(m-w/2,y,z),at(m+w/2,y,z),
    at(m+w/2,y+h,z),at(m-w/2,y+h,z),name)
  const top = (x,y,w,z,d,c,e) => body.quad(at(x,y,z),at(x,y,z+d),at(x+w,y,z+d),at(x+w,y,z),c,e)
  // The arguments describe the lower, left, recessed corner and full spans.
  function box(x,y,z,w,h,d,c,e) {
    const b=x+w, t=y+h, f=z+d
    top(x,t,w,z,d,c,e)
    body.quad(at(x,y,z),at(b,y,z),at(b,y,f),at(x,y,f),c,e)
    face(x,y,w,h,f,c,e)
    body.quad(at(b,y,z),at(x,y,z),at(x,t,z),at(b,t,z),c,e)
    body.quad(at(b,y,z),at(b,t,z),at(b,t,f),at(b,y,f),c,e)
    body.quad(at(x,y,f),at(x,t,f),at(x,t,z),at(x,y,z),c,e)
  }
  const slope = (x,y,w,h,z,a,b,c,e) => body.quad(at(x,y,z),at(x+w,y+h,z),at(x+w,b,z),at(x,a,z),c,e)
  return { at, length, face, sign, box, top, slope }
}

// A low-poly canopy, two offset layers of leaves and an irregular silhouette.
// Trunks start at planter level. Per-tree seeds remain constant across loads.
export function tree(body, base, size, seed, light = false) {
  const [x,y,z] = base
  const stem = side(plazaAxis([x,z],[x+1,z]),body)
  stem.box(-0.18,y,-0.18,0.36,size*0.66,0.36,0x605444)
  const leaves = light ? [0xb2b93d,0x90ad38,0x819e35,0xc7bc41] :
    [0x366753,0x498558,0x386745,0x396f43,0x507e49,0x618847,0x598644]
  const crown = leaves[seed%leaves.length]
  const ring = (n,offset,r,h) => {
    const angle = n*Math.PI/3 + seed*3.48 + offset
    const radius = r*(1+0.19*Math.sin(n*2.9 + seed))
    const dy = 0.062*Math.sin(n*4.13+seed)
    return [x+Math.cos(angle)*size*radius, y+(h+dy)*size, z+Math.sin(angle)*size*radius]
  }
  for (let i=0;i<6;i++) {
    const a = ring(i,0,0.38,0.34), b = ring(i+1,0,0.38,0.34)
    const c = ring(i,0,0.55,0.67), d = ring(i+1,0,0.55,0.67)
    const l = ring(i,0.29,0.23,1), u = ring(i+1,0.29,0.23,1)
    body.quad(a,c,d,b,crown)
    body.quad(c,l,u,d,leaves[(seed + i%2)%leaves.length])
  }
  for (const i of [0,3]) {
    const a = k => ring(i+k,0.29,0.23,1)
    const b = k => ring(i+k,0,0.29,0.46)
    body.quad(a(3),a(2),a(1),a(0),crown)
    body.quad(b(0),b(1),b(2),b(3),crown)
  }
}
