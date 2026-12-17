import {base,W,H,slots} from './folds.js'
import {brush} from './ink.js'
import {background,theatre} from './scenery.js'

const chalk='#fff3c8',brass='#f4bc72',blue='#243548',ice='#7ffff2'
function lamp(p,x,y,target,r,light){
  if(!light)return
  p.isolate(()=>{
    const [tx,ty]=target
    p.poly([[x-6,y],[x+6,y],[tx+r,ty],[tx-r,ty]],p.shade(y,ty,'#fffda353','#ffbd5340','#ffd486ad'))
    p.circle(tx,ty,r*.57,'#ffcb6331')
    p.circle(x,y,9,'#fff29b')
    p.line([[x,y],[tx-r,ty]],'#fff2be84')
    p.line([[x,y],[tx+r,ty]],'#fff2be84')
  },light)
}

function roof(p,v){
  const {edge,post,side,trim,fold,at,h,length:a,ridge}=v.model.roof
  const {line,poly,circle,isolate,ctx}=p
  const edgeOn=Math.abs(edge[3][0]-edge[0][0])<1
  const ink=v.rear?'#273747':v.selected==='roof'?ice:'#402d3e'
  if(v.rear){
    for(const shape of v.model.roof.ink)poly(shape,blue,ink,1.5)
    return
  }
  const lit=v.eaves>0||!v.night
  poly(side,lit?'#b95735':'#914b43',ink,2)
  poly(post,lit?'#e59256':'#954b43',ink,2)
  if(!edgeOn){
    poly([at(-21,0),at(0,0),at(-6,h-16),at(-21,h-16)],lit?'#f6b869':'#be6955')
    line([at(-10,2),at(-10,h-13)],chalk,2,[5,6])
    for(let i=0;i<4;i++)line([at(-17,h-26-i*5),at(17,h-36-i*5)],'#67394e',2)
  }
  poly(edge,lit?'#f0a466':'#a25647',ink,2)
  poly(trim,lit?'#f8cb85':'#d7845b',ink,2)
  if(edgeOn){
    poly([at(-21,h+ridge),at(-21,h+ridge,21),at(a,h+4,21),at(a,h+4)],'#f4af68',ink,2)
  }else{
    const n=Math.max(3,Math.floor((a+17)/36))
    for(let i=0;i<n;i++){
      const u=-21+i*(a-47)/n,b=u+(a-47)/n
      poly([at(u,h+5),at(u,h+ridge),at(b,h+5)],i%2?'#ba5f41':'#d87b48')
      line([at(u,h+5),at(u,h+ridge)],chalk,1.4)
      line([at(u,h-12),at((u+b)/2,h+3),at(b,h-12)],'#813a39',2.6)
      circle(...at(u,h-12),2.1,'#a64237')
    }
    line([at(-52,h+4),at(a-4,h+4)],chalk,2.3,[7,4])
    line([at(-45,h-17),at(a-12,h-17)],lit?chalk:brass,2)
    if(v.eaves)isolate(()=>{
      for(let i=0;i<10;i++){
        const xy=at(-24+i*(a-6)/9,h-11)
        circle(...xy,8,'#fff9b746')
        circle(...xy,3.4,'#fff9b7')
      }
    },v.eaves)
  }
  poly(fold,'#ae563a',ink,1.6)
  if(v.selected==='roof')isolate(()=>{
    ctx.translate(0,-4)
    line(edge.slice(0,4),ice,2,[7,5])
  })
}
function stairs(p,v){
  const {back,outline,steps,at,h,w}=v.model.stairs
  const {poly,line,circle}=p
  const edgeOn=Math.abs(outline.at(-1)[0]-outline[0][0])<1
  const ink=v.selected==='stairs'?ice:'#182e40'
  if(v.rear){
    for(const shape of v.model.stairs.ink)poly(shape,blue,blue,1.5)
    return
  }
  poly(back,'#225961',ink,2)
  const lit=v.steps||!v.night
  const side=lit?'#348581':'#32636b',face=lit?'#69c3a3':'#398288'
  for(let i=steps.length-1;i>=0;i--){
    const {tread,riser,face:panel}=steps[i]
    poly(panel,face,'#1c5259',1.2)
    poly([panel[0],panel[1],panel[3]],side)
    if(!edgeOn){
      line([panel[1],panel[0]],'#acf1c3',1.6,[4,4])
      line([at(w*i+2,h*(i+1)-5),at(w*(i+1)-2,h*(i+1)-5)],'#233f45',1.6)
      if(v.steps)p.isolate(()=>{
        const pt=at(w*(i+.5),h*(i+1)-9)
        circle(...pt,7,'#ffff9852')
        circle(...pt,3,chalk)
      },v.steps)
    }
    poly(riser,edgeOn&&i%2?side:face,ink,1.4)
    poly(tread,lit?chalk:'#8dc5b8',lit?chalk:'#8dc5b8',1.4)
  }
  line(outline,v.selected==='stairs'?ice:lit?chalk:'#92dbbf',v.selected==='stairs'?3:1.7)
}
function actor(p,a,alpha){
  const {line,circle,poly,isolate}=p
  const {x,y,lead,trail,swing,wave,sign}=a
  const color='#d33f30',ink='#131f33'
  isolate(()=>{
    for(const [fx,fy] of [trail,lead]){
      line([[x,y-15],[(x+fx)/2+2*sign,(y-15+fy)*.5-2],[fx,fy-2],[fx+2*sign,fy-2]],ink,4.5)
    }
    const neck=y-25
    line([[x,neck],[x-sign*(7+swing),neck+7],[x-sign*9,neck+12]],ink,3.7)
    poly([[x-4,neck-2],[x+4,neck-2],[x+8,y-11],[x-8,y-11]],color,ink,1.5)
    poly([[x-6,y-11],[x-4,neck],[x+4,y-11]],'#ff8053')
    line([[x+1,neck],[x+sign*9,neck+4-wave*5],[x+sign*(10-3*swing),neck+9-19*wave]],ink,4)
    circle(x+sign*(10-3*swing),neck+9-19*wave,2.5,brass)
    circle(x,neck-5,6,ink)
    poly([[x-10,neck+4],[x+3,neck],[x-3,neck-2],[x-16,neck+1+swing*2]],'#ffbe5f')
    poly([[x-8,neck-7],[x,neck-14],[x+10,neck-7]],chalk,ink,1)
    poly([[x-8,neck-7],[x,neck-14],[x+4,neck-7]],brass)
  },alpha)
}

function packageFlats(p){
  const {rect,line,poly,circle}=p
  rect(150,236,380,71,'#743c3e')
  poly([[150,236],[174,219],[506,219],[530,236]],'#e8af73',blue,2)
  rect(150,240,380,60,'#d48655')
  rect(150,240,380,24,'#f5be76')
  for(const x of [185,467]){
    rect(x,239,29,67,'#3f756b')
    line([[x+14,239],[x+14,304]],chalk,1.6,[4,6])
    circle(x+14,253,4,brass)
  }
  rect(295,208,90,12,blue)
  rect(295,209,12,26,blue)
  rect(373,209,12,26,blue)
  line([[228,279],[452,279]],'#985945',2,[7,4])
  circle(340,270,30,'#234651',chalk,3)
  p.star(340,270,17,brass)
}

function clamps(p,d,v){
  const {line,circle,rect,poly}=p
  slots.forEach((x,i)=>{
    const id=i===d.roof.slot?'roof':i===d.stairs.slot?'stairs':null
    const selected=id&&id===v.selected
    const color=selected?ice:id?brass:'#839699'
    const clip=id&&d[id].clip
    rect(x-50,351,100,19,'#0e1f30')
    line([[x-50,349],[x+50,349]],color,2)
    for(let n=0;n<=i;n++)circle(x+n*10-i*5,386,2.7,color)
    if(!id)return
    const plate=id==='roof'?'#e88557':'#63b79d'
    if(v.open===1&&!v.night){
      rect(x-26,304,52,16,plate)
      line([[x-26,305],[x+26,305]],selected?ice:chalk,2)
      for(const a of [x-18,x+18])circle(a,312,3,blue)
    }
    poly([[x-28,355],[x+28,355],[x+21,369],[x-21,369]],plate,color,1.5)
    line([[x-12,364],[x-10,clip?370:343],[x+10,clip?370:343],[x+12,364]],blue,4)
    line([[x-12,364],[x-10,clip?370:343],[x+10,clip?370:343],[x+12,364]],selected?ice:chalk,2.4)
  })
}

export function paint(ctx,d,v){
  const p=brush(ctx)
  p.isolate(()=>{
    ctx.scale(ctx.canvas.width/W,ctx.canvas.height/H)
    ctx.lineJoin='round'
    ctx.lineCap='round'
    p.isolate(()=>{
      p.crop(0,0,W,328)
      if(v.zoom&&v.actor){
        ctx.translate(340,209)
        ctx.scale(1+.68*v.zoom,1+.68*v.zoom)
        ctx.translate(-340-(v.actor.x-340)*.7*v.zoom,-209-(v.actor.y-236)*.7*v.zoom)
      }
      background(p,v)
      lamp(p,298-v.high*36,47,v.model.roof.at(112,v.model.roof.h-33),99+v.high*26,v.eaves)
      lamp(p,420+v.low*59,47,v.model.stairs.at(72,2),59+v.low*24,v.steps)
      if(v.open>.02){
        stairs(p,v)
        roof(p,v)
        if(v.actor)actor(p,v.actor,v.actorAlpha)
      }
      if(v.open<.7)p.isolate(()=>packageFlats(p),Math.max(0,1-v.open/.7))
      if(v.check){
        const [x,y]=v.check.at,c=v.check.ok?'#095f58':'#c7162c'
        p.circle(x,y,21,'#fff4c08a',c,3)
        p.line(v.check.ok?[[x-9,y],[x-3,y+6],[x+9,y-7]]:[[x,y-11],[x,y+3]],c,4)
        if(!v.check.ok)p.circle(x,y+10,2.3,c)
      }
    })
    theatre(p,v)
    clamps(p,d,v)
  })
}
