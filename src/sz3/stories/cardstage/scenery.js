import {base,W} from './folds.js'

const brass='#f3ba70',satin='#fff2cb',dark='#1b2435'
function skyline(p,night){
  const {line,circle,rect,poly,star}=p
  const mellow=night?'#2c4959':'#bd7971'
  circle(457,92,52,night?'#f8daa4':'#ffedb0')
  if(night)circle(437,76,43,'#263b52')
  for(const [x,y,r] of [[148,88,6],[528,159,6],[272,65,4],[352,191,7],[420,50,5],[191,162,5],[504,83,3],[601,114,3]]){
    star(x,y,r,'#fff2c0')
  }
  for(const [x,y] of [[126,108],[400,92],[482,134],[229,180]]){
    line([[x,y],[x+55,y],[x+40,y-5],[x+99,y-5]],'#ffe6c590',2)
  }
  poly([[10,255],[74,202],[115,234],[211,160],[350,240],[419,196],[476,218],[580,151],[665,233],[665,310],[10,310]],mellow)
  for(let layer=0;layer<2;layer++){
    const tone=layer?(night?'#102536':'#64455a'):(night?'#223649':'#9b6064')
    for(let i=0;i<18;i++){
      const x=36+i*36+layer*9,y=187+((i+3)*51%73)+layer*41,h=314-y
      if(!layer&&i===2){
        poly([[x-2,310],[x+3,167],[x+16,128],[x+26,167],[x+36,310]],tone)
        line([[x+16,126],[x+16,218]],brass,1.5)
      }
      rect(x,y,32,h,tone)
      rect(x+5,y-6-(i%4)*2,15,10+(i%4)*2,tone)
      for(let n=0;n<6;n++){
        if((i+n*3+layer)%5<2)rect(x+5+n%2*11,y+n*6+5,7,2,night?'#f7be83':'#f6b389')
      }
    }
  }
  // A row of flat-cut palms at the sides leaves the silhouette unobstructed.
  for(const [x,y,s] of [[103,208,1],[560,247,-1],[587,217,-1],[129,257,1]]){
    line([[x-10*s,313],[x,y]],dark,5)
    for(const [u,v] of [[12,-18],[38,-8],[24,6],[-26,-14],[-23,11]]){
      poly([[x,y],[x+u*.38,y+v*.57-7],[x+u,y+v],[x+u*.43,y+v*.48]],dark)
    }
  }
}

export function background(p,v){
  const {rect,shade,line}=p
  const fill=v.rear?shade(46,310,'#f3c487','#fff4c8','#e7aa6d'):
    v.night?shade(0,310,'#15273d','#354d61','#bc6160'):shade(23,280,'#385b6b','#ec977a','#ffd07d')
  rect(0,0,680,338,fill)
  if(v.rear){
    for(let x=57;x<639;x+=68)line([[x,49],[x,307]],'#8f6c3936')
    for(let y=64;y<307;y+=34)line([[42,y],[638,y]],'#8f6c3936')
    line([[180,132],[500,132]],'#945248',2,[5,6])
  }else skyline(p,v.night)
  rect(0,base,W,28,shade(305,332,'#c68557','#603646'))
}

function wing(p,close){
  const {poly,line,circle,rect,shade}=p
  const x=75+266*close,edge=x+25*(1-close)
  const silk=shade(57,312,'#ad554b','#923b42','#6e2a3b')
  poly([[0,31],[edge,31],[x-8,213],[x,323],[0,323]],silk)
  for(let i=1;i<=8;i++){
    const a=edge*i/8,b=(x-8)*i/8,c=x*i/8
    poly([[a-9,42],[a,42],[b,213],[c,322],[c-8,322],[b-6,213]],i%2?'#702234':'#f985584d')
  }
  line([[edge,35],[x-8,213],[x,323]],brass,3)
  if(close<.18){
    line([[32,202],[65,213],[76,212]],brass,4)
    circle(67,216,5,brass)
    poly([[67,220],[59,239],[73,239]],brass)
  }
  rect(0,0,25,330,dark)
}

export function theatre(p,v){
  const {circle,line,poly,shade,rect,ctx,star,isolate}=p
  wing(p,v.curtain)
  isolate(()=>{ctx.translate(W,0);ctx.scale(-1,1);wing(p,v.curtain)})
  const frame=shade(0,351,'#21454c','#14293a','#16373f')
  rect(0,0,680,39,frame)
  rect(0,328,680,82,frame)
  for(const x of [7,638]){
    rect(x,0,35,331,'#214750')
    rect(x+4,25,26,300,'#122637')
    line([[x+10,28],[x+10,315]],brass,1.5)
    line([[x+27,31],[x+27,321]],brass,1.5)
    for(let i=0;i<6;i++){
      const y=52+48*i
      circle(x+18,y,5,'#e6a468')
      circle(x+18,y,3,satin)
    }
  }
  for(let i=0;i<8;i++){
    const x=40+i*75
    poly([[x,30],[x+75,30],[x+63,45],[x+39,52],[x+13,45]],'#853443',brass,2)
  }
  rect(6,7,668,24,'#1d3543')
  line([[8,26],[673,26]],brass,2)
  for(let i=0;i<30;i++)circle(21+i*22,16,2.6,satin)
  poly([[282,27],[399,27],[371,48],[340,56],[309,48]],'#1d454d',brass,2)
  star(340,39,11,'#fff0bd')
  for(const x of [317,362])star(x,36,5,brass)
  for(const y of [331,398])line([[5,y],[674,y]],brass,2)
  for(const x of [30,650])star(x,365,11,brass)
  for(const [a,b] of [[47,126],[554,633]])for(const y of [360,368]){
    line([[a,y],[b,y]],'#dda367',1.5)
  }
  if(v.curtain>.87){
    isolate(()=>{
      circle(340,183,52,'#782f40',brass,2)
      circle(340,183,46,'#193d46',brass,1)
      poly([[307,178],[322,166],[357,166],[373,178],[365,183],[315,183]],satin)
      poly([[319,183],[326,183],[326,195],[345,195],[345,191],[351,191],[351,187],[358,187],[358,198],[319,198]],brass)
      star(350,153,6,satin)
      for(const x of [266,414])star(x,183,9,brass)
    },(v.curtain-.87)/.13)
  }
}
