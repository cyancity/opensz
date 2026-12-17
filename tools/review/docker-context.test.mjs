import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import test from 'node:test'
import { loadParser } from './structure.mjs'

const root = new URL('../../', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8')
const dockerfile = 'ops/city-bot/Dockerfile'
const copy = ['package.json', 'package-lock.json', 'ops/city-bot/entry.mjs',
  'index.html', 'src/', 'public/', 'tools/city-bot.mjs']
const build = ['vite.config.js', 'LICENSE', 'docs/licenses/react-three-fiber-9.8.2.txt', 'tools/art-boundary.mjs', 'tools/city-data.mjs',
  'server/community.mjs', 'server/dialogue/index.mjs', 'server/dialogue/protocol.mjs',
  'server/npc-library.mjs', 'server/publicIssue.mjs']

// Check spelling on disk even on case-insensitive hosts. Do not follow links.
const directories = new Map()
function entries(dir) {
  if (!directories.has(dir)) {
    if (dir !== '.') {
      const parent = entries(posix.dirname(dir))
      assert.ok(parent.get(posix.basename(dir))?.isDirectory(), dir)
    }
    const list = readdirSync(new URL(dir + '/', root), {withFileTypes: true})
    directories.set(dir, new Map(list.map(entry => [entry.name, entry])))
  }
  return directories.get(dir)
}
function exists(file) {
  return entries(posix.dirname(file)).get(posix.basename(file))?.isFile()
}

// Restrict the syntax so a directory exception cannot silently admit its children.
const rules = read('.dockerignore').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))
assert.equal(rules.shift(), '**')
const allowed = new Set()
for (const rule of rules) {
  assert.ok(rule.startsWith('!'), rule)
  const path = rule.slice(1)
  // Only numbered asset variants may use character classes.
  const literal = path.startsWith('public/') ? path.replace(/\[\d(?:-\d|\d{1,2})\]/g, '0') : path
  assert.match(literal, /^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/)
  assert.ok(!allowed.has(path), 'Duplicate ' + rule)
  allowed.add(path)
}

test('only reviewed Docker COPY sources and Vite build inputs are admitted outside src and public', () => {
  const compose = read('ops/city-bot/compose.yaml')
  assert.match(compose, /^\s*context:\s*\.\.\/\.\.\s*$/m)
  assert.match(compose, /^\s*dockerfile:\s*ops\/city-bot\/Dockerfile\s*$/m)
  assert.ok(!entries('ops/city-bot').has('Dockerfile.dockerignore'), 'The root whitelist would be overridden')
  const sources = read(dockerfile).split(/\r?\n/).map(line => line.trim()).filter(line => /^(COPY|ADD)\b/i.test(line))
    .flatMap(line => {
      assert.match(line, /^COPY\s+/)
      return line.split(/\s+/).slice(1, -1)
    })
  assert.deepEqual(sources.sort(), [...copy].sort())
  const expected = new Set([dockerfile, ...copy.filter(path => !path.endsWith('/')), ...build])
  const other = [...allowed].filter(path => !/^(src|public)\//.test(path))
  assert.deepEqual(new Set(other), expected)
  for (const path of expected) assert.ok(exists(path), path)
})

// Parse only reachable modules. Never execute the Vite config, server or QA bot.
function* imports(node) {
  if (!node || typeof node !== 'object') return
  if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(node.type)
      && node.source) {
    const source = node.source
    const path = source.type === 'TemplateLiteral' && !source.expressions.length
      ? source.quasis[0].value.cooked : source.value
    assert.equal(typeof path, 'string', 'Review non-literal imports for the Docker context')
    yield path
    return
  }
  if (node.type === 'NewExpression' && node.callee.name === 'URL' &&
      node.arguments[1]?.object?.type === 'MetaProperty') {
    const path = node.arguments[0].value
    if (!path.endsWith('/')) yield path
  }
  for (const [key, child] of Object.entries(node)) {
    if (['comments', 'tokens', 'loc', 'parent'].includes(key)) continue
    if (Array.isArray(child)) {
      for (const item of child) yield* imports(item)
    } else if (child?.type) yield* imports(child)
  }
}

test('Vite and QA entry points cover exactly the reachable site files', async () => {
  const parse = await loadParser()
  const entry = read('index.html').match(/<script\b[^>]*\bsrc="\/([^"]+)"/)?.[1]
  assert.equal(entry, 'src/main.jsx')
  const files = new Set([entry, 'vite.config.js', ...copy.filter(path => path.endsWith('.mjs'))])
  // Set iteration visits newly discovered imports once, including lazy chunks.
  for (const file of files) {
    assert.ok(allowed.has(file), 'Missing from .dockerignore: ' + file)
    assert.doesNotMatch(file, /(?:^|\/)(?:tests?|docs|inbox|node_modules)\/|\.(?:local|spec|test)\.|\.md$|secret|credential|token/i)
    if (!/\.(?:m?js|jsx|css)$/.test(file)) continue
    const code = read(file)
    const paths = file.endsWith('.css')
      ? [...code.matchAll(/(?:url\(\s*|@import\s+)['"]?([^'")\s]+)/g)].map(match => match[1])
      : imports(await parse(code))
    for (const path of paths) {
      if (!/^(?:\.{1,2}\/|\/)/.test(path)) continue
      const name = path.split(/[?#]/)[0]
      const dep = name.startsWith('/') ? name.slice(1) : posix.join(posix.dirname(file), name)
      assert.match(dep, /^(?:src|server|tools|ops)\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/)
      const resolved = ['', '.mjs', '.js', '.jsx', '.json'].map(ext => dep + ext).find(exists)
      assert.ok(resolved, file + ' -> ' + path)
      files.add(resolved)
    }
  }
  for (const path of allowed) {
    if (path.startsWith('src/')) assert.ok(files.has(path), 'Unreferenced exception: ' + path)
  }
})

// Public URLs are assembled at runtime. Check names only, without loading models,
// audio or map tiles. Keep the release attribution files alongside their assets.
function publicAssets() {
  const assets = new Set([
    'manifest.webmanifest', 'opensz.svg', 'opensz-180.png', 'opensz-192.png', 'opensz-512.png',
    'audio/engine/CREDITS.md', 'audio/field/CREDITS.md', 'audio/radio/CREDITS.md', 'chunks/manifest.json',
    'chunks/osm/futian-east.json.gz', 'sz/preview/roof.webp', 'sz/preview/street.webp',
    'sz/basis/LICENSE.txt', 'sz/basis/basis_transcoder.js', 'sz/basis/basis_transcoder.wasm',
    'sz/materials/concrete_pavement_diff_1k.jpg', 'sz/materials/concrete_pavement_nor_gl_1k.jpg',
  ])
  for (const id of ['civic', 'expo', 'pingan', 'sams']) assets.add('sz/glb/' + id + '.glb')
  for (const id of ['birds', 'car-door', 'car-horn', 'car-pass', 'car-start', 'metro', 'purchase', 'road']) {
    assets.add('audio/field/' + id + '.mp3')
  }
  for (const id of Object.keys(JSON.parse(read('src/cars/studio/dimensions.json')))) {
    if (!id.startsWith('gpt-')) continue
    for (const lod of ['', '.lod1', '.lod2']) assets.add('cars/glb/' + id + lod + '.glb.gz')
  }
  for (const [, src] of read('src/audio/radio/songs.js').matchAll(/\bsrc:\s*['"](audio\/radio\/[\w-]+\.mp3)['"]/g)) {
    assets.add(src)
  }
  for (const [, id] of read('src/audio/engine/profiles.js').matchAll(/\bloopDir:\s*['"]([\w-]+)['"]/g)) {
    const clips = id.endsWith('-ev') ? ['avas', 'run_0', 'run_1']
      : [0, 1, 2, 3].flatMap(i => [i + '_on', i + '_off'])
    for (const clip of clips) assets.add('audio/engine/loops/' + id + '/' + clip + '.ogg')
  }
  for (const i of [1, 2, 3]) assets.add('audio/engine/loops/pops/pop' + i + '.ogg')
  for (const tile of JSON.parse(read('public/chunks/manifest.json')).tiles) {
    for (const lod of ['lod0', 'lod1', 'lod2']) {
      if (!tile[lod]) continue
      assert.match(tile[lod].url, /^-?\d+_-?\d+\.lod[012]\.glb\.gz$/)
      assets.add('chunks/' + tile[lod].url)
    }
  }
  return assets
}

test('only catalogued public assets match the numbered file rules', () => {
  const missing = publicAssets()
  for (const path of allowed) {
    if (!path.startsWith('public/')) continue
    const dir = posix.dirname(path)
    const pattern = posix.basename(path)
    let matched = false
    for (const [name, entry] of entries(dir)) {
      if (!posix.matchesGlob(name, pattern)) continue
      const asset = posix.join(dir, name).slice('public/'.length)
      assert.ok(entry.isFile() && missing.delete(asset), 'Unexpected or duplicate public asset: ' + asset)
      matched = true
    }
    assert.ok(matched, 'Empty public rule: ' + path)
  }
  assert.equal(missing.size, 0, 'Missing assets: ' + [...missing].slice(0, 5).join(', '))
})
