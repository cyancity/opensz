import {eyeLevel} from '../appearance.js'

const limit=(n,min,max)=>Math.max(min,Math.min(max,n))
const turn=angle=>Math.atan2(Math.sin(angle),Math.cos(angle))
function pulse(age,length) {
  if(age<=0||age>=length)return 0
  const s=Math.sin(Math.PI*age/length)
  return s*s
}

// A single expression driver per crowd. Only a live, visible street speaker
// uses it. Street slot + generation is deliberately separate from a card ID.
export function conversation(cue,mouthAt,reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')){
  let actor=null,generation,started=0,last=0,opening=-1,quiet=0
  return (n,slot,time,player,height=180)=>{
    if(!n||!player||!n.chat||n.down||n.fall){
      if(actor)cue.set(0,0,0,0)
      actor=null
      return false
    }
    if(n!==actor||generation!==n.generation||time<last){
      actor=n
      generation=n.generation
      started=last=time
      opening=-1
      quiet=0
      cue.set(0,0,0,0)
    }
    const dt=Math.min(.1,time-last),age=time-started
    last=time
    const mouth=mouthAt?.(slot,generation,performance.now())
    cue.w=Number.isFinite(mouth)?limit(mouth,0,1):0
    if(reduced?.matches){
      cue.x=cue.y=cue.z=0
      return true
    }
    if(cue.w>.08){
      // A new utterance may begin well after the card has opened. Do not
      // nod to every syllable, or during the separate greeting wave.
      if(quiet>.62&&age>.88&&!n.answer)opening=time
      quiet=0
    }else quiet+=dt
    const dx=player.pos[0]-n.x,dz=player.pos[1]-n.z
    const distance=Math.max(.18,Math.hypot(dx,dz))
    const theirY=n.y+eyeLevel*n.style.scale/500
    const ourY=(player.stepFloor??n.y)+eyeLevel*height/90000
    const nod=.065*pulse(age-.17,.44)+.045*pulse(time-opening,.36)
    const pitch=limit(Math.atan2(theirY-ourY,distance),-.19,.19)+nod
    const yaw=limit(turn(Math.atan2(dx,dz)-n.yaw),-.23,.23)
    const k=1-Math.exp(-dt*13)
    cue.x+=(pitch-cue.x)*k
    cue.y+=(yaw-cue.y)*k
    const phase=n.style.phase
    const blink=(age-.35-.04*phase)%(3.61+.16*phase)
    cue.z=pulse(blink,.195)
    return true
  }
}

// The low two bits still select glasses and a hat. Bit 2 is written once
// when the actor starts/stops speaking. The pose itself stays in a uniform.
export const speakerHead=`
  #if defined(SZ_DIALOGUE) && defined(USE_INSTANCING)
    if(iGait.w>=4.&&aPart<.5&&(aSlot==6.||position.y>.31||aSlot==8.||aSlot==11.)){
      pos.yz=bendJoint(pos.yz,.31*point,uStreetCue.x);
      pos.zx=bendJoint(pos.zx,0.,uStreetCue.y);
    }
  #endif
`

// The NPC portrait is UV-unwrapped in cm (walker.js). Sample the existing
// portrait once, even for a blink. Do not rebuild a texture or add a pass.
const speakingMap=`
  #ifdef USE_MAP
    vec2 streetUv=vMapUv;
    float shade=1.;
    if(vStreetFace>.5){
      float x=abs((streetUv.x-.5)*20.);
      float y=streetUv.y*30.+152.;
      if(uStreetCue.z>.001&&y>165.6&&y<169.&&x>1.&&x<5.65){
        float edge=x-3.36;
        float lid=167.14+.074*edge+.029*edge*edge;
        float d=y-lid;
        float closeEye=uStreetCue.z*(1.-smoothstep(1.78,2.28,abs(edge)));
        float top=smoothstep(-.09,.06,d);
        float target=mix(166.06,168.51,top);
        float cover=closeEye*(1.-smoothstep(.81,1.29,abs(d)));
        streetUv.y+=(target-y)*cover/30.;
        shade-=.76*cover*(1.-smoothstep(.045,.13,abs(d)));
      }
      if(uStreetCue.w>.001&&x<2.18&&y>157.45&&y<160.8){
        float gap=y-(159.377+.032*x*x);
        float radius=.39*uStreetCue.w*max(0.,1.-x*x*.213);
        streetUv.y-=clamp(gap,-radius,radius)*(1.-smoothstep(.57,1.24,abs(gap)))/30.;
        shade-=.79*smoothstep(.0,.09,radius)*(1.-smoothstep(radius*.59,radius+.035,abs(gap)));
      }
    }
    vec4 streetColor=texture2D(map,streetUv);
    streetColor.rgb*=shade;
    diffuseColor*=streetColor;
  #endif
`

export function bindConversation(program){
  const common='\nuniform vec4 uStreetCue;\nvarying float vStreetFace;\n'
  program.vertexShader=common+program.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvStreetFace=(aSlot==6.&&iGait.w>=4.)?1.:0.;\n#else\nvStreetFace=0.;\n#endif\n')
  program.fragmentShader=common+program.fragmentShader.replace('#include <map_fragment>',speakingMap)
}
