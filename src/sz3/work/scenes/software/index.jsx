// 商户小程序验收（委托，3 个环节）：完整任务场景入口。
// 按 scene.index 分支：0 准备两组模拟订单；1 手机下单 ¥135 用满减券并核对实付；2 二次用券录屏复现并交付缺陷单。
import { useState } from 'react'
import { IntroScene, OutroScene, SceneBackdrop } from './Visuals.jsx'
import { Step0Work, Step1Work, Step2Work } from './Steps.jsx'
import { WorldProps } from './WorldProps.jsx'
import './software.css'

export const meta = {
  title: '商户小程序验收',
  place: '购物公园 · 平安金融中心',
  intro: ['测试机和需求单摆在桌上，先确认测试环境与模拟订单。'],
  done: '验收环节完成',
  introMs: 2700,
  outroMs: 2100,
}

export function Intro({ scene, reduced }) {
  return <IntroScene scene={scene} reduced={reduced} />
}

export function Panel({ scene, finish, reduced }) {
  const index = scene?.index ?? 0
  const [alert, setAlert] = useState(false)

  return (
    <div className={`sw-root${reduced ? ' sw-reduced' : ''}`} data-step={index}>
      <SceneBackdrop index={index} reduced={reduced} alert={alert} />
      <div className="sw-layer">
        {index === 0 && <Step0Work scene={scene} finish={finish} reduced={reduced} />}
        {index === 1 && <Step1Work scene={scene} finish={finish} reduced={reduced} />}
        {index >= 2 && (
          <Step2Work
            scene={scene}
            finish={finish}
            reduced={reduced}
            onAlertChange={setAlert}
          />
        )}
      </div>
    </div>
  )
}

export function Outro({ scene, result, reduced }) {
  return <OutroScene scene={scene} result={result} reduced={reduced} />
}

export function World({ scene }) {
  return <WorldProps scene={scene} />
}
