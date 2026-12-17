import {test} from 'node:test'
import assert from 'node:assert/strict'
import {boards,slots,paper,backRow,changeBoard,projectPaper,contains,oneHint,unfold,validPart} from './folds.js'
import {first,forward,page} from './story.js'
import {dragBoard,hitBoard,sourcePoint} from './operating.js'

const start=page(forward(first(1)))
test('从朝外跨过零度仅转四分之一圈，中间折角只用于绘图',()=>{
  const finished={...start,...paper()}
  const half=unfold(start,finished,.5)
  assert.equal(half.roof.turn,3.5)
  assert.equal(half.roof.fold,1)
  assert.equal(validPart(half.roof),false)
  assert.equal(page({...start,...half}),null)
  assert.equal(unfold(start,finished,1),finished)
  const model=projectPaper(half)
  assert.ok(model.roof.edge[3][0]>slots[0])
})
const code=d=>boards.map(id=>{
  const p=d[id]
  return [p.slot,p.fold,p.turn,+p.clip].join('')
}).join('-')

test('按实装的点按操作可达全部 864 种摆法以及夹子状态，只有两种后排轮廓同时通过',()=>{
  const queue=[start],visited=new Set([code(start)]),counts={eave:0,rise:0,gap:0,clear:0}
  const wins=[]
  for(let i=0;i<queue.length;i++){
    const d=queue[i]
    for(const id of boards){
      const p=d[id]
      const controls=[['clip',!p.clip],['turn',(p.turn+1)%4]]
      for(const field of ['slot','fold'])for(let n=0;n<=2;n++)controls.push([field,n])
      for(const [field,value] of controls){
        const next=changeBoard(d,id,field,value)
        if(!next||visited.has(code(next)))continue
        visited.add(code(next))
        queue.push(next)
      }
    }
    if(!d.roof.clip||!d.stairs.clip)continue
    const check=backRow(d)
    counts[check.key]++
    if(check.ok)wins.push(code(d))
    const inspected=page(forward(d))
    assert.equal(!!page(forward(inspected)),check.ok)
  }
  assert.equal(visited.size,864*4)
  assert.deepEqual(counts,{eave:792,rise:66,gap:4,clear:2})
  assert.deepEqual(wins.sort(),[code(paper()),code(paper(true))].sort())
  for(const d of queue){
    let next=d,n=0
    for(let op;(op=oneHint(next));){
      next=changeBoard(next,op.id,op.field,op.value)
      assert.ok(next&&++n<=14,code(d))
    }
    assert.ok(wins.includes(code(next)))
  }
})

test('独立高精度检验两种镜像的连续檐线、六个踏步及纸人头部通道',()=>{
  for(const mirror of [false,true]){
    const d=paper(mirror)
    const {roof,stairs}=projectPaper(d)
    for(let x=184;x<=496;x+=.25)assert.ok(contains(roof.edge,x,132))
    for(const [x,y] of stairs.feet.slice(1)){
      assert.ok(contains(stairs.outline,x,y+.5))
      assert.ok(!contains(stairs.outline,x,y-.5))
      for(let u=-10;u<=10;u++)for(let v=2;v<=41;v++){
        assert.ok(!roof.ink.some(q=>contains(q,x+u,y-v)))
      }
    }
  }
})

test('拖放与点按同源，移到占用槽、离开当前操作或者夹住纸板均不修改旧稿',()=>{
  const rect={left:20,top:8,width:340,height:205}
  assert.deepEqual(sourcePoint(122,188,rect),[204,360])
  const point=[slots[0],360]
  assert.equal(hitBoard(start,point),'roof')
  assert.equal(hitBoard(start,[340,360]),'stairs')
  assert.equal(hitBoard(start,[476,360]),null)
  const occupied=dragBoard(start,'roof',point,[340,320])
  assert.equal(occupied.occupied,true)
  assert.equal(occupied.next,null)
  const changed=dragBoard(start,'roof',point,[476,310]).next
  assert.deepEqual(changed,changeBoard(start,'roof','slot',2))
  assert.equal(start.roof.slot,0)
  const opened=dragBoard(start,'roof',point,[206,115]).next
  assert.equal(opened.roof.fold,2)
  const clamped=changeBoard(opened,'roof','clip',true)
  assert.equal(dragBoard(clamped,'roof',point,[476,310]),null)
  assert.equal(changeBoard(clamped,'roof','turn',1),null)
  for(const item of [NaN,-1,2.5,4,true,{},'__proto__']){
    assert.equal(changeBoard(start,'stairs','slot',item),null)
  }
})
