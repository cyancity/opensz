// 美术变体后期链：渲染 → (AO) → (辉光) → 色调映射 → 调色/描边/暗角/颗粒。
import * as THREE from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js'

const GradeShader={
  uniforms:{
    tDiffuse:{value:null},tDepth:{value:null},tNormal:{value:null},
    resolution:{value:new THREE.Vector2(1,1)},cameraNear:{value:.05},cameraFar:{value:500},
    sat:{value:1},contrast:{value:1},lift:{value:new THREE.Vector3()},gain:{value:new THREE.Vector3(1,1,1)},
    vignette:{value:0},grain:{value:0},outline:{value:0},ca:{value:0},time:{value:0},useNormal:{value:1},hit:{value:0},
  },
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    #include <packing>
    uniform sampler2D tDiffuse,tDepth,tNormal;
    uniform vec2 resolution;uniform float cameraNear,cameraFar;
    uniform float sat,contrast,vignette,grain,outline,ca,time,useNormal,hit;
    uniform vec3 lift,gain;
    varying vec2 vUv;
    float viewZ(vec2 uv){float d=texture2D(tDepth,uv).x;return d>=.9999?1e5:-perspectiveDepthToViewZ(d,cameraNear,cameraFar);}
    float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    void main(){
      vec2 uv=vUv;
      vec3 col;
      if(ca>0.){
        vec2 off=(uv-.5)*ca*length(uv-.5)*4.;
        col=vec3(texture2D(tDiffuse,uv+off).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-off).b);
      }else col=texture2D(tDiffuse,uv).rgb;
      if(hit>.01){
        // 撞击“咚”一下：向中心的短促径向模糊 + 红边，0.4 秒内衰减
        vec2 dir=(uv-.5)*hit*.045;
        col=(col+texture2D(tDiffuse,uv-dir).rgb+texture2D(tDiffuse,uv-dir*2.).rgb)/3.;
      }
      if(outline>0.){
        vec2 px=max(1.,resolution.y/1080.)/resolution;
        float z=viewZ(uv);
        if(z<1e4){
          float zl=viewZ(uv-vec2(px.x,0.)),zr=viewZ(uv+vec2(px.x,0.)),zd=viewZ(uv-vec2(0.,px.y)),zu=viewZ(uv+vec2(0.,px.y));
          float dz=max(max(abs(zl-z),abs(zr-z)),max(abs(zd-z),abs(zu-z)))/z;
          float dn=0.;
          if(useNormal>.5){
            vec3 n=texture2D(tNormal,uv).xyz*2.-1.;
            dn=max(dn,1.-dot(n,texture2D(tNormal,uv+vec2(px.x,0.)).xyz*2.-1.));
            dn=max(dn,1.-dot(n,texture2D(tNormal,uv+vec2(0.,px.y)).xyz*2.-1.));
          }else{
            // 只有深度时：用二阶差分找折角（墙角、路沿），比单纯深度跳变多抓一层轮廓
            // 平面上 1/z 在屏幕空间是线性的，二阶差分只在折角处非零
            float iz=1./z;
            dn=(abs(1./zl+1./zr-2.*iz)+abs(1./zd+1./zu-2.*iz))/iz*30.;
          }
          float e=max(smoothstep(.035,.09,dz),smoothstep(.28,.55,dn)*.85);
          e*=1.-smoothstep(60.,170.,z);
          col=mix(col,col*vec3(.30,.22,.30),e*outline*.82);
        }
      }
      col=col*gain+lift*(1.-col);
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,sat);
      col=(col-.5)*contrast+.5;
      float v=length((uv-.5)*vec2(1.,.82));
      col*=1.-vignette*smoothstep(.32,.95,v);
      if(hit>.01){float e=smoothstep(.22,.85,v)*hit;col=mix(col,col*vec3(1.,.35,.3)+vec3(.22,0.,.02),e*.85);col+=hit*.05;}
      col+=(hash(uv*resolution+fract(time)*391.)-.5)*grain;
      gl_FragColor=vec4(clamp(col,0.,1.),1.);
    }`,
}

const first=v=>Array.isArray(v)?v[0]:v
const peak=v=>Array.isArray(v)?v.reduce((a,b)=>b.strength>a.strength?b:a):v
export function makePipeline(gl,scene,camera,art0,lite=false){
  const art={...art0,grade:first(art0.grade),bloom:art0.bloom&&(lite?peak(art0.bloom):first(art0.bloom))}
  const size=gl.getDrawingBufferSize(new THREE.Vector2())
  const depthOutline=lite&&[art0.grade].flat().some(g=>g.outline>0)
  const rt=new THREE.WebGLRenderTarget(size.x,size.y,{type:THREE.HalfFloatType,samples:lite?0:size.x*size.y>4.5e6?2:4,
    depthTexture:depthOutline?new THREE.DepthTexture(size.x,size.y):null})
  const composer=new EffectComposer(gl,rt)
  composer.setPixelRatio(1)
  composer.setSize(size.x,size.y)
  const scenePass=new RenderPass(scene,camera)
  let sceneDepth=null
  if(depthOutline){
    const raw=scenePass.render.bind(scenePass)
    scenePass.render=(r,write,read,...rest)=>{sceneDepth=read.depthTexture;return raw(r,write,read,...rest)}
  }
  composer.addPass(scenePass)
  let gtao=null
  if(!lite&&(art.ao||[art0.grade].flat().some(g=>g.outline>0))){
    gtao=new GTAOPass(scene,camera,size.x,size.y)
    gtao.updateGtaoMaterial({radius:.32,distanceExponent:1.6,thickness:1.2,scale:1.1,samples:12,distanceFallOff:1,screenSpaceRadius:false})
    gtao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12})
    // 法线/深度预通道里跳过透明与镂空材质（头发片、招牌、光柱），避免 AO 和描边出黑边
    const raw=gtao._renderOverride.bind(gtao)
    gtao._renderOverride=(r,mat,target,...rest)=>{
      const hidden=[]
      if(mat===gtao.normalMaterial)scene.traverseVisible(o=>{
        const m=o.material
        if(o.isMesh&&m&&!Array.isArray(m)&&(m.transparent||m.alphaTest>0||m.alphaMap||m.isShaderMaterial||o.isSprite)){o.visible=false;hidden.push(o)}
      })
      try{raw(r,mat,target,...rest)}finally{for(const o of hidden)o.visible=true}
    }
    gtao.blendIntensity=art0.aoBlend?art0.aoBlend[0]:art.ao?(art.material==='wet'?.7:1):.45
    composer.addPass(gtao)
  }
  let bloom=null
  const bloomDiv=lite?4:2
  if(art.bloom&&(!lite||art.bloom.strength>.3)){
    bloom=new UnrealBloomPass(new THREE.Vector2(size.x/bloomDiv,size.y/bloomDiv),art.bloom.strength,art.bloom.radius,art.bloom.threshold)
    composer.addPass(bloom)
  }
  composer.addPass(new OutputPass())
  const grade=new ShaderPass(GradeShader)
  const u=grade.uniforms,g=art.grade
  u.sat.value=g.sat;u.contrast.value=g.contrast;u.lift.value.set(...g.lift);u.gain.value.set(...g.gain)
  u.vignette.value=g.vignette;u.grain.value=lite?g.grain*.6:g.grain;u.outline.value=gtao||depthOutline?g.outline:0;u.ca.value=lite?0:g.ca
  if(gtao){u.tDepth.value=gtao.depthTexture;u.tNormal.value=gtao.normalTexture}
  u.useNormal.value=gtao?1:0
  composer.addPass(grade)
  gl.info.autoReset=false
  let w=size.x,h=size.y,hitLevel=0,hitAt=performance.now()
  const now=new THREE.Vector2()
  const setGrade=g=>{
    u.sat.value=g.sat;u.contrast.value=g.contrast;u.lift.value.set(...g.lift);u.gain.value.set(...g.gain)
    u.vignette.value=g.vignette;u.grain.value=lite?g.grain*.6:g.grain;u.outline.value=gtao||depthOutline?g.outline:0;u.ca.value=lite?0:g.ca
  }
  return {
    // 昼夜过渡：按夜色程度 t 在两组参数间插值
    tune(t){
      if(!Array.isArray(art0.grade))return
      const [a,b]=art0.grade,m=(x,y)=>x+(y-x)*t
      setGrade({sat:m(a.sat,b.sat),contrast:m(a.contrast,b.contrast),lift:a.lift.map((v,i)=>m(v,b.lift[i])),gain:a.gain.map((v,i)=>m(v,b.gain[i])),
        vignette:m(a.vignette,b.vignette),grain:m(a.grain,b.grain),outline:m(a.outline,b.outline),ca:m(a.ca,b.ca)})
      if(bloom&&Array.isArray(art0.bloom)){const [x,y]=art0.bloom;bloom.strength=m(x.strength,y.strength);bloom.radius=m(x.radius,y.radius);bloom.threshold=m(x.threshold,y.threshold)}
      if(gtao&&art0.aoBlend)gtao.blendIntensity=m(art0.aoBlend[0],art0.aoBlend[1])
    },
    render(s,cam){
      gl.getDrawingBufferSize(now)
      if(now.x!==w||now.y!==h){
        w=now.x;h=now.y
        composer.setSize(w,h)
        bloom?.setSize(w/bloomDiv,h/bloomDiv)
      }
      u.resolution.value.set(w,h);u.cameraNear.value=cam.near;u.cameraFar.value=cam.far
      const t0=performance.now()
      u.time.value=t0/1000
      if(hitLevel>0){hitLevel*=Math.exp(-(t0-hitAt)/1000*7);hitAt=t0;if(hitLevel<.01)hitLevel=0}
      u.hit.value=hitLevel
      gl.info.reset()
      if(depthOutline)u.tDepth.value=sceneDepth||composer.renderTarget2.depthTexture
      composer.render()
    },
    // 撞击反馈：strength 0..1，叠加取大，约 0.4 秒衰减完
    hit(strength){hitLevel=Math.max(hitLevel,Math.min(1,Math.max(0,strength)));hitAt=performance.now()},
    dispose(){gl.info.autoReset=true;composer.dispose();gtao?.dispose();bloom?.dispose();rt.dispose()},
  }
}
