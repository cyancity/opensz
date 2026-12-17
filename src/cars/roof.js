import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cafeTables, drawTerrace } from './terrace.js'

export function texture(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  draw(c.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
const lit=(color,opts={})=>new T.MeshBasicMaterial({color,toneMapped:false,...opts})
export function lettering(title,sub='',bg='#102132',ink='#ffedcf'){
  return lit('white',{map:texture(1024,256,(ctx,w,h)=>{
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='bold 116px "Microsoft YaHei", sans-serif'
    ctx.fillText(title,512,sub?93:128,942)
    if(sub){
      ctx.font='500 44px "Microsoft YaHei", sans-serif'
      ctx.fillText(sub,512,200,934)
    }
  })})
}
export function contact(){
  return texture(256,256,ctx=>{
    const grad=ctx.createRadialGradient(128,128,8,128,128,128)
    for(const [r,c] of [[0,.94],[.46,.82],[.75,.38],[1,0]])grad.addColorStop(r,'rgba(0,0,0,'+c+')')
    ctx.fillStyle=grad;ctx.fillRect(0,0,256,256)
  })
}
// Equirectangular backdrop. Mountain silhouettes close the gaps where the
// full-size traffic lanes disappear behind the compressed skyline.
function dusk(ctx,w,h) {
  let seed=3109
  const next=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const grad=ctx.createLinearGradient(0,0,0,h)
  for(const [k,c] of [[0,'#060f23'],[.33,'#132c55'],[.422,'#425f90'],[.476,'#c28592'],[.495,'#ffc090'],[.55,'#303e5c'],[1,'#111c31']])grad.addColorStop(k,c)
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
  const glow=ctx.createRadialGradient(w*.28,h*.491,5,w*.28,h*.491,h*.34)
  glow.addColorStop(0,'#ffd091ad');glow.addColorStop(.5,'#f6825743');glow.addColorStop(1,'#e9765800')
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h)
  for(let i=0;i<93;i++) {
    const x=next()*w,y=h*(.407+next()*.075),length=14+next()*115
    const cloud=ctx.createLinearGradient(0,y-5,0,y+5)
    cloud.addColorStop(0,'#9a9cba00');cloud.addColorStop(.58,'#ffb69922');cloud.addColorStop(1,'#ffd3b700')
    ctx.fillStyle=cloud;ctx.beginPath();ctx.ellipse(x,y,length,1+next()*3,.012,0,Math.PI*2);ctx.fill()
  }
  ctx.fillStyle='#ffe4af';ctx.beginPath();ctx.arc(w*.28,h*.482,h*.008,0,Math.PI*2);ctx.fill()
  for(let layer=0;layer<3;layer++) {
    ctx.beginPath();ctx.moveTo(0,h)
    for(let x=0;x<=w;x+=4) {
      const a=x/w*Math.PI*2
      const ridge=.495+.013*layer+.009*Math.sin(a*14+layer*2)+.004*Math.sin(a*31)+.002*next()
      ctx.lineTo(x,h*ridge)
    }
    ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle=['#887693','#686d8f','#505b7d'][layer];ctx.fill()
  }
}
function roofBatch(){
  const g=new T.Group(),batch=new Map()
  const stone=new T.MeshStandardMaterial({color:0x242e3d,metalness:.22,roughness:.62})
  const graphite=new T.MeshStandardMaterial({color:0x161d29,metalness:.44,roughness:.36})
  const frame=new T.MeshStandardMaterial({color:0x687a86,metalness:.6,roughness:.31})
  const clear=new T.MeshStandardMaterial({color:0x77badb,metalness:.46,transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide})
  const wood=new T.MeshStandardMaterial({color:0x86512e,roughness:.53})
  const ceramic=new T.MeshStandardMaterial({color:0xf5ead6})
  const fern=new T.MeshStandardMaterial({color:0x2e7351})
  const white=lit('#fff2d8'), gold=lit('#ffc276'), guide=lit('#8f9dac'), signal=lit('#fc7247')
  const pool=()=>lit('white',{map:contact(),transparent:true,opacity:.38,depthWrite:false,color:0xffdfb7,blending:T.AdditiveBlending})
  let seed=1978
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function put(geo,mat,x,y,z,ry=0,rx=0,rz=0){
    geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')))
    geo.translate(x,y,z)
    if(!batch.has(mat))batch.set(mat,[])
    batch.get(mat).push(geo)
  }
  const box=(mat,x,y,z,w,h,d,a=0)=>put(new T.BoxGeometry(w,h,d),mat,x,y,z,a)
  const cyl=(mat,x,y,z,r,h,b=r,n=24)=>put(new T.CylinderGeometry(r,b,h,n),mat,x,y,z)
  const sign=(mat,x,y,z,w,h,ry=0)=>put(new T.PlaneGeometry(w,h),mat,x,y,z,ry)
  let pooled
  const poolAt=(x,z,w,h)=>put(new T.PlaneGeometry(w,h),pooled??=pool(),x,.019,z,0,-Math.PI/2)
  function finish(){
    for(const [mat,list] of batch){
      // Merge once instead of submitting a draw call per window, plant or lamp.
      const mesh=new T.Mesh(mergeGeometries(list),mat)
      g.add(mesh)
      for(const geo of list)geo.dispose()
    }
    return g
  }
  const palette={stone,graphite,frame,clear,wood,ceramic,fern,white,gold,guide,signal}
  return {box,cyl,sign,poolAt,put,random,finish,palette}
}

// The shell, coffee bar and skyline remain mounted when switching activities.
export function makeRoof(){
  const {box,cyl,sign,poolAt,put,random,finish,palette}=roofBatch()
  const {stone,graphite,frame,clear,wood,ceramic,fern,white,gold,signal}=palette
  // Blue-hour gradient, layers of city lights at varying depths.
  const sky=texture(2048,1024,dusk)
  put(new T.SphereGeometry(295,48,96),lit('white',{map:sky,side:T.BackSide,fog:false}),0,0,0)
  const facades=['#142239','#1c2b43','#253858','#2a3a57','#203753'].map((fill,i)=>lit('white',{map:texture(192,512,(c,w,h)=>{
    c.fillStyle=fill;c.fillRect(0,0,w,h)
    const colors=['#395072','#fdd8aa','#fff2d3','#689bc9','#85c3dd','#49608b']
    for(let y=6;y<512;y+=10)for(let x=3;x<191;x+=8){
      if(random()<.46) continue
      c.globalAlpha=.09+random()*.56
      c.fillStyle=colors[Math.floor(random()*colors.length)]
      c.fillRect(x,y,i===1?7:5,5)
    }
    c.globalAlpha=.88
    c.fillStyle=['#4081a7','#fda678','#447599','#76cdf5','#b07763'][i]
    if(i%2)c.fillRect(0,0,w,3)
    else for(let j=1;j<=w;j+=48)c.fillRect(j,0,2,h)
  })}))
  // Leave the foreground to RoofCity. The former inner skyline cut across
  // both boulevards, with façades ending in mid-air below the glass rail.
  for(let layer=0;layer<3;layer++)for(let i=0;i<96;i++){
    const a=(i+random()*.74)*Math.PI/48, r=157+layer*24+random()*12
    const h=1+random()**2*(14+layer*10),w=7+random()*7
    const x=r*Math.sin(a),z=-r*Math.cos(a)
    if(Math.abs(Math.abs(x+.08*z)-76)<21||Math.abs(Math.abs(z-.08*x)-36)<13)continue
    box(facades[Math.floor(random()*5)],x,h/2-13,z,w,h+23,w*.91,a)
    if(i%5===0)cyl(signal,x,h-1.37,z,.17,.25)
  }
  // +x points roughly south, -z east. The view towards Ping An is compressed.
  // One UV strip wraps all eight faces. A normal office-window tile stretches
  // across the taper, so draw the curtain wall and refuge floors separately.
  const glass=texture(1024,1536,(ctx,w,h)=>{
    const tint=ctx.createLinearGradient(0,0,0,h)
    for(const [k,c] of [[0,'#44678c'],[.28,'#142d4d'],[.56,'#533e59'],[.71,'#2f4059'],[1,'#13233a']])tint.addColorStop(k,c)
    ctx.fillStyle=tint;ctx.fillRect(0,0,w,h)
    for(let i=0;i<8;i++){
      const x=i*128
      ctx.fillStyle=['#809dd331','#15213772','#aca7a629','#53799641'][i%4]
      ctx.fillRect(x,0,128,h)
      for(let row=0;row<96;row++){
        const y=16*row
        if(row%16===0){
          ctx.fillStyle='#96c2d9';ctx.fillRect(x,y,128,2)
          ctx.fillStyle='#0e1e33';ctx.fillRect(x,y+2,128,10)
          continue
        }
        ctx.fillStyle='#0e162a89';ctx.fillRect(x,y,128,2)
        const chance=random()*.59
        for(let k=0;k<10;k++){
          const left=x+3+k*12.2
          if(random()<chance){
            ctx.fillStyle=['#91cce297','#f8d9a191','#eeeeed87','#6fa9ce75'][Math.floor(random()*4)]
            ctx.fillRect(left,y+4,10.6,8.8)
          }
          ctx.fillStyle='#87afcf6b';ctx.fillRect(left,y,1.18,16)
        }
      }
      for(const line of [3,122]){
        ctx.fillStyle='#96c0e7a8';ctx.fillRect(x+line,0,2.4,h)
      }
    }
  })
  const tower=new T.CylinderGeometry(2.9,10.8,82.5,8,1,true)
  put(tower,lit('white',{map:glass}),54,17.25,-99)
  put(new T.ConeGeometry(2.9,10,8),facades[2],54,63.5,-99)
  for(const [r,y] of [[2.95,58.46],[2.54,60],[1.56,63.22]])cyl(white,54,y,-99,r,.112,r,8)
  cyl(signal,54,68.57,-99,.12,.29,.12,8)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=Math.sin(a),z=Math.cos(a)
    const curve=new T.CatmullRomCurve3([new T.Vector3(54+10.8*x,-24,-99+10.8*z),new T.Vector3(54+2.9*x,58.5,-99+2.9*z),new T.Vector3(54,68.5,-99)])
    put(new T.TubeGeometry(curve,18,.13,6),white,0,0,0)
  }
  // Concrete pavers, stainless joints and glass parapet.
  box(stone,0,-.19,0,44,.36,32)
  const groundTex=texture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#828a98';ctx.fillRect(0,0,w,h)
    for(let i=0;i<24000;i++){
      ctx.fillStyle=random()>.5?'#ffffff12':'#00000015';ctx.fillRect(random()*512,random()*512,2,2)
    }
    ctx.strokeStyle='#525e6b';ctx.lineWidth=3;ctx.strokeRect(0,0,w,h)
  })
  groundTex.wrapS=groundTex.wrapT=T.RepeatWrapping;groundTex.repeat.set(22,16)
  const ground=stone.clone();ground.map=groundTex;ground.color.set('#a7b0b8')
  put(new T.PlaneGeometry(44,32),ground,0,0,0,0,-Math.PI/2)
  for(const s of [-1,1]){
    // The west wing joins the player-built deck by a 3.6 m wide footbridge.
    const side=s>0?[[21.91,0,.058,32]]:[[-21.91,-8.9,.058,14.2],[-21.91,8.9,.058,14.2]]
    for(const [x,z,w,d] of [[0,s*15.94,44,.058],...side]){
      box(clear,x,.595,z,w,1.13,d);box(frame,x,1.155,z,w,.041,d);box(gold,x,.093,z,w,.019,d)
    }
    for(let i=-21;i<=21;i+=2)box(frame,i,.57,s*15.95,.037,1.14,.054)
    for(let i=-15;i<16;i+=2)if(s>0||Math.abs(i)>1.8)box(frame,s*21.91,.57,i,.054,1.14,.037)
    if(s<0)for(const z of [-1.8,1.8])box(frame,-21.91,.57,z,.054,1.14,.037)
  }
  // Perimeter cafe, service counter and equipment.
  for(let i=0;i<48;i++)box(wood,10.2+.239*i,.01,2.24,.235,.016,24.5)
  box(graphite,15.72,1.63,-6.32,11.55,3.26,.3)
  box(graphite,15.72,3.38,-5.11,11.88,.23,5.6)
  box(gold,15.72,3.257,-2.313,11.65,.029,.08)
  for(let i=0;i<46;i++)box(wood,10.18+.246*i,1.36,-6.14,.09,2.74,.13)
  sign(lettering('天 台 咖 啡','ROOFTOP COFFEE     /     ¥ 38','#241c1b'),15.63,2.48,-6.01,5.8,1.44)
  sign(lettering('天 台 咖 啡','ROOFTOP COFFEE','#281f1a'),9.765,2.86,-4.89,4.37,1.09,-Math.PI/2)
  for(const x of [10.03,21.36])box(graphite,x,1.7,-2.45,.13,3.4,.13)
  box(wood,15.62,.515,-3.15,8.2,1.03,.95)
  box(ceramic,15.62,1.04,-3.15,8.39,.088,1.11)
  box(gold,15.62,.972,-2.666,8.12,.042,.04)
  sign(lettering('手冲咖啡   ¥38','咖啡座位区  /  每人一杯','#463328'),15.67,.625,-2.657,2.38,.6)
  box(frame,13.91,1.348,-3.19,.94,.494,.55)
  box(graphite,13.91,1.52,-3.05,.96,.156,.46)
  for(const x of [13.69,14.07]){
    put(new T.TorusGeometry(.049,.008,8,24),ceramic,x,1.507,-2.81)
    put(new T.CircleGeometry(.042,32),graphite,x,1.507,-2.813)
    box(white,x,1.56,-2.801,.046,.009,.015)
    cyl(ceramic,x,1.146,-2.827,.069,.102,.04)
    cyl(wood,x,1.199,-2.827,.061,.006)
    cyl(graphite,x,1.094,-2.827,.106,.008)
    cyl(graphite,x,1.723,-3.05,.083,.25,.048)
    cyl(graphite,x,1.395,-2.846,.069,.15)
    box(graphite,x,1.337,-2.775,.025,.027,.18)
  }
  for(let i=0;i<7;i++){
    const x=16.89+i*.184
    cyl(ceramic,x,1.163,-3.05,.062,.16,.047)
    cyl(wood,x,1.246,-3.05,.051,.004)
  }
  function plant(x,z){
    cyl(graphite,x,.288,z,.336,.58,.25)
    for(let k=0;k<15;k++){
      const a=k*2.4,d=.17+random()*.18
      const leaf=new T.SphereGeometry(1,6,6)
      leaf.scale(.068,.35+random()*.25,.084)
      put(leaf,fern,x+d*Math.cos(a),.78+random()*.41,z+d*Math.sin(a),-a,0,-.48)
    }
  }
  for(const x of [10.61,20.52])for(const z of [-2.1,1.5,6.39,12.43])plant(x,z)
  for(const [x,z] of cafeTables){
    cyl(graphite,x,.396,z,.054,.79);cyl(wood,x,.784,z,.624,.067)
    cyl(frame,x,1.569,z,.025,2.02)
    cyl(graphite,x,.093,z,.222,.127,.281)
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6
      put(new T.CylinderGeometry(.012,.012,1.461,8),frame,x+.677*Math.sin(a),2.435,z+.677*Math.cos(a),a,-1.29)
    }
    cyl(ceramic,x,2.484,z,.096,.44,1.446,12)
    put(new T.TorusGeometry(1.417,.014,6,12),gold,x,2.26,z,0,-Math.PI/2)
    for(const s of [-1,1]){
      cyl(wood,x,.458,z+s*.967,.31,.087)
      box(wood,x,.731,z+s*1.23,.552,.41,.051)
      for(const e of [-1,1])box(graphite,x+.19*e,.261,z+s*.971,.052,.51,.27)
    }
    for(const side of [-1,1]){
      const cx=x+.145*side,cz=z+.328*side
      cyl(ceramic,cx,.826,cz,.127,.011,.099,48)
      cyl(ceramic,cx,.884,cz,.073,.111,.047,48)
      put(new T.TorusGeometry(.038,.009,9,24),ceramic,cx+side*.066,.89,cz)
      cyl(wood,cx,.941,cz,.064,.004,.064,48)
      for(let j=0;j<4;j++){
        const r=.031-j*.005
        put(new T.TorusGeometry(r,.0023,7,32,Math.PI*1.25),ceramic,cx,.944,cz-.014+j*.011,Math.PI*.88,-Math.PI/2)
      }
    }
    poolAt(x,z,3.31,3.31)
  }
  for(const x of [10.145,15.5,21.472]){
    box(graphite,x,1.64,13.2,.084,3.28,.084)
    const points=[]
    for(let i=0;i<=30;i++){
      const z=-2.4+i*.52,y=3.28-.4*Math.abs(Math.sin(i*Math.PI/15))
      points.push(new T.Vector3(x,y,z))
      put(new T.SphereGeometry(.048,10,7),gold,x,y-.045,z)
    }
    put(new T.TubeGeometry(new T.CatmullRomCurve3(points),48,.008,5),graphite,0,0,0)
  }
  return finish()
}

export function makeRoofObjects(exhibit=false,layout=null,plot=false){
  const batch=roofBatch()
  const {box,cyl,sign,poolAt,put,finish,palette}=batch
  const {stone,graphite,gold,frame,clear}=palette
  // Close the glass railing when the bridge to the player's plot is absent.
  if(!plot){
    box(clear,-21.91,.595,0,.058,1.13,3.6)
    box(frame,-21.91,1.155,0,.058,.041,3.6)
    box(gold,-21.91,.093,0,.058,.019,3.6)
  }
  if(!exhibit){
    drawTerrace({...batch,...palette,texture,lit,contact})
  }else if(!layout){
    // A temporary single-model plinth, without parking or a stored layout.
    cyl(graphite,0,.032,0,3.57,.064,3.6,96)
    cyl(stone,0,.074,0,3.52,.02,3.52,96)
    put(new T.RingGeometry(3.41,3.433,96),gold,0,.085,0,0,-Math.PI/2)
  }else{
    for(const [material,...args] of layout.boxes)box(palette[material],...args)
    for(const [material,...args] of layout.discs)cyl(palette[material],...args,128)
    for(const [material,r,w,y] of layout.rings)
      put(new T.RingGeometry(r-w,r,180),palette[material],0,y,0,0,-Math.PI/2)
    for(const args of layout.pools)poolAt(...args)
    for(const [title,sub,bg,...args] of layout.signs)sign(lettering(title,sub,bg),...args)
  }
  return finish()
}

export function disposeRoof(group){
  const materials=new Set()
  for(const mesh of group.children){
    mesh.geometry.dispose()
    materials.add(mesh.material)
  }
  for(const material of materials){
    material.map?.dispose()
    material.dispose()
  }
}
