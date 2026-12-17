import {test} from 'node:test'
import assert from 'node:assert/strict'
import {desk,stage,lamp,returnDesk,sites,companion,atSite,onApron,routeHint} from './sites.js'
import {suggestion} from './operating.js'
import {first,example} from './story.js'
import {createNotebook} from './notebook.js'
import {routeAround,registerBox} from '../../collision/world.js'
import {nearPickupLane,streetFrame} from '../../postcard/street.js'
import {streetFloorAt} from '../../geo/streetFloor.js'
import {gestureNames,poseNames} from '../../social/pose.js'

test('北广场三段真实路线按角色半径 .092 寻路，每 .05 单位复查人行路面和落客道',()=>{
  let prev=desk.target,total=0
  for(const [s,expected] of [[stage,35.1],[lamp,34.4],[returnDesk,45.9]]){
    const path=routeAround(...prev,...s.target,.092)
    assert.deepEqual(path.at(-1),s.target)
    let metres=0
    for(const point of path){
      const dx=point[0]-prev[0],dz=point[1]-prev[1],length=Math.hypot(dx,dz)
      const n=Math.max(1,Math.ceil(length/.05))
      for(let i=0;i<=n;i++){
        const x=prev[0]+dx*i/n,z=prev[1]+dz*i/n
        assert.ok(onApron(x,z))
        assert.ok(streetFrame({x,z,camera:{position:{}}}).safe)
        assert.ok(!nearPickupLane(x,z))
        total++
      }
      prev=point
      metres+=length*5
    }
    assert.equal(Number(metres.toFixed(1)),expected)
  }
  assert.ok(total>=460)
  assert.equal(onApron(-38.5,-37.19),false)
})
test('八步与四处站位同层、道具不踩台阶，车辆、实体隔挡、错误位置不得操作',()=>{
  for(const [id,s] of Object.entries(sites)){
    const [x,z]=s.target
    assert.equal(atSite(id,s.target),true)
    assert.equal(atSite(id,s.prop),false)
    assert.equal(atSite(id,s.target,'车内'),false)
    assert.equal(routeHint(id,s.target,.1).ready,true)
    assert.equal(routeHint(id,s.target,.1,'车内').ready,false)
    for(const point of [[NaN,z],[x,NaN],[-38.5,-37.19],[x+1,z]]){
      assert.equal(atSite(id,point),false)
    }
    for(let i=-7;i<=7;i++)for(let j=-3;j<=3;j++){
      const px=s.prop[0]+i*.03,pz=s.prop[1]+j*.03
      assert.ok(onApron(px,pz))
      assert.ok(Math.abs(streetFloorAt(px,pz)-s.floor)<.0005)
    }
    const release=registerBox({x,z:z+.41,w:.55,d:.1,height:.44})
    try{
      assert.ok(onApron(x,z))
      assert.equal(atSite(id,s.target),false)
    }finally{release()}
    assert.ok(atSite(id,s.target))
  }
  assert.ok(!atSite('fold',desk.target))
  assert.ok(!atSite('light',returnDesk.target))
  assert.ok(atSite('finish',lamp.target))
  assert.ok(routeHint('finish',lamp.target,0).fallback)
  assert.ok(!routeHint('finish',returnDesk.target,0).fallback)
})
test('只有同街面真实同行人才能提供建议，离线、离开、遮挡和空中姿态不会产生替身',()=>{
  const [x,z]=lamp.target,y=lamp.floor
  const state={scene:'street',x:x+.62,y,z,gesture:gestureNames.indexOf('wave'),pose:0,car:0}
  const sample=patch=>companion(()=>[{state:{...state,...patch}}],lamp.target)
  assert.equal(companion(undefined,lamp.target),null)
  assert.equal(companion(()=>{throw Error()},lamp.target),null)
  assert.equal(companion(()=>[{state,online:false}],lamp.target),null)
  assert.equal(sample({}),'wave')
  assert.equal(sample({gesture:gestureNames.indexOf('clap')}),'clap')
  assert.equal(sample({gesture:0}),'near')
  for(const invalid of [{x:x+4},{x:NaN},{y:y+.3},{scene:'roof'},{pose:poseNames.indexOf('jump')},{car:1}]){
    assert.equal(sample(invalid),null)
  }
  const release=registerBox({x:x+.32,z,w:.1,d:.5,height:.4})
  try{assert.equal(sample({}),null)}finally{release()}
  const d=first(1,'sample')
  assert.equal(suggestion(d,null),null)
  assert.equal(suggestion(d,'near'),null)
  assert.equal(suggestion(d,'wave').next.level,1)
  assert.equal(suggestion(d,'clap').next.level,2)
  assert.equal(d.level,0)
  assert.equal(suggestion({...example,dim:''},'wave').next.dim,'roof')
})
test('每次确认即时核对站位，遮挡后回到原位仍能从同一稿继续',()=>{
  let position=stage.target
  const b=createNotebook({key:'a',storage:()=>({getItem:()=>null,setItem:()=>{throw Error()}}),
    here:id=>atSite(id,position)})
  assert.ok(b.start())
  const d=b.getState().draft
  assert.equal(b.advance(d),false)
  position=desk.target
  assert.ok(b.advance(d))
  const move={id:'stairs',field:'slot',value:2}
  assert.equal(b.edit('fold',move),false)
  position=stage.target
  assert.ok(b.edit('fold',move))
})
