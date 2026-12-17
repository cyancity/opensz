import {useEffect,useMemo,useRef} from 'react'
import {useFrame} from '@react-three/fiber'
import * as T from 'three'
import {quality} from '../../perf/settings.js'
import {wongteeAtlas} from './wongteeAtlas.js'
import {wongteeGeometry,tree} from './wongteeGeometry.js'
import {fourSeasonsGeometry} from './fourSeasonsGeometry.js'
import {packPlazaAttributes} from './mallMesh.js'

function glazing(mat,night){
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uNight=night
    shader.vertexShader='varying vec3 vPlaza;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vPlaza=position;')
    shader.fragmentShader='varying vec3 vPlaza;uniform float uNight;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 sight=normalize(cameraPosition-vPlaza*.2);
      float f=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
      float line=floor((sight.x+sight.z*.52)*21.);
      float roof=fract(sin(line*91.7)*826.13)*.38;
      vec3 sky=mix(vec3(.18,.38,.43),vec3(.6,.79,.86),smoothstep(-.24,.86,-sight.y));
      sky*=mix(.32,1.,smoothstep(roof-.13,roof-.09,-sight.y));
      diffuseColor.rgb*=.66;
      totalEmissiveRadiance+=sky*(.28+.51*f)*(1.-.84*uNight)+uNight*vec3(.125,.064,.029)*(.6+.4*sin(line));
    `)
  }
}

function createMall(night){
  const atlas=wongteeAtlas()
  const gs=wongteeGeometry(atlas.tiles)
  const hotelGs=fourSeasonsGeometry(atlas.tiles,tree)
  const root=new T.Group(),mall=new T.Group(),fine=new T.Group()
  const hotel=new T.Group(),hotelFine=new T.Group()
  root.add(mall,hotel)
  mall.add(fine)
  hotel.add(hotelFine)
  const base={vertexColors:true,side:T.DoubleSide}
  const wall=new T.MeshStandardMaterial({...base,roughness:.69,metalness:.12})
  const panel=new T.MeshStandardMaterial({...base,roughness:.24,metalness:.35})
  glazing(panel,night)
  const fronts=new T.MeshStandardMaterial({...base,roughness:.48,map:atlas.texture,emissiveMap:atlas.texture,emissive:0xffffff,emissiveIntensity:.47})
  const lines=new T.MeshBasicMaterial({...base,toneMapped:false})
  // Let daylight reflect across the glass behind an unlit room. A fully
  // opaque warm rectangle on each facade reads as paint in the daytime.
  const rooms=new T.MeshBasicMaterial({...base,toneMapped:false,transparent:true,
    depthWrite:false,opacity:.12,forceSinglePass:true})
  const leaves=new T.MeshLambertMaterial({...base})
  const floor=new T.MeshStandardMaterial({...base,roughness:.8,color:'#beb9ae'})
  // Keep cut-out paving and glass balustrades in their own material passes.
  floor.onBeforeCompile=shader=>{
    shader.uniforms.uNight=night
    shader.vertexShader='varying vec2 vCourt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vCourt=position.xz;')
    shader.fragmentShader='varying vec2 vCourt;uniform float uNight;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec2 p=vec2(abs(vCourt.x+5.),vCourt.y+233.9);
      float canopy=(1.-smoothstep(1.,4.,abs(p.y+14.56-p.x*p.x*.0086)))*(1.-smoothstep(32.,38.,p.x));
      float bed=length(max(abs(p-vec2(23.5,.55))-vec2(11.,1.7),0.));
      float ao=1.-smoothstep(0.,.73,bed);
      float lamps=min(abs(p.x-31.),abs(p.x-21.));
      float lit=exp(-.17*dot(vec2(lamps,p.y-8.2),vec2(lamps,p.y-8.2)));
      diffuseColor.rgb*=1.-.38*canopy-.24*ao;
      totalEmissiveRadiance+=vec3(.54,.32,.13)*uNight*(.63*lit+.19*canopy+.14*exp(-bed));
    `)
  }
  const veil=new T.MeshStandardMaterial({...base,transparent:true,depthWrite:false,roughness:.2,opacity:.37,forceSinglePass:true})
  const mats={shell:wall,frame:wall,glass:panel,faces:fronts,detail:wall,lighting:lines,greens:leaves,ground:floor,veil}
  function attach(group,close,geometries,title,light){
    for(const [k,g] of Object.entries(geometries)){
      const mesh=new T.Mesh(packPlazaAttributes(g,k),k==='lighting'?light:mats[k])
      mesh.name=title+' · '+k
      mesh.receiveShadow=!['faces','glass','lighting','veil'].includes(k)
      mesh.castShadow=k==='shell'||k==='frame'||k==='greens'
      mesh.updateMatrix();mesh.matrixAutoUpdate=false
      const parent=['detail','greens','veil','lighting'].includes(k)?close:group
      parent.add(mesh)
    }
  }
  attach(mall,fine,gs,'皇庭广场',lines)
  attach(hotel,hotelFine,hotelGs,'深圳四季酒店',rooms)
  const loader=new T.TextureLoader()
  let alive=true
  function pavement(channel,file){
    loader.load(import.meta.env.BASE_URL+'sz/materials/concrete_pavement_'+file+'_1k.jpg',texture=>{
      if(!alive){texture.dispose();return}
      texture.colorSpace=channel==='map'?T.SRGBColorSpace:T.NoColorSpace
      texture.wrapS=texture.wrapT=T.RepeatWrapping
      texture.anisotropy=4
      floor[channel]=texture
      if(channel==='map')floor.color.set('#ebe4d8')
      else floor.normalScale.setScalar(.32)
      floor.needsUpdate=true
    },undefined,()=>{ /* 网络中断时保留原来的石材色 */ })
  }
  let requested=0
  return {
    root,
    update(camera){
      const x=camera.position.x+1,z=camera.position.z+64
      const d2=x*x+z*z
      const h2=(x+37)**2+(z-5.8)**2
      mall.visible=d2<235**2
      hotel.visible=h2<235**2
      root.visible=mall.visible||hotel.visible
      if(!root.visible)return
      fine.visible=d2<(quality.effects<1?32:74)**2
      hotelFine.visible=h2<(quality.effects<1?32:74)**2
      if(d2<60**2){
        if(!requested){requested=1;pavement('map','diff')}
        if(requested<2&&quality.effects>=2){requested=2;pavement('normalMap','nor_gl')}
      }
      fronts.emissiveIntensity=.43+night.value*.57
      lines.color.setScalar(.72+night.value*.28)
      rooms.opacity=.12+night.value*.79
    },
    dispose(){
      alive=false
      atlas.texture.dispose()
      floor.map?.dispose();floor.normalMap?.dispose()
      for(const m of new Set(Object.values(mats)))m.dispose()
      rooms.dispose()
      for(const g of [...Object.values(gs),...Object.values(hotelGs)])g.dispose()
    }
  }
}
export function WongteePlaza({night}){
  const site=useMemo(()=>createMall(night),[night])
  useEffect(()=>()=>site.dispose(),[site])
  useFrame(({camera})=>site.update(camera))
  return <primitive object={site.root} scale={.2} dispose={null}/>
}
