import {shopDetails} from './shopDetails.js'
import * as T from 'three'

// 门牌、中英双语导视及橱窗共用一张本地绘制的图集。每个单元有独立的边缘采样空间。
export function wongteeAtlas(){
  const c=document.createElement('canvas')
  c.width=2048;c.height=1024
  const ctx=c.getContext('2d'),tiles={}
  let seed=510
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const fill=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function panel(id,x,y,w,h,bg,fn){
    tiles[id]=[(x+2)/2048,1-(y+h-2)/1024,(x+w-2)/2048,1-(y+2)/1024]
    ctx.save()
    ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
    fill(bg,0,0,w,h)
    fn(w,h)
    ctx.restore()
  }
  function label(str,sz,x,y,color,weight=600){
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font=weight+' '+sz+'px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.fillStyle=color;ctx.fillText(str,x,y)
  }
  // All lettering and screen art is drawn here. The photographs inform the
  // proportions and colour only; no tenant graphics or ad copy are embedded.
  panel('ribbon',0,0,2048,160,'#e6dfce',()=>{
    const sky=ctx.createLinearGradient(0,0,2048,0)
    for(const [at,color] of [[0,'#18455e'],[.23,'#77aca9'],[.38,'#e5d7b9'],[.6,'#e8dfce'],[.82,'#be795a'],[1,'#28394e']])
      sky.addColorStop(at,color)
    ctx.fillStyle=sky;ctx.fillRect(0,0,2048,160)
    for(const side of [-1,1]){
      ctx.save();ctx.translate(side<0?0:2048,0);ctx.scale(-side,1)
      for(let i=0;i<39;i++){
        ctx.beginPath();ctx.moveTo(-10,23+i*2.68)
        ctx.bezierCurveTo(190,-31+i*2.18,240,161-i*3.7,388,70+Math.sin(i*.146)*30)
        ctx.bezierCurveTo(488,1,644,161-i*.47,797,165+i*3.6)
        ctx.strokeStyle=i%5===0?'#fff8deb0':'#cbe9e56b';ctx.lineWidth=1.24;ctx.stroke()
      }
      ctx.restore()
    }
    for(let i=0;i<240;i++){
      const x=rand()*2048
      fill('#fff8ed58',x,rand()*160,1+rand()*3,2)
    }
    label('皇 庭 广 场',81,1024,64,'#22424c',650)
    label('W O N G T E E    P L A Z A',26,1024,129,'#314d53',520)
    for(const x of [491,1557]){
      label('深 圳   ·   福 田',36,x,72,'#fff7e4',620)
      label('S H E N Z H E N',19,x,107,'#f3ebdc',480)
    }
  })
  panel('name',0,160,392,96,'#906557',()=>{
    for(let i=0;i<11;i++)fill('#4e3b375a',i*37,0,1,96)
    for(let i=0;i<6;i++)fill('#47373242',0,i*17,392,1)
    ctx.fillStyle='#e6b34b';ctx.beginPath();ctx.arc(57,48,32,0,Math.PI*2);ctx.fill()
    label('皇 庭 广 场',39,228,33,'#fffdf6',680)
    label('W O N G T E E   P L A Z A',15,228,72,'#fff8f1',550)
  })
  function serif(str,size,x,y,color){
    ctx.font='600 '+size+'px Georgia,"Times New Roman",serif'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(str,x,y)
  }
  panel('hotel',392,160,764,96,'#24374b',()=>{
    for(let k=0;k<22;k++)fill('#42556b',k*35+3,1,33,94)
    for(const y of [12,76])fill('#24374b',0,y,764,2)
    serif('Four Seasons Hotel',72,382,50,'#f5f2dd')
  })
  panel('stoneSign',1156,160,892,96,'#c3c1b6',()=>{
    for(let i=0;i<110;i++)for(let r=0;r<4;r++){
      const y=32*r-24*(i%3)/2
      fill(['#ded9cc','#cac8c0','#adada9','#bcbdb8','#928f8a'][Math.floor(rand()*5)],i*8.2,y,7.9,31.5)
    }
    serif('Four Seasons Hotel',70,447,52,'#75817b')
    serif('Four Seasons Hotel',70,445,49,'#1b3e3b')
  })
  const brands=[['南 岸','BAKEHOUSE','#854830'],['自然里','NATURAL','#47695f'],['花间','FLOWER LAB','#547448'],['深城书屋','CITY BOOKS','#283642']]
  for(let i=0;i<4;i++){
    panel('shop'+i,i*512,256,512,512,'#22323b',()=>{
      const [title,en,bg]=brands[i]
      shopDetails(ctx,i)
      fill('#1a41572a',0,90,512,422)
      const reflection=ctx.createLinearGradient(0,4,408,392)
      for(const [k,a] of [[0,.28],[.52,.04],[.53,.18],[.7,.04],[.85,.21],[1,.04]])reflection.addColorStop(k,'rgba(197,235,245,'+a+')')
      fill(reflection,0,90,512,422)
      fill(bg,0,0,512,94);fill('#edcc90',0,90,512,4)
      label(title,41,256,32,'#ffecc9')
      label(en,19,256,69,'#ffffff',500)
    })
    // The high sign band and the lower shop window occupy separate bays
    // on the courtyard elevations. Reuse their existing texture regions.
    const [u,v,r,t]=tiles['shop'+i]
    tiles['front'+i]=[u,v,r,t-94/1024]
    tiles['band'+i]=[u,t-84/1024,r,t]
  }
  panel('entry',0,768,512,256,'#182a31',()=>{
    const g=ctx.createLinearGradient(0,0,0,256)
    g.addColorStop(0,'#142c38');g.addColorStop(.48,'#514940');g.addColorStop(.76,'#896740');g.addColorStop(1,'#10282d');fill(g,0,0,512,256)
    // 暖色挑空内厅与地面反射。门楣只在正中出现一次，玻璃两侧保留通视。
    for(let i=0;i<5;i++){
      const x=46+i*105
      fill('#e2bf7940',x-14,50,28,121)
      fill('#302c2a',x-12,70,23,103)
      fill('#eed198',x-14,65,28,4)
      fill('#ffeecc9c',x-6,69,2,101)
      fill('#ead1aa44',x-18,174,34,45)
      fill('#fae6ba',x-30,49,5,3)
      fill('#fae6ba',x+15,53,5,3)
    }
    fill('#193e50a1',0,0,512,256)
    const gloss=ctx.createLinearGradient(0,0,480,172)
    for(const [k,a] of [[0,.27],[.22,.08],[.24,.18],[.51,.03],[.84,.16],[1,.27]])gloss.addColorStop(k,'rgba(172,219,236,'+a+')')
    fill(gloss,0,0,512,256)
    fill('#1d323d',0,0,512,50)
    fill('#ad8961',0,48,512,2)
    fill('#ccdeda75',0,158,512,8)
    for(let j=0;j<8;j++)fill('#f3ebce9c',j*64+21,161,23,2)
    fill('#28404bbe',0,235,512,21)
  })
  panel('guide',512,768,400,130,'#223036',()=>{
    label('南  门',54,200,45,'#ffebba')
    label('S O U T H   E N T R A N C E',18,200,99,'#ebf1f0')
  })
  panel('hotelCN',912,768,112,256,'#424b57',()=>{
    for(let i=0;i<4;i++)label('四季酒店'[i],47,56,35+i*62,'#f4f3ea')
  })
  panel('hotelDoor',512,898,400,126,'#5b4c3e',()=>{
    const floor=ctx.createLinearGradient(0,0,0,126)
    floor.addColorStop(0,'#826248');floor.addColorStop(.52,'#f4d299');floor.addColorStop(.9,'#996844');floor.addColorStop(1,'#47392a')
    ctx.fillStyle=floor;ctx.fillRect(0,0,400,126)
    for(let i=0;i<12;i++){
      fill('#3c2d2580',i*35,0,2,116)
      fill('#fff6b9',i*35+9,12,6,2)
    }
    for(let i=0;i<4;i++){
      fill('#412f23',i*120+9,16,18,92)
      fill('#ffe69d',i*120+29,14,2,102)
    }
    fill('#9a764e',115,83,184,22)
    fill('#fce1a0',112,83,190,3)
  })
  panel('poster',1024,768,512,256,'#0f6868',()=>{
    for(let j=0;j<13;j++){
      ctx.beginPath()
      ctx.arc(451,322,310-j*15,Math.PI,Math.PI*2)
      ctx.strokeStyle=j%2?'#a4e7d2':'#eac89d';ctx.lineWidth=5;ctx.stroke()
    }
    label('城 市 花 园',52,178,104,'#fff7da')
    label('F U T I A N    ·    S H E N Z H E N',15,166,158,'#eeeada')
  })
  panel('district',1536,768,512,256,'#753943',()=>{
    label('福 田',87,256,89,'#fff9e8')
    label('F U T I A N    C E N T R A L',22,256,185,'#f7d596')
  })
  const texture=new T.CanvasTexture(c)
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
  return {texture,tiles}
}
