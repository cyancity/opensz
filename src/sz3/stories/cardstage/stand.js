import {Group,BufferGeometry,Float32BufferAttribute,Mesh,MeshBasicMaterial,MeshStandardMaterial,
  BoxGeometry,PlaneGeometry,Color,CanvasTexture,SRGBColorSpace,LinearFilter} from 'three'
import {W,H} from './folds.js'
import {paint} from './painting.js'
import {preview} from './score.js'
import {sites,lamp,returnDesk,touchingStand} from './sites.js'

const teal=0x225361,brass=0xfbc170,walnut=0x753938,ochre=0xdf8154,slate=0x162b3b
function chassis(){
  // One opaque, vertex-coloured batch in metres. The paper theatre is
  // independent of the exhibition mesh, its lights and collision masks.
  const positions=[],colors=[],color=new Color()
  const cube=new BoxGeometry().toNonIndexed()
  const points=cube.attributes.position
  function block(x,y,z,w,h,d,tint,angle=0){
    color.setHex(tint)
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let i=0;i<points.count;i++){
      const u=points.getX(i)*w,v=points.getY(i)*h
      positions.push(x+c*u-s*v,y+s*u+c*v,z+points.getZ(i)*d)
      colors.push(color.r,color.g,color.b)
    }
  }
  // Cross braces, brass shoes, handles and the old folding trestle.
  for(const side of [-1,1]){
    for(const z of [-.226,.226]){
      block(side*.741,.038,z,.145,.076,.135,slate)
      block(side*.731,.405,z,.074,.714,.074,teal)
      block(side*.731,.11,z,.082,.065,.081,brass)
      block(side*.612,.552,z,.048,.464,.055,ochre,side*.638)
    }
    block(side*.731,.255,0,.064,.068,.452,teal)
    block(side*.862,1.421,-.021,.082,.983,.16,teal)
    block(side*.864,1.418,.069,.054,.974,.027,brass)
    block(side*.914,.955,0,.142,.055,.202,brass)
    for(let k=0;k<6;k++)block(side*.862,1.043+k*.159,.092,.038,.038,.028,walnut)
  }
  block(0,.76,0,1.955,.096,.673,slate)
  block(0,.861,0,1.91,.148,.654,walnut)
  block(0,.93,0,1.968,.04,.688,brass)
  block(0,.84,.342,.414,.056,.038,slate)
  block(0,1.436,-.057,1.714,.997,.148,walnut)
  block(0,1.932,-.023,1.96,.068,.338,brass)
  block(0,1.99,-.023,1.827,.067,.261,teal)
  for(let i=0;i<13;i++)block((i-6)*.143,1.901,.151,.141,.06,.052,i%2?ochre:walnut)
  // A stiff spine and a scored book cover remain visible from behind.
  for(const s of [-1,1]){
    block(.399*s,1.44,-.144,.772,.86,.033,ochre)
    block(.39*s,1.435,-.17,.034,.76,.028,brass,s*.712)
    block(.702*s,1.411,-.174,.026,.89,.026,walnut)
  }
  block(0,1.42,-.173,.071,.925,.052,teal)
  cube.dispose()
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.91,metalness:.04})
  return new Mesh(geometry,material)
}

export function createStand(canvas){
  canvas.width=W
  canvas.height=H
  const ctx=canvas.getContext('2d')
  if(!ctx)return null
  const root=new Group()
  root.name='CardStage / 福田纸剧场'
  root.scale.setScalar(.2)
  root.rotation.y=Math.PI
  const frame=chassis()
  const sheet=new CanvasTexture(canvas)
  sheet.colorSpace=SRGBColorSpace
  sheet.magFilter=LinearFilter
  const panel=new Mesh(new PlaneGeometry(1.634,1.634*H/W),new MeshBasicMaterial({map:sheet,toneMapped:false}))
  panel.position.set(0,1.431,.036)
  root.add(frame,panel)
  let before=null,where=null,done=false
  function show(d,site){
    if(done)return
    if(where!==site){
      where=site
      root.position.set(site.prop[0],site.floor,site.prop[1])
      root.updateMatrixWorld(true)
    }
    if(d!==before){
      paint(ctx,d,preview(d))
      sheet.needsUpdate=true
      before=d
    }
    root.visible=true
  }
  function dispose(){
    if(done)return
    done=true
    root.removeFromParent()
    root.clear()
    for(const m of [frame,panel]){
      m.geometry.dispose()
      m.material.dispose()
    }
    sheet.dispose()
    canvas.width=canvas.height=1
  }
  return {root,show,dispose}
}

const distance=(site,x,z)=>(site.prop[0]-x)**2+(site.prop[1]-z)**2
export function nearestStand(stage,[x,z]){
  const site=sites[stage]
  if(!site)return null
  if(stage==='finish'&&distance(lamp,x,z)<distance(returnDesk,x,z))return lamp
  return site
}

// Reuse the same mesh, canvas and material for every edit. Hysteresis
// keeps a walker at the visibility boundary from recreating GPU resources.
export function createDisplay(scene,allocate=()=>createStand(document.createElement('canvas'))){
  let prop=null
  function clear(){
    if(prop){prop.dispose();prop=null}
  }
  function update(state,pos,eye,hidden=false){
    if(!state.active||!state.draft){clear();return}
    const site=nearestStand(state.draft.stage,pos)
    if(!site||distance(site,...pos)>5.6**2){clear();return}
    const tooNear=touchingStand(site,...pos)||eye&&eye.y>=site.floor-.04&&eye.y<site.floor+.45&&touchingStand(site,eye.x,eye.z)
    // Keep the lamp and service desk visibility circles disjoint. There
    // is a short clear gap, so the same set never flickers between them.
    if(hidden||tooNear||distance(site,...pos)>4.45**2){
      if(prop)prop.root.visible=false
      return
    }
    if(!prop){
      prop=allocate()
      if(!prop)return
      scene.add(prop.root)
    }
    prop.show(state.draft,site)
  }
  return {update,dispose:clear}
}
