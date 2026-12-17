import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {transformSync} from 'rolldown/experimental'

// Exercise the actual JSX button handlers with per-component hook slots.
// No DOM, downloads, camera, browser storage or world runtime.
const stub=source=>({format:'module',shortCircuit:true,source})
const mocks={
  '/postcard/runtime.js':`
    export const state={result:null,stamps:{}}
    export const postcards={getState:()=>state,clearPreview(){state.result=null},
      closePhone(){state.result=null},stop(){state.result=null}}
  `,
  '/postcard/album.js':'export const album={}',
  '/postcard/capture.js':`
    export const portraitFor=lens=>lens.pair
    export const capturePhoto=async (lens,pair)=>({image:'sample',player:!!pair})
  `,
  '/stories/gate.jsx':`
    export {postcards,PostcardBook,PostcardResult} from '../postcard/Postcard.jsx'
    export const resumePage=()=>'start',clearPage=()=>{},Stroll=()=>null
  `,
  '/hand/state.js':'export const phoneLens={pair:{}},pocket={}',
  '/hand/sound.js':'export const playHandSound=()=>{}',
  '/hand/Shop.jsx':'export const Glyph=()=>null',
  '/hand/PhoneApps.jsx':'export const stores=[],Places=null,Friends=null,Wallet=null',
  '/hand/Viewfinder.jsx':'export default function Viewfinder(){}',
  '/motoring/Rescue.jsx':'export default function Rescue(){}',
  '/sz3/store.js':'export const sz={},set=()=>{},fmtTime=()=>""',
  '/sz3/locations.js':'export const LOC_MAP={}',
  '/drive/store.js':'export const drive={}',
  '/hud/markers.js':'export const directionTo=()=>null',
  '/life/economy.js':'export const yuan=()=>""',
  '/postcard/postcard.css':'',
}
const react='data:text/javascript,'+encodeURIComponent(`
  let slots,index
  export function mount(component){
    const values=[]
    return props=>{slots=values;index=0;return component(props)}
  }
  export function useState(initial){
    const row=slots,i=index++
    if(!(i in row))row[i]=typeof initial==='function'?initial():initial
    return [row[i],value=>{row[i]=value}]
  }
  export const useRef=current=>useState({current})[0],useSyncExternalStore=(_,read)=>read()
  export const useLayoutEffect=()=>{},useEffect=()=>{},useMemo=fn=>fn()
  export default {}
`)
const component=url=>url?.endsWith('/postcard/Postcard.jsx')||url?.endsWith('/hand/Phone.jsx')
const hooks=registerHooks({
  resolve(name,ctx,next){
    if(name==='react'&&component(ctx.parentURL))return {url:react,shortCircuit:true}
    return next(name,ctx)
  },
  load(url,ctx,next){
    const match=Object.keys(mocks).find(path=>url.endsWith(path))
    if(match)return stub(mocks[match])
    if(component(url))return stub(transformSync(url,readFileSync(new URL(url),'utf8'),{sourceType:'module'}).code)
    return next(url,ctx)
  },
})
const {mount}=await import(react)
const {default:Phone}=await import('../hand/Phone.jsx')
const {PostcardResult}=await import('./Postcard.jsx')
const {state}=await import('./runtime.js')
const {album}=await import('./album.js')
const {phoneLens}=await import('../hand/state.js')
hooks.deregister()

function nodes(tree){
  if(Array.isArray(tree))return tree.flatMap(nodes)
  if(!tree?.props)return []
  return [tree,...nodes(tree.props.children)]
}
const button=(tree,text)=>nodes(tree).find(n=>n.type==='button'&&n.props.children===text)?.props
const download=tree=>nodes(tree).find(n=>n.props.download)?.props
const result=(player,mode='solo')=>({id:'wongtee',ok:true,player,mode})

for(const mode of ['solo','pair'])for(const player of [true,false]){
  test(mode+' · '+(player?'真人声明':'普通取景或名片街坊')+'只在第二次点击写入一次',async()=>{
    state.result=result(player,mode)
    const calls=[]
    album.save=async(...args)=>calls.push(args)
    const view=mount(PostcardResult)
    const show=()=>view({image:'sample'})
    const first=show()
    assert.equal(download(first),undefined)
    await button(first,'收入城市相册').onClick()
    assert.equal(calls.length,0)
    const second=show()
    assert.equal(button(second,player?'确认保存到本机':'已获同意，保存'),undefined)
    const confirm=button(second,player?'已获同意，保存':'确认保存到本机')
    await confirm.onClick()
    await confirm.onClick()
    assert.deepEqual(calls,[['wongtee','sample',true]])
    assert.equal(show().props['data-pc-state'],'saved')
  })
}

test('相同地点和相同像素也不能继承上张的确认，失败重试须再确认',async()=>{
  const view=mount(PostcardResult)
  const show=()=>view({image:'same'})
  let calls=0
  album.save=async()=>{calls++;throw Error('unavailable')}
  state.result=result(false)
  await button(show(),'收入城市相册').onClick()
  const stale=button(show(),'确认保存到本机')
  state.result=result(true)
  await stale.onClick()
  assert.equal(button(show(),'已获同意，保存'),undefined)
  await button(show(),'收入城市相册').onClick()
  assert.equal(calls,0)
  const consent=button(show(),'已获同意，保存')
  await consent.onClick()
  assert.equal(show().props['data-pc-state'],'error')
  await consent.onClick()
  await button(show(),'收入城市相册').onClick()
  await consent.onClick()
  assert.equal(calls,1)
  await button(show(),'已获同意，保存').onClick()
  assert.equal(calls,2)
})

test('真人原图先提示再手动下载，重拍清除预览，旧收藏按钮失效，个人原图仍可直接下载',async()=>{
  const phone=mount(Phone)
  const show=()=>phone({state:{}})
  const finder=()=>nodes(show()).find(n=>n.props.snap).props
  const original=()=>nodes(show()).find(n=>n.props.retake)
  let calls=0
  album.save=async()=>{calls++}
  await finder().snap()
  phoneLens.pair=null
  state.result=result(true)
  const panel=mount(PostcardResult)
  const albumView=()=>panel(nodes(show()).find(n=>n.type===PostcardResult).props)
  await button(albumView(),'收入城市相册').onClick()
  const stale=button(albumView(),'已获同意，保存')
  const controls=original()
  const draw=mount(controls.type)
  const preview=()=>draw(controls.props)
  assert.equal(download(preview()),undefined)
  button(preview(),'保存到本机').onClick()
  assert.equal(download(preview()).children,'已获同意，下载')
  assert.equal(download(preview()).href,'sample')
  download(preview()).onClick()
  assert.equal(download(preview()),undefined)
  button(preview(),'重拍').onClick()
  assert.equal(state.result,null)
  await stale.onClick()
  assert.equal(calls,0)
  finder().back()
  assert.equal(show().props['data-page'],'start')
  nodes(show()).find(n=>n.props.className==='phone-app app-photo').props.onClick()
  await finder().snap()
  assert.equal(show().props['data-page'],'view')
  const personal=original()
  assert.equal(download(mount(personal.type)(personal.props)).children,'保存到本机')
  personal.props.preview()
  assert.equal(show().props['data-page'],'camera')
})
