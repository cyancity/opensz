// Optional local animation for a single speech turn. Network delays, loading
// audio and unavailable voices must leave the speaker at rest.
export function watchPlayback(turn,source,recording){
  if(!turn.animate)return
  function close(){
    const pose=turn.pose
    turn.pose=null
    try{pose?.stop()}catch{/* Audio must continue even if the actor leaves. */}
  }
  function start(){
    if(turn.listening!==source||turn.pose)return
    try{turn.pose=turn.animate()}catch{/* Rendering is optional. */}
  }
  function pause(){
    if(turn.listening===source)close()
  }
  turn.listening=source
  if(recording){
    source.onplaying=start
    source.onwaiting=source.onpause=pause
  }else{
    source.onstart=source.onresume=start
    source.onpause=pause
    source.onboundary=()=>{
      if(turn.listening===source)turn.pose?.boundary?.()
    }
  }
  turn.detach=()=>{
    turn.listening=null
    if(recording)source.onplaying=source.onwaiting=null
    else source.onstart=source.onresume=source.onboundary=null
    source.onpause=null
    close()
    turn.detach=null
  }
}
