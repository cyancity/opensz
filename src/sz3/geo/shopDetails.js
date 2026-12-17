// 皇庭广场橱窗室内内容：0 咖啡烘焙 / 1 独立设计师服装 / 2 花艺 / 3 书店。
// 只画玻璃之后的室内，顶部 0..110 留给原招牌，不含文字与外框。
// 纯 canvas2d，无外部依赖、无随机数、无贴图；坐标 0..512。

const Q=(c,p,f)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.closePath();if(f){c.fillStyle=f;c.fill()}};
const G=(c,x,y,r,col)=>{const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(255,240,200,0)');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill()};
const B=(c,x,y,sp,a)=>{const g=c.createLinearGradient(0,y,0,512);g.addColorStop(0,a);g.addColorStop(1,'rgba(255,220,160,0)');Q(c,[x-5,y,x+5,y,x+sp,512,x-sp,512],g)};
const LAMP=(c,x,y,s)=>{c.strokeStyle='#241f1a';c.lineWidth=1.4;c.beginPath();c.moveTo(x,112);c.lineTo(x,y-3);c.stroke();Q(c,[x-13,y+11,x+13,y+11,x+7,y-4,x-7,y-4],s);G(c,x,y+13,30,'rgba(255,226,168,.55)')};
const SH=(c,x,y,rx,ry)=>{c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba(0,0,0,.34)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,7);c.fill();c.restore()};

// 一点透视房间：前窗 0..512 / 110..512，后墙 70..442 / 150..350，灭点 (256,256)
function room(c,o){
  Q(c,[0,110,70,150,442,150,512,110],o[0]);Q(c,[0,110,70,150,70,350,0,512],o[1]);Q(c,[512,110,442,150,442,350,512,512],o[2]);
  const g=c.createLinearGradient(0,150,0,350);g.addColorStop(0,o[3]);g.addColorStop(1,o[4]);Q(c,[70,150,442,150,442,350,70,350],g);
  Q(c,[0,512,70,350,442,350,512,512],o[5]);
  c.save();c.beginPath();c.rect(0,350,512,162);c.clip();c.strokeStyle=o[6];c.lineWidth=1;
  for(let i=-8;i<=8;i++){const x=256+i*74;c.beginPath();c.moveTo(x,512);c.lineTo(x+0.6328*(256-x),350);c.stroke()}
  for(let d=0.2;d<1;d+=0.2){const y=350+162*d;c.beginPath();c.moveTo(70*(1-d),y);c.lineTo(512-70*(1-d),y);c.stroke()}
  c.restore();
}

// 0 咖啡烘焙：豆袋墙架、烘豆机、岛台、冷却盘
function coffee(c){
  for(let j=0;j<3;j++){const y=180+j*56;c.fillStyle='#3d2a1c';c.fillRect(74,y,360,8);c.fillStyle='#8d6339';c.fillRect(74,y,360,2.4);
    for(let k=0;k<8;k++){const x=86+k*44,t=(k+j)%3;
      if(t===0){c.fillStyle='#d8c7a4';c.fillRect(x,y-26,20,26);c.fillStyle='#8d6339';c.fillRect(x+2,y-13,16,6)}
      else if(t===1){c.fillStyle=['#a8683c','#7b5739','#c08b52'][(k+j)%3];c.fillRect(x,y-31,23,31);c.fillStyle='#efe3c8';c.fillRect(x+2,y-27,19,9)}
      else{c.fillStyle='#ccd6d4';c.fillRect(x,y-23,17,23);c.fillStyle='#9fabaa';c.fillRect(x-2,y-26,21,4)}}}
  SH(c,153,392,70,16);
  const rg=c.createLinearGradient(104,0,202,0);rg.addColorStop(0,'#463c34');rg.addColorStop(.34,'#6b5f55');rg.addColorStop(1,'#2f2924');
  c.fillStyle=rg;c.fillRect(104,250,98,130);c.fillStyle='#241f1a';c.fillRect(104,372,98,14);
  c.fillStyle='#c9a15a';c.beginPath();c.arc(153,316,36,0,7);c.fill();c.fillStyle='#221d18';c.beginPath();c.arc(153,316,27,0,7);c.fill();
  c.fillStyle='#8e6f3c';c.beginPath();c.arc(153,316,27,3.7,5.6);c.fill();c.fillStyle='#d9c08a';c.fillRect(184,309,24,7);
  Q(c,[116,250,190,250,172,202,134,202],'#524840');c.fillStyle='#6d6157';c.beginPath();c.ellipse(153,202,19,5,0,0,7);c.fill();
  c.fillStyle='#6e6a64';c.fillRect(147,152,12,52);c.fillStyle='#4a4640';c.fillRect(144,148,18,6);
  c.fillStyle='#efe6d2';c.beginPath();c.arc(186,270,8,0,7);c.fill();c.strokeStyle='#8c2f2f';c.lineWidth=1.6;c.beginPath();c.moveTo(186,270);c.lineTo(191,266);c.stroke();
  c.fillStyle='#221d18';c.fillRect(112,386,11,10);c.fillRect(184,386,11,10);
  const tx=254,ty=352;SH(c,tx+90,ty+58,110,14);
  Q(c,[tx,ty,tx+170,ty,tx+188,ty-15,tx+18,ty-15],'#a97b41');c.fillStyle='#8a6034';c.fillRect(tx,ty,170,56);
  c.fillStyle='rgba(0,0,0,.15)';c.fillRect(tx,ty,170,6);for(let k=0;k<5;k++){c.fillStyle='#6f4a2c';c.fillRect(tx+10+k*32,ty+16,22,38)}
  for(let k=0;k<3;k++){const x=tx+24+k*36;c.fillStyle=['#c9b48c','#a8744a','#dccaa2'][k];c.fillRect(x,ty-46,26,31);c.fillStyle='rgba(0,0,0,.13)';c.fillRect(x+18,ty-46,8,31)}
  c.fillStyle='#3f3831';c.fillRect(tx+146,ty-32,32,17);c.fillStyle='#c9a15a';c.beginPath();c.arc(tx+162,ty-38,8,0,7);c.fill();
  c.fillStyle='#6b5f55';c.fillRect(418,318,8,110);c.fillStyle='#4a4640';c.fillRect(404,424,36,10);
  c.fillStyle='#8a7f70';c.beginPath();c.ellipse(422,312,38,11,0,0,7);c.fill();c.fillStyle='#5b4433';c.beginPath();c.ellipse(422,308,34,9,0,0,7);c.fill();
  for(let k=0;k<22;k++){const a=k*0.9;c.fillStyle=k%2?'#5d3b26':'#7a4d2e';c.beginPath();c.arc(422+Math.cos(a)*30,306+Math.sin(a)*8,3.2,0,7);c.fill()}
  SH(c,80,478,52,14);
  c.fillStyle='#b39a6d';c.beginPath();c.ellipse(72,436,30,40,0,0,7);c.fill();c.fillStyle='#a2895f';c.beginPath();c.ellipse(112,448,24,32,0,0,7);c.fill();
  c.fillStyle='#8e7749';c.fillRect(58,398,28,10);c.fillRect(100,414,24,9);
  B(c,150,150,58,'rgba(255,214,150,.20)');B(c,286,152,64,'rgba(255,222,170,.22)');B(c,414,150,50,'rgba(255,214,150,.16)');
  LAMP(c,150,148,'#3b2f26');LAMP(c,286,150,'#3b2f26');LAMP(c,414,148,'#3b2f26');
}

// 1 独立设计师服装：挂衣杆、模特、折衣台
function apparel(c){
  c.fillStyle='#85868d';c.fillRect(80,198,352,4);
  for(let k=0;k<10;k++){const x=96+k*35,col=['#e8e3da','#3a3940','#a9855f','#8b99a6','#c8b6a2','#5c6a5f'][(k*3)%6],h=76+(k%3)*18;
    c.strokeStyle='#c6c8ce';c.lineWidth=1.2;c.beginPath();c.moveTo(x,198);c.lineTo(x,203);c.stroke();c.beginPath();c.moveTo(x-12,209);c.lineTo(x,203);c.lineTo(x+12,209);c.stroke();
    Q(c,[x-11,206,x-17,216,x-15,206+h,x+15,206+h,x+17,216,x+11,206],col);
    c.fillStyle='rgba(0,0,0,.10)';c.fillRect(x-3,210,6,h-4);c.fillStyle='rgba(255,255,255,.13)';c.fillRect(x-16,216,3,h-16)}
  const mx=372;SH(c,mx,416,44,11);
  c.fillStyle='#26232a';c.beginPath();c.ellipse(mx,410,32,9,0,0,7);c.fill();c.fillStyle='#33303a';c.fillRect(mx-32,398,64,10);
  c.fillStyle='#3a3740';c.fillRect(mx-4,300,8,98);
  c.fillStyle='#d9c1a6';c.beginPath();c.ellipse(mx,288,10,12,0,0,7);c.fill();
  c.fillStyle='#b8483f';c.beginPath();c.moveTo(mx-11,300);c.quadraticCurveTo(mx-20,348,mx-26,392);c.lineTo(mx+26,392);c.quadraticCurveTo(mx+20,348,mx+11,300);c.closePath();c.fill();
  c.fillStyle='rgba(0,0,0,.18)';c.beginPath();c.moveTo(mx+4,300);c.quadraticCurveTo(mx+14,348,mx+20,392);c.lineTo(mx+26,392);c.quadraticCurveTo(mx+20,348,mx+11,300);c.closePath();c.fill();
  c.fillStyle='#e8e3da';c.fillRect(mx-11,296,22,7);
  const fx=96,fy=400;SH(c,fx+62,fy+46,80,12);
  Q(c,[fx,fy,fx+112,fy,fx+124,fy-12,fx+12,fy-12],'#8e8b84');c.fillStyle='#6e6b66';c.fillRect(fx,fy,112,42);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(fx,fy,112,5);
  for(let k=0;k<3;k++){const x=fx+12+k*36;for(let j=0;j<4;j++){c.fillStyle=['#e6e0d4','#b9c3cb','#c9a98a','#9aa79b','#8e94a3'][(k+j)%5];c.fillRect(x,fy-18-j*13,30,11);c.fillStyle='rgba(0,0,0,.12)';c.fillRect(x,fy-11-j*13,30,3)}}
  c.fillStyle='#3a3940';c.beginPath();c.ellipse(232,444,15,7,0,0,7);c.fill();c.fillStyle='#4a4952';c.beginPath();c.ellipse(258,452,14,6,0,0,7);c.fill();
  B(c,372,150,58,'rgba(255,226,182,.22)');B(c,186,150,66,'rgba(255,226,182,.17)');LAMP(c,372,148,'#33302f');LAMP(c,186,150,'#33302f');
}

// 2 花艺：花束、陶盆墙架、工作台
function bouquet(c,x,y,s,cols){
  c.save();c.translate(x,y);c.scale(s,s);
  c.fillStyle='#d8d2c4';c.beginPath();c.moveTo(-16,-46);c.lineTo(16,-46);c.lineTo(12,0);c.lineTo(-12,0);c.closePath();c.fill();
  c.fillStyle='rgba(0,0,0,.15)';c.fillRect(4,-46,12,46);
  for(let i=0;i<7;i++){const d=(i-3)*7;c.strokeStyle='#486f4b';c.lineWidth=2;c.beginPath();c.moveTo(d*0.3,-44);c.quadraticCurveTo(d*0.6,-78,d,-96-Math.abs(i-3)*4);c.stroke()}
  for(let i=0;i<5;i++){c.fillStyle='#5d8a56';c.beginPath();c.ellipse((i-2)*10+(i%2?7:-7),-70+(i%2?0:9),9,4,0.6,0,7);c.fill()}
  for(let i=0;i<7;i++){const d=(i-3)*10;c.fillStyle=cols[i%cols.length];c.beginPath();c.arc(d,-100-Math.abs(i-3)*5,9,0,7);c.fill();c.fillStyle='rgba(255,255,255,.32)';c.beginPath();c.arc(d-3,-103-Math.abs(i-3)*5,3,0,7);c.fill()}
  c.restore();
}
function floral(c){
  c.fillStyle='#6d5b45';c.fillRect(96,192,320,7);
  for(let k=0;k<6;k++){const x=110+k*52;
    c.fillStyle=['#b4673f','#c9a27a','#8f9c84'][k%3];c.beginPath();c.moveTo(x,192);c.lineTo(x+26,192);c.lineTo(x+22,166);c.lineTo(x+4,166);c.closePath();c.fill();
    c.fillStyle='rgba(0,0,0,.14)';c.fillRect(x+18,166,8,26);
    for(let s=0;s<3;s++){c.strokeStyle='#4d7a50';c.lineWidth=1.6;c.beginPath();c.moveTo(x+13,168);c.quadraticCurveTo(x+13+s*5-5,146,x+9+s*7-8,126);c.stroke();
      c.fillStyle=['#e8b3a0','#f2e3c4','#d4728a'][(k+s)%3];c.beginPath();c.arc(x+9+s*7-8,124-(s%2)*4,5,0,7);c.fill()}}
  SH(c,250,486,70,13);
  bouquet(c,250,430,1,['#e8b3a0','#f2e3c4','#d4728a','#e9d06a']);bouquet(c,336,392,.8,['#f4efe2','#e8b3a0','#c8d6a0']);bouquet(c,402,366,.62,['#e9d06a','#f2e3c4','#d4728a']);
  c.fillStyle='#3f3a33';c.fillRect(248,430,5,52);c.fillRect(232,478,38,8);c.fillRect(335,392,4,44);c.fillRect(321,432,36,7);
  const tx=56,ty=432;SH(c,tx+75,ty+48,96,12);
  Q(c,[tx,ty,tx+150,ty,tx+166,ty-14,tx+16,ty-14],'#8b6a45');c.fillStyle='#6d5134';c.fillRect(tx,ty,150,46);
  for(let k=0;k<5;k++){c.fillStyle='rgba(0,0,0,.13)';c.fillRect(tx+12+k*30,ty+8,18,38)}
  c.fillStyle='#cfd3d0';c.beginPath();c.moveTo(84,ty-14);c.lineTo(116,ty-14);c.lineTo(112,ty-52);c.lineTo(88,ty-52);c.closePath();c.fill();
  for(let k=0;k<6;k++){c.strokeStyle='#4d7a50';c.lineWidth=1.5;c.beginPath();c.moveTo(100,ty-50);c.quadraticCurveTo(100+k*4-10,ty-72,96+k*6-14,ty-86);c.stroke();
    c.fillStyle=['#e8b3a0','#f2e3c4','#d4728a'][k%3];c.beginPath();c.arc(96+k*6-14,ty-88,5,0,7);c.fill()}
  c.strokeStyle='#c8ccd0';c.lineWidth=2;c.beginPath();c.moveTo(140,ty-20);c.lineTo(162,ty-44);c.stroke();c.beginPath();c.moveTo(150,ty-18);c.lineTo(168,ty-40);c.stroke();
  c.strokeStyle='#3f5f6b';c.lineWidth=2;c.beginPath();c.arc(136,ty-16,7,0,7);c.stroke();c.beginPath();c.arc(152,ty-14,7,0,7);c.stroke();
  c.fillStyle='#c96b6b';c.beginPath();c.arc(198,ty-22,12,0,7);c.fill();c.fillStyle='#a34f4f';c.beginPath();c.arc(198,ty-22,5,0,7);c.fill();
  for(let k=0;k<3;k++){const x=430+k*22,y=440-k*4;c.fillStyle=['#b4673f','#c9a27a','#a4573a'][k];c.beginPath();c.moveTo(x-11,y);c.lineTo(x+11,y);c.lineTo(x+8,y-30);c.lineTo(x-8,y-30);c.closePath();c.fill();c.fillStyle='#4d7a50';c.beginPath();c.arc(x,y-34,9,0,7);c.fill()}
  c.strokeStyle='#5a5f4c';c.lineWidth=1.4;c.beginPath();c.moveTo(196,112);c.lineTo(196,150);c.stroke();
  c.fillStyle='#8f6a45';c.beginPath();c.moveTo(180,150);c.lineTo(212,150);c.lineTo(204,172);c.lineTo(188,172);c.closePath();c.fill();
  c.fillStyle='#4d7a50';c.beginPath();c.arc(196,166,16,3.1,6.2);c.fill();
  B(c,250,150,60,'rgba(255,226,178,.20)');B(c,336,150,54,'rgba(255,226,178,.18)');LAMP(c,250,148,'#3a3630');LAMP(c,336,150,'#3a3630');
}

// 3 书店：书架、展桌、扶梯、阅读椅
function books(c){
  const S=['#7a4b3a','#3f5560','#6a7a4a','#8a6a3c','#5a4a5e','#a8674a','#46604f','#7c4a4a'];
  for(let j=0;j<3;j++){const y=178+j*58;
    c.fillStyle='#382719';c.fillRect(74,y,364,9);c.fillStyle='#7a5533';c.fillRect(74,y,364,2.4);
    let x=84;
    for(let k=0;k<44;k++){const w=6+((k*5+j*3)%7),h=30+((k*7+j*5)%13);
      c.fillStyle=S[(k+j*2)%8];c.fillRect(x,y-h,w,h-2);c.fillStyle='rgba(255,255,255,.20)';c.fillRect(x,y-h+4,w,2);c.fillStyle='rgba(0,0,0,.18)';c.fillRect(x+w-1,y-h,1,h-2);
      x+=w+2;if(x>424)break}}
  const tx=214,ty=374;SH(c,tx+96,ty+50,110,12);
  Q(c,[tx,ty,tx+176,ty,tx+192,ty-13,tx+16,ty-13],'#7d5734');c.fillStyle='#5f4026';c.fillRect(tx,ty,176,46);
  for(let s=0;s<3;s++){const x=tx+22+s*54;for(let j=0;j<3;j++){c.fillStyle=S[(s*2+j)%8];c.fillRect(x,ty-16-j*12,44,10);c.fillStyle='#efe4cd';c.fillRect(x+2,ty-13-j*12,40,4)}}
  c.fillStyle='#7a4b3a';c.fillRect(150,442,54,13);c.fillStyle='#efe4cd';c.fillRect(152,445,50,5);
  c.fillStyle='#3f5560';c.fillRect(156,429,48,13);c.fillStyle='#efe4cd';c.fillRect(158,432,44,5);
  c.strokeStyle='#8a6034';c.lineWidth=4;c.beginPath();c.moveTo(100,240);c.lineTo(78,444);c.stroke();c.beginPath();c.moveTo(124,240);c.lineTo(102,444);c.stroke();
  c.lineWidth=3;for(let k=0;k<8;k++){const t=k/7,y=252+186*t;c.beginPath();c.moveTo(100-22*t-12,y);c.lineTo(100-22*t+24,y);c.stroke()}
  const hx=430;SH(c,hx,458,48,11);
  c.fillStyle='#4a5a52';c.fillRect(hx-28,372,56,14);c.fillStyle='#3e4c46';c.fillRect(hx-28,386,56,44);
  c.fillStyle='#5c6f64';c.fillRect(hx-32,430,10,26);c.fillRect(hx+22,430,10,26);c.fillStyle='#3e4c46';c.fillRect(hx-26,316,14,58);
  c.fillStyle='#c9a98a';c.fillRect(hx-26,368,60,6);
  B(c,300,150,64,'rgba(255,224,172,.20)');B(c,150,150,54,'rgba(255,224,172,.16)');LAMP(c,300,148,'#332c22');LAMP(c,150,150,'#332c22');
}

export function shopDetails(ctx,i){
  const s=((i%4)+4)%4;
  const R=[
    ['#2c2019','#4a3324','#3a271c','#7b5436','#3d2a1d','#5b3f2b','rgba(0,0,0,.16)'],
    ['#242429','#3a3a42','#2f2f36','#4a4a52','#24242a','#3a3a42','rgba(255,255,255,.07)'],
    ['#28302a','#3d4a3c','#344033','#8d9a82','#3f4a3c','#7a6853','rgba(0,0,0,.15)'],
    ['#221b15','#3c3024','#332a20','#6a4a30','#2e2119','#5a4128','rgba(0,0,0,.2)']][s];
  ctx.save();
  ctx.beginPath();ctx.rect(0,110,512,402);ctx.clip();
  room(ctx,R);
  [coffee,apparel,floral,books][s](ctx);
  ctx.restore();
}
