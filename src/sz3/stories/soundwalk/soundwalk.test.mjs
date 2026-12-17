import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {atSite,companion,routeHint,sites} from './sites.js'
import {createNotebook} from './notebook.js'
import {caption,cutGuide,mixGuide,score,waveform,lengths} from './score.js'
import {SPAWN} from '../../locations.js'
import {routeAround,registerBox} from '../../collision/world.js'
import {roadZ,EDGE} from '../../avenue/axis.js'

function codec() {
  const values=new Map()
  return {values,getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
}
const book=(disk,key='one',here=()=>true)=>createNotebook({storage:()=>disk,key,here})
function forward(b) {
  return b.advance(b.getState().draft)
}

test('站口和公交亭在同侧，出生点可直接开始，两处不可相互代替',()=>{
  assert.ok(atSite('street',SPAWN))
  assert.ok(!atSite('shelter',SPAWN))
  const path=routeAround(...SPAWN,...sites.shelter.target,.092)
  assert.deepEqual(path.at(-1),sites.shelter.target)
  let prev=SPAWN,m=0
  for(const point of path){
    m+=Math.hypot(prev[0]-point[0],prev[1]-point[1])*5
    prev=point
  }
  assert.ok(m>25&&m<50)
  for(const [id,site] of Object.entries(sites)){
    const [x,z]=site.target,curb=roadZ(x,1)+EDGE
    assert.ok(atSite(id,site.target))
    assert.ok(!atSite(id,site.target,true))
    for(const place of [[x,curb-1],[x,curb+1.12],[x,curb+2.4],[x,z+80],[NaN,z]]){
      assert.equal(atSite(id,place),false)
    }
    assert.ok(routeHint(id,site.target,0).ready)
    assert.ok(!routeHint(id,site.target,0,'车内').ready)
    const remove=registerBox({x,z,w:1,d:1,height:1})
    try{assert.equal(atSite(id,site.target),false)}finally{remove()}
  }
})

test('取样当时重新检查站位，拒绝重复推进和过期草稿，选择成品后按角色恢复',()=>{
  const disk=codec()
  disk.values.set('world',JSON.stringify({money:42,task:'welcome',pin:[0,0]}))
  let near=false
  const b=book(disk,'one',()=>near)
  let events=0
  const off=b.subscribe(()=>events++)
  assert.equal(b.start(),true)
  assert.equal(b.start(),false)
  assert.equal(forward(b),false)
  near=true
  const stale=b.getState().draft
  b.edit('street',1)
  assert.equal(b.advance(stale),false)
  assert.equal(forward(b),true)
  assert.equal(b.edit('shelter',2),false)
  b.pause()
  assert.equal(forward(b),false)
  assert.ok(events>0)
  off()
  const restored=book(disk)
  assert.equal(restored.getState().active,false)
  assert.equal(restored.getState().draft.stage,'shelter')
  restored.start()
  assert.equal(forward(restored),true)
  assert.equal(forward(restored),false)
  assert.equal(restored.edit('cut',20.1),false)
  restored.edit('cut',37)
  assert.equal(forward(restored),true)
  assert.equal(forward(restored),false)
  restored.edit('mix',52)
  assert.equal(forward(restored),true)
  const before=restored.getState().draft
  assert.equal(restored.edit('finish','external'),false)
  restored.edit('finish','echo')
  assert.equal(restored.finish(before),false)
  const fresh=restored.getState().draft
  assert.equal(restored.finish(fresh),true)
  assert.equal(restored.finish(fresh),false)
  assert.equal(book(disk).getState().kept.ending,'echo')
  assert.equal(book(disk,'two').getState().kept,null)
  restored.start()
  assert.equal(restored.erase('draft',fresh),false)
  assert.equal(restored.erase('draft',restored.getState().draft),true)
  assert.deepEqual(restored.getState().kept,fresh)
  assert.equal(restored.erase('kept',fresh),true)
  assert.equal(book(disk).getState().kept,null)
  assert.equal(disk.values.get('world'),JSON.stringify({money:42,task:'welcome',pin:[0,0]}))
  assert.equal(disk.values.size,2)
})

test('存储失败只在当前页保留，旧版或损坏数据不能伪造已通过的工序',()=>{
  const disk=codec(),b=book(disk)
  b.start();forward(b);forward(b)
  const raw=JSON.parse(disk.getItem('one'))
  raw.draft.stage='finish';raw.kept=raw.draft
  disk.setItem('one',JSON.stringify(raw))
  assert.equal(book(disk).getState().draft,null)
  assert.equal(book(disk).getState().kept,null)
  disk.setItem('one','not JSON')
  assert.equal(book(disk).getState().draft,null)
  const offline=book(null)
  offline.start();forward(offline)
  assert.equal(offline.getState().temporary,true)
  assert.equal(offline.getState().draft.stage,'shelter')
  assert.equal(offline.back(offline.getState().draft),true)
  assert.equal(offline.getState().draft.stage,'street')
})

test('同场同层且相近才出现动作建议，旁观、离场、驱车、失联不冒充同伴',()=>{
  const [x,z]=SPAWN
  const probe=patch=>companion(()=>[{id:'secret',name:'private',state:{x:x+.25,z,y:.125,scene:'street',gesture:1,...patch}}],SPAWN)
  assert.equal(probe({}),'rest')
  assert.equal(probe({gesture:4}),'echo')
  assert.equal(probe({gesture:'dance'}),'echo')
  assert.equal(probe({gesture:0}),'near')
  for(const edit of [{scene:'roof'},{scene:'away'},{car:1},{pose:7},{x:x+4},{y:1.1},{x:NaN}])assert.equal(probe(edit),null)
  assert.equal(companion(()=>{throw Error()},SPAWN),null)
  assert.equal(companion(()=>[],SPAWN),null)
  const remove=registerBox({x:x+.12,z,w:.03,d:.3,height:1})
  try{assert.equal(probe({}),null)}finally{remove()}
})

test('实录波形与字幕同步，双结尾各留 1.3 秒，所有混音参数都在素材长度内',()=>{
  const base={stage:'finish',street:0,tree:0,cut:37,balance:52,ending:'rest'}
  const quiet=score(base),lively=score({...base,ending:'echo'})
  assert.equal(quiet.duration,12)
  assert.equal(caption(quiet,6),'空出一拍')
  assert.equal(caption(lively,6),'空出一拍')
  assert.notEqual(caption(quiet,1),caption(lively,1))
  const wave=waveform(quiet)
  assert.equal(wave.length,120)
  assert.ok(wave.slice(54,66).every(b=>b.city===0&&b.tree===0))
  assert.ok(wave.slice(66).some(b=>b.tree>0))
  assert.ok(wave.slice(0,53).every(b=>b.tree===0))
  assert.equal(waveform(score({...base,stage:'cut',cut:22})).slice(22).some(b=>b.city>0),false)
  assert.ok(cutGuide(24)&&cutGuide(49)&&!cutGuide(37))
  assert.ok(mixGuide(2)&&mixGuide(81)&&!mixGuide(50))
  for(const street of [0,1])for(const tree of [0,1])for(const ending of ['echo','rest']){
    for(const cut of [12,31,44,54])for(const balance of [0,36,66,100]){
      for(const stage of ['street','shelter','cut','mix','finish']){
        if((stage==='mix'||stage==='finish')&&cutGuide(cut))continue
        const plan=score({stage,street,tree,cut,balance,ending})
        for(const layer of plan.layers){
          assert.ok(layer.start>=0&&layer.end<=plan.duration+1e-6&&layer.volume<=1)
          assert.ok(layer.end-layer.start+layer.offset<=lengths[layer.key])
        }
      }
    }
  }
})

test('音轨固定使用现有 CC0 剪辑，校验对应的授权记录和哈希',()=>{
  const root = new URL('../../../../',import.meta.url)
  const credits = readFileSync(new URL('docs/audio-credits.md',root),'utf8')
  assert.ok(credits.includes('CC0 1.0'))
  for(const key of Object.keys(lengths)){
    const bytes=readFileSync(new URL('public/audio/field/'+key+'.mp3',root))
    assert.ok(credits.includes(createHash('sha256').update(bytes).digest('hex')))
  }
})
