import {shelf} from '../shelf/shelf.js'
import {scopedKey} from '../../../sz3/life/profiles.js'
import {gesturePose} from '../../../sz3/avatar/gestures.js'
import {street} from './scene.js'
import {createWalk} from './session.js'
import {attachWalk} from './field.js'

export const walk=createWalk({
  shelf,read:street,pose:gesturePose,key:scopedKey('opensz-walk-progress-v2'),
})
const detach=attachWalk(walk)
if (import.meta.hot) import.meta.hot.dispose(()=>{detach();walk.dispose()})
