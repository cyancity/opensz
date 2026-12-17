// One local voice. Never store the line, the phone-book key or a sound
// buffer in the crowd. The slot can be recycled before playback finishes.
let speaking=null

export function voicePose(slot,generation,clock=()=>performance.now()){
  return ()=>{
    if((typeof slot!=='string'&&!Number.isInteger(slot))||!Number.isInteger(generation))return
    const start=clock()
    const line=speaking={slot:String(slot),generation,start,accent:start}
    return {
      boundary(){if(speaking===line)line.accent=clock()},
      stop(){if(speaking===line)speaking=null},
    }
  }
}

export function mouthAt(slot,generation,now){
  const line=speaking
  if(!line||line.slot!==String(slot)||line.generation!==generation)return 0
  const ms=now-line.start
  if(!Number.isFinite(ms)||ms<0||ms>30000)return 0
  // Begin only on actual playing/start. Local voices that report word
  // boundaries stress each onset. Otherwise alternate narrow and broad
  // vowel shapes, with a quiet phase between short groups of syllables.
  const beat=ms*.029+.43*Math.sin(ms*.014)
  const open=.5-.5*Math.cos(beat)
  const phrase=.68+.32*Math.cos(ms*.006)
  const accent=Math.max(0,1-(now-line.accent)/170)
  return Math.min(1,ms/48)*Math.min(1,open*phrase+.21*accent)
}
