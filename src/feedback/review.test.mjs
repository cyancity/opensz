import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {transformSync} from 'rolldown/utils'
import * as reports from './reports.js'
import * as preview from './preview.js'
import {reportLinks} from './reportLinks.js'

// Exercise our local JSX with in-memory hooks, no WebGL or DOM transport.
// User-provided reports and template contents are never evaluated as code.
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
function component(file,entry,scope){
  const {code,errors}=transformSync(file,read(file),{jsx:{runtime:'classic'}})
  assert.deepEqual(errors,[])
  const body=code.replace(/^import .*$/gm,'').replace(/^export (?:default )?/gm,'')
    .replaceAll('import.meta.env.PROD','false')
  return compileFunction(body+'\nreturn '+entry,Object.keys(scope))(...Object.values(scope))
}
const blocked=()=>assert.fail('不应自动打开页面、下载、读取私有数据或发起请求')
const privateWindow=new Proxy({}, {get:blocked})
const isolated={React,window:privateWindow,location:privateWindow,navigator:privateWindow,
  localStorage:privateWindow,fetch:blocked,open:blocked}
const ReportLinks=component('ReportLinks.jsx','ReportLinks',{...isolated,reportLinks})

test('只渲染官方 GitHub 固定链接，拒绝配置注入和来源页泄露',()=>{
  const host='https://github.com/cyancity/opensz'
  const injected='https://example.invalid/play?profile=secret&token=key#invite'
  const html=renderToStaticMarkup(React.createElement(ReportLinks,{
    href:injected,issueUrl:injected,target:'_self',rel:'opener',profile:'secret',
    screenshot:injected,text:'private-note',chat:'private-chat',onClick:blocked,
  }))
  assert.equal(html,renderToStaticMarkup(React.createElement(ReportLinks)))
  assert.match(html,/公开报错/)
  assert.match(html,/私下报告安全问题/)
  assert.match(html,/勿上传原件/)
  assert.match(html,/请求私密联系/)
  assert.doesNotMatch(html,/secret|profile|invite|token=|example\.invalid|private-note|private-chat/)
  const anchors=html.match(/<a\b[^>]+>/g)
  assert.deepEqual(anchors.map(a=>a.match(/href="([^"]+)"/)[1]),[
    host+'/issues/new?template=bug.yml',host+'/security/advisories/new',host+'/issues/new/choose',
  ])
  for(const a of anchors){
    assert.match(a,/target="_blank"/)
    assert.match(a,/rel="noopener noreferrer"/)
    assert.match(a,/referrerpolicy="no-referrer"/i)
    assert.doesNotMatch(a,/\b(?:ping|download|attributionsrc|onclick)=/i)
  }
  assert.ok(Object.isFrozen(reportLinks))
  assert.ok(Object.values(reportLinks).every(Object.isFrozen))
  assert.match(read('../../.github/ISSUE_TEMPLATE/bug.yml'),/^\s*name:.*报告故障/)
  assert.ok(read('../../README.md').includes(reportLinks.forms.href))
  assert.ok(read('../../SECURITY.md').includes(reportLinks.security.href))
})

function all(tree){
  if(Array.isArray(tree))return tree.flatMap(all)
  if(!React.isValidElement(tree))return []
  return [tree,...all(tree.props.children)]
}

const jpeg='data:image/jpeg;base64,/9j/QQ=='
function mount(enabled=false){
  let index=0,mounted=false,cleanup,captureJob=()=>Promise.resolve(jpeg)
  const hooks=[],layout=[],downloads=[],calls=[]
  const slot=init=>{
    const n=index++
    if(!(n in hooks))hooks[n]=init()
    return n
  }
  const scope={...isolated,...reports,...preview,ReportLinks,
    movementControls:[],metrics:{fps:60},sz:{pos:[3,-9],yaw:.4},drive:{mode:'walk'},
    useRef:value=>hooks[slot(()=>({current:value}))],
    useState:value=>{
      const i=slot(()=>typeof value==='function'?value():value)
      return [hooks[i],next=>{hooks[i]=typeof next==='function'?next(hooks[i]):next}]
    },
    useDialogViewport:ref=>{ref.current={showModal(){},close(){}}},
    useEffect(){},useLayoutEffect(fn){if(!mounted)layout.push(fn)},
    servicesEnabled:enabled,sendReport:(data,grant)=>{calls.push({data,grant});return 'r1'},
    // Only object-URL downloads may trigger the local anchor automatically.
    URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:test'},revokeObjectURL(){}},
    document:{createElement:tag=>{assert.equal(tag,'a');return {click(){
      assert.equal(this.href,'blob:test')
      assert.equal(this.download,'深圳街景反馈.json')
    }}}},
    setTimeout:()=>1,clearTimeout:()=>{},capture:()=>captureJob(),
  }
  const Menu=component('Feedback.jsx','(takeFrame=capture,Menu)',scope)
  function render(){
    index=0
    const elements=all(Menu({start:'反馈',close(){}}))
    if(!mounted){mounted=true;cleanup=layout[0]()}
    return elements
  }
  const button=name=>render().find(n=>n.type==='button'&&n.props.children===name)?.props
  const field=kind=>render().find(n=>n.type===kind)?.props
  const checks=()=>render().filter(n=>n.type==='input').map(n=>n.props)
  const decode=()=>field('img').onLoad({currentTarget:{naturalWidth:800,naturalHeight:390}})
  return {render,button,checks,field,decode,downloads,calls,close:()=>cleanup(),
    result:fn=>{captureJob=fn}}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve))

test('静态页自动预览一次，去图后切换标签仍为纯文字，本机下载不夹带图片或位置',async()=>{
  const app=mount()
  let attempts=0
  app.result(async()=>{attempts++;return jpeg})
  app.render()
  await settle()
  assert.equal(app.field('img').src,jpeg)
  assert.equal(app.button('下载到本机').disabled,true)
  assert.equal(app.field('a'),undefined)
  app.decode()
  assert.equal(app.field('a').href,jpeg)
  assert.equal(app.button('下载到本机').disabled,false)
  assert.equal(app.button('发送给维护者').disabled,true)
  assert.equal(app.checks().length,1)
  assert.equal(app.checks()[0].checked,false)
  app.button('移除截图').onClick()
  app.button('操作指南').onClick()
  app.button('反馈').onClick()
  await settle()
  assert.equal(attempts,1)
  assert.equal(app.field('img'),undefined)
  assert.equal(app.field('a'),undefined)
  assert.equal(app.button('下载到本机').disabled,true)
  app.field('textarea').onChange({target:{value:'台阶闪烁'}})
  app.button('下载到本机').onClick()
  assert.deepEqual(JSON.parse(await app.downloads[0].text()),{text:'台阶闪烁',screenshot:null,diagnostics:null})
  await app.button('发送给维护者').onClick()
  assert.equal(app.calls.length,0)
  app.close()
})

test('迟到的重拍、第三方图片网址与损坏图片不会静默恢复已移除的附件',async()=>{
  const app=mount()
  app.render();await settle()
  app.decode()
  let finish
  app.result(()=>new Promise(resolve=>{finish=resolve}))
  const late=app.button('重新截图').onClick()
  app.button('移除截图').onClick()
  finish(jpeg)
  await late
  assert.equal(app.field('img'),undefined)
  app.result(async()=>'https://example.invalid/play?profile=secret')
  await app.button('添加截图').onClick()
  assert.equal(app.field('img'),undefined)
  assert.equal(app.field('a'),undefined)
  app.result(async()=>jpeg)
  await app.button('添加截图').onClick()
  app.field('img').onError()
  assert.equal(app.field('img'),undefined)
  assert.equal(app.button('下载到本机').disabled,true)
  assert.equal(app.calls.length+app.downloads.length,0)
  app.close()
})

test('启用本站服务也不能自动发送，改动附件或位置会撤销同意，仅显式确认后发送所选内容',async()=>{
  const app=mount(true)
  app.render();await settle()
  const toggle=(i,checked)=>app.checks()[i].onChange({target:{checked}})
  assert.equal(app.checks().length,2)
  assert.ok(app.checks().every(b=>!b.checked))
  assert.ok(app.checks()[1].disabled)
  app.decode()
  toggle(1,true)
  assert.equal(app.button('发送给维护者').disabled,false)
  app.button('移除截图').onClick()
  assert.equal(app.checks()[1].checked,false)
  app.field('textarea').onChange({target:{value:'无法刹车'}})
  toggle(1,true)
  toggle(0,true)
  assert.equal(app.checks()[1].checked,false)
  await app.button('发送给维护者').onClick()
  assert.equal(app.calls.length,0)
  toggle(1,true)
  await app.button('发送给维护者').onClick()
  assert.deepEqual(app.calls,[{data:{text:'无法刹车',topic:'',screenshot:null,
    diagnostics:{x:3,z:-9,yaw:.4,fps:60,driving:false}},grant:true}])
  assert.equal(app.checks()[1].checked,false)
  app.close()
})
