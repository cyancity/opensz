// 福田站迎宾（step:welcome）：2 环节完整任务场景（开场过场 + 动手干活 + 收工卡 + 3D 现场道具）。
import Intro from './Intro.jsx'
import Panel from './Panel.jsx'
import Outro from './Outro.jsx'
import World from './World.jsx'
import './welcome.css'

export const meta = {
  title: '福田站迎宾',
  place: '福田站 · 益田路口',
  intro: ['早高峰的人流从闸机涌出来，出行服务台请你帮忙核对并送出换乘卡。'],
  done: '交接完成',
  introMs: 2600,
  outroMs: 2100,
}

export { Intro, Panel, Outro, World }
