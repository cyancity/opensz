// © 2006 Wei Gao, Vion Nicolas. CC BY 2.0 FR. Cropped, filtered and retimed.
// See docs/audio-credits.md for the original Shtooka files and transformations.
import { createClipCache } from '../speechPack.js'
import { voicedReplies } from './lines.js'
import yes from './yes.mp3?inline'
import okay from './okay.mp3?inline'
import thanks from './thanks.mp3?inline'
import bye from './bye.mp3?inline'

// The phone dialog imports this module. Cache decoded clips only on first use.
const pack = new Map([
  ['好。', yes],
  ['没关系。', okay],
  ['谢谢！', thanks],
  ['再见！', bye],
])
export const voiceClip = createClipCache(globalThis, pack, new Set(voicedReplies))
