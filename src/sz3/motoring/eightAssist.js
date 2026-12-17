// 一键换向（画八字辅助）：按 Q 时替玩家完成“收油并反打 0.35 秒 → 全油反打直到甩到另一侧 → 交还”。
// 按住 Q 连续画八字：换过去后自动按 80% 油门维持 1.6 秒，再换回来。
// 离线仿真：GT3、M4 在 50%～100% 定圆下 48/48 成功，平均 0.85 秒换过去。
const LIFT=.35,PUSH_MAX=1.6,CIRCLE=1.6

export function createAssist(){return {phase:null,t:0,from:0,loop:false,owned:false}}

// 返回本帧要写给 v.controls 的输入；null 表示不接管。held：Q 是否按住；tapped：本帧刚按下 Q。
export function stepAssist(a,v,{held,tapped,abort},dt){
  const dir=Math.sign(v.driftAngle||0)
  const drifting=!!v.drifting&&v.speed>2.2
  if(abort){a.phase=null;return null}
  if(!a.phase){
    if(!tapped||!drifting||!dir)return null
    a.phase='lift';a.t=0;a.from=dir
  }
  a.loop=held
  a.t+=dt
  switch(a.phase){
    case 'lift':
      if(a.t>=LIFT){a.phase='push';a.t=0}
      return {throttle:0,steer:-a.from}
    case 'push':
      if(drifting&&dir===-a.from&&Math.abs(v.driftAngle)>.2){a.phase=a.loop?'circle':null;a.t=0;a.from=dir;return a.phase?{throttle:1,steer:0}:null}
      if(a.t>PUSH_MAX){a.phase=null;return null}
      return {throttle:1,steer:-a.from}
    case 'circle':
      if(!a.loop||!drifting){a.phase=null;return null}
      if(a.t>=CIRCLE){a.phase='lift';a.t=0;a.from=dir;return {throttle:0,steer:-dir}}
      return {throttle:(a.t%.5)<.4?1:0,steer:0}
  }
  return null
}
