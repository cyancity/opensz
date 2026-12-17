import {W,H,slots,contains,boards,projectPaper,changeBoard} from './folds.js'
import {change} from './story.js'
import {clamp} from './score.js'

export const sourcePoint=(x,y,box)=>[(x-box.left)*W/box.width,(y-box.top)*H/box.height]
export function hitBoard(d,[x,y]){
  if(d.stage!=='fold'||x<35||x>645||y<30||y>H)return null
  if(y>290){
    const byPin=boards.find(id=>Math.abs(slots[d[id].slot]-x)<60)
    if(byPin)return byPin
  }
  const model=projectPaper(d)
  return boards.find(id=>model[id].ink.some(shape=>contains(shape,x,y)))||null
}

export function dragBoard(d,id,[x0,y0],[x,y]){
  if(!d||d.stage!=='fold'||!boards.includes(id)||d[id].clip)return null
  const dx=x-x0,dy=y0-y
  if(![dx,dy].every(Number.isFinite))return null
  const field=Math.abs(dx)>=Math.abs(dy)?'slot':'fold'
  const delta=field==='fold'?Math.round(dy/68):Math.round(dx/(slots[1]-slots[0]))
  const value=clamp(d[id][field]+delta,0,2)
  const next=changeBoard(d,id,field,value)
  return {id,field,value,next,occupied:field==='slot'&&value===d[id==='roof'?'stairs':'roof'].slot}
}

// A companion's own gesture is interpreted locally and only on request.
// No identity, simulated participant, hidden acceptance or room traffic.
export function suggestion(d,peer){
  if(peer!=='wave'&&peer!=='clap')return null
  const wave=peer==='wave',gesture=wave?'挥手':'鼓掌'
  let value,label
  if(d.stage==='fold'){
    const id=wave?'roof':'stairs'
    value={id,field:'fold',value:2}
    label=wave?'展开长檐':'拉满台阶'
  }else if(d.stage==='light'){
    value=(d.low?3:1)+(wave?0:1)
    label='灯档 '+value
  }else if(d.stage==='player'&&!d.step){
    value=wave?'down':'up'
    label=wave?'送客下楼':'开门入场'
  }else if(d.stage==='finish'){
    value=wave?'roof':'stairs'
    label=wave?'檐口先暗':'台阶先暗'
  }
  if(!label)return null
  const next=change(d,value)
  return next?{next,gesture,label,value}:null
}
