import test from 'node:test'
import assert from 'node:assert/strict'
import {codeFrom,identifier,inRoomUrl,readLink,shareLink} from './link.js'

const location=new URL('https://city.invalid/demo/?map=sz&profile=test-save&qa=1&seed=private#test')
const token='T_1-'.repeat(8)
const direct='SZ1_'+'Ab9-'.repeat(128)

test('生成的邀请只含当前站点路径、地图入口和片段，不复制个人存档、参数或原片段',()=>{
  for(const [roof,query] of [[false,'?map=sz'],[true,'?map=garage&view=walk']]){
    for(const code of [token,direct]){
      const link=shareLink(code,roof,location)
      const url=new URL(link)
      assert.equal(url.origin,location.origin)
      assert.equal(url.pathname,location.pathname)
      assert.equal(url.search,query)
      assert.equal(url.hash,'#meet='+code)
      assert.equal(codeFrom(link,location),code)
      assert.equal(codeFrom('  '+code+'\n',location),code)
      url.hash=''
      assert.equal(url.href,location.origin+location.pathname+query)
    }
  }
})

test('任何同源页面路径都不能把带邀请码的链接解析到其他主机',()=>{
  const nested=new URL('https://city.invalid//other.invalid/city?profile=private')
  const url=new URL(shareLink(token,false,nested))
  assert.equal(url.origin,nested.origin)
  assert.equal(url.pathname,nested.pathname)
  assert.equal(codeFrom(url.href,nested),token)
})

test('只取同源同路径的片段，拒绝其他主机、嵌入登录信息、额外字段及长度越界',()=>{
  const fragment='#meet='+token
  for(const value of [
    'http://city.invalid/demo/'+fragment,'https://other.invalid/demo/'+fragment,
    'https://name@city.invalid/demo/'+fragment,'https://city.invalid/not-demo/'+fragment,
    'https://city.invalid:8443/demo/'+fragment,'https://city.invalid/demo/?meet='+token,
    location.origin+location.pathname+fragment+'&more=1',fragment,token+'?',token.slice(1),
    'SZ1_'+'x'.repeat(19),'SZ1_'+'x'.repeat(6141),'x'.repeat(8193),undefined,null,[token],
  ])assert.equal(codeFrom(value,location),'')
  for(const value of [null,undefined,{},[token],token+'?',token.slice(1),direct+'#']){
    assert.equal(shareLink(value,true,location),'')
  }
  assert.equal(codeFrom('SZ1_'+'x'.repeat(6140),location).length,6144)
})

test('进入页面先清掉邀请片段，只取一次，历史替换失败时不消费邀请',()=>{
  const state={from:'game'}
  const make=code=>{
    const loc=new URL(location)
    loc.hash='meet='+code
    return {location:loc,history:{state,replaceState(s,title,path){
      assert.equal(s,state)
      assert.equal(title,'')
      loc.href=new URL(path,loc).href
    }}}
  }
  for(const code of [token,direct,'invalid!']){
    const tab=make(code)
    assert.equal(readLink(tab),code==='invalid!'?'':code)
    assert.equal(tab.location.hash,'')
    assert.equal(tab.location.search,location.search)
    assert.equal(readLink(tab),'')
  }
  const tab=make(token)
  tab.history.replaceState=()=>{throw Error('disabled')}
  assert.equal(readLink(tab),'')
  assert.equal(readLink({location}),'')
  assert.equal(location.hash,'#test')
})

test('房间入口仅开发回环或显式打开的本站 HTTPS，邀请标识为独立的 128 位值',()=>{
  for(const host of ['localhost','127.0.0.1'])for(const port of [51283,51284]){
    assert.equal(inRoomUrl(new URL('http://'+host+':'+port)),'ws://127.0.0.1:51307/room')
  }
  for(const url of ['http://localhost:5173','http://localhost.invalid:51284','http://city.invalid']){
    assert.equal(inRoomUrl(new URL(url),true),null)
  }
  assert.equal(inRoomUrl(location),null)
  assert.equal(inRoomUrl(location,true),'wss://city.invalid/room')
  const values=new Set(Array.from({length:16},()=>identifier()))
  assert.equal(values.size,16)
  for(const value of values)assert.match(value,/^[a-f0-9]{32}$/)
})
