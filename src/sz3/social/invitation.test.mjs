import test from 'node:test'
import assert from 'node:assert/strict'
import {checkOffer,codeFrom,expireInvite,pendingInvite,replyCode,shareLink} from './link.js'

const location=new URL('https://city.invalid/play/?profile=private')
const token='a'.repeat(32)
const direct='SZ1_'+'Ab-9'.repeat(120)
const offer=expires=>({description:{type:'offer',sdp:'private'},expires})

test('链接和手动粘贴只保留码和截止时间，重开或重复收到不续期',()=>{
  for(const code of [token,direct]){
    const url=shareLink(code,false,location)
    const draft=pendingInvite(codeFrom(url,location),100)
    assert.deepEqual(draft,{code,until:120100})
    assert.equal(pendingInvite(codeFrom(code,location),5000,draft),draft)
    assert.equal(expireInvite(draft,120099),draft)
    const expired=expireInvite(draft,120100)
    assert.match(expired.problem,/过期/)
    assert.deepEqual(Object.keys(expired),['problem'])
    assert.equal(pendingInvite(code,120100,draft),null)
    assert.equal(pendingInvite('',200,draft),null)
    assert.equal(pendingInvite(url,200),null)
  }
})

test('直连按原邀请和本页期限中较早者清除，回执不能留作邀请',()=>{
  const draft=pendingInvite(direct,100)
  assert.deepEqual(checkOffer(draft,direct,offer(1000),300),{code:direct,until:1000})
  assert.deepEqual(checkOffer(draft,direct,offer(200000),300),draft)
  assert.match(checkOffer(draft,direct,offer(300),300).problem,/过期/)
  const reply=checkOffer(draft,direct,{description:{type:'answer'}},300)
  assert.match(reply.problem,/回执/)
  assert.equal(reply.code,undefined)
})

test('异步解析完成时不能恢复已提交、放弃、过期或被替换的邀请',()=>{
  const draft=pendingInvite(direct,0)
  for(const current of [null,expireInvite(draft,120000),pendingInvite(token,100)]){
    assert.equal(checkOffer(current,direct,offer(110000),200),current)
  }
})

test('回执仅接受独立的直连串，拒绝说明、短码、房间码、链接和不可能的编码长度',()=>{
  assert.equal(replyCode('  '+direct+'\n'),direct)
  for(const text of ['',null,'回执 '+direct,direct+' 说明',direct.slice(0,18),
    direct.slice(0,-3),token,shareLink(direct,false,location),'SZ1_'+'x'.repeat(6141)]){
    assert.equal(replyCode(text),'')
  }
})
