import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import {decide} from './decision.mjs';
import {loadParser} from './structure.mjs';

const ready = {
  trusted: true, checks: 'success', approved: true, mergeable: true,
  draft: false, stale: false, truncated: false, changesRequested: false,
};
const review = (...files) => decide({...ready, files});
const loading = ['权限', '模组加载安全'];

test('会话、宿主挂载、脚本和模板逐个触发两项人工核对', () => {
  for (const filename of [
    'src/mods/session.js', 'src/mods/activities/ui/session.js', 'src/mods/activities/schema.js',
    'src/mods/activities/ui/runtime.js', 'src/mods/activities/templates/wave.js',
    'src/CityApp.jsx', 'src/sz3/StreetGame.jsx', 'src/sz3/StreetExtensions.jsx', 'src/sz3/StreetOverlays.jsx',
    'src/sz3/Hud.jsx', 'src/sz3/CityDock.jsx', 'src/sz3/stories/catalog.js', 'src/sz3/stories/gate.jsx',
    'src/sz3/script/ScriptEntry.jsx', 'src/sz3/script/runtime.js', 'src/sz3/script/parser.js',
    'docs/workshop/check.mjs', 'docs/workshop/west-beat.json', 'docs/workshop/new-card.json',
    'docs/workshop/templates/new.json',
    'docs/MODS.md', 'docs/MODS.en.md',
  ]) {
    assert.deepEqual(review({filename}).areas, loading, filename);
  }
});

test('加载器保留地理、模型和隐私提示，不重复或扩大其他类别', () => {
  for (const filename of [
    'src/maps/streetGrid.js', 'src/maps/loaders/chunk.js', 'src/sz3/CityMap.jsx', 'src/sz3/streetData.js',
    'src/perf/CityTiles.jsx', 'src/perf/tilePlan.js', 'src/perf/tileStream.js',
    'src/perf/tileGeometry.js', 'src/perf/binary.js',
  ]) {
    assert.deepEqual(review({filename}).areas, [...loading, '地理数据'], filename);
  }
  assert.deepEqual(review({filename:'src/sz3/mapBoundary/boundary.js'}).areas, loading);
  assert.deepEqual(review({filename:'src/sz3/mapBoundary/geometry.js'}).areas, loading);
  for (const filename of [
    'src/cars/Showroom.jsx', 'src/cars/terrace.js', 'src/cars/roofLayout.js',
    'src/cars/plot/proposal.js', 'src/cars/plot/PlotTrial.jsx', 'src/cars/plot/trialSession.js',
    'src/perf/assetLoader.js',
  ]) {
    assert.deepEqual(review({filename}).areas, [...loading, '模型资产'], filename);
  }
  assert.deepEqual(review({filename:'src/cars/privateVehicles.js'}).areas, [...loading, '隐私', '模型资产']);
});

test('新增脚本能力、移入和移出均命中，支持混用分隔符及大小写', () => {
  for (const filename of [
    'src/plugins/weather/index.mjs', 'src/sz3/scripts/newCommand.js', 'src/extensions/scriptRunner.ts',
    'src/extra/executeScript.js', 'src/sz3/script-bridge.jsx', 'src/sz3/templates/action.ts',
    'src/extensions/userScript.js', 'src/sz3/script-v2/commands.js', 'src/core/activityTemplates.ts',
    'docs/workshop/templates/check.mjs', 'src/extensions/scriptCapabilities.js',
    'src/maps/mapLoader.js', String.raw`SRC\SZ3//sCrIpT\Next.js`, 'docs/workshop/check.mjs',
  ]) {
    const expected = filename.startsWith('src/maps/') ? [...loading, '地理数据'] : loading;
    for (const file of [
      {filename, status:'added'},
      {filename, status:'renamed', previous_filename:'notes.txt'},
      {filename:'notes.txt', status:'renamed', previous_filename:filename},
    ]) assert.deepEqual(review(file).areas, expected, filename);
  }
});

test('同一次重命名保留两端的复核类别，素材之间改名只检查资产', () => {
  const rename = (previous_filename, filename) => review({status:'renamed', previous_filename, filename});
  assert.deepEqual(rename('src/perf/CityTiles.jsx', 'public/assets/tile.glb').areas,
    [...loading, '地理数据', '模型资产']);
  assert.deepEqual(rename('public/assets/tile.glb', 'src/sz3/Hud.jsx').areas, [...loading, '模型资产']);
  assert.deepEqual(rename('public/assets/tile.glb', 'public/assets/scriptRunner.glb').areas, ['模型资产']);
});

test('人工提示去重，不回显输入，不改变批准、阻断及信息缺失的判定', () => {
  const files = [
    {filename:'src/sz3/Hud.jsx'},
    {filename:'src/mods/@example.js', previous_filename:'src/sz3/script/runtime.js', status:'renamed'},
  ];
  const result = review(...files);
  assert.equal(result.verdict, 'READY');
  assert.deepEqual(result.areas, loading);
  assert.equal(result.checklist.length, 2);
  assert.match(result.checklist[0], /执行能力.*单独提交.*维护者/);
  assert.match(result.checklist[1], /预检不得启动脚本运行时/);
  assert.doesNotMatch(result.checklist.join(' '), /@example/);
  assert.equal(decide({...ready, files, approved:false}).verdict, 'REVIEW');
  assert.equal(decide({...ready, files, changesRequested:true}).verdict, 'BLOCK');
  assert.equal(review({filename:'src/sz3/Hud.jsx', status:'renamed'}).verdict, 'REVIEW');
});

test('纯素材、地图数据、展示样式和普通会话不触发加载复核', () => {
  for (const [filename, areas] of [
    ['public/assets/display.glb', ['模型资产']], ['src/cars/models/body.js', ['模型资产']],
    ['src/mods/examples/cover.png', ['模型资产']], ['docs/workshop/templates/car.webp', ['模型资产']],
    ['src/maps/streetGrid.json', ['地理数据']], ['src/sz3/MapRender.js', ['地理数据']],
    ['src/sz3/hud/markers.js', []], ['src/sz3/Hud.css', []], ['src/sz3/cycling/session.js', []],
    ['src/ui/description.js', []], ['src/ui/runtime.js', []], ['tools/scripts/format.mjs', []],
    ['docs/workshop/check.mjs.md', []], ['docs/workshop/README.md', []], ['docs/workshop/showcar.mjs', []],
    ['docs/workshop/pack.json', ['模型资产']], ['src/permissions.js', ['权限']],
  ]) {
    assert.deepEqual(review({filename, status:'added'}).areas, areas, filename);
  }
});

// 只静态解析预检和数据入口可达的本地模块，不执行被检查的代码。
function* imports(node, file) {
  if (!node || typeof node !== 'object') return;
  if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type)
      && node.source) yield node.source.value;
  if (node.type === 'ImportExpression' || node.callee?.type === 'Import') {
    const source = node.source ?? node.arguments[0];
    const specifier = source.type === 'TemplateLiteral' && !source.expressions.length
      ? source.quasis[0].value.cooked : source.value;
    assert.equal(typeof specifier, 'string', `${file} 的动态导入需要人工核对`);
    yield specifier;
  }
  for (const child of Object.values(node)) yield* imports(child, file);
}

test('工坊数据解析和预检不能直接或间接引入城市脚本运行时', async () => {
  const parse = await loadParser();
  const root = new URL('../../', import.meta.url);
  const files = new Set([
    'docs/workshop/check.mjs', 'src/mods/library.js', 'src/mods/modSchema.js',
    'src/mods/activities/schema.js', 'src/mods/activities/shelf/shelf.js',
  ]);
  for (const file of files) {
    const tree = await parse(readFileSync(new URL(file, root), 'utf8'));
    for (const specifier of imports(tree, file)) {
      if (!specifier.startsWith('.') && !specifier.startsWith('/')) continue;
      const target = specifier.split(/[?#]/, 1)[0];
      const local = posix.resolve('/', posix.dirname(file), target).slice(1);
      assert.doesNotMatch(local, /^src\/sz3\/script\/(?:runtime|interpreter|liveenv|scriptentry|scriptpanel)(?:\.|$)/i,
        `${file} 引入了 ${local}`);
      if (/\.(?:css|json)$/.test(local)) continue;
      assert.match(local, /^(?:src|docs\/workshop)\//, file);
      files.add(posix.extname(local) ? local : local + '.js');
    }
  }
  assert.ok(files.has('src/mods/activities/ui/route.js'));
});
