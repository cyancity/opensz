import {useSyncExternalStore} from 'react'
import {onDrive} from '../../drive/store.js'
import {sz} from '../store.js'
import {getTouchSettings,subscribeTouchSettings} from '../touch/preferences.js'
import {bikeNearby} from './riding.js'

const byBike=()=>bikeNearby(sz)

export function useQuickHints(kind){
  const bicycle=useSyncExternalStore(onDrive,byBike)
  const {contextTips}=useSyncExternalStore(subscribeTouchSettings,getTouchSettings)
  return {nearBike:kind==='walk'&&bicycle,contextTips}
}
