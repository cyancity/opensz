// Import checks for a source-only checkout. Keep check.mjs (and React) out of this graph.
import test, {after} from 'node:test'
import assert from 'node:assert/strict'
import fs, {constants} from 'node:fs/promises'
import {registerHooks} from 'node:module'

const src = new URL('../../src/', import.meta.url).href
const inbox = new URL('../../inbox', import.meta.url)
const examples = new URL('../../src/mods/examples', import.meta.url)
const workshop = new URL('../workshop', import.meta.url)

async function readers() {
  const guard = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL !== import.meta.url && !context.parentURL?.startsWith(src)) {
        return next(specifier, context)
      }
      if (specifier.startsWith('node:')) return next(specifier, context)
      if (!/^\.\.?\//.test(specifier)) throw Error('Unexpected package import')
      const result = next(specifier, context)
      if (!result.url.startsWith(src) || result.url.includes('/node_modules/')) {
        throw Error('Unexpected source location')
      }
      return result
    },
  })
  try {
    const library = await import('../../src/mods/library.js')
    const shelf = await import('../../src/mods/activities/shelf/shelf.js')
    const progress = await import('../../src/mods/activities/progress.js')
    // Include lazy imports made while parsing, installing and restoring.
    after(() => guard.deregister())
    return {library, shelf, progress}
  } catch (error) {
    guard.deregister()
    throw error
  }
}

const {library, shelf, progress} = await readers()
const {readWorkFile, installWork, readLibrary, FILE_LIMIT} = library
const {createShelf, readWalkFile} = shelf
const {startActivity, saveActivity} = progress

function memory() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}

const file = data => new File([JSON.stringify(data)], 'sample.json')

// The default Node reporter would otherwise print absolute checkout paths.
function inputError(message) {
  const error = new Error(message)
  error.stack = error.toString()
  return error
}

const device = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\./i

// No trailing slash on the directory lstat (some systems would follow a link).
async function pick(root, name, io = fs) {
  try {
    if (!(await io.lstat(root)).isDirectory()) throw Error()
    const path = new URL(root.href + '/' + name)
    const before = await io.lstat(path)
    if (!before.isFile() || before.size < 1 || before.size > FILE_LIMIT) throw Error()
    const handle = await io.open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || stat.dev !== before.dev || stat.ino !== before.ino ||
          stat.size !== before.size || !(await io.lstat(root)).isDirectory()) throw Error()
      // A concurrent append cannot turn this into an unbounded read.
      const bytes = new Uint8Array(stat.size)
      for (let offset = 0; offset < bytes.length;) {
        const {bytesRead} = await handle.read(bytes, offset, bytes.length - offset)
        if (!bytesRead) throw Error()
        offset += bytesRead
      }
      if ((await handle.stat()).size !== bytes.length) throw Error()
      return new File([bytes], name)
    } finally {
      await handle.close()
    }
  } catch {
    throw inputError('Use a regular, nonempty JSON file up to 128 KiB. 请检查大小、链接及读取权限。')
  }
}

async function selected(value, root = inbox, io = fs) {
  const match = /^([12]):([a-z0-9_-][a-z0-9_.-]*\.json)$/i.exec(value)
  if (!match || device.test(match[2])) throw inputError('OPENSZ_WORK expects 1:demo.json or 2:demo.json')
  const [, api, name] = match
  const input = await pick(root, name, io)
  let work
  try {
    work = await (api === '1' ? readWorkFile : readWalkFile)(input)
  } catch {
    throw inputError('Import failed. Check API, UTF-8, fields and permissions. 请检查版本、编码、字段和权限。')
  }
  return {api:work.api, permissions:work.permissions, routes:work.missions.map(m => m.steps.length)}
}

test('离线检查期间始终拦截包导入', async t => {
  t.diagnostic('Node ' + process.versions.node)
  const probe = 'opensz-dependency-probe'
  await assert.rejects(import(probe), /Unexpected package import/)
})

test('离线入口只报告版本、权限和站数，拒绝混用版本', async () => {
  assert.deepEqual(await selected('1:garden.json', examples), {
    api:1, permissions:['scene','missions'], routes:[3],
  })
  assert.deepEqual(await selected('2:west-beat.json', workshop), {
    api:2, permissions:['missions','activities'], routes:[3],
  })
  await assert.rejects(selected('2:garden.json', examples), /Import failed/)
  await assert.rejects(selected('1:west-beat.json', workshop), /Import failed/)
})

test('拒绝路径、设备名、链接和超限文件，不打开内容或披露名称', async () => {
  let opens = 0
  const directory = {isDirectory:() => true}
  const link = {isDirectory:() => false, isFile:() => false}
  const large = {isFile:() => true, size:128*1024 + 1}
  const io = {open() { opens++ }}
  for (const value of ['', '3:a.json', '1:../a.json', '2:a\\b.json', '1:con.json', '1:a.json:x']) {
    await assert.rejects(selected(value, workshop, io), /OPENSZ_WORK/)
  }
  for (const [parent, entry] of [[link,large],[directory,link],[directory,large]]) {
    io.lstat = path => path === workshop ? parent : entry
    await assert.rejects(selected('1:hidden.json', workshop, io), /128 KiB/)
  }
  io.lstat = () => { throw Error('hidden.json') }
  await assert.rejects(selected('2:hidden.json', workshop, io), e => !e.message.includes('hidden'))
  assert.equal(opens, 0)
})

test('两个读取器均按字节限流，拒绝损坏的 UTF-8', async () => {
  for (const [load, sample] of [[readWorkFile, await pick(examples, 'garden.json')],
    [readWalkFile, await pick(workshop, 'west-beat.json')]]) {
    const full = new File([sample, ' '.repeat(128*1024 - sample.size)], 'full.json')
    await load(full)
    await assert.rejects(load(new File([full, ' '], full.name)), /128/)
    await assert.rejects(load(new File([Uint8Array.of(255)], full.name)), /UTF-8/)
  }
})

test('场景可导入，漏报权限、夹带代码、未知版本均失败', async () => {
  const scene = await readWorkFile(await pick(examples, 'garden.json'))
  assert.ok(scene.objects.length > 0)
  await assert.rejects(readWorkFile(file({...scene, permissions:['missions']})))
  await assert.rejects(readWorkFile(file({...scene, script:'noop'})))
  await assert.rejects(readWorkFile(file({...scene, api:3})))
})

test('修改车漆需核对旧副本，旧确认不能覆盖新车漆', async () => {
  const db = memory()
  const original = await readWorkFile(await pick(examples, 'port.json'))
  const edited = structuredClone(original)
  edited.vehicles[0].paint = '#29b893'
  const update = await readWorkFile(file(edited))
  assert.throws(() => installWork(db, original), /同意/)
  installWork(db, original, {consent:true})
  assert.throws(() => installWork(db, update, {consent:true}))
  installWork(db, update, {consent:true, replace:original})
  assert.throws(() => installWork(db, original, {consent:true, replace:original}))
  assert.equal(readLibrary(db).items[0].vehicles[0].paint, update.vehicles[0].paint)
})

test('卡库拒绝覆盖，安装后仍需开局授权，旧进度只恢复到原路线', async () => {
  const card = await readWalkFile(await pick(workshop, 'west-beat.json'))
  const db = memory()
  const cards = createShelf(db)
  assert.throws(() => cards.install(card), /确认/)
  cards.install(card, {consent:true})
  const restored = createShelf(db).get(card.id)
  assert.throws(() => cards.install(card, {consent:true}), /已存在/)
  assert.throws(() => startActivity(restored, {epoch:1}), /activity\.trial/)
  const save = {version:1, work:card, mission:0, steps:[true,false,false]}
  const options = {epoch:1, consent:true, save}
  const run = startActivity(restored, options)
  assert.equal(run.cursor, 1)
  assert.equal(saveActivity(run).version, 2)
  assert.deepEqual(saveActivity(run).completed, [0])
  const remix = structuredClone(card)
  remix.activities[1].gesture = 'heart'
  assert.throws(() => startActivity(remix, options), /activity\.mismatch/)
  assert.throws(() => startActivity(card, {...options, save:{...save, version:9}}), /activity\.save/)
  await assert.rejects(readWalkFile(file({...card, permissions:['missions']})))
  await assert.rejects(readWalkFile(file({...card, rewards:[]})))
})

if (process.env.OPENSZ_WORK !== undefined) {
  test('OPENSZ_WORK · 检查指定作品的导入格式', async t => {
    t.diagnostic(JSON.stringify(await selected(process.env.OPENSZ_WORK)))
  })
}
