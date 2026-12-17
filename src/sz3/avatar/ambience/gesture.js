export function activity(n){
  const r=n.routine
  if(n.chat||n.down||n.answer||n.away)return 0
  if(n.style?.streetCarry)return n.style.streetCarry
  if(!r||n.friendId!=null||n.residentId!=null)return 0
  if(r.readingExit){
    if(n.paused||n.steerTime)return r.carry
    // Keep the walking payload so crowd.js retains the original leg phase.
    // Use < .5 of iGait.z (below the bag bit) for 6 bits of signed turn
    // and 9 bits of start time at 64 Hz. The gesture lasts under 8 seconds.
    const angle=Math.atan2(Math.sin(r.face-n.yaw),Math.cos(r.face-n.yaw))
    const turn=Math.max(1,Math.min(63,32+Math.round(angle*64)))
    return r.carry+(turn*512+Math.floor((r.start%8)*64))/131072
  }
  return r.carry+4*(r.jog&&!n.paused?3:r.mode)
}

// Inserted into walkerPose for both position and normal. The far batch
// retains the original gait shader and does not solve fingers or gaze.
export const activitySetup=`
  float item=0.;
  #if defined(USE_INSTANCING) && defined(SZ_COMMUTER)
    float behaviour=floor(iGait.z*.125);
    item=mod(floor(iGait.z*.5),4.);
    float age=uTime-iGait.x;
    float cue=fract(iGait.z)*65536.;
    float exitTurn=0.;
    if(cue>0.){
      behaviour=1.;
      age=mod(uTime-mod(cue,512.)/64.,8.);
      exitTurn=(floor(cue/512.)-32.)/64.;
    }
    float waiting=0., reading=0.;
    if(behaviour==1.||behaviour==2.){
      float duration=behaviour==2.?5.8:3.4;
      waiting=smoothstep(0.,.48,age)*(1.-smoothstep(duration-.47,duration,age));
      if(item==1.)reading=waiting*(1.-smoothstep(duration-1.25,duration-.68,age));
    }
  #endif
`

export const carryPose=`
  float elbow=(-.46+.18*side*stride)*amp;
  float shoulder=.81*swing*side+.105*amp;
  #if defined(USE_INSTANCING) && defined(SZ_COMMUTER)
    float inward=0.;
    if(behaviour==3.){
      elbow=-1.12+.18*side*stride;
      shoulder=.72*swing*side+.31;
    }else if(item==1.&&side>0.){
      elbow=mix(-.22,-1.84,reading);
      shoulder=mix(.38*swing,-.27,reading);
      inward=-.42*reading;
      if(aSlot==13.){
        pos.z-=.01198*point;
        pos.yz=bendJoint(pos.yz,.1564*point,.61*reading-shoulder-elbow);
        pos.z+=.01198*point;
      }
    }else if(item==2.&&side>0.){
      elbow=-1.31-.18*waiting;
      shoulder=-.07+.095*swing;
      inward=-.1;
      if(aSlot==14.){
        pos.z-=.0084*point;
        pos.yz=bendJoint(pos.yz,.156*point,-shoulder-elbow);
        pos.z+=.0084*point;
      }
    }else if(item==3.&&side<0.){
      elbow=-.03;
      shoulder=-.32*swing;
    }
  #endif
  if(aPart>4.5){
    pos.yz=bendJoint(pos.yz,.226*point,elbow);
    #if defined(USE_INSTANCING) && defined(SZ_COMMUTER)
      if(inward!=0.)pos.xz=bendJoint(pos.xz,-.044*point,inward);
    #endif
  }
  pos.yz=bendJoint(pos.yz,.288*point,shoulder);
`

export const glance=`
  #if defined(USE_INSTANCING) && defined(SZ_COMMUTER)
    if(behaviour==3.){
      // Lean from the hip, not the ankle. Keep the head level.
      if(aPart<2.5||(aPart>4.5&&aPart<6.5)){
        pos.yz=bendJoint(pos.yz,.192*point,.128);
        if(aPart<.5&&position.y>.31)pos.yz=bendJoint(pos.yz,.31*point,-.09);
      }
      pos.y+=point*(.0018+.007*stride*stride);
    }else if(waiting>0.){
      // Lift the gaze above eye level to the sign. The shoulders follow
      // part of the head turn while the feet stay aligned to the path.
      float raised=waiting-reading;
      if(aPart<.5&&(position.y>.315||aSlot==8.||aSlot==11.)){
        float peek=cue>0.?exitTurn:sin(age*1.88-.8)*(behaviour==2.?.48:.35);
        float pitch=cue>0.?-.14*raised:.035*waiting;
        pos.yz=bendJoint(pos.yz,.31*point,pitch+.49*reading);
        pos.zx=bendJoint(pos.zx,0.,raised*peek-.19*reading);
      }else if(cue>0.&&raised>0.&&(aPart<2.5||(aPart>4.5&&aPart<6.5))){
        pos.zx=bendJoint(pos.zx,0.,.45*raised*exitTurn);
      }
    }
  #endif
`
