import { sheets } from './shapes.js'
import { seeded } from './streets.js'

const halfTurn = Math.PI, quarterTurn = halfTurn / 2

// Two atlases share the draw calls across all the blocks and the street signs.
export function wayfinding(group,view) {
  const canvas = document.createElement('canvas')
  const rows=6
  canvas.width = 2048; canvas.height = 128 * rows
  const c = canvas.getContext('2d'), sheet = sheets(group, canvas,view), cells = new Map()
  function sign(text, sub, x, y, z, w, h, yaw, background = '#125696', ink = '#ecf9ff', tilt = 0) {
    const key = [text, sub, background, ink].join('/')
    if (!cells.has(key)) {
      const index = cells.size, cx = index % 4, cy = Math.floor(index / 4)
      cells.set(key, [cx, cy])
      c.save(); c.translate(cx * 512, cy * 128)
      c.fillStyle = background; c.fillRect(0, 0, 512, 128)
      c.lineWidth = 3; c.strokeStyle = ink; c.strokeRect(6, 6, 500, 116)
      c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.font = 'bold ' + (sub ? 62 : 78) + 'px "Microsoft YaHei",sans-serif'
      c.fillText(text, 256, sub ? 49 : 64, 457)
      if (sub) {
        c.font = 'bold 30px "Segoe UI","Microsoft YaHei",sans-serif'
        c.fillText(sub, 256, 96, 458)
      }
      c.restore()
    }
    const [cx, cy] = cells.get(key)
    sheet.face(x, y, z, w, h, yaw, (cx + .003)/4, 1 - (cy + .99)/rows, (cx + .997)/4, 1 - (cy + .01)/rows, tilt)
  }
  return { sign, flush: sheet.flush }
}

function windowAtlas(level) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = [768,1024,1536,2048][level]
  const c = canvas.getContext('2d'), rand = seeded(1221)
  c.scale(canvas.width/2048,canvas.height/2048)
  const shells = ['#16293d', '#182a47', '#152138', '#122c3b', '#403e48', '#293446', '#273751', '#284463']
  const lit = ['#edcb9c', '#f6b97e', '#bcdce2', '#88aec9', '#fff7dd']
  for (let i = 0; i < 8; i++) {
    c.save(); c.translate((i % 4) * 512, Math.floor(i / 4) * 1024)
    c.fillStyle = shells[i]; c.fillRect(0, 0, 512, 1024)
    const residential = i > 3
    const pad = residential ? 5 : 1, sill = residential ? 10 : 5
    for (let row = 0; row < 32; row++) {
      let tone = 0
      const y = row * 32
      const occupancy = .11 + rand() * .46
      for (let col = 0; col < 16; col++) {
        const x = col * 32
        if (rand() < .45 || residential) tone = rand() < occupancy ? 1 + Math.floor(rand() * lit.length) : 0
        c.fillStyle = tone ? lit[tone - 1] : (col % 3 === 1 ? '#315075' : '#1a334f')
        c.globalAlpha = tone ? .4 + rand() * .58 : .58
        c.fillRect(x + pad, y + sill, 32 - 2 * pad, 32 - sill - 2)
        c.globalAlpha = 1
        c.fillStyle = '#050e204b'
        c.fillRect(x + pad, y + sill, 32 - 2 * pad, 2.5)
        c.fillRect(x + 15, y + sill, 2.25, 32 - sill)
        if (tone) {
          c.fillStyle = '#181b315e'; c.fillRect(x + pad, y + sill, 10 * rand(), 30 - sill)
          c.fillRect(x + 15, y + 20 + rand() * 4, 9, 6)
          c.fillStyle = '#fff9e8ae'; c.fillRect(x + 6, y + sill + 1, 15, 1.5)
        }
      }
      c.fillStyle = '#0f172a66'
      c.fillRect(0, y + 30.2, 512, 1.8)
      if (!residential && row % 4 === 1) {
        c.fillStyle = '#709bbc87'; c.fillRect(0, y + 1, 512, 1.7)
      }
    }
    const reflection = c.createLinearGradient(0, 110, 512, 460)
    reflection.addColorStop(0, '#fee9ca04')
    reflection.addColorStop(.5, '#efc4ac1e')
    reflection.addColorStop(.504, '#c0d6f209')
    reflection.addColorStop(1, '#71a6e123')
    c.fillStyle = reflection; c.fillRect(0, 0, 512, 1024)
    const edge = c.createLinearGradient(0, 0, 512, 0)
    edge.addColorStop(0, '#08152873'); edge.addColorStop(.25, '#07132600')
    edge.addColorStop(.9, '#98e8fa15'); edge.addColorStop(1, '#a8d8e533')
    c.fillStyle = edge; c.fillRect(0,0,512,1024)
    c.restore()
  }
  return canvas
}

export function buildings(group, props, sign, view) {
  const { box, gleam, leaves } = props, rand = seeded(6522)
  const windows = sheets(group, windowAtlas,view)
  function glass(x, y, z, w, h, angle, style, parcel) {
    const u = (style % 4) / 4, v = 1 - Math.floor(style / 4) / 2
    const cols = Math.min(16, Math.max(1, Math.round(w / 1.66)))
    const floors = Math.min(32, Math.max(1, Math.round(h / 2.92)))
    windows.face(x,y,z,w,h,angle, u + .001, v - floors / 64 + .001, u + cols / 64 - .001, v - .001,0,parcel)
  }
  function tower(x, z, w, d, h, style) {
    const residential = style >= 4
    const accent = [0xffcf96,0x76e1f5,0xc7eaff,0x71a2d5,0xbd9563][style % 5]
    const shell=view.parcel(x,z,w,d,h)
    props.section(shell)
    box(0x42526a, x, h / 2, z, w, h, d)
    props.section(view.parcel(x,z,w,d,h,true))
    for (const s of [-1,1]) {
      glass(x, h/2, z+s*(d/2+.065), w, h, s>0 ? 0 : halfTurn, style,shell)
      glass(x+s*(w/2+.065), h/2, z, d, h, quarterTurn*s, style,shell)
      if (residential) {
        for (let y = 5; y < h; y += 6.15) {
          box(0x797980, x, y, z+s*(d/2+.33), w+.4, .34, .92)
          box(0x485569, x, y+.52, z+s*(d/2+.68), w+.4, .75, .12)
        }
      }
      for (const t of [-1,1]) {
        box(0x596579, x+s*w/2, h/2, z+t*d/2, .48,h,.51)
        if (style < 3) box(accent, x+s*(w/2+.28), h*.54, z+t*(d/2+.11), .14, h*.91,.18)
      }
    }
    box(0x2a3447, x, h+.25, z, w+.7, .5,d+.75)
    box(accent, x, h-.235, z, w+.4,.18,d+.45)
    if (h > 18) {
      box(0x394761, x, h+1.4, z, w*.6,2.25,d*.64)
      box(0x768296, x, h+2.55, z, w*.61,.19,d*.65)
      if (!residential) {
        box(accent, x, h+2.6, z, w*.62,.097,d*.67)
        gleam(0xff3520, x-w*.24, h+3.1, z-d*.28)
      }
    }
    for (let i = 0; i < 3; i++) {
      const cx = x + (i-1) * 1.85
      box(0x737e8b, cx,h+1,z+d*.394,1.4,1.22,1.23)
      box(0x223046, cx,h+1.63,z+d*.394,1,.1,.83)
    }
  }
  // Addressable parcels leave a sightline to the eight-rib tower and the
  // boulevard. Their tops vary independently of the façade style.
  const blocks = [
    [-43,-70,17,15,34,4],[-21,-78,20,24,57,1],[2,-71,18,18,26,2],
    [19,-76,14,23,20,0],[43,-72,20,14,16,6],[-38,-105,22,25,48,6],
    [-10,-115,18,24,36,1],[20,-113,15,19,49,5],[43,-137,19,16,55,3],
    [-101,-69,18,24,24,2],[-102,-96,20,20,45,6],[-121,-58,17,19,43,5],
    [-118,-18,19,19,36,0],[-123,9,22,23,39,5],[-105,51,17,14,33,1],
    [-100,77,16,21,56,5],[-136,-31,13,21,41,2],
    [113,-68,18,22,23,3],[136,-53,20,22,43,4],[134,-95,15,16,36,2],
    [125,-15,17,21,33,1],[135,10,15,22,24,5],[113,58,20,22,48,6],
    [121,88,22,18,64,3],[109,-101,16,26,34,5],
    [-45,57,18,16,29,4],[-20,54,21,18,34,3],[9,58,18,20,26,7],[36,55,25,17,21,4],
    [-34,90,24,15,45,1],[-5,90,20,19,54,5],[19,92,16,19,35,4],[48,87,19,23,50,2]
  ]
  for (const entry of blocks) tower(...entry)
  props.section(null)

  function arcade(x, z, yaw, depth, text, sub, tint, width = 17) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const dx = v => x + v*sin, dz = v => z + v*cos
    const h = 8 + 2.8 * rand()
    const front = depth / 2
    box(0x485363,x,h/2,z,width,h,depth,yaw)
    glass(dx(front+.04), h*.5, dz(front+.04), width, h-.46, yaw, 2)
    for (const y of [4.8,h]) {
      box(0x333948,x,y,z,width+.16,.51,depth+.42,yaw)
      box(0xffd695,dx(front+.25), y-.26,dz(front+.25),width,.094,.22,yaw)
    }
    for (let i = -3; i <= 3; i++) {
      const x0 = dx(front+.45) + i*cos*width/7
      const z0 = dz(front+.45) - i*sin*width/7
      box(0x78838b,x0,2.3,z0,.16,4.6,.36,yaw)
      box(0xffcb8e,x0,4.31,z0,.57,.19,.42,yaw)
      if (i % 3 === 0) {
        leaves(0x346254, x0, h+.79,z0,1.45,.74,1.18)
        gleam(0xffda94,x0,4.4,z0)
      }
    }
    box(0x192435,dx(front+.31),6.32,dz(front+.31),width*.84,2.18,.34,yaw)
    sign(text,sub,dx(front+.5),6.32,dz(front+.5),width*.83,2.04,yaw,tint)
    // Roof parapets, screened cooling plants and planters on the retail podium.
    box(0x687787,x,h+.42,z,width+.04,.12,depth+.05,yaw)
    box(0x283449,x,h+.508,z,width-.39,.072,depth-.4,yaw)
    const plant = rand()>.5 ? .126 : -.17
    const px = dx(-1.06)+cos*width*plant, pz=dz(-1.06)-sin*width*plant
    const aw=width*(.35+rand()*.18)
    box(0x5b687d,px,h+1.18,pz,aw,1.3,3.2,yaw)
    box(0x26364a,px,h+1.869,pz,aw-.31,.097,3.01,yaw)
    for (let i=-2;i<=2;i++) {
      const xx=px+cos*i*aw*.18, zz=pz-sin*i*aw*.18
      box(0x86939b,xx,h+1.949,zz,.18,.1,2.83,yaw)
      box(0x324054,xx+sin*1.614,h+1.24,zz+cos*1.614,aw*.145,.78,.095,yaw)
    }
    for (let i=0;i<7;i++) {
      const d=(i-3)*width*.104
      leaves(i%2?0x347753:0x4d9056,dx(front-.44)+d*cos,h+.934,dz(front-.44)-d*sin,.99,.46,.54,yaw)
    }
  }
  const shops = [
    ['邻里生鲜','FRESH MARKET','#127859'], ['岭南茶楼','YUM CHA','#914239'],
    ['香蜜书房','XIANGMI BOOKS','#154364'], ['深夜食堂','NOODLES','#8f4134'],
    ['云岸酒店','BAY HOTEL','#315878'], ['福田影城','FUTIAN CINEMA','#834653'],
    ['深圳手信','SOUVENIRS','#923a41'], ['城市运动','SPORTS','#234f7e'],
    ['湾区咖啡','BAY COFFEE','#4f3936'], ['花市','FLOWER MARKET','#914058']
  ]
  for (let i = 0; i < 6; i++) arcade(-43 + i*17.6,-56.71,0,9.25,...shops[i])
  for (let i = 0; i < 3; i++) {
    arcade(-96.28, -16 + i*18, quarterTurn, 12.5, ...shops[i+6])
    arcade(109.42, 19 - i*18,-quarterTurn,14, ...shops[(9-i)%10])
  }
  windows.flush()
}

// The slab used to be suspended 20+ metres above grade. This aligned
// (unrotated) shell meets its perimeter and the neighbouring player's deck.
export function mallShell({box}, sign) {
  const wall = 0x8b939f, blue = 0x18487a
  const cuboid = (tint, y, w, h, d) => box(tint,0,y,0,w,h,d,.08)
  cuboid(wall, 11.82, 43.79, 23.64, 31.77)
  for (const y of [3.28, 10.2, 17.9]) {
    cuboid(0x243b52, y, 43.85,4.72,31.85)
    cuboid(blue, y+2.22, 43.94,.91,31.94)
    cuboid(0xf1bb80, y+1.68, 43.93,.13,31.96)
  }
  cuboid(0x626f86,22.72,43.97,1.8,31.97)
  const t = .08
  sign('印力中心','INCITY',22.04*Math.cos(t),17.9,-22.04*Math.sin(t),13,3.05,quarterTurn+t,'#193763')
}
