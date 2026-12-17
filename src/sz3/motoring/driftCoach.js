// 漂移 QTE 教练（音游式序列）：定圆时把画八字的四步一次排出来，玩家按对一步就爆一下。
// 序列跟物理一致：① 松开 W → ② 按住反方向约 0.35 秒（W 别按）→ ③ 踩 W → ④ 换到另一侧后松开反方向。
// 纯逻辑，每帧调用 stepCoach，返回给界面的快照；hit/miss 计数变化时界面放特效和音效。
const HOLD_NEED=.25,STEP_TIMEOUT=2.2,DONE_SHOW=1.5,LOST=.8

export function createCoach(){
  return {from:0,step:0,stepT:0,hold:0,lost:0,duty:0,hits:0,misses:0,msg:'',done:0,inside:false}
}

const keysFor=from=>{
  const out=from>0?'D':'A'
  return [{key:'W',act:'松开'},{key:out,act:'按住'},{key:'W',act:'踩下'},{key:out,act:'松开'}]
}
function hit(c){c.hits++;c.step++;c.stepT=0;c.hold=0;c.msg=''}
function miss(c,msg){c.misses++;c.step=0;c.stepT=0;c.hold=0;c.msg=msg}

// v: 车辆状态；k: {gas,left,right} 玩家当下按键；dt 秒。
export function stepCoach(c,v,k,dt){
  // 近半秒内 W 按下的占比：键盘只有开和关，维持定圆靠这个比例。
  c.duty+=(Number(!!k.gas)-c.duty)*Math.min(1,dt/.5)
  const dir=Math.sign(v.driftAngle||0)
  const drifting=!!v.drifting&&v.speed>2.2
  if(c.done>0){
    c.done-=dt
    if(c.done>0)return view(c)
    c.step=0;c.from=drifting?dir:0
  }
  if(!c.from&&!drifting)return null
  if(c.step===0){
    if(!drifting){c.from=0;c.msg='';return null}
    c.from=dir
  }
  c.stepT+=dt
  const out=c.from>0?k.right:k.left
  c.inside=!!(c.from>0?k.left:k.right)
  switch(c.step){
    case 0:
      if(!k.gas)hit(c)
      break
    case 1:
      if(k.gas){miss(c,'W 松早了，先别踩');break}
      if(out){c.hold+=dt;if(c.hold>=HOLD_NEED)hit(c)}
      else c.hold=Math.max(0,c.hold-dt*2)
      if(c.stepT>STEP_TIMEOUT)miss(c,'慢了一点，再来一次')
      break
    case 2:
      if(k.gas)hit(c)
      else if(c.stepT>STEP_TIMEOUT)miss(c,'慢了一点，再来一次')
      break
    case 3:{
      const flipped=drifting&&dir===-c.from
      c.lost=drifting?0:c.lost+dt
      if(flipped&&!out){hit(c);c.done=DONE_SHOW;c.from=dir;return view(c)}
      if(c.lost>LOST||c.stepT>STEP_TIMEOUT+1)miss(c,'没甩过去，回到定圆再试')
      break
    }
  }
  if(c.step===0&&!drifting){c.from=0;return null}
  return view(c)
}

function view(c){
  const from=c.done>0?-c.from:c.from
  return {
    steps:keysFor(from),step:c.done>0?4:c.step,progress:c.step===1?Math.min(1,c.hold/HOLD_NEED):0,
    hits:c.hits,misses:c.misses,msg:c.msg,done:c.done>0,
    duty:c.step===0?c.duty:null,inside:c.step===0&&c.inside?(c.from>0?'A':'D'):null,
  }
}
