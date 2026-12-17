import assert from 'node:assert/strict'

const timeout = process.env.CI ? 60000 : 16000
const options = {timeout}
export const tour = ['tasks', 'map', 'drive', 'mod', 'privacy', 'roof']

export async function journey({page, check, feature = 'all'}) {
  assert.ok(feature === 'all' || tour.includes(feature), `Unknown feature: ${feature}`)
  assert.equal(typeof check, 'function')

  const el = selector => page.locator(selector)
  const button = (name, root = page) => root.getByRole('button', {name, exact: true})
  const visible = item => item.waitFor({state: 'visible', timeout})
  const hidden = item => item.waitFor({state: 'hidden', timeout})
  const content = async item => (await item.innerText(options)).replace(/\s+/g, ' ').trim()
  const drawer = el('.city-drawer')
  const track = el('.life-track')
  const route = track.locator('.life-route')
  const pending = track.locator('.life-pending')
  const atlas = el('.city-atlas')
  const hint = el('.sz-drive-hint')
  let progress
  let touch

  async function waitFor(predicate, arg = null) {
    const handle = await page.waitForFunction(predicate, arg, {timeout, polling: 250})
    try {
      return await handle.jsonValue()
    } finally {
      await handle.dispose()
    }
  }

  async function step(id, action, verify) {
    await check(`before-${id}`)
    try {
      await action()
      await verify()
    } finally {
      await check(`after-${id}`)
    }
  }

  async function click(id, item, verify) {
    await visible(item)
    await step(id, () => item.click(options), verify)
  }

  async function street() {
    await visible(button('游戏菜单'))
    await visible(button('展开任务'))
    await hidden(el([
      'dialog[open]:visible',
      '.life-mask:visible',
      '.city-drawer:visible',
      '.life-track:visible',
      '.city-atlas:visible',
      '.szd-overlay:visible',
      '.szhud-overlay:visible',
      '.mod-status:visible',
    ].join(',')).first())
  }

  async function openMenu(id) {
    await click(id, button('游戏菜单'), async () => {
      await visible(drawer)
      await visible(button('收起菜单'))
      assert.equal(await el('.city-square').getAttribute('aria-expanded', options), 'true')
    })
  }

  async function tool(id, key, verify) {
    let item = el(`.city-bar [data-tool="${key}"]`)
    if (!await item.isVisible()) {
      await openMenu(`${id}-menu`)
      item = drawer.locator(`[data-tool="${key}"]`)
    }
    await click(id, item, async () => {
      await hidden(drawer)
      await verify()
    })
  }

  async function showTasks(id, verify) {
    await click(id, button('展开任务'), async () => {
      await visible(track)
      await visible(button('收起任务'))
      await visible(track.locator('.life-intro, .life-route').first())
      await verify()
    })
  }

  async function hideTasks(id) {
    await click(id, button('收起任务'), async () => {
      await hidden(track)
      await visible(button('展开任务'))
    })
  }

  async function readProgress() {
    const label = route.locator('.life-row small')
    await visible(label)
    await hidden(pending)
    const text = await content(label)
    const match = /^福田站迎宾\s*·\s*1\s*\/\s*([1-9]\d*)$/.exec(text)
    assert.ok(match, `Unexpected task progress: ${text}`)
    const title = await content(route.locator(':scope > b'))
    const place = await content(route.locator(':scope > p'))
    assert.ok(title.length > 0, 'Missing task step')
    assert.ok(place.length > 0, 'Missing task destination')
    await visible(button('详情', route))
    return {text, title, place, total: Number(match[1])}
  }

  async function verifyProgress(id) {
    assert.ok(progress, 'Missing task baseline')
    await showTasks(`${id}-show`, async () => {
      assert.deepEqual(await readProgress(), progress, 'Task progress changed')
    })
    await hideTasks(`${id}-hide`)
  }

  async function tasks() {
    let needsJob = false
    await showTasks('task-inspect', async () => {
      needsJob = await track.locator('.life-intro').first().isVisible()
      if (needsJob) {
        assert.match(await content(track), /福田站迎宾|城市委托/)
      } else {
        await visible(route)
      }
    })

    if (!needsJob && await pending.isVisible()) {
      await click('task-resume', button('恢复任务导航', track), async () => {
        await hidden(pending)
        progress = await readProgress()
      })
    } else if (!needsJob) {
      progress = await readProgress()
    }

    await hideTasks('task-collapse')

    if (needsJob) {
      const panel = el('.life-panel')
      const card = el('.life-job').filter({
        has: page.getByRole('heading', {name: '福田站迎宾', exact: true}),
      })
      const accept = button('接受委托', card)

      await tool('task-board', 'jobs', async () => {
        await visible(panel)
        await visible(card)
        await visible(accept)
        assert.equal(await accept.isEnabled(options), true, 'First job unavailable')
      })

      await click('task-accept', accept, async () => {
        await visible(el([
          '.life-step:visible',
          '.life-banner .is-now:visible',
          '.city-square:visible',
        ].join(',')).first())
        if (await el('.life-step').isVisible()) {
          assert.match(await content(el('.life-step .life-row small')), /福田站迎宾\s*\/\s*1\s*·\s*\d+/)
        } else if (await panel.isVisible()) {
          assert.equal(await content(panel.locator('.life-banner h3')), '福田站迎宾')
          await visible(panel.locator('.life-banner .is-now'))
        }
      })

      if (await panel.isVisible()) {
        await step('task-dismiss', () => page.keyboard.press('Escape'), async () => {
          await hidden(el('.life-mask'))
          await visible(button('展开任务'))
        })
      }

      await showTasks('task-progress', async () => {
        progress = await readProgress()
      })
      await hideTasks('task-ready')
    }

    await street()
    await verifyProgress('task-recheck')
  }

  async function openMap(id, verify) {
    const opened = async () => {
      await visible(atlas)
      await visible(atlas.locator(':scope > canvas'))
      await visible(button('关闭地图'))
      await waitFor(() => Boolean(document.querySelector('.atlas-title i')?.textContent))
      await verify()
    }
    const minimap = button('打开大地图')
    if (await minimap.isVisible()) {
      await click(id, minimap, opened)
    } else {
      await tool(id, 'map', opened)
    }
  }

  async function closeMap(id) {
    await click(id, button('关闭地图'), async () => {
      await hidden(atlas)
      await street()
    })
  }

  async function mapScale(mode, baseline = 0) {
    return waitFor(({mode, baseline}) => {
      const canvas = document.querySelector('.city-atlas > canvas')
      const ruler = document.querySelector('.atlas-title i')
      if (!canvas || !ruler || canvas.width < 7 || canvas.height < 7) return false
      const meters = parseFloat(ruler.textContent) * (ruler.textContent.includes('km') ? 1000 : 1)
      const scale = parseFloat(ruler.style.width) / meters
      if (!Number.isFinite(scale) || scale <= 0) return false
      if (mode === 'city') return scale < baseline * 0.85 ? scale : false
      if (mode === 'local' && scale <= 0.45) return false
      if (mode === 'back' && Math.abs(scale - baseline) >= 0.05) return false
      const ctx = canvas.getContext('2d')
      if (!ctx) return false
      const bytes = ctx.getImageData(
        Math.floor(canvas.width / 2) - 3,
        Math.floor(canvas.height / 2) - 3,
        7, 7,
      ).data
      let blue = 0
      for (let i = 0; i < bytes.length; i += 4) {
        if (bytes[i] < 75 && bytes[i + 1] >= 105 && bytes[i + 1] < 165 && bytes[i + 2] > 225) blue++
      }
      return blue >= 4 ? scale : false
    }, {mode, baseline})
  }

  async function map() {
    if (!progress) await tasks()
    let localScale

    await openMap('map-open', async () => {
      await visible(el('.atlas-job'))
      await hidden(el('.atlas-pin'))
      localScale = await mapScale('local')
      assert.ok(localScale > 0.45)
    })

    await click('map-city', button('全城'), async () => {
      assert.ok(await mapScale('city', localScale) < localScale * 0.85)
    })

    await click('map-center', button('回到我的位置'), async () => {
      const scale = await mapScale('back', localScale)
      assert.ok(Math.abs(scale - localScale) < 0.05)
    })

    const canvas = atlas.locator(':scope > canvas')
    const box = await canvas.boundingBox(options)
    assert.ok(box && box.width > 0 && box.height > 0, 'Map canvas unavailable')
    const position = {
      x: Math.round(box.width * 0.63),
      y: Math.round(box.height * 0.46),
    }

    await step('map-options', () => touch
      ? canvas.tap({position, timeout})
      : canvas.click({position, button: 'right', timeout}), async () => {
      await visible(el('.atlas-menu'))
      await visible(page.getByRole('menuitem', {name: '取消', exact: true}))
    })

    await click('map-cancel', page.getByRole('menuitem', {name: '取消', exact: true}), async () => {
      await hidden(el('.atlas-menu'))
      await hidden(el('.atlas-pin'))
      await visible(el('.atlas-job'))
    })

    await step('map-pin', async () => {
      if (touch) {
        await canvas.tap({position,timeout})
        await page.getByRole('menuitem',{name:'标记此处',exact:true}).tap(options)
      } else await canvas.click({position,button:'middle',timeout})
    }, async () => {
      await visible(el('.atlas-pin'))
      await hidden(el('.atlas-menu'))
      await visible(button('恢复任务导航'))
    })

    await closeMap('map-detour')

    await showTasks('map-retained', async () => {
      await visible(pending)
      assert.equal(await content(route.locator('.life-row small')), '自选地点')
      const retained = await content(pending)
      const match = /^委托已保留\s*·\s*1\s*\/\s*(\d+)\s+(.+)$/.exec(retained)
      assert.ok(match, `Missing retained task: ${retained}`)
      assert.equal(Number(match[1]), progress.total)
      assert.equal(match[2], progress.title)
      await visible(button('恢复任务导航', track))
    })
    await hideTasks('map-retained-hide')

    await openMap('map-reopen', async () => {
      await visible(el('.atlas-pin'))
      await visible(button('恢复任务导航'))
    })

    await click('map-restore', button('恢复任务导航'), async () => {
      await hidden(el('.atlas-pin'))
      await visible(el('.atlas-job'))
      await hidden(button('恢复任务导航'))
    })

    await closeMap('map-close')
    await verifyProgress('map-restored')
    await street()
  }

  async function drive() {
    const driving = hint.filter({hasText: /\d+\s*km\/h/})
    const boarding = hint.filter({hasText: /F\s*·\s*上车（.+）/})
    const enter = el('.sz-touch').getByRole('button', {name: /上车/})
    const exit = el('.sz-touch').getByRole('button', {name: /下车/})

    await hidden(driving)
    await tool('drive-call', 'car', async () => {
      await visible(touch ? enter : boarding)
      await hidden(driving)
    })

    const verifyDriving = async () => {
      await visible(driving)
      const condition = driving.getByRole('status')
      await visible(condition)
      const match = /车况\s*(\d+(?:\.\d+)?)%/.exec(await content(condition))
      assert.ok(match, 'Vehicle condition missing')
      assert.equal(Number(match[1]), 100, 'Car damaged before the first input')
      // Observe several 250 ms HUD refreshes. A passing vehicle used to push
      // the test car off the kerb shortly after the initial 100% frame.
      await page.waitForFunction(start => performance.now() >= start + 1150,
        await page.evaluate(() => performance.now()), options)
      assert.match(await content(condition), /车况\s*100%/, 'Car struck while parked')
      const text = await content(driving)
      assert.match(text, /(?:^|\s)0\s*km\/h/, 'Freshly called car moving before input')
      if (touch) {
        await visible(exit)
      } else {
        assert.match(await content(driving.locator('.sz-drive-keys')), /^试驾\s*·/)
        assert.match(await content(driving.locator('.sz-drive-gauge span')), /^车况\s*100%\s*·\s*0\s*km\/h$/)
        assert.match(text, /F\s*下车/)
      }
    }

    if (touch) {
      await click('drive-enter', enter, verifyDriving)
    } else {
      await step('drive-enter', () => page.keyboard.press('f'), verifyDriving)
    }

    const verifyExit = async () => {
      await hidden(driving)
      await hidden(hint.getByRole('status'))
      if (touch) await hidden(exit)
      await visible(button('游戏菜单'))
    }

    if (touch) {
      await click('drive-exit', exit, verifyExit)
    } else {
      await step('drive-exit', () => page.keyboard.press('f'), verifyExit)
    }

    await openMenu('drive-verify')
    const car = drawer.locator('[data-tool="car"]')
    await visible(car)
    assert.equal(await content(car), '试驾跑车')
    await click('drive-close', button('收起菜单'), street)
    if (progress) await verifyProgress('drive-task')
  }

  async function mod() {
    await hidden(el('.mod-status'))
    await tool('mod-open', 'mod', async () => {
      await visible(button('使用示例'))
    })

    const play = button('允许并试玩')
    await click('mod-example', button('使用示例'), async () => {
      await visible(play)
      await visible(play.and(el('button:enabled')))
      assert.equal(await play.isEnabled(options), true)
    })

    const status = el('.mod-status')
    await click('mod-play', play, async () => {
      await visible(status)
      await hidden(play)
    })

    await click('mod-manage', status, async () => {
      await visible(button('停用预览'))
    })

    await click('mod-stop', button('停用预览'), async () => {
      await hidden(status)
      await hidden(button('停用预览'))
      await street()
    })

    // Download the bundled example, then re-import the exact browser download.
    // This context is ephemeral. Other files on the device are never enumerated.
    const lab=el('dialog.mod-lab[open]')
    const choose=lab.getByLabel('作品',{exact:true})
    await tool('mod-store','mod',()=>visible(choose))
    await step('mod-download',async()=>{
      await choose.selectOption('sz-garden-reading')
      const save=page.waitForEvent('download',{timeout})
      await button('下载示例',lab).click(options)
      const file=await save
      assert.equal(file.suggestedFilename(),'sz-garden-reading.json')
      try {
        const stream=await file.createReadStream()
        const bytes=[]
        for await(const chunk of stream) bytes.push(chunk)
        const data=Buffer.concat(bytes)
        assert.ok(data.length>0 && data.length<=131072)
        await lab.locator('input[type=file]').setInputFiles({
          name:'reading.json',mimeType:'application/json',buffer:data,
        })
      } finally { await file.delete() }
    },async()=>{
      await visible(button('下载作品',lab))
      await visible(lab.getByRole('heading',{name:'福田晨读角',exact:true}))
    })
    await click('mod-consent',button('安装到本机',lab),async()=>{
      await visible(button('同意并安装',lab))
      await hidden(status)
    })
    await click('mod-install',button('同意并安装',lab),async()=>{
      await visible(button('移除',lab))
      await hidden(status)
    })
    await click('mod-dismiss',button('关闭',lab),street)
    await step('mod-reload',()=>page.reload({waitUntil:'domcontentloaded',timeout:90000}),async()=>{
      await el('.sz-entry').waitFor({state:'hidden',timeout:90000})
      await street()
      await hidden(status)
    })
    await tool('mod-reopen','mod',()=>visible(button('已安装',lab)))
    await click('mod-library',button('已安装',lab),async()=>{
      await visible(choose)
      assert.equal(await choose.inputValue(),'sz-garden-reading')
      await hidden(status)
    })
    await click('mod-replay',button('允许并试玩',lab),async()=>{
      await visible(status)
      assert.match(await content(status),/福田晨读角/)
    })
    await click('mod-end',status,()=>visible(button('停用预览',lab)))
    await click('mod-disable',button('停用预览',lab),()=>hidden(status))
    await tool('mod-uninstall','mod',()=>visible(button('移除',lab)))
    await click('mod-remove',button('移除',lab),()=>visible(button('确认移除',lab)))
    await click('mod-confirm-remove',button('确认移除',lab),async()=>{
      await visible(lab.getByText('还没有安装作品',{exact:true}))
      await hidden(status)
    })
    await click('mod-close',button('关闭',lab),street)
    if (progress) await verifyProgress('mod-task')
  }

  async function roof() {
    const reference = () => {
      const params = new URL(page.url()).searchParams
      assert.equal(params.has('profile')||params.has('name'),false)
      const key = params.get('slot')
      assert.match(key||'',/^[0-9a-f]{32}$/)
      return key
    }
    const profile = reference()
    const tab = mode => button(mode, page.getByRole('navigation',{name:'天台导航'}))
    const assertReady = async mode => {
      const nav = tab(mode)
      await visible(nav)
      await hidden(el('.sz-entry'))
      assert.equal(await nav.getAttribute('aria-pressed'), 'true')
      assert.equal(reference(),profile)
    }
    await tool('roof-plot','garage', async () => {
      await assertReady('我的天台 MOD')
      assert.equal(new URL(page.url()).searchParams.get('map'),'garage')
    })
    await click('roof-walk',tab('观景天台'),async () => {
      await assertReady('观景天台')
      await visible(page.getByRole('heading',{name:'公共观景天台',exact:true}))
      await visible(button('启用本地 MOD'))
      await hidden(button('关闭本地 MOD'))
      await hidden(el('.rg-spec'))
    })
    await click('roof-city',tab('城市导览'),async () => {
      await assertReady('城市导览')
      await visible(button('望深南'))
    })
    await click('roof-avenue',button('望深南'),async () => {
      assert.equal(await button('望深南').getAttribute('aria-pressed'),'true')
      await visible(page.getByRole('heading',{name:'远眺深南大道'}))
    })
    const title=el('.rg-spec h1')
    await click('roof-stage',tab('车型展览'),async () => {
      await assertReady('车型展览')
      await visible(title)
    })
    const first=await content(title)
    await click('roof-next',button('下一辆'),async () => {
      await waitFor(s=>Boolean(document.querySelector('.rg-spec h1')?.innerText.trim() &&
        document.querySelector('.rg-spec h1').innerText.trim()!==s),first)
    })
    await click('roof-return',el('.rg-exit'),async () => {
      await visible(button('游戏菜单'))
      await hidden(el('.sz-entry'))
      assert.equal(reference(),profile)
      assert.equal(new URL(page.url()).searchParams.get('map'),'sz')
    })
    if(progress) await verifyProgress('roof-progress')
  }

  async function privacy() {
    const violations = []
    const observe = request => {
      const url = new URL(request.url())
      if (!['http:', 'https:'].includes(url.protocol)) return
      const path = url.pathname.replace(/\/+$/, '')
      if (!['GET', 'HEAD'].includes(request.method())) {
        violations.push('Unexpected write request')
      } else if (/\/(?:feedback|npc-library|community-announcements)(?:\/|$)/.test(path)) {
        violations.push('Unexpected feedback or dialogue service request')
      }
    }
    const noUpload = () => assert.deepEqual(violations, [], 'Unexpected privacy-related request')
    const form = el('.sfb-form')
    const preview = form.locator('img')
    const submit = el('.sfb-submit')
    const chat = el('.szd-chat')
    const provider = el('.npc-provider[open]')

    async function verifyFeedbackDefaults() {
      assert.equal(await form.locator('input:checked').count(), 0, 'Feedback consent preselected')
      await visible(submit)
      assert.equal(await form.locator('input[type=checkbox]').count(), 1, 'Unexpected upload option')
      await hidden(button('社区公告'))
      assert.equal(await submit.isDisabled(options), true, 'Feedback submission enabled')
      noUpload()
    }

    page.on('request', observe)
    try {
      await tool('privacy-feedback', 'flag', async () => {
        await visible(form)
        await visible(preview)
        await waitFor(() => {
          const img = document.querySelector('.sfb-form img')
          return Boolean(img?.complete && img.naturalWidth && img.naturalHeight &&
            img.src.startsWith('data:image/jpeg;base64,'))
        })

        const shot = await preview.evaluate(img => {
          const canvas = document.createElement('canvas')
          canvas.width = 24
          canvas.height = 16
          const ctx = canvas.getContext('2d')
          ctx.drawImage(img, 0, 0, 24, 16)
          const bytes = ctx.getImageData(0, 0, 24, 16).data
          let min = 255
          let max = 0
          for (let i = 0; i < bytes.length; i += 4) {
            const light = (bytes[i] + bytes[i + 1] + bytes[i + 2]) / 3
            min = Math.min(min, light)
            max = Math.max(max, light)
          }
          return {width: img.naturalWidth, height: img.naturalHeight, range: max - min}
        }, undefined, options)

        assert.ok(shot.width > 0 && shot.height > 0, 'Invalid feedback preview dimensions')
        assert.ok(Math.max(shot.width, shot.height) <= 1280, 'Oversized feedback preview')
        assert.ok(shot.range > 8, 'Blank feedback preview')
        await verifyFeedbackDefaults()
      })

      await click('privacy-remove', button('移除截图'), async () => {
        await preview.waitFor({state: 'detached', timeout})
        await hidden(button('移除截图'))
        await visible(form)
        await verifyFeedbackDefaults()
      })

      await click('privacy-close', button('关闭帮助'), async () => {
        await hidden(form)
        await street()
        noUpload()
      })

      await tool('privacy-chat', 'chat', async () => {
        await visible(chat)
        await visible(button('对话设置'))
        await hidden(button('公共库'))
        noUpload()
      })

      await click('privacy-settings', button('对话设置'), async () => {
        await visible(provider)
        assert.equal(await provider.locator('input:checked').count(), 0, 'Dialogue consent preselected')
        const apply = provider.locator('.np-apply')
        await visible(apply)
        assert.equal(await apply.isDisabled(options), true, 'Dialogue provider enabled by default')
        noUpload()
      })

      await click('privacy-back', button('关闭设置'), async () => {
        await hidden(provider)
        await visible(chat)
        noUpload()
      })

      await click('privacy-exit', chat.locator('.szd-close'), async () => {
        await hidden(chat)
        await street()
        noUpload()
      })

      noUpload()
    } finally {
      page.off('request', observe)
    }
  }

  await street()
  touch = await el('.sz-touch').isVisible()

  const run = {tasks, map, drive, mod, privacy, roof}
  const sequence = feature === 'all' ? tour : [feature]

  for (const name of sequence) {
    await run[name]()
    await street()
  }
}
