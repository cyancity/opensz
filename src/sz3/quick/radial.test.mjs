import test from 'node:test'
import assert from 'node:assert/strict'
import {bindQuickInput,isQuickOpen} from './input.js'
import {project,sectorIndex,stepSector} from './radial.js'

const items=Array.from({length:8},(_,id)=>({id:String(id)}))
test('sector angles follow the SVG at any distance, including between icons',()=>{
  for(const count of [6,8,9,10]){
    for(let i=0;i<count;i++)for(const offset of [-.49,0,.49]){
      const angle=(i+offset)*2*Math.PI/count
      for(const r of [84,207,600,1e7]){
        assert.equal(sectorIndex(r*Math.sin(angle),-r*Math.cos(angle),count,83),i)
      }
    }
  }
  for(const r of [0,30,83])assert.equal(sectorIndex(0,r,8,83),-1)
  assert.equal(sectorIndex(NaN,10,8,1),-1)
  assert.equal(sectorIndex(500,10,0,1),-1)
})

test('uses the scaled dial centre and dead zone, or viewport before mounting',()=>{
  const win={innerWidth:1000,innerHeight:800}
  const dial={getBoundingClientRect:()=>({left:100,top:200,width:210,height:210})}
  assert.equal(project(win,dial,{x:205,y:346},items),null)
  assert.equal(project(win,dial,{x:205,y:347},items),'4')
  assert.equal(project(win,null,{x:500,y:-300},items),'0')
})

function setup(t,locked=true){
  const win=new EventTarget(),doc=new EventTarget()
  const log=[],selected=[],map={}
  const canvas={
    isConnected:true,
    requestPointerLock(){log.push('lock')},
    setPointerCapture(id){this.captured=id},
    hasPointerCapture(id){return this.captured===id},
    releasePointerCapture(){this.captured=null}
  }
  const wheel={
    contains:target=>target===wheel,
    getBoundingClientRect:()=>({left:290,top:190,width:420,height:420}),
    close:()=>log.push('close')
  }
  Object.assign(win,{document:doc,innerWidth:1000,innerHeight:800})
  Object.assign(doc,{
    body:{classList:{contains:()=>false}},querySelector:()=>null,
    pointerLockElement:locked?canvas:null,
    exitPointerLock(){log.push('unlock');doc.pointerLockElement=null}
  })
  const scene={active:true,items}
  const controls=bindQuickInput(win,{
    canvas:()=>canvas,mode:()=>scene.mode||'walk',wheel:()=>wheel,allowed:()=>scene.active,
    release:()=>log.push(isQuickOpen()?'pause':'resume'),
    changed:(open,resume)=>Object.assign(scene,{open,resume}),
    radial:{
      items:()=>scene.items,
      aim:(id,held,keyboard)=>Object.assign(scene,{id,held,keyboard}),
      choose(id){
        assert.ok(controls.ready())
        controls.close(false)
        selected.push(id)
      }
    }
  })
  function fire(type,props={},target=canvas){
    const event=Object.assign(new Event(type,{cancelable:true}),{
      clientX:500,clientY:400,button:1,
      ...(type.startsWith('pointer')?{pointerType:'mouse',pointerId:7}:{}),...props
    })
    Object.defineProperty(event,'target',{value:target})
    win.dispatchEvent(event)
    return event.defaultPrevented
  }
  t.after(()=>{controls.dispose();assert.ok(!isQuickOpen())})
  return {win,doc,log,selected,map,canvas,wheel,controls,scene,fire}
}

test('locked middle drag tracks raw deltas once and releases outside',t=>{
  const button=1
  const {fire,scene,selected,log,doc,canvas}=setup(t)
  assert.ok(fire('pointerdown',{button}))
  assert.ok(fire('mousedown',{button}))
  assert.equal(doc.pointerLockElement,canvas)
  assert.ok(fire('pointermove',{movementX:850,movementY:-1}))
  assert.ok(fire('mousemove',{movementX:850,movementY:-1}))
  assert.equal(scene.id,'2')
  fire('pointermove',{movementX:-860,movementY:-500})
  assert.equal(scene.id,'0')
  fire('pointermove',{pointerId:99,movementX:4000})
  assert.ok(!fire('pointerup',{pointerId:99,button}))
  assert.ok(!fire('pointerup',{button:0}))
  assert.ok(fire('pointerup',{button}))
  assert.ok(fire('mouseup',{button}))
  assert.deepEqual(selected,['0'])
  assert.deepEqual(log,['pause','close','resume'])
})

for(const locked of [true,false]){
  test('right mouse stays available to look before and during a wheel, locked='+locked,t=>{
    const {fire,scene,log,selected}=setup(t,locked)
    function rightClick(){
      for(const type of ['pointerdown','mousedown','pointerup','mouseup','auxclick','contextmenu']){
        assert.equal(fire(type,{button:2,clientX:960}),false,type)
      }
    }
    rightClick()
    assert.equal(isQuickOpen(),false)
    assert.deepEqual(log,[])
    assert.ok(fire('pointerdown'))
    rightClick()
    assert.ok(fire('pointerup'))
    rightClick()
    assert.ok(scene.open)
    assert.deepEqual(selected,[])
    assert.deepEqual(log,locked?['pause','unlock']:['pause'])
  })

  test('middle tap, arrows, Enter and no relock, locked='+locked,t=>{
    const {fire,scene,selected,doc,log}=setup(t,locked)
    scene.items=items.map(item=>item.id==='1'?{...item,reason:'稍后再试'}:item)
    assert.ok(fire('pointerdown'))
    assert.ok(fire('pointerup'))
    assert.equal(doc.pointerLockElement,null)
    doc.dispatchEvent(new Event('pointerlockchange'))
    assert.ok(scene.open)
    for(const [key,id] of [['ArrowRight','0'],['ArrowDown','2'],['ArrowLeft','0'],['ArrowUp','7']]){
      assert.ok(fire('keydown',{key}))
      assert.equal(scene.id,id)
      assert.equal(scene.keyboard,true)
      assert.equal(scene.held,false)
    }
    assert.ok(fire('keydown',{key:'Enter',repeat:true}))
    assert.deepEqual(selected,[])
    assert.ok(fire('keydown',{key:'Enter'}))
    assert.deepEqual(selected,['7'])
    assert.equal(isQuickOpen(),false)
    assert.equal(scene.resume,false)
    assert.ok(!log.includes('lock'))
    assert.ok(!fire('keydown',{key:'ArrowRight'}))
  })
}

function pinAndFocus(s,id){
  s.fire('pointerdown')
  s.fire('pointerup')
  s.doc.dispatchEvent(new Event('pointerlockchange'))
  assert.ok(!s.fire('keydown',{key:'Tab'},s.wheel))
  // The centre is a button too, but has no sector id.
  const button={
    dataset:id==null?{}:{quick:id},
    closest(selector){
      if(selector==='[data-quick]'&&id!=null||selector==='[role="button"]')return this
      return null
    }
  }
  s.doc.activeElement=button
  s.fire('focusin',{},button)
  return button
}

for(const key of ['Enter',' ']){
  const label=key===' '?'Space':key
  for(const id of [undefined,'2']){
    test('Tab 聚焦'+(id?'扇区':'取消')+'后掠过左侧，捕获层将 '+label+' 留给按钮',t=>{
      const s=setup(t)
      const button=pinAndFocus(s,id)
      s.fire('pointermove',{clientX:356},s.wheel)
      s.fire('mousemove',{clientX:356},s.wheel)
      assert.equal(s.fire('keydown',{key,code:label},button),false)
      assert.deepEqual(s.selected,[])
      assert.ok(s.controls.ready())
      assert.equal(s.log.at(-1),'pause')
    })
  }

  test('方向键从焦点跳过禁用项，鼠标经过后仍确认方向键选择 '+label,t=>{
    const s=setup(t,false)
    s.scene.items=items.map(item=>item.id==='3'?{...item,reason:'暂停驾驶'}:item)
    const button=pinAndFocus(s,'2')
    s.fire('pointermove',{clientX:356},s.wheel)
    assert.ok(s.fire('keydown',{key:'ArrowRight'},button))
    assert.equal(s.scene.id,'4')
    s.fire('mousemove',{clientX:644},s.wheel)
    assert.ok(s.fire('keydown',{key},button))
    assert.deepEqual(s.selected,['4'])
  })

  test('锁鼠拖选无按钮焦点时仍可确认 '+label,t=>{
    const s=setup(t)
    s.fire('pointerdown')
    s.fire('pointermove',{movementX:-144})
    assert.ok(s.fire('keydown',{key}))
    assert.deepEqual(s.selected,['6'])
    assert.equal(s.doc.pointerLockElement,s.canvas)
    assert.ok(s.fire('pointerup'))
  })
}

test('轮盘初始焦点在 SVG 组时可确认悬停扇区',t=>{
  const s=setup(t)
  s.fire('pointerdown')
  s.fire('pointerup')
  s.doc.dispatchEvent(new Event('pointerlockchange'))
  const group=s.doc.activeElement={matches:selector=>selector==='svg[role="group"]'}
  s.fire('pointermove',{clientX:356},s.wheel)
  assert.ok(s.fire('keydown',{key:'Enter'},group))
  assert.deepEqual(s.selected,['6'])
})

test('焦点移走再返回，旧方向键选择不再接管按钮',t=>{
  const s=setup(t)
  const button=pinAndFocus(s,'2')
  s.fire('keydown',{key:'ArrowLeft'},button)
  assert.equal(s.scene.id,'1')
  s.doc.activeElement=s.wheel
  s.fire('focusin',{},s.wheel)
  s.doc.activeElement=button
  s.fire('focusin',{},button)
  s.fire('pointermove',{clientX:356},s.wheel)
  assert.ok(!s.fire('keydown',{key:'Enter'},button))
  assert.deepEqual(s.selected,[])
})

test('取消键上用方向键重新选择后，Tab 将确认权交还按钮',t=>{
  const s=setup(t)
  const button=pinAndFocus(s)
  s.fire('pointermove',{clientX:356},s.wheel)
  s.fire('keydown',{key:'ArrowRight'},button)
  assert.equal(s.scene.id,'0')
  s.fire('keydown',{key:'Tab'},button)
  s.fire('pointermove',{clientX:356},s.wheel)
  assert.ok(!s.fire('keydown',{key:'Enter'},button))
  assert.deepEqual(s.selected,[])
})

test('keyboard navigation skips disabled items, rechecks availability and respects Escape',t=>{
  const {fire,scene,selected}=setup(t,false)
  fire('mousedown')
  fire('mouseup')
  assert.ok(!fire('keydown',{key:'ArrowRight',altKey:true}))
  assert.ok(fire('keydown',{key:'ArrowLeft'}))
  assert.equal(scene.id,'7')
  scene.items=items.map(item=>({...item,reason:'稍后再试'}))
  assert.ok(fire('keydown',{key:'Enter'}))
  assert.ok(scene.open)
  assert.equal(stepSector(scene.items,'7',1),undefined)
  assert.equal(stepSector([],undefined,-1),undefined)
  scene.items=items
  assert.ok(fire('keydown',{key:'ArrowRight'}))
  assert.equal(scene.id,'0')
  assert.ok(fire('keydown',{key:'Escape'}))
  assert.ok(!fire('keydown',{key:'Enter'}))
  assert.deepEqual(selected,[])
  assert.ok(!scene.open)
})

test('Enter during a held middle drag commits once and absorbs only the middle release',t=>{
  const {fire,scene,log,selected,doc,canvas,map}=setup(t)
  assert.ok(fire('pointerdown'))
  fire('pointermove',{movementX:400})
  assert.equal(scene.id,'2')
  assert.ok(fire('keydown',{code:'ArrowDown'}))
  assert.equal(scene.id,'3')
  assert.ok(fire('keydown',{code:'Enter'}))
  assert.ok(!scene.open)
  assert.equal(doc.pointerLockElement,canvas)
  assert.ok(!fire('contextmenu',{button:2},map))
  assert.ok(fire('pointerup',{},map))
  assert.ok(fire('mouseup',{},map))
  assert.ok(fire('auxclick',{},map))
  assert.deepEqual(selected,['3'])
  // Opening and both keydowns drain the earlier drive capture listener.
  assert.deepEqual(log,['pause','pause','pause','close','resume'])
})

test('mouse-only movement is unbounded and returning to the centre cancels',t=>{
  const {fire,scene,selected}=setup(t)
  fire('mousedown')
  fire('mousemove',{movementX:5000,movementY:3000})
  assert.equal(scene.id,'3')
  fire('mousemove',{movementX:-4990,movementY:-3000})
  assert.equal(scene.id,null)
  fire('mouseup')
  assert.ok(!scene.open)
  assert.deepEqual(selected,[])
})

test('unlocked capture follows the dial, including a different release target and last position',t=>{
  const {fire,scene,selected,canvas,map}=setup(t,false)
  fire('pointerdown',{clientX:480})
  assert.equal(canvas.captured,7)
  fire('pointermove',{clientX:2000},map)
  assert.equal(scene.id,'2')
  fire('pointerup',{clientX:-400,clientY:-500},map)
  assert.deepEqual(selected,['7'])
  assert.equal(canvas.captured,null)
  assert.ok(!scene.resume)
})

test('a tap retains click selection outside the rim, without leaking a street double click',t=>{
  const {fire,doc,scene,selected}=setup(t)
  fire('pointerdown')
  fire('pointerup')
  assert.equal(doc.pointerLockElement,null)
  doc.dispatchEvent(new Event('pointerlockchange'))
  assert.ok(scene.open)
  const point={button:0,clientX:0,clientY:400}
  fire('pointermove',point)
  assert.equal(scene.id,'6')
  assert.equal(scene.held,false)
  assert.ok(fire('pointerdown',point))
  assert.ok(fire('pointerup',point))
  assert.ok(fire('click',point))
  assert.ok(fire('dblclick',point))
  assert.deepEqual(selected,['6'])
})

test('opening the map protects only the triggering release, including after unmount',t=>{
  const {fire,controls,map,wheel}=setup(t,false)
  fire('pointerdown')
  fire('pointermove',{clientX:950})
  fire('pointerup',{clientX:950})
  controls.dispose()
  fire('blur',{},wheel)
  for(const type of ['contextmenu','auxclick'])assert.ok(fire(type,{},map))
  for(const button of [1,2]){
    for(const type of ['pointerdown','mousedown','pointerup','contextmenu','auxclick']){
      assert.ok(!fire(type,{button},map))
    }
  }
})

test('an unavailable selection never dispatches and a disabled click leaves the menu usable',t=>{
  const {fire,scene,selected}=setup(t,false)
  fire('pointerdown')
  fire('pointerup')
  scene.items=items.map(item=>item.id==='2'?{...item,reason:'暂停驾驶'}:item)
  const right={button:0,clientX:900}
  fire('pointerdown',right)
  fire('pointerup',right)
  assert.ok(scene.open)
  assert.equal(scene.id,'2')
  fire('pointerdown')
  fire('pointermove',{clientX:900})
  fire('pointerup',{clientX:900})
  assert.ok(!scene.open)
  assert.deepEqual(selected,[])
})

test('Escape also consumes the trailing release without blocking the next map press',t=>{
  const {fire,map}=setup(t,false)
  fire('pointerdown')
  fire('keydown',{key:'Escape'})
  assert.ok(fire('pointerup'))
  assert.ok(fire('contextmenu'))
  assert.ok(!fire('pointerdown',{},map))
  assert.ok(!fire('contextmenu',{},map))
})

test('only unmodified street mouse input starts a drag and double click remains available',t=>{
  const {fire,scene,map,log,doc}=setup(t,false)
  for(const button of [1,2]){
    assert.ok(!fire('pointerdown',{button},map))
    assert.ok(!fire('contextmenu',{button},map))
    for(const props of [{pointerType:'pen'},{pointerType:'touch'},{ctrlKey:true},{altKey:true}]){
      assert.ok(!fire('pointerdown',{button,...props}))
    }
    doc.pointerLockElement=map
    assert.ok(!fire('pointerdown',{button}))
    doc.pointerLockElement=null
  }
  assert.ok(!fire('dblclick',{button:0}))
  scene.mode='car'
  assert.ok(!fire('dblclick',{button:0}))
  assert.deepEqual(log,['lock'])
})

for(const reason of ['Escape','blur','pointercancel','lostpointercapture','lock loss','panel']){
  test(reason+' cancels a highlighted drag before release',t=>{
    const {fire,win,doc,scene,selected}=setup(t)
    fire('pointerdown')
    fire('mousemove',{movementY:700})
    assert.equal(scene.id,'4')
    if(reason==='Escape')assert.ok(fire('keydown',{key:reason}))
    else if(reason==='blur')fire('blur',{},win)
    else if(reason==='lock loss'){
      doc.pointerLockElement=null
      doc.dispatchEvent(new Event('pointerlockchange'))
    }else if(reason==='panel')scene.active=false
    else fire(reason)
    fire('pointerup')
    assert.ok(!scene.open)
    assert.deepEqual(selected,[])
  })
}
