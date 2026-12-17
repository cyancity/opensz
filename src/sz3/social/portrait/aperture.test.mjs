import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera} from 'three'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {clipCamera} from '../../collision/move.js'
import {canFrameSquare,apertureFor} from './aperture.js'
import {createStreetStudio} from './studio.js'

test('keep the whole canvas for postcards and whenever the controls would enter the square',()=>{
  const box={width:375,height:812,top:64,bottom:90}
  assert.ok(canFrameSquare(box))
  for(const other of [{landmark:true},{height:500},{right:95},{width:0},{bottom:222}]){
    assert.equal(canFrameSquare({...box,...other}),false)
  }
  assert.ok(apertureFor({...box,landmark:true},true).top>apertureFor(box,true).top)
})

// CSS viewports include a small phone, a notch and a right-hand shutter rail.
for(const [width,ht,fov,top,right,bottom] of [
  [1180,690,48,54,0,90],[375,812,71,54,0,90],[844,390,54,54,91,0],
  [320,568,64,55,0,90],[390,844,68,98,0,121],[720,360,58,54,90,0],
]){
  test('street portrait clears controls and enlarges both faces '+width+'×'+ht,()=>{
    const a={x:-91.55,z:-195.51,height:180},b={x:-91.67,z:-195.35,height:165}
    for(const p of [a,b])p.y=streetFloorAt(p.x,p.z)
    const lens={yaw:0,pitch:0}
    const args={ax:a.x,az:a.z,base:a.y,height:a.height,yaw:Math.PI/2,lens,clip:clipCamera}
    const camera=new PerspectiveCamera(fov,width/ht,.045,480)
    const studio=createStreetStudio(()=>b)
    studio.viewport({width,height:ht,top,right,bottom})
    let wide
    const start=new Vector3()
    for(const [step,close] of [false,true,false].entries()){
      if(step)studio.toggleCrop()
      if(!studio.aim(camera,args))throw Error(studio.hint())
      camera.updateMatrixWorld()
      let minY=ht,maxY=0,maxX=0,minX=width
      const pos=p=>new Vector3(p.x,p.y+p.height/500*.91,p.z).project(camera)
      const faces=[a,b].map(p=>ht*.5*Math.abs(pos(p).y-new Vector3(p.x,p.y+p.height/500*1.02,p.z).project(camera).y))
      const gap=Math.abs(pos(a).x-pos(b).x)
      for(const p of [a,b])for(let i=0;i<100;i++)for(const y of [close?.5:0,1.045]){
        const r=(close?.119:.137)/2*Math.max(1,p.height/180)
        const v=new Vector3(p.x+Math.sin(i)*r,p.y+p.height/500*y,p.z+Math.cos(i)*r).project(camera)
        const x=(v.x+1)*width/2,py=(1-v.y)*ht/2
        minY=Math.min(minY,py);maxY=Math.max(maxY,py);maxX=Math.max(maxX,x);minX=Math.min(minX,x)
      }
      assert.ok(Math.min(minX,width-right-maxX,minY-top,ht-bottom-maxY)>=9.99)
      const square=close&&ht>width
      assert.equal(studio.photoFormat(),square?'square':'full')
      if(square){
        assert.ok(minY>=(ht-width)/2+9.99)
        assert.ok(maxY<=(ht+width)/2-9.99)
      }
      assert.equal(studio.hint(),'')
      if(!step){
        wide={faces,gap}
        start.copy(camera.position)
      }else if(close){
        for(let i=0;i<2;i++)assert.ok(faces[i]>wide.faces[i]*1.2)
        assert.ok(gap>wide.gap*1.2)
      }else{
        assert.ok(camera.position.distanceTo(start)<1e-8)
      }
    }
  })
}
