import * as T from 'three'
export { createStreetCrowdView } from './passengerView.js'
import { walkerGeometry, WALKER_SKIN } from './walker.js'
import { portrait } from './portrait.js'
import { skinTones, hairColors, eyeLevel } from './appearance.js'
import { outfits, outfitById } from './lookbook.js'
import { activity,activitySetup,carryPose,glance } from './ambience/gesture.js'
import {bindConversation,conversation,speakerHead} from './ambience/conversation.js'

const tone=new T.Color(WALKER_SKIN)
const shader=`
  attribute float aPart;
  attribute float aSlot;
  uniform float uTime, uWalkPhase, uWalkAmp;
  uniform vec3 uSkin, uShirt, uPants, uHair, uShoes;
  #ifdef USE_INSTANCING
    // Each colour's fourth channel carries its silhouette code, keeping
    // the same attribute count on phones with a 16-slot vertex limit.
    attribute vec4 iShirt;
    attribute vec4 iPants;
    attribute vec3 iSkin;
    attribute vec4 iHair;
    attribute vec4 iGait;
  #endif

  // y/z plane rotation, shared by normals, positions and the depth pass.
  vec2 bendJoint(vec2 pos, float pivot, float angle) {
    pos.x -= pivot;
    float c = cos(angle), s = sin(angle);
    return vec2(pos.x*c - pos.y*s + pivot, pos.x*s + pos.y*c);
  }
  vec3 walkerPose(vec3 pos, float point) {
    bool hiddenPart=false;
    float reply=0., fallen=0.;
    ${activitySetup}
    #ifdef USE_INSTANCING
      float phase=uTime*iGait.y+iGait.x;
      float amp=iGait.y>0. ? .367 : 0.;
      #ifdef SZ_COMMUTER
        if(behaviour==3.)amp=.516;
      #endif
      if(iGait.y < -2.5) fallen=clamp(-iGait.y-3.,0.,1.);
      else if(iGait.y<0.) reply=clamp(-iGait.y-1.,0.,1.);
      if(point>.5) {
        float accessories=iGait.w;
        #ifdef SZ_DIALOGUE
          accessories=mod(iGait.w,4.);
        #endif
        if(aSlot>=7.){
          hiddenPart=(aSlot==7. && mod(iGait.z,2.)<.5)
            || (aSlot==8. && iHair.w!=1. && iHair.w!=3.)
            || (aSlot==9. && mod(accessories,2.)<.5)
            || (aSlot==10. && accessories<1.5)
            || (aSlot==11. && iHair.w!=2.)
            || (aSlot==12. && iShirt.w!=4.)
            || (aSlot>=13. && aSlot!=12.+item);
          if(aSlot==8. && iHair.w==3.)pos.yz=vec2(.359-(.346-pos.y)*.16,pos.z+.007);
        }
        if(aSlot==3. && accessories>=1.5 && pos.y>.337)pos.xz*=.84;
        if(aSlot==2.){
          float f=1.;
          if(iPants.w==1.)f+=.44*(1.-smoothstep(.031,.166,pos.y));
          if(iPants.w>=2. && iPants.w<4.){
            if(pos.y<.118)f=.62+.16*smoothstep(.023,.067,pos.y);
            else if(iPants.w==3.)f+=.36*(1.-smoothstep(.126,.194,pos.y));
          }
          float x0=sign(pos.x)*.01918;
          pos.x=x0+(pos.x-x0)*f;
          pos.z*=f;
        }
      }
    #else
      float phase=uWalkPhase;
      float amp=uWalkAmp;
      hiddenPart=aSlot>7.5&&point>.5;
    #endif
    float stride=sin(phase);
    float swing=stride*amp;
    if(aPart>.5){
      float side=mod(aPart,2.)>.5?1.:-1.;
      if(aPart<2.5 || (aPart>4.5 && aPart<6.5)){
        ${carryPose}
        // Bend the forearm about the elbow before rotating the shoulder.
        if(reply>0. && side>0.){
          if(aPart>4.5){
            pos.x+=.047*point;
            pos.yx=bendJoint(pos.yx,.226*point,reply*(1.53+.39*sin(uTime*11.)));
            pos.x-=.047*point;
          }
          pos.x+=.042*point;
          pos.yx=bendJoint(pos.yx,.288*point,reply*1.03);
          pos.x-=.042*point;
          pos.yz=bendJoint(pos.yz,.288*point,-.29*reply);
        }
        if(fallen>0.){
          pos.x+=side*.042*point;
          pos.yx=bendJoint(pos.yx,.288*point,fallen*side*.64);
          pos.x-=side*.042*point;
          pos.yz=bendJoint(pos.yz,.288*point,-.37*fallen);
        }
      } else {
        float recovery=max(0.,side*cos(phase));
        float bend=(.24+1.63*recovery*recovery)*amp;
        float upper=-side*swing-.47*bend;
        if(aPart>8.5) pos.yz=bendJoint(pos.yz,.02*point,.24*bend-upper-bend);
        if(aPart>6.5) pos.yz=bendJoint(pos.yz,.104*point,bend);
        pos.yz=bendJoint(pos.yz,.192*point,upper);
        if(fallen>0.){
          float tuck=fallen*(.39+.19*side);
          if(aPart>6.5)pos.yz=bendJoint(pos.yz,.104*point,tuck);
          pos.yz=bendJoint(pos.yz,.192*point,-.56*tuck);
        }
      }
    }
    ${glance}
    ${speakerHead}
    pos.y-=point*(.002*amp+.083*swing*swing);
    return hiddenPart?vec3(.0,.228,.0):pos;
  }
`
const colorVertex=`
  #include <color_vertex>
  #ifdef USE_COLOR
    #ifdef USE_INSTANCING
      vec3 skin=iSkin,top=iShirt.rgb,bottom=iPants.rgb,style=iHair.rgb;
    #else
      vec3 skin=uSkin,top=uShirt,bottom=uPants,style=uHair;
    #endif
    vec3 col=vec3(1.);
    if(aSlot<.5)col=skin;
    else if(aSlot<1.5)col=top;
    else if(aSlot<2.5)col=bottom;
    else if(aSlot<3.5)col=style;
    else if(aSlot<4.5)col=uShoes;
    else if(aSlot>5.5 && aSlot<6.5)col=skin/vec3(${tone.r},${tone.g},${tone.b});
    #ifdef USE_INSTANCING
      if(aSlot==8.||aSlot==11.)col=style;
      if(aSlot==10.)col=top*.41+vec3(.053);
      if(aSlot==1.){
        if(iShirt.w==1.&&aPart>.5&&position.y<.239)col=skin;
        if(iShirt.w==2.&&aPart>.5)col=vec3(.82,.78,.68);
        if(iShirt.w==3.&&position.y>.25&&position.y<.275)col=vec3(.9,.86,.77);
      }
      if(aSlot==2.&&iPants.w>=2.&&iPants.w<4.&&position.y<.118)col=skin;
      if(aSlot==4.&&iShirt.w!=4.)col=vec3(.78,.79,.74);
    #endif
    vColor.rgb*=col;
  #endif
`
export function walkerUniforms(){
  return {
    uTime:{value:0},uWalkPhase:{value:0},uWalkAmp:{value:0},
    uShirt:{value:new T.Color('#4fd2d9')},uSkin:{value:new T.Color(WALKER_SKIN)},
    uPants:{value:new T.Color('#33415c')},uHair:{value:new T.Color('#26201c')},
    uShoes:{value:new T.Color('#343a48')},
  }
}

export function bindWalker(material,uniforms){
  // GTAO replaces ordinary materials with MeshNormalMaterial. That loses
  // walkerPose, leaving the bind-pose limbs and every optional accessory
  // in the outline. Use the same animated vertices for both passes.
  const normals={value:false}
  if(!material.isMeshDepthMaterial){
    material.allowOverride=false
    material.onBeforeRender=(_renderer,scene)=>{
      normals.value=scene.overrideMaterial?.isMeshNormalMaterial===true
    }
  }
  material.onBeforeCompile=program=>{
    Object.assign(program.uniforms,uniforms)
    program.vertexShader=program.vertexShader
      .replace('#include <common>','#include <common>\n'+shader)
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=walkerPose(objectNormal,0.);')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=walkerPose(transformed,1.);')
      .replace('#include <color_vertex>',colorVertex)
    if(material.isMeshDepthMaterial)return
    if(material.defines?.SZ_DIALOGUE)bindConversation(program)
    program.uniforms.uWalkerNormals=normals
    program.fragmentShader='uniform bool uWalkerNormals;\n'+program.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(uWalkerNormals){
          gl_FragColor=vec4(normalize(normal)*.5+.5,1.);
          return;
        }`)
  }
  return material
}
export function walkerMaterial(uniforms,lod=2,female=false){
  const settings={vertexColors:true}
  if (lod===2) settings.map=portrait({gender:female?'female':'male',skin:WALKER_SKIN},.5)
  const mat=lod===2?new T.MeshStandardMaterial({...settings,roughness:.81}):new T.MeshLambertMaterial(settings)
  if(lod>0)mat.defines={...mat.defines,SZ_COMMUTER:1}
  return bindWalker(mat,uniforms)
}

const pick=(arr,r)=>arr[Math.floor(r()*arr.length)]
const skins=[1,1,2,2,2,2,2,3,3,3,3,4]
const byGender=['male','female'].map(key=>outfits.filter(o=>o.gender===key))
const shirts={shortshirt:1,sprint:1,polo:1,graphic:1,vest:2,varsity:2,utility:2,
  shell:3,mariner:3,blazer:4,trench:4,cardigan:4,denim:4}
const bottoms={wide:1,flare:1,shorts:2,pleat:3,skort:3}
const hair={pony:1,bob:2,wave:2,bun:3}
export function walkerStyle(index,random=Math.random,lookId=null){
  const look=outfitById(lookId)??pick(byGender[+(index%2===0)],random)
  const female=look.gender==='female'
  const height=look.height+(random()-.5)*11
  const extra=(look.glasses||random()<.081?1:0)+(look.detail==='cap'||look.detail==='visor'?2:0)
  const dye=color=>new T.Color(color).multiplyScalar(.827+random()*.31)
  return {female,height,scale:height/180,width:(.914+random()*.165)*height/180,
    look:look.id,cut:shirts[look.cut]??0,bottom:bottoms[look.bottom]??0,
    head:hair[look.hair]??0,extra,
    shirt:dye(look.top),pants:dye(look.pants),hair:dye(hairColors[look.hairColor]),
    skin:new T.Color(skinTones[pick(skins,random)]),
    bag:look.carry!=='none'||random()<.19?1:0,phase:random()*Math.PI*2,
  }
}

const cap=[2,4,7,10]
const mediumCap=[10,22,39,58]
const near=[2.8,3.7,4.75,6.2]
const medium=[9,14,21,29]
const far=[48,84,126,184]
const qualityLevel=x=>x===0||x===1||x===2?x:3
export const crowdRadius=level=>far[qualityLevel(level)]
const byRange=(a,b)=>a.distance2-b.distance2
// Keep the original 3.65 m culling guard, including the shoulder at the
// screen edge. Only the allocation order changes. A 2 m walker's hands
// and feet fit in a 1.4 m radius around the chest; a fall rotates about
// the ankles, so allow 2.5 m. Even a wider pose keeps the outer guard.
function detailBand(planes,x,y,z,fall){
  const reach=fall>0?.50:.28
  let band=0
  for(let i=0;i<planes.length;i++){
    const p=planes[i],n=p.normal
    const d=n.x*x+n.y*y+n.z*z+p.constant
    if(d<-.73)return -1
    if(d<-reach)band=2
    else if(d<0&&band===0)band=1
  }
  return band
}
const instanceKeys=['iShirt','iPants','iSkin','iHair','iGait']
function upload(attribute,count){
  const size=count*attribute.itemSize, queued=attribute.updateRanges[0]
  if (queued) queued.count=Math.max(queued.count,size)
  else attribute.addUpdateRange(0,size)
  attribute.needsUpdate=true
}
function batch(group,lod,female,count,uniforms){
  const geo=walkerGeometry(lod,female)
  const mat=walkerMaterial(uniforms,lod,female)
  if(lod===2)mat.defines.SZ_DIALOGUE=1
  const slots=[],motions=new Float64Array(count)
  for (const key of instanceKeys) {
    const size=key==='iSkin'?3:4
    const attr=new T.InstancedBufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage)
    geo.setAttribute(key,attr)
  }
  const mesh=new T.InstancedMesh(geo,mat,count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.name=geo.name
  mesh.count=0
  group.add(mesh)
  let dirty=false
  const attrs=geo.attributes
  function add(n,matrix,focused){
    const i=mesh.count++, style=n.style
    mesh.setMatrixAt(i,matrix)
    // A negative cadence encodes a response. Reuse the existing buffer
    // instead of consuming a vertex attribute on 16-slot mobile hardware.
    const life=lod?activity(n):0
    const cadence=n.down?-3-n.fall:n.answer?-1-n.wave:n.paused?0:n.speed*(n.routine?.jog?18.5:25.36)
    const payload=style.bag+life*2
    const accessories=style.extra+(focused?4:0)
    const phase=life>=4&&life<12?n.routine.start:style.phase
    if(slots[i]===style&&motions[i]===cadence&&(!lod||
      attrs.iGait.getZ(i)===payload&&attrs.iGait.getX(i)===Math.fround(phase)&&
      attrs.iGait.getW(i)===accessories))return
    motions[i]=cadence
    slots[i]=style
    const {shirt,pants,hair}=style
    attrs.iShirt.setXYZW(i,shirt.r,shirt.g,shirt.b,style.cut)
    attrs.iPants.setXYZW(i,pants.r,pants.g,pants.b,style.bottom)
    style.skin.toArray(attrs.iSkin.array,i*3)
    attrs.iHair.setXYZW(i,hair.r,hair.g,hair.b,style.head)
    attrs.iGait.setXYZW(i,phase,cadence,payload,accessories)
    dirty=true
  }
  function flush(){
    mesh.visible=mesh.count>0
    if (!mesh.visible) return
    upload(mesh.instanceMatrix,mesh.count)
    if (dirty){
      for (const key of instanceKeys) upload(attrs[key],mesh.count)
      dirty=false
    }
  }
  return {mesh,add,flush}
}
function contactPatch(group,capacity){
  const g=new T.BufferGeometry(), pos=[0,0,0], colors=[.01,.017,.03,.47], triangles=[]
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5
    pos.push(Math.sin(a)*.113,0,Math.cos(a)*.129)
    colors.push(.02,.024,.039,0)
    triangles.push(0,i+1,(i+1)%10+1)
  }
  g.setIndex(triangles)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const mesh=new T.InstancedMesh(g,material,capacity)
  mesh.name='street-walker/contact'
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.matrixAutoUpdate=false
  mesh.count=0
  group.add(mesh)
  return mesh
}

// Repack only visible pedestrians. The colour and gait attributes remain
// immutable until a slot receives a different pedestrian (e.g. LOD change).
export function makeCrowd(capacity,mouthAt){
  const group=new T.Group()
  group.name='福田 · 人行道'
  const uniforms=walkerUniforms(),batches=[]
  uniforms.uStreetCue={value:new T.Vector4(0,0,0,0)}
  const express=conversation(uniforms.uStreetCue.value,mouthAt)
  for(let lod=0;lod<=2;lod++) for(const female of [false,true]){
    const max=lod===2?cap[3]:lod===1?mediumCap[3]:capacity
    batches.push(batch(group,lod,female,Math.min(capacity,max),uniforms))
  }
  const patch=contactPatch(group,Math.min(capacity,cap[3]+mediumCap[3]))
  const visible=[],matrix=new T.Matrix4(),clip=new T.Matrix4(),frustum=new T.Frustum()
  const bands=[visible,[],[]]
  function update(walkers,active,camera,quality,time,player,height){
    const traffic=qualityLevel(quality.traffic), distance=qualityLevel(quality.distance)
    const zoom=Math.min(1.6,Math.max(.81,camera.projectionMatrix.elements[5]/1.59))
    const radius2=crowdRadius(distance)**2
    const close2=(near[traffic]*zoom)**2, mid2=(medium[traffic]*zoom)**2
    uniforms.uTime.value=time
    camera.updateMatrixWorld()
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip)
    for(let i=0;i<bands.length;i++)bands[i].length=0
    const cam=camera.position
    let speaker=null,slot=-1
    for(let i=0;i<active;i++){
      const n=walkers[i]
      if (!n.placed) continue
      const x=n.x-cam.x,z=n.z-cam.z,y=n.y+.185-cam.y
      n.distance2=x*x+y*y+z*z
      if(n.distance2>radius2) continue
      const band=detailBand(frustum.planes,n.x,n.y+.182,n.z,n.fall)
      if(band>=0){
        n.lastShown=time
        bands[band].push(n)
      }
      // At most one live street conversation. Keep its face in the close
      // budget, never displacing visible people for a speaker behind us.
      if(band>=0&&n.chat>0&&!n.down&&!n.fall&&n.distance2<Math.max(close2,9)&&
        (!speaker||speaker.chat<n.chat)&&
        detailBand(frustum.planes,n.x,n.y+eyeLevel*n.style.scale/500,n.z,0)===0){
        speaker=n
        slot=i
      }
    }
    for(let i=0;i<bands.length;i++){
      const list=bands[i]
      if(list.length>1)list.sort(byRange)
      if(i)for(let j=0;j<list.length;j++)visible.push(list[j])
    }
    const focused=express(speaker,slot,time,player,height)
    let closeCount=speaker?1:0,mediumCount=0
    for(let i=0;i<batches.length;i++) batches[i].mesh.count=0
    patch.count=0
    for(let i=0;i<visible.length;i++){
      const n=visible[i],style=n.style
      let lod=0
      if(n===speaker)lod=2
      else if (n.distance2<close2 && closeCount<cap[traffic]) {lod=2;closeCount++}
      else if (n.distance2<mid2 && mediumCount<mediumCap[traffic]) {lod=1;mediumCount++}
      matrix.makeRotationY(n.yaw)
      const e=matrix.elements
      e[0]*=style.width;e[2]*=style.width
      e[5]=style.scale
      e[8]*=style.scale;e[10]*=style.scale
      let lift=0
      if(n.fall>0){
        const theta=-n.fall*Math.PI*.5,s=Math.sin(theta),c=Math.cos(theta)
        e[4]=e[8]*s;e[5]*=c;e[6]=e[10]*s
        e[8]*=c;e[9]=-s*style.scale;e[10]*=c
        lift=-s*.046*style.scale
      }
      matrix.setPosition(n.x,n.y+lift,n.z)
      batches[lod*2+(style.female?1:0)].add(n,matrix,focused&&n===speaker)
      if(lod && (lod===2||quality.effects>0)) {
        if(n.fall>0){
          matrix.makeRotationY(n.yaw)
          const span=.156*n.fall
          matrix.setPosition(n.x-e[8]*span,n.y,n.z-e[10]*span)
          e[8]*=1+1.22*n.fall;e[10]*=1+1.22*n.fall
        }
        e[13]+=.002
        patch.setMatrixAt(patch.count++,matrix)
      }
    }
    for(let i=0;i<batches.length;i++) batches[i].flush()
    patch.visible=patch.count>0
    if(patch.count)upload(patch.instanceMatrix,patch.count)
  }
  function dispose(){
    for(const mesh of group.children){
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.material.dispose()
    }
  }
  return {group,update,dispose}
}
