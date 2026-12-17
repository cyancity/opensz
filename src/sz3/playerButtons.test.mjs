import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import {transformSync} from 'rolldown/utils'
import {DURATION} from './guide/lessons.js'

// Evaluate just the two JSX components with inert dependencies. No DOM,
// storage, sharing API or social connection is needed for these clicks.
function component(path,name,bindings){
  const source=readFileSync(new URL(path,import.meta.url),'utf8')
  const {code,errors}=transformSync(path,source,{jsx:{runtime:'classic'}})
  assert.equal(errors.length,0,errors.join('\n'))
  const body=code.replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export (default )?/gm,'')
  const api={
    React:{Fragment:'fragment',createElement:(type,props,...children)=>
      typeof type==='function'?type(props):{type,props,children}},
    location:{origin:'https://example.invalid',pathname:'/',search:''},
    useState:v=>[typeof v==='function'?v():v,()=>{}],
    useEffect:fn=>fn(),
    ...bindings
  }
  return compileFunction(body+'\nreturn '+name,Object.keys(api))(...Object.values(api))
}
function buttons(tree){
  if(Array.isArray(tree))return tree.flatMap(buttons)
  if(!tree?.type)return []
  return tree.type==='button'?[tree]:buttons(tree.children)
}
function label(tree){
  if(Array.isArray(tree))return tree.map(label).join('')
  return tree?.type?label(tree.children):typeof tree==='string'?tree:''
}

test('菜单首次提示和原手机入口均先收菜单再打开手机，保留驾驶限制',()=>{
  const calls=[],drive={bicycle:null}
  let offer=false
  const Dock=component('./CityDock.jsx','CityDock',{
    DURATION,drive,offerPhonePath:()=>offer,scopedKey:k=>k,wantsTouch:()=>true,
    setTimeout:(_,ms)=>{assert.equal(ms,5000)},set:s=>calls.push(s.panel),
    useStreetStill:()=>({}),useParkMoment:()=>({}),useSz:()=>({}),isRestricted:()=>false
  })
  const menu={drawer:'menu',close:()=>calls.push('close')}
  const render=props=>buttons(Dock({menu,...props}))
  const phone=rows=>rows.find(b=>b.props['data-tool']==='phone')
  const hint=rows=>rows.find(b=>b.props['aria-label']==='打开游戏手机')
  assert.equal(hint(render()),undefined)
  offer=true
  assert.equal(phone(render({locked:true})),undefined)
  assert.equal(hint(render({overview:true})),undefined)
  drive.bicycle={}
  assert.equal(label(phone(render())),'手机')
  drive.bicycle=null
  menu.quiet=true
  assert.equal(hint(render()),undefined)
  menu.quiet=false
  const rows=render()
  assert.match(label(hint(rows)),/游戏手机.*联系朋友.*一起逛深圳/)
  assert.equal(hint(rows).props.style.height,44)
  assert.equal(phone(rows).props['aria-label'],'手机')
  assert.equal(label(phone(rows)),'手机·约朋友')
  assert.ok(label(phone(rows)).length*12<=76)
  hint(rows).props.onClick()
  phone(rows).props.onClick()
  assert.deepEqual(calls,['close','phone','close','phone'])
  assert.equal(hint(render()),undefined)
})

test('真人、街坊和地标按钮各走原路径，地标只分享车站',async()=>{
  const calls=[]
  const Friends=component('./hand/PhoneApps.jsx','Friends',{
    LOCS:[],Glyph:'glyph',sz:{pos:[5,8]},closestStop:()=>({id:'park',label:'公园'}),
    openTogether:()=>calls.push('together'),navigator:{share:({url})=>calls.push(url)}
  })
  const tree=Friends({contact:()=>calls.push('contact')})
  const [player,npc,share]=buttons(tree)
  assert.match(label(player),/一起逛深圳.*真人玩家.*邀请.*加入/)
  assert.match(label(npc),/联系街坊.*游戏角色.*本机/)
  assert.equal(player.props['aria-label'],'一起逛深圳 和真人朋友连线 · 见面、私聊、合影')
  assert.equal(npc.props['aria-label'],'联系街坊 游戏好友 · 回忆保存在本机')
  assert.match(label(tree),/分享地标只发位置。要看见彼此，请选择「一起逛深圳」/)
  assert.deepEqual(calls,[])
  player.props.onClick()
  npc.props.onClick()
  await share.props.onClick()
  assert.deepEqual(calls,['together','contact','https://example.invalid/?map=sz&stop=park'])
})
