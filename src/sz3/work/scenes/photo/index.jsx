// 商铺产品拍摄（委托 step:photo · 3 个环节完整任务场景）
// 环节 0：签订拍摄单；环节 1：布光与样片；环节 2：选片与结算。
import { Intro, Outro } from './IntroOutro.jsx'
import StepContract from './StepContract.jsx'
import StepLight from './StepLight.jsx'
import StepSelect from './StepSelect.jsx'
import { World } from './World.jsx'
import './photo.css'

export const meta = {
  title: '商铺产品拍摄',
  place: '购物公园品牌店 · 商业摄影',
  intro: ['灯架支好，样品摆上台面，按委托单完成 12 张商品图拍摄与结算。'],
  done: '本环节已完成',
  introMs: 2600,
  outroMs: 1850,
}

export { Intro, Outro, World }

export function Panel({ scene, finish, reduced }) {
  const idx = scene?.index ?? 0
  if (idx === 0) return <StepContract scene={scene} finish={finish} reduced={reduced} />
  if (idx === 1) return <StepLight scene={scene} finish={finish} reduced={reduced} />
  return <StepSelect scene={scene} finish={finish} reduced={reduced} />
}
