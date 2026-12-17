// Requires installed project dependencies. Preflight data only, never render a selected model.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs, {constants} from 'node:fs/promises'
import {exhibit} from './showcar.mjs'
import {check} from './check.mjs'
import {openRoofBundle} from '../../src/cars/roofLayout.js'
import {openPrivatePack, isPrivateVehicle} from '../../src/cars/privateVehicles.js'
import {streetTrialVehicle} from '../../src/mods/session.js'
import {prepareTrial} from '../../src/mods/trial.js'

const MiB = 1024 * 1024
const inbox = new URL('../../inbox', import.meta.url)
const device = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
const json = (data, name) => new File([JSON.stringify(data)], name)
const sample = async path => JSON.parse(await fs.readFile(new URL(path, import.meta.url), 'utf8'))

// The default Node reporter would otherwise print absolute checkout paths.
function inputError(message) {
  const error = new Error(message)
  error.stack = error.toString()
  return error
}

// Check the complete selection before allocating model-sized buffers.
// roof.json is a separate input to openRoofBundle, outside the pack budget.
async function inventory(root, io) {
  const entries = []
  let cars = 0, total = 0, roof = false, pack = false
  for await (const item of await io.opendir(root, {bufferSize:12})) {
    const name = item.name
    if (!item.isFile() || device.test(name) || /[\\/:\x00-\x1f]/.test(name)) throw Error()
    const path = new URL(root.href + '/' + encodeURIComponent(name))
    const stat = await io.lstat(path)
    if (!stat.isFile() || stat.size < 1) throw Error()
    if (/^roof\.json$/i.test(name)) {
      if (roof || stat.size > 32*1024) throw Error()
      roof = true
    } else {
      total += stat.size
      if (total > 48*MiB) throw Error()
      if (name === 'pack.json') {
        if (pack || stat.size > 16*1024) throw Error()
        pack = true
      } else if (!/^.+\.glb$/i.test(name) || ++cars > 9 || stat.size > 24*MiB) {
        throw Error()
      }
    }
    entries.push({name, path, stat})
  }
  if (!cars) throw Error()
  return entries
}

async function regularFile({name, path, stat}, io) {
  const handle = await io.open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const now = await handle.stat()
    if (!now.isFile() || stat.dev !== now.dev || stat.ino !== now.ino || stat.size !== now.size) throw Error()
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
}

async function selected(name, io = fs) {
  if (!/^[a-z0-9_-]+$/i.test(name) || device.test(name)) {
    throw inputError('OPENSZ_EXHIBIT expects one folder name. 只填英文、数字、短横线或下划线。')
  }
  const root = new URL(inbox.href + '/' + name)
  const directories = async () => (await io.lstat(inbox)).isDirectory() && (await io.lstat(root)).isDirectory()
  try {
    if (!await directories()) throw Error()
    const entries = await inventory(root, io)
    if (!await directories()) throw Error()
    const files = []
    for (const entry of entries) files.push(await regularFile(entry, io))
    return files
  } catch {
    // Do not forward an OS error, which could contain the entire private path.
    throw inputError('Check folder, links and size limits. 仅放 1–9 个普通 GLB 和可选的 pack.json、roof.json。')
  }
}

async function inspect(files) {
  const {cars, layout} = await openRoofBundle(files, openPrivatePack)
  for (const model of cars) {
    assert.ok(isPrivateVehicle(model))
    assert.ok(streetTrialVehicle({vehicle:{model}}) === null, '展车不得进入街头')
  }
  return {cars:cars.length, layout:layout !== null}
}

// Exercise the selector with real GLB bytes, without creating a directory or relying on inbox.
function directory(files) {
  const folder = {isDirectory:() => true}
  const contents = new Map(files.map(file => [file.name, file]))
  const get = path => contents.get(decodeURIComponent(path.pathname.split('/').at(-1)))
  const io = {
    opened:0,
    async *opendir() {
      for (const file of files) yield {name:file.name, isFile:() => !file.link}
    },
    lstat(path) {
      const file = get(path)
      return file ? {isFile:() => !file.link, size:file.size, ino:file.name, dev:1} : folder
    },
    async open(path) {
      io.opened++
      const data = new Uint8Array(await get(path).arrayBuffer())
      return {
        stat:() => io.lstat(path),
        read(target, offset, length) {
          const chunk = data.subarray(offset, offset + Math.min(length, 4096))
          target.set(chunk, offset)
          return {bytesRead:chunk.length}
        },
        close() {},
      }
    },
  }
  return io
}

test('虚构展车可单选、配清单、配展台或按清单组合多车', async () => {
  const [glb, pack, roof] = await exhibit()
  const second = new File([glb], 'mist.glb')
  const pair = JSON.parse(await pack.text())
  pair.cars.push({id:'mist', title:'微雾'})
  for (const files of [[glb], [glb,pack], [roof,glb], [glb,pack,roof],
    [second,roof,json(pair, 'pack.json'),glb]]) {
    const report = await inspect(await selected('tide-demo', directory(files)))
    assert.deepEqual(report, {cars:files.includes(second) ? 2 : 1, layout:files.includes(roof)})
  }
})

test('拒绝孤立展台、坏模型、版本错误、文件名错配和外部引用', async () => {
  const [glb, pack, roof] = await exhibit()
  await assert.rejects(inspect([roof]), /GLB/)
  await assert.rejects(inspect([new File(['bad'], 'bad.glb')]), /车包/)
  await assert.rejects(inspect([glb, new File([pack], 'Pack.json')]), /车包/)
  const data = JSON.parse(await pack.text())
  for (const change of [{version:2}, {cars:[{id:'other'}]}, {cars:[{id:'tide', uri:'other.glb'}]}]) {
    await assert.rejects(inspect([glb, json({...data, ...change}, 'pack.json'), roof]), /车包/)
  }
  await assert.rejects(inspect([glb, pack, json({version:2}, 'roof.json')]), /布局/)
})

test('展车及清单合计 48 MiB，展台另计，超限或混入其他条目时不读内容', async () => {
  const car = {name:'one.glb', size:24*MiB}
  const two = {name:'two.glb', size:24*MiB}
  const roof = {name:'roof.json', size:32*1024}
  const pack = {name:'pack.json', size:16*1024}
  const full = [car, {...two, size:two.size - pack.size}, pack, roof]
  assert.equal((await inventory(inbox, directory(full))).length, 4)
  for (const files of [
    [], [roof], [car,two,pack], [{...car, size:car.size+1}],
    [car,{...roof, size:roof.size+1}], [car,{...pack, size:pack.size+1}],
    [car,roof,{...roof, name:'ROOF.JSON'}], [car,{...pack, name:'other.json'}],
    [car,{...two, link:true}], [car,{...two, name:'..\\two.glb'}],
    Array.from({length:10}, (_,i) => ({name:i+'.glb', size:1})),
  ]) {
    const io = directory(files)
    await assert.rejects(selected('demo', io), /size limits/)
    assert.equal(io.opened, 0)
  }
})

test('目录选择拒绝路径、目录链接和系统错误，隐藏私密路径', async () => {
  for (const name of ['', '..', '../other', 'demo/sub', 'demo\\sub', 'aux']) {
    await assert.rejects(selected(name, {}), /OPENSZ_EXHIBIT/)
  }
  for (const parent of [true,false]) {
    const io = directory([{name:'demo.glb', size:1}])
    io.lstat = path => ({isDirectory:() => (path === inbox) !== parent})
    await assert.rejects(selected('demo', io), /size limits/)
    assert.equal(io.opened, 0)
  }
  const io = {lstat() { throw Error('hidden-folder') }}
  await assert.rejects(selected('hidden-folder', io), e => !e.message.includes('hidden-folder'))
})

test('清点后被替换的展车在读取前拒绝，文件句柄仍会关闭', async () => {
  const io = directory([{name:'demo.glb', size:1}])
  let read = false, closed = false
  io.open = path => ({
    stat:() => ({...io.lstat(path), ino:'replacement'}),
    read() { read = true },
    close() { closed = true },
  })
  await assert.rejects(selected('demo', io), /size limits/)
  assert.equal(read, false)
  assert.equal(closed, true)
})

test('预留槽阻止所选试驾，另一公开槽仍须授权和空位', async () => {
  const work = await sample('../../src/mods/examples/port.json')
  work.vehicles[0].model = 'custom-1'
  const report = await check('1', json(work, 'port.json'))
  assert.match(report.issues[0], /预留槽/)
  const options = {anchor:{x:0,z:0,yaw:0}, consent:true, findSpace:() => ({x:1,z:2})}
  assert.throws(() => prepareTrial(work, options), /车型槽/)
  const other = {...options, car:1}
  assert.throws(() => prepareTrial(work, {...other, consent:false}), /授权/)
  assert.throws(() => prepareTrial(work, {...other, findSpace:() => null}), /空车位/)
  const trial = prepareTrial(work, other)
  assert.ok(streetTrialVehicle(trial))
  assert.equal(streetTrialVehicle({vehicle:{model:{...trial.vehicle.model}}}), null)
})

test('漫游卡通过格式检查后仍可能无法开始', async () => {
  const work = await sample('./west-beat.json')
  const report = () => check('2', json(work, 'walk.json'))
  work.activities[1] = {mission:0, step:1, template:'wavePair'}
  assert.match((await report()).issues[0], /双人互挥/)
  work.activities[1].solo = 'wave'
  assert.deepEqual((await report()).issues, [])
})

if (process.env.OPENSZ_EXHIBIT !== undefined) {
  test('OPENSZ_EXHIBIT · 指定展厅目录通过组合和模型预检', async t => {
    const files = await selected(process.env.OPENSZ_EXHIBIT)
    const result = await inspect(files).catch(() => {
      throw inputError('Invalid exhibit. Check GLB, pack.json and roof.json. 请核对模型、清单及展台。')
    })
    t.diagnostic(JSON.stringify(result))
  })
}
