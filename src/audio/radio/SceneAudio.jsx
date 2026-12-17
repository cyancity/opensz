import {useEffect} from 'react'
import {drive,onDrive} from '../../drive/store.js'
import {useEntry} from '../../EntryLoading.jsx'
import {radio} from './index.js'

export default function SceneAudio({roof}){
  const loading=!!useEntry()
  useEffect(()=>radio.focus('transition',loading),[loading])
  useEffect(()=>{
    const scene=()=>roof?'roof':drive.mode==='drive'?'drive':'street'
    const stop=radio.mount(scene())
    const off=roof?null:onDrive(()=>radio.setScene(scene()))
    window.addEventListener('sz-radio-toggle',radio.toggle)
    window.addEventListener('sz-radio-next',radio.next)
    return ()=>{
      window.removeEventListener('sz-radio-toggle',radio.toggle)
      window.removeEventListener('sz-radio-next',radio.next)
      off?.();stop()
    }
  },[roof])
  return null
}
