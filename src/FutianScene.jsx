// 福田各图层共用一个日夜进度。保留场景中的图层顺序和地标的 Suspense 边界。
import { Suspense } from 'react'
import { Ground, ParksAndWater } from './sz/FutianLandscape.jsx'
import { StreamingDistrict } from './sz/FutianDistrict.jsx'
import { WongteePlaza } from './sz3/geo/WongteePlaza.jsx'
import { CentralPlazaFrontages } from './sz3/geo/CentralPlazaFrontages.jsx'
import { CoreStreets } from './sz3/geo/CoreStreets.jsx'
import { ExchangeFrontage } from './sz3/geo/ExchangeFrontage.jsx'
import { ExpoRidge } from './sz3/geo/ExpoRidge.jsx'
import { PingAnGlb, CivicGlb, SamsGlb } from './sz/GlbLandmarks.jsx'
import { FutianUrban } from './sz/FutianUrban.jsx'

// sz3/DayNight.jsx 每帧更新 uNight.value，0 为白天，1 为夜晚。
export const facadeUniforms = { uNight: { value: 0 } }

export function FutianScene() {
  return (
    <>
      <Ground />
      <StreamingDistrict night={facadeUniforms.uNight}/>
      <WongteePlaza night={facadeUniforms.uNight}/>
      <CentralPlazaFrontages night={facadeUniforms.uNight}/>
      <CoreStreets/>
      <ExchangeFrontage/>
      <ParksAndWater />
      <Suspense fallback={null}>
        <ExpoRidge night={facadeUniforms.uNight} />
        <PingAnGlb />
        <CivicGlb />
        <SamsGlb />
      </Suspense>
      <FutianUrban />
    </>
  )
}
