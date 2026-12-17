import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Box3} from 'three'
import {desk,stage,returnDesk,lamp} from './sites.js'
import {createStand,createDisplay,nearestStand} from './stand.js'
import {first,forward,example} from './story.js'
import {paint} from './painting.js'
import {frameAt,preview} from './score.js'
import {paper} from './folds.js'

function canvas2D(){
  let depth=0,calls=0
  const node={width:680,height:410,getContext:()=>ctx}
  const ctx={canvas:node,globalAlpha:1,save(){depth++},restore(){depth--},
    createLinearGradient(){return {addColorStop(){}}}}
  for(const name of ['lineTo','moveTo','arc','fillRect','rect','clip','translate','scale',
    'beginPath','closePath','setLineDash','fill','stroke']){
    ctx[name]=(...values)=>{
      calls++
      if(name!=='setLineDash')assert.ok(values.every(Number.isFinite),name)
    }
  }
  return {node,ctx,calls:()=>calls,depth:()=>depth}
}

test('纸戏台四个场地共用两批模型，脚架着地，操作复用贴图，远离或结束后释放资源',()=>{
  const scene=new Scene()
  let builds=0
  const paper=canvas2D()
  const display=createDisplay(scene,()=>{builds++;return createStand(paper.node)})
  const state={active:true,draft:first(1)}
  display.update(state,[100,100])
  display.update({...state,active:false},desk.target)
  assert.equal(builds,0)
  display.update(state,desk.target)
  const root=scene.children[0]
  assert.equal(root.children.length,2)
  const [frame,panel]=root.children
  const rect=new Box3().setFromObject(root)
  assert.ok(Math.abs(rect.min.y-desk.floor)<.000001)
  assert.ok(rect.max.x-rect.min.x<.41)
  assert.ok(rect.max.y-desk.floor<.41)
  assert.ok(frame.geometry.getAttribute('position').count<3000)
  assert.equal(panel.geometry.index.count,6)
  const map=panel.material.map,version=map.version,drawn=paper.calls()
  for(let i=0;i<5;i++)display.update(state,desk.target)
  assert.equal(map.version,version)
  assert.equal(paper.calls(),drawn)
  state.draft=forward(state.draft)
  display.update(state,stage.target)
  assert.equal(builds,1)
  assert.equal(scene.children[0],root)
  assert.equal(map.version,version+1)
  assert.equal(root.position.y,stage.floor)
  display.update(state,stage.target,null,true)
  assert.equal(root.visible,false)
  display.update(state,stage.prop)
  assert.equal(root.visible,false)
  display.update(state,stage.target,{x:stage.prop[0],z:stage.prop[1],y:stage.floor+.34})
  assert.equal(root.visible,false)
  display.update(state,stage.target)
  assert.equal(root.visible,true)
  assert.equal(nearestStand('finish',lamp.target),lamp)
  assert.equal(nearestStand('finish',returnDesk.target),returnDesk)
  const midpoint=lamp.prop.map((x,i)=>(x+returnDesk.prop[i])/2)
  display.update({active:true,draft:example},midpoint)
  assert.equal(root.visible,false)
  let released=0
  for(const material of [map,frame.geometry,frame.material,panel.geometry,panel.material]){
    material.addEventListener('dispose',()=>released++)
  }
  display.update(state,[0,0])
  assert.equal(scene.children.length,0)
  assert.equal(released,5)
  display.update(state,stage.target)
  assert.equal(builds,2)
  display.update({...state,active:false},stage.target)
  assert.equal(scene.children.length,0)
  display.dispose()
  assert.equal(paper.depth(),0)
  assert.equal(createStand({getContext:()=>null}),null)
})

test('手绘卡片在镜像、后排、转向、低光、全亮与闭幕均能完整绘制，所有点均为有限数',()=>{
  const target=canvas2D(),ctx=target.ctx
  for(const reverse of [false,true])for(const direction of ['up','down']){
    const d={...example,...paper(reverse),direction}
    for(const t of [0,.31,.82,1,2,3,4,6.59,8.83,10,11,12,13.17,14,15]){
      paint(ctx,d,frameAt(d,t))
      assert.equal(target.depth(),0)
    }
  }
  for(let turn=0;turn<4;turn++)for(let fold=0;fold<=2;fold++){
    const d={...first(1),stage:'fold',roof:{slot:0,turn,fold,clip:false},stairs:{slot:2,turn,fold,clip:false}}
    for(const selected of ['roof','stairs'])paint(ctx,d,preview(d,{selected}))
    paint(ctx,d,preview(d,{rear:true}))
  }
  assert.equal(target.depth(),0)
  assert.ok(target.calls()>0)
})
