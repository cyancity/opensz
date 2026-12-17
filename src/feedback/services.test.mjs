import test from 'node:test'
import assert from 'node:assert/strict'

test('static and unconfigured imports cannot reach community endpoints or use hosted NPC receipts', async t => {
  const fetch = t.mock.method(globalThis,'fetch',() => {throw new Error('Unexpected request')})
  const storage = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  let storageReads = 0
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get() {
    storageReads++
    throw new Error('Unexpected receipt access')
  }})
  t.after(() => {
    if (storage) Object.defineProperty(globalThis,'localStorage',storage)
    else delete globalThis.localStorage
  })

  const {servicesEnabled} = await import('./services.js')
  const {publicIntakeAvailable,readNews,report,sendReport} = await import('./reports.js')
  const {createLibrary,readPublic} = await import('../npc-lab/library.js')
  assert.equal(servicesEnabled,false)
  const draft = report({text:'仅保留本机副本',diagnostics:{x:10}})
  assert.equal(draft.text,'仅保留本机副本')
  await assert.rejects(publicIntakeAvailable(),/未启用/)
  await assert.rejects(readNews(),/未启用/)
  await assert.rejects(sendReport({...draft,topic:'其他'},true),/未启用/)

  const library = createLibrary('opensz-test')
  assert.equal(library.enabled,false)
  assert.deepEqual(library.list(),[])
  await assert.rejects(readPublic('2','metro'))
  await assert.rejects(library.share({ids:['2'],intent:'metro'},true),/未启用/)
  await assert.rejects(library.withdraw('stored'),/未启用/)
  assert.equal(storageReads,0)
  assert.equal(fetch.mock.callCount(),0)
})
