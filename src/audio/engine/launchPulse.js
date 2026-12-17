// Shared with the transmission: 8 cycles/s, ignition cut for the first 36%.
// The existing sample/fallback bus carries the pulse. Never synthesize a
// throttle lift, swap to the coasting bank or restart the looping sources.
const period=1/8, off=.36, floor=.14
const closeTime=.004, openTime=.005

export function cancelPulse(engine,now){
  if(engine._launchEpoch==null&&engine._resumeAt==null)return
  engine._ignition.gain.cancelScheduledValues?.(now)
  engine._launchEpoch=null
  engine._resumeAt=null
}

// Only an upshift opens the clutch here. The same countdown is also
// supplied on downshifts, which must keep their rev-matching blip.
export function shiftTime(engine,shift,gear,left,dt){
  if(gear<=0||shift<0||!engine.profile.shift)return 0
  const previous=engine._shiftTimer
  if(!shift&&!previous)return 0
  if(Number.isFinite(left))return Math.max(0,left)
  return shift>0?(engine.profile.shift.cutMs??80)/1000:Math.max(0,previous-dt)
}

export function ignitionLevel(engine,now,level,phase,remaining=0){
  const gain=engine._ignition.gain
  if(phase==null){
    // Reconnect on the audio clock, even if a frame spans a whole shift.
    if(remaining>0&&gain.cancelScheduledValues){
      const end=now+remaining
      if(engine._resumeAt!=null&&Math.abs(engine._resumeAt-end)<.003)return
      cancelPulse(engine,now)
      gain.setTargetAtTime(.13,now,closeTime)
      gain.setTargetAtTime(1,end,.012)
      engine._resumeAt=end
      return
    }
    const reconnect=engine._resumeAt!=null
    cancelPulse(engine,now)
    if(remaining>0)gain.setTargetAtTime(.13,now,closeTime)
    else gain.setTargetAtTime(level,now,reconnect ? .012 : .007)
    return
  }
  if(engine._resumeAt!=null)cancelPulse(engine,now)
  const cut=phase<off
  const target=cut?floor:1
  const epoch=now-phase*period
  // Paint frames may straddle the entire 45 ms cut. Queue the next cycle
  // on the audio clock and re-anchor once per cycle or after timing drift.
  if(gain.cancelScheduledValues){
    if(engine._launchEpoch!=null&&Math.abs(epoch-engine._launchEpoch)<.006)return
    gain.cancelScheduledValues(now)
    engine._launchEpoch=epoch
  }
  gain.setTargetAtTime(target,now,cut?closeTime:openTime)
  if(gain.cancelScheduledValues){
    if(cut)gain.setTargetAtTime(1,epoch+off*period,openTime)
    gain.setTargetAtTime(floor,epoch+period,closeTime)
    gain.setTargetAtTime(1,epoch+(1+off)*period,openTime)
  }
}
