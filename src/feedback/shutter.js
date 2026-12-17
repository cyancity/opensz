import {ART,artLite} from '../art/preset.js'
import {raisePhotoFrame} from './photoFrame.js'

export function preparePhoto(gl,size,format,metrics) {
  return raisePhotoFrame(gl,{
    kind:'photo',format,width:size.width,height:size.height,
    pipeline:ART?(artLite?'lite':'full'):'off',
    deviceMemory:globalThis.navigator?.deviceMemory,msaa:metrics.msaa,
    pressure:metrics.gpu>45||metrics.p95>65,
  })
}
