import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,RepeatWrapping,Vector3} from 'three'
import {makeRanges,uploadSegments} from './skidSegments.js'
import {SMOKE_LIFE,firstPuff} from './tyreSmoke.js'

const tile=64
// A periodic density field, generated once. Four spatial frequencies break
// up the edge without using a screen-space filter or per-pixel hash loops.
function turbulence(){
  const bytes=new Uint8Array(tile*tile)
  const data=new Float32Array(tile*tile)
  const knots=new Float32Array(32*32)
  let seed=117
  for(let n=4;n<=32;n*=2){
    for(let k=0;k<n*n;k++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      knots[k]=seed/4294967296
    }
    const step=n/tile,gain=1/Math.sqrt(n)
    for(let y=0;y<tile;y++){
      const j=Math.floor(y*step),a=n*j,b=n*((j+1)%n)
      const v=y*step-j,q=v*v*(3-2*v)
      for(let x=0;x<tile;x++){
        const i=Math.floor(x*step),next=(i+1)%n
        const u=x*step-i,p=u*u*(3-2*u)
        const top=knots[a+i]*(1-p)+knots[a+next]*p
        const bottom=knots[b+i]*(1-p)+knots[b+next]*p
        data[y*tile+x]+=gain*(top*(1-q)+bottom*q-.5)
      }
    }
  }
  for(let i=0;i<data.length;i++)bytes[i]=Math.max(0,Math.min(255,128+data[i]*430))
  const map=new DataTexture(bytes,tile,tile,RedFormat)
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function makePlume(){
  const map=turbulence()
  return {
    uniforms:{now:{value:0},screen:{value:0},day:{value:1},ray:{value:new Vector3(0,1,0)},
      cap:{value:96},detail:{value:0},noiseMap:{value:map}},
    ranges:makeRanges(),light:null,scene:null,children:0,refresh:false,
    dispose(){map.dispose()},
  }
}

export function syncPlume(points,state,t,now,height,level,scene,seat){
  points.visible=!seat&&t.smoke>0
  if(!points.visible){
    if(t.hazeCount)state.refresh=true
    return
  }
  // React Three Fiber may copy the uniforms. Update the live material.
  const u=points.material.uniforms
  u.now.value=now
  u.screen.value=height
  // Keep angular puff coverage consistent across mobile high-DPR portrait and 4K
  // canvases so lower emission rates stay continuous instead of shrinking into dots.
  const scale=Math.min(2.5,Math.max(1,height/720))
  u.cap.value=(level>=3?216:level>=2?168:level>=1?128:80)*scale
  u.detail.value=level>=2?1:0
  if(state.scene!==scene||state.children!==scene.children.length||state.light&&state.light.parent!==scene){
    state.scene=scene
    state.children=scene.children.length
    state.light=scene.children.find(node=>node.isDirectionalLight)??null
  }
  const sun=state.light
  if(sun){
    u.ray.value.subVectors(sun.position,sun.target.position).normalize()
    u.day.value=Math.min(1,Math.max(0,(sun.intensity-.3)/1.95))
  }else{
    u.day.value=Math.min(1,(scene.fog?.color?.g??1)*2.5)
    u.ray.value.set(0,1,0)
  }
  const geometry=points.geometry
  geometry.setDrawRange(firstPuff(t),t.smoke)
  // A hidden Points object does not upload its dirty ranges. Refresh the
  // small pool once on leaving first person, including a possible wrap.
  if(state.refresh)uploadSegments(geometry.attributes,state.ranges,0,t.vapour.length)
  else if(t.hazeCount)uploadSegments(geometry.attributes,state.ranges,t.hazeStart,t.hazeCount)
  // One normalised byte per horizontal component, 256 bytes for the pool.
  if(state.refresh||t.hazeCount)geometry.attributes.outflow.needsUpdate=true
  state.refresh=false
}

export const smokeVertex=`
  attribute vec4 parameters;
  attribute vec2 outflow;
  uniform float now,screen,cap,day,detail;
  uniform vec3 ray;
  varying vec4 puff;
  varying vec4 curl;
  void main(){
    float t=clamp((now-parameters.x)/${SMOKE_LIFE},0.,1.);
    float heat=parameters.y;
    float seed=parameters.z;
    float layer=fract(seed*17.83);
    float speed=1.-exp(-10.*t);
    float phase=seed*6.2831853;
    vec2 axis=vec2(-outflow.y,outflow.x);
    // The initial wheel jet clears the bumper. Fine wisps rise faster
    // than the heavier bank rolling along the track. Wind acts later.
    vec3 centre=position;
    centre.xz+=outflow*((.032+.024*heat)*speed+t*(.30+.136*seed))
      +axis*(.056*t*sin(phase+5.*t))+vec2(.065,-.028)*t*t;
    // A few light curls rise out of the denser contact sheet before the
    // wheel has travelled a car length. Every sheet starts at the tyre.
    centre.y+=(.038+.054*layer*layer)*speed+t*(.059+.33*layer*layer)+.019*t*sin(phase+7.*t);
    float diameter=(.152+.038*seed+.152*speed+
      t*(.10+.18*heat+.21*layer))*(1.+.08*(1.-detail));
    vec4 mv=modelViewMatrix*vec4(centre,1.);
    float depth=-mv.z;
    float zoom=screen*projectionMatrix[1][1]/max(.2,2.*depth);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(zoom*diameter,1.,cap);
    float falloff=smoothstep(.24,.69,depth)*(1.-smoothstep(9.,18.,depth));
    float alpha=falloff*heat*(.84+.16*speed)*(1.-smoothstep(.15,.98,t));
    float facing=dot(normalize(centre-cameraPosition),ray);
    float back=max(0.,facing);
    // Direct sun can wash the paving out before the final tone map. Keep
    // optical thickness through both direct glare and backlit rim views.
    float glare=day*smoothstep(.18,.92,-facing);
    alpha*=1.+(.14*day+.28*glare+.16*pow(back,2.)*day)*heat*(1.-smoothstep(.18,.72,t));
    float roll=phase+(2.*seed-1.)*t*3.1;
    curl=vec4(cos(roll),sin(roll),seed,pow(back,2.2)*day);
    puff=vec4(t,alpha,layer,heat);
  }
`

export const smokeFragment=`
  uniform sampler2D noiseMap;
  uniform float detail,day;
  varying vec4 puff;
  varying vec4 curl;
  void main(){
    vec2 q=2.*gl_PointCoord-1.;
    float radius=dot(q,q);
    if(radius>=1.||puff.y<.002)discard;
    float t=puff.x;
    vec2 spun=mat2(curl.x,curl.y,-curl.y,curl.x)*q;
    vec2 uv=spun*(.31-.11*t)+vec2(curl.z,.43*curl.z-.13*t);
    float billow=texture2D(noiseMap,uv).r;
    float noise=billow;
    if(detail>.5)noise=mix(billow,texture2D(noiseMap,uv.yx*2.16+.21*t).r,.32);
    float edge=radius+(.5-noise)*.52;
    float bank=1.-smoothstep(.04,.84,edge);
    float core=(1.-smoothstep(.0,.42,radius))*(.52+.48*noise);
    float body=min(1.,bank*(.62+.38*noise)+.24*core)*(1.-smoothstep(.56,1.,radius));
    // The underside is self-shaded. Keep a translucent cool core against
    // sunlit concrete and let light through upper wisps and backlit rims.
    float rim=smoothstep(.10,.66,edge);
    float sky=1.-smoothstep(-.58,.38,q.y);
    float light=smoothstep(.32,1.02,.25*noise+.30*sky+.27*rim+.20*puff.z+.14*t+.22*curl.w*rim);
    light*=1.-.44*day*(1.-rim)*(1.-smoothstep(.20,.68,t));
    vec3 dark=mix(vec3(.165,.208,.275),vec3(.54,.605,.69),light);
    vec3 sun=mix(vec3(.245,.275,.322),vec3(.935,.962,.986),light);
    vec3 colour=mix(dark,sun,day)+curl.w*rim*vec3(.15,.12,.07);
    float opacity=min(.90,body*puff.y*(.64+.18*puff.w+.07*(1.-detail)));
    gl_FragColor=vec4(colour,opacity);
    #include <colorspace_fragment>
  }
`
