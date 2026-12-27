// Optional Windows integration test against a locally installed DSH Desktop.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { buildDesktop, root } from '../scripts/build-desktop.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
assert.ok(process.env.DSH_PATH, 'Set DSH_PATH to the folder containing DeepSeek Harness.exe')
const appDir = resolve(process.env.DSH_PATH)
const work = join(root, 'work')
mkdirSync(work, { recursive: true })
const home = mkdtempSync(join(work, 'native-mornye-'))
const profile = join(home, 'profiles/desktop')
const skin = 'dsh-mornye-desktop-skin'
const source = process.env.MORNYE_TEST_PLUGIN ? resolve(process.env.MORNYE_TEST_PLUGIN) : buildDesktop().destination
mkdirSync(profile, { recursive: true })
cpSync(source, join(profile, 'node_modules', skin), { recursive: true })
writeFileSync(join(profile, 'package.json'), JSON.stringify({
  name: 'dsh-profile-desktop', private: true, dependencies: { [skin]: 'file:./node_modules/' + skin },
  dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', skin] } },
}))
writeFileSync(join(profile, 'cordis.yml'), '[]\n')
writeFileSync(join(profile, 'cordis.patch.yml'), [
  '- id: desktop-product-telemetry', '  disabled: true', '- id: product-analytics', '  disabled: true',
  '- id: web-app', '  config:', '    openBrowser: false', '    printUrl: false',
  '- id: ui-theme', '  config:', '    preference: light', '',
].join('\n'))
const basicEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(path|pathext|systemroot|windir|tmp|temp|comspec|programfiles.*|systemdrive|number_of_processors|processor_architecture)$/i.test(key)))
const child = spawn(join(appDir, 'DeepSeek Harness.exe'), [
  '--expose-internals', join(root, 'tests/desktop-native-host.mjs'), join(appDir, 'resources/app.asar/dsh'), profile,
], {
  cwd: home, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  env: {
    ...basicEnv, TMP: home, TEMP: home, ELECTRON_RUN_AS_NODE: '1', DSH_TELEMETRY_DISABLED: '1', DSH_HOME: home, HOME: home,
    USERPROFILE: home, APPDATA: join(home, 'AppData/Roaming'), LOCALAPPDATA: join(home, 'AppData/Local'),
  },
})
const redact = text => String(text).replace(/(?:https?|wss?):\/\/\S+/gi, '[local URL]')
let browser
try {
  const { url, version } = await new Promise((done, fail) => {
    const timeout = setTimeout(() => fail(new Error('Desktop host startup timed out')), 45000)
    child.once('error', err => { clearTimeout(timeout); fail(err) })
    child.once('exit', code => { clearTimeout(timeout); fail(new Error('Desktop host exited ' + code)) })
    child.once('message', message => {
      clearTimeout(timeout)
      if (message.type === 'ready') done(message)
      else fail(new Error(redact(message.message)))
    })
  })
  const { origin, hostname } = new URL(url)
  assert.equal(hostname, '127.0.0.1')
  browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN', colorScheme: 'light' })
  const errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(redact(error.message)))
  page.on('console', message => { if (message.type() === 'error') errors.push(redact(message.text())) })
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  // The headless browser lacks Electron's keyboard preload and native caption.
  await page.addInitScript(() => {
    window.dshDesktop = { keyboard: { subscribe: () => () => {} } }
    document.addEventListener('readystatechange', () => {
      document.documentElement.setAttribute('data-windows-titlebar', '')
      document.documentElement.setAttribute('data-platform', 'win32')
      document.documentElement.style.setProperty('--dsh-windows-titlebar-height', '40px')
    })
  })
  await page.goto(url)
  await page.locator('body[data-mornye-desktop="ready"] [data-composer-card]').waitFor()
  const row = page.locator('[data-row-key^="session:"]').filter({ hasText: '整理今天的观测笔记' }).first()
  const workspace = page.getByText('观测记录', { exact: true }).first()
  await workspace.waitFor()
  // Wait for the initial workspace expansion before deciding if a click is needed.
  const expanded = await row.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false)
  if (!expanded) await workspace.click()
  // DSH can show rows while the initial session is still being attached.
  // Let its first render settle before selecting a different session.
  await row.waitFor()
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.allSettled(document.getAnimations()
      .filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a => a.finished))
  })
  await row.click()
  const rail = page.locator('#mornye-observation-panel')
  await rail.waitFor()
  await page.waitForFunction(() => document.querySelector('#mornye-loaded-count')?.textContent === '4 LOADED')
  await page.waitForFunction(() => document.querySelector('#mornye-cache-hit')?.textContent === '47%')
  const text = id => page.locator('#mornye-' + id).textContent()
  assert.equal(await text('stat-turn'), '2')
  assert.equal(await text('stat-steps'), '2')
  assert.equal(await text('session-state'), 'DONE')
  assert.equal(await page.locator('[data-mornye-reply]').count(), 2)
  assert.equal(await page.locator('[data-mornye-bubble]').count(), 2)
  assert.equal(await page.locator('[data-mornye-reply] [data-variant="think"]').count(), 0)
  assert.doesNotMatch(await text('skin-layer'), /EXCLUDED_THOUGHT/)
  for (const time of await page.locator('#mornye-activity-list time').allTextContents()) assert.match(time, /\d{1,2}:\d\d/)
  const toggle = page.locator('#mornye-appearance-toggle')
  const checkToggle = async () => {
    const button = await toggle.boundingBox()
    const icon = await toggle.locator('svg').boundingBox()
    assert.equal(button.width, 42)
    assert.equal(button.height, 38)
    assert.ok(Math.abs((icon.x - button.x) * 2 + icon.width - button.width) <= 1, 'Center icon horizontally')
    assert.ok(Math.abs((icon.y - button.y) * 2 + icon.height - button.height) <= 1, 'Center icon vertically')
  }
  await checkToggle()
  await page.mouse.move(1, 1)
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(work, 'desktop-native-preview.png') })
  // Check that both message avatars are decodable, not just reserved space.
  const avatars = await page.locator('[data-mornye-reply]').evaluateAll(rows => Promise.all(rows.map(async row => {
    const avatar = getComputedStyle(row, '::before')
    const image = new Image()
    const data = avatar.backgroundImage.match(/^url\("([^"]+)"\)$/)?.[1]
    if (!data?.startsWith('data:image/png;base64,')) throw new Error('Expected an embedded PNG avatar')
    image.src = data
    await image.decode()
    return [avatar.width, avatar.height, image.naturalWidth, image.naturalHeight]
  })))
  assert.ok(avatars.length === 2 && avatars.every(([w, h, x, y]) => w === '40px' && h === '40px' && x > 0 && y > 0))
  assert.ok(await page.locator('.mornye-avatar-dock').isVisible())
  await page.setViewportSize({ width: 1100, height: 930 })
  await rail.waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await rail.waitFor()
  await page.locator('#mornye-history-search summary').click()
  await page.locator('#mornye-dialog-query').fill('整理今天')
  await page.locator('#mornye-search-results button').click()
  await page.locator('[data-mornye-conversation-focus][data-chat-flow-kind="user"]').waitFor()
  assert.ok(!await page.evaluate(() => localStorage.getItem('mornye.desktop.appearance.v1')?.includes('整理今天')))
  await toggle.click()
  await checkToggle()
  await page.locator('#mornye-motion-preset').selectOption('still')
  await page.locator('#mornye-theme-preset').selectOption('quiet')
  await page.locator('[data-mornye-accent="gold"]').click()
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('mornye.desktop.appearance.v1')))
  assert.equal(prefs.theme, 'quiet')
  assert.equal(prefs.accent, 'gold')
  assert.equal(prefs.motion, 'still')
  await page.keyboard.press('Escape')
  await page.locator('#mornye-appearance-panel').waitFor({ state: 'hidden' })
  await page.locator('[data-sidebar-right-expand]').click()
  await page.locator('[data-sidebar-right-open]').waitFor({ state: 'attached' })
  await rail.waitFor({ state: 'hidden' })
  assert.equal(await page.locator('[data-mornye-center]').evaluate(el => getComputedStyle(el).paddingRight), '0px')
  // Read back a file from the isolated workspace before restoring the rail.
  const sidebar = page.locator('[data-sidebar-right-open]')
  await sidebar.locator('[data-sidebar-right-guide-entry="files"]').click()
  await sidebar.getByText('observation.txt', { exact: true }).first().waitFor()
  assert.ok(!await rail.isVisible())
  await page.getByRole('button', { name: /^(收起右侧边栏|Collapse right sidebar)$/ }).click()
  await rail.waitFor()
  assert.equal(await page.locator('[data-mornye-center]').evaluate(el => getComputedStyle(el).paddingRight), '288px')
  assert.equal(await text('loaded-count'), '4 LOADED')
  assert.deepEqual(errors, [])
  console.log('DSH Desktop ' + version + ' passed: native layout, 4 messages, 2 replies, 2 turns, 2 steps, 47% cache, search, preferences, native right panel.')
} catch (error) {
  console.error(redact(error.stack))
  process.exitCode = 1
} finally {
  await browser?.close()
  if (child.connected) child.send({ type: 'shutdown' })
  if (child.exitCode === null && !child.signalCode) {
    const timer = setTimeout(() => child.kill(), 6000)
    child.once('exit', () => clearTimeout(timer))
  }
}
