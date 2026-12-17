// Linear colours shared by the direct renderer and the street bloom pass.
// Only the white centre peaks a little over unit luminance.
export const flame = {
  rim:[.024,.152,.96], mantle:[.04,.68,1.1],
  core:[.92,1.06,1.16], fleck:[.5,.92,1.12],
  light:'#6edbff', intensity:.019,
}

const slices = 8, flecks = 3
const capacity = 4*(slices+flecks)

export function createJetBuffers() {
  return {
    positions:new Float32Array(capacity*3), nozzles:new Float32Array(capacity*2),
    uniforms:{
      pixels:{value:0}, seconds:{value:0}, flash:{value:0}, vapour:{value:0},
      phase:{value:0}, burst:{value:0},
    },
  }
}

// Prefix shared with idle vapour. The suffix contains only the three tiny
// flecks per tip, encoded by negative nozzle.x and skipped entirely at idle.
export function bindTips(geometry, tips) {
  const {position, nozzle} = geometry.attributes
  let body = 0, particle = tips.length*slices
  for (const tip of tips) {
    for (let j=0; j<slices; j++) {
      position.setXYZ(body, tip.x, tip.y, tip.z)
      nozzle.setXY(body++, j/(slices-1), tip.radius)
    }
    for (let j=0; j<flecks; j++) {
      position.setXYZ(particle, tip.x, tip.y, tip.z)
      nozzle.setXY(particle++, -(j+.5)/flecks, tip.radius)
    }
  }
  position.needsUpdate = nozzle.needsUpdate = true
}

// No local particle simulation. A skipped frame advances the whole jet to
// the current audio sample, even when the GPU is running below 30 Hz.
export function updateJet(geometry, uniforms, state, idleSeconds) {
  const count = state.tips.length*(state.flash ? slices+flecks : slices)
  if (geometry.drawRange.count !== count) geometry.setDrawRange(0,count)
  uniforms.flash.value = state.flash
  uniforms.vapour.value = state.vapour
  uniforms.seconds.value = state.flash ? state.elapsed : idleSeconds
  uniforms.phase.value = state.phase
  uniforms.burst.value = state.serial % 128
}

export const vertex = `
  attribute vec2 nozzle;
  uniform float pixels, seconds, flash, vapour, phase, burst;
  varying vec4 plume;
  void main(){
    float s = nozzle.x;
    float fleck = s < 0.0 ? 1.0 : 0.0;
    float seed = position.x * 27.0 + s * (fleck > .5 ? 6.283185 : 9.0);
    vec3 p = position;
    float diameter, alpha;
    if(flash > 0.0){
      seed += burst*2.39996;
      if(fleck > .5){
        float lane = -s;
        float travel = min(1.0, phase*(.95 + lane*.32) + .12*lane);
        float spread = nozzle.y*(.85 + 2.65*travel);
        p.z -= .11 + .52*travel + lane*.09;
        p.x += spread*cos(seed);
        p.y += .76*spread*sin(seed) + travel*(.052 - .018*travel);
        diameter = nozzle.y*(.28 + .18*lane)*(1.0 - .28*travel);
        alpha = flash*(.66 + .2*lane)*(1.0 - smoothstep(.68,1.0,phase));
      }else{
        // Composite the translucent tip first so the white throat remains
        // visible along the axis of the pipe in a straight chase camera.
        s = 1.0-s;
        float flicker = sin(seconds*88.0 + seed);
        p.z -= .025 + s*(.21 + .36*flash);
        p.x += s*.013*flicker;
        p.y += s*s*(.043 + .021*cos(seed + seconds*64.0));
        diameter = nozzle.y*(2.38 + 2.84*sin(s*3.14159)*(1.0-.24*s) - 1.28*s + .18*flicker);
        alpha = flash*(.96 - .69*s);
      }
    }else{
      s = fract(seconds*1.16 + s*.875 + position.x*1.9);
      p.z -= .04 + s*.74;
      p.x += .08*s*sin(seed + s*4.0);
      p.y += .26*s*s + .03*s*cos(seed);
      diameter = .105 + .43*s;
      alpha = vapour*smoothstep(.0,.16,s)*(1.0-smoothstep(.18,1.0,s));
    }
    vec4 mv = modelViewMatrix*vec4(p,1.0);
    gl_Position = projectionMatrix*mv;
    gl_PointSize = clamp(diameter*pixels*projectionMatrix[1][1]/max(.1,-mv.z),1.0+.75*fleck,120.0);
    plume = vec4(s,alpha,seed,fleck);
  }
`

export const fragment = `
  uniform float flash;
  varying vec4 plume;
  void main(){
    vec2 q = gl_PointCoord*2.0-1.0;
    float r = length(q) + .045*sin(q.x*7.0+plume.z)*cos(q.y*8.0);
    float a = plume.y*(1.0-smoothstep(.26,1.0,r));
    vec3 color = vec3(.88,.93,.99);
    if(flash > 0.0){
      if(plume.w > .5){
        color = vec3(${flame.fleck});
      }else{
        float core = 1.0-smoothstep(.1,.54,r + plume.x*plume.x*.78);
        float rim = smoothstep(.3,.95,r + plume.x*.34);
        color = mix(vec3(${flame.mantle}),vec3(${flame.rim}),rim);
        color = mix(color,vec3(${flame.core}),core);
      }
    }
    gl_FragColor = vec4(color,a);
    #include <colorspace_fragment>
  }
`
