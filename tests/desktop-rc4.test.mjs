// Windows Desktop 0.3.0-rc.4. Only synthetic messages and neutral CSS hashes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildDesktop } from '../scripts/build-desktop.mjs'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.setDefaultTimeout(3500)
const styles = (plugin, path, rules) =>
  '<style data-plugin="@deepseek-ai/dsh-client-ui-' + plugin + '" data-path="src/client/' + path + '.module.css">' + rules + '</style>'
const html = `<!doctype html>
<html data-windows-titlebar style="--dsh-windows-titlebar-height:40px"><head><meta charset="utf-8">
<style>html,body{margin:0}*{box-sizing:border-box} [data-slot]{display:contents}button{font:inherit}</style>
${styles('layout', 'AppFrame', '.shell_frame{display:grid;grid-template-columns:280px minmax(0,1fr) 0;height:100vh;padding-top:40px}.shell_sidebarCol{overflow:hidden}.shell_centerCol{min-width:0;overflow:hidden}.shell_mainPanel{height:100%}')}
${styles('sidebar', 'SidebarRoot', '.side_root{}.side_newSession{}.side_regionArea{}.side_footArea{height:68px}')}
${styles('conversation', 'skeleton/ConversationRoot', '.conv_root{height:100%}.conv_body{}.conv_header{}.conv_viewTabs{}')}
${styles('conversation', 'skeleton/InputBar', '.input_root{}.input_card{border-radius:24px}.input_primary{border-radius:50%}')}
${styles('chat', 'chat/ChatView', '.view_root{}.view_column{display:flex;flex-direction:column}.view_scroll{}.view_runningText{}')}
${styles('chat', 'chat/AssistantMarkdown', '.answer_body{}.answer_reasoning{}')}
${styles('chat', 'chat/MessageIconActions', '.clock_timeStart{}.clock_timeEnd{}')}
${styles('chat', 'chat/TurnProcessNodeView', '.process_label{}')}
${styles('primitives', 'markdown/MarkdownText', '.text_markdown{}')}
${styles('primitives', 'UserMessageBubble', '.new_bubble{border-radius:20px}')}
</head><body>
<div data-slot="root"><div class="shell_frame" data-rightbar-collapsed="true">
  <div class="shell_sidebarCol"><div data-slot="sidebar"><div class="side_root"><button class="side_newSession">新会话</button><div class="side_regionArea">工作区</div><div class="side_footArea">账号</div></div></div></div>
  <div class="shell_centerCol"><div class="shell_mainPanel"><div data-slot="main"><div data-slot="main.conversation">
    <div class="conv_root" data-phase="hero">
      <div data-slot="conversation.header"><header class="conv_header">主会话</header></div>
      <div class="conv_body" data-conversation-content data-conversation-variant="main" data-content-phase="hero">
        <div data-conversation-scroll></div>
        <div data-composer-seat><div data-slot="conversation.composer.bar">
          <div class="input_root"><div class="input_card" data-composer-card><div data-composer-input>输入</div><button class="input_primary" aria-label="发送消息">发送</button></div><div data-composer-dock></div></div>
        </div></div>
      </div>
    </div>
  </div></div></div></div>
  <div data-rightbar-col></div><div data-shell-bottom></div><div data-shell-overlay></div>
</div></div></body></html>`
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
const computed = (selector, property, pseudo) => page.locator(selector).first().evaluate((element, args) => getComputedStyle(element, args.pseudo)[args.property], { property, pseudo })
const bodyAttr = key => page.locator('body').getAttribute('data-mornye-' + key)
const content = id => page.locator('#mornye-' + id).textContent()
try {
  await page.route('http://mornye.test/', route => route.fulfill({ contentType: 'text/html', body: html }))
  await page.goto('http://mornye.test/')
  await page.evaluate(() => { window.__ModuleLoader__ = { load(entry) { window.plugin = entry.factory() } } })
  await page.addScriptTag({ content: buildDesktop().client })
  await page.evaluate(() => window.plugin.apply({ effect(start) { window.dispose = start() } }))
  await settle()
  assert.equal(await bodyAttr('desktop'), 'ready', 'Recognize the rc.4 layout without legacy style attributes')
  assert.equal(await page.locator('#mornye-appearance-toggle').isVisible(), true)
  assert.equal(await computed('.shell_frame', 'paddingTop'), '98px')
  assert.equal(await computed('[data-composer-card]', 'borderRadius'), '14px')
  assert.equal(await computed('.input_primary', 'borderRadius'), '10px')
  assert.equal(await computed('.side_regionArea', 'borderTopWidth'), '1px')
  assert.equal(await bodyAttr('rail'), 'false', 'The hero keeps the whole main area')
  await page.evaluate(() => {
    const main = document.querySelector('[data-conversation-content]')
    main.dataset.contentPhase = 'active'
    main.dataset.conversationSession = 'demo'
    main.querySelector('[data-conversation-scroll]').innerHTML = `
      <div class="view_root" data-conversation-overscroll="none"><div class="view_scroll"><div class="view_column" data-chat-flow>
        <div data-slot="conversation.chat.flow">
          <div data-chat-flow-kind="user" data-chat-turn="1">
            <div class="new_bubble" data-message-bubble><span data-slot-factory="conversation.user.text">观测木星</span></div>
            <div data-clock="start"><span class="clock_timeStart">21:00</span></div>
          </div>
          <div data-chat-flow-kind="turn-process" data-chat-turn="1"><button data-turn-process="1"><span class="process_label">已完成，用时 2秒</span></button></div>
          <div data-step-process data-chat-group-key="a"><div data-chat-flow-kind="assistant-step" data-chat-group-part="reasoning" data-chat-turn="1">
            <div class="answer_body"><div class="answer_reasoning">PRIVATE_REASON</div></div>
          </div></div>
          <div data-chat-flow-kind="assistant-step" data-chat-group-part="response" data-chat-turn="1">
            <div class="answer_body"><div class="answer_reasoning">PRIVATE_INLINE</div><div class="text_markdown">记下卫星位置。<pre>PRIVATE_CODE</pre></div></div>
          </div>
          <div data-chat-flow-kind="turn-tail" data-chat-turn="1">
            <div data-turn-tail="1"><div data-clock="end"><span class="clock_timeEnd">21:01</span></div></div>
          </div>
        </div>
      </div></div></div>`
    document.querySelector('[data-rightbar-col]').innerHTML = `
      <div data-conversation-content data-conversation-variant="embedded"><div class="view_root">
        <div data-chat-flow-kind="assistant-step"><div class="answer_body"><div class="text_markdown">PRIVATE_SIDE</div></div></div>
        <button aria-label="停止生成">停止</button><div data-composer-stat="usage">缓存命中 99%</div>
      </div></div>`
  })
  await settle()
  assert.equal(await bodyAttr('rail'), 'true')
  assert.deepEqual(await page.locator('#mornye-activity-list .mornye-dialog-nav__summary').allTextContents(), ['记下卫星位置。', '观测木星'])
  assert.deepEqual(await page.locator('#mornye-activity-list time').allTextContents(), ['21:01', '21:00'])
  assert.equal(await computed('[data-message-bubble]', 'borderRadius'), '12px')
  assert.equal(await computed('[data-chat-group-part="reasoning"]', 'content', '::before'), 'none')
  assert.equal(await computed('[data-chat-group-part="response"]', 'content', '::before'), '""')
  assert.equal(await computed('[data-rightbar-col] [data-chat-flow-kind]', 'content', '::before'), 'none')
  assert.equal(await content('loaded-count'), '2 LOADED')
  assert.doesNotMatch(await content('skin-layer'), /PRIVATE_/)
  await page.evaluate(() => {
    document.querySelector('[data-clock="end"]').style.opacity = '0'
    document.querySelector('[data-clock="start"]').hidden = true
  })
  await settle()
  assert.deepEqual(await page.locator('#mornye-activity-list time').allTextContents(), ['21:01', '—'], 'Keep the hover-only clock, ignore truly hidden metadata')
  await page.locator('#mornye-activity-list button').last().click()
  assert.equal(await page.locator('[data-mornye-conversation-focus]').getAttribute('data-chat-flow-kind'), 'user')
  await page.evaluate(() => {
    document.querySelector('[data-composer-dock]').innerHTML = `
      <span data-composer-stat="activity"><button aria-label="2 轮 7 步 · 13 tok/s">2 轮 7 步</button></span>
      <span data-composer-stat="usage">4K tok · 缓存命中 47%</span>`
  })
  await settle()
  assert.equal(await content('stat-turn'), '2')
  assert.equal(await content('stat-steps'), '7')
  assert.equal(await content('cache-hit'), '47%')
  assert.equal(await content('session-state'), 'DONE', 'A secondary chat stop button must not affect the main turn')
  await page.evaluate(() => {
    document.querySelector('[data-composer-stat="activity"]').textContent = '14 tok/s'
    document.querySelector('[data-composer-stat="usage"]').textContent = 'Cache hit 99.2%'
    const flow = document.querySelector('[data-slot="conversation.chat.flow"]')
    flow.insertAdjacentHTML('beforeend', `
      <div data-chat-flow-kind="user" data-chat-turn="2"><div data-message-bubble>新的观测</div></div>
      <div data-chat-running><span role="status">深度求索中</span><span class="view_runningText">深度求索中，用时 1分 2秒 ···</span></div>`)
  })
  await settle()
  assert.equal(await content('stat-turn'), '—')
  assert.equal(await content('stat-steps'), '—')
  assert.equal(await content('cache-hit'), '99.2%')
  assert.equal(await content('session-state'), 'RUNNING')
  assert.equal(await content('turn-elapsed'), '1分 2秒')
  // The standard desktop view collapses tool rows but keeps a live group header.
  await page.evaluate(() => {
    const live = document.querySelector('[data-chat-running]')
    const group = document.createElement('div')
    group.dataset.stepProcess = ''
    group.dataset.chatTurn = '1'
    group.innerHTML = '<button data-process-activity="commands" aria-expanded="false"><span data-shimmer="true">正在运行命令</span></button>' +
      '<div data-step-process-body hidden><div data-chat-flow-kind="tool-call"><i data-state="running">PRIVATE_TOOL</i></div></div>'
    live.before(group)
  })
  await settle()
  assert.equal(await content('session-state'), 'RUNNING', 'Do not use a header from an earlier turn')
  const group = page.locator('[data-step-process][data-chat-turn]')
  await group.evaluate(el => { el.dataset.chatTurn = '2' })
  await settle()
  assert.equal(await content('session-state'), 'TOOL', 'The current visible group reports active tool use')
  assert.doesNotMatch(await content('skin-layer'), /PRIVATE_TOOL/)
  await group.evaluate(el => { el.querySelector('button').dataset.processActivity = 'thinking' })
  await settle()
  assert.equal(await content('session-state'), 'RUNNING', 'Thinking is not a tool')
  await group.evaluate(el => {
    el.querySelector('button').dataset.processActivity = 'commands'
    el.querySelector('span').textContent = 'Preparing to run commands'
  })
  await settle()
  assert.equal(await content('session-state'), 'RUNNING', 'Preparation alone is not execution')
  await group.evaluate(el => { el.querySelector('span').textContent = 'Running commands' })
  await settle()
  assert.equal(await content('session-state'), 'TOOL')
  await group.evaluate(el => { el.hidden = true })
  await settle()
  assert.equal(await content('session-state'), 'RUNNING', 'Hidden groups are ignored')
  await group.evaluate(el => {
    el.hidden = false
    el.querySelector('span').removeAttribute('data-shimmer')
    el.querySelector('span').textContent = '执行了命令'
  })
  await settle()
  assert.equal(await content('session-state'), 'RUNNING', 'Completed headers can retain the action type')
  await group.evaluate(el => el.remove())
  await page.evaluate(() => {
    const bubble = document.querySelector('[data-chat-turn="2"] [data-message-bubble]')
    bubble.textContent = '观测 https://[::1]:8123/?token=EXCLUDE_IPV6 https://example.invalid/?user[]=EXCLUDE_ARRAY 继续'
  })
  await settle()
  assert.equal(await page.locator('#mornye-activity-list .mornye-dialog-nav__summary').first().textContent(), '观测 继续')
  await page.locator('#mornye-history-search summary').click()
  await page.locator('#mornye-dialog-query').fill('EXCLUDE_')
  assert.equal(await page.locator('#mornye-search-results button').count(), 0)
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const indicator = document.querySelector('[data-chat-running]')
    indicator.setAttribute('data-holding', '')
    indicator.insertAdjacentHTML('beforebegin', '<div data-chat-flow-kind="turn-process" data-chat-turn="2"><button data-turn-process="2"><span class="process_label">Completed in 1s</span></button></div>')
  })
  await settle()
  assert.equal(await content('session-state'), 'DONE')
  assert.equal(await content('turn-elapsed'), '—')
  await page.evaluate(() => {
    const panel = document.createElement('div')
    panel.dataset.sidebarRightPanel = 'push'
    panel.dataset.sidebarRightOpen = 'true'
    panel.textContent = '原生侧边栏'
    document.querySelector('[data-rightbar-col]').append(panel)
  })
  await settle()
  assert.equal(await bodyAttr('rail'), 'false', 'Native overlay also owns the right edge when the grid track is collapsed')
  await page.evaluate(() => {
    document.querySelector('[data-sidebar-right-panel]').removeAttribute('data-sidebar-right-open')
    document.querySelector('[data-shell-bottom]').style.height = '64px'
    document.documentElement.setAttribute('data-fullscreen', '')
  })
  await settle()
  assert.equal(await bodyAttr('rail'), 'true')
  assert.equal(await computed('#mornye-observation-topbar', 'top'), '0px')
  assert.equal(await computed('#mornye-observation-panel', 'bottom'), '64px')
  assert.ok(parseFloat(await computed('.mornye-avatar-dock', 'bottom')) >= 132, 'Keep the dock clear of the native footer and bottom row')
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-fullscreen')
    document.querySelector('[data-shell-bottom]').style.height = '0px'
    document.querySelector('[data-conversation-scroll]').replaceChildren()
  })
  await settle()
  assert.equal(await bodyAttr('rail'), 'false')
  assert.equal(await computed('#mornye-observation-topbar', 'top'), '40px')
  assert.equal(await content('loaded-count'), '0 LOADED')
  assert.equal(await content('cache-hit'), '—')
  await page.evaluate(() => {
    const sheet = document.querySelector('style[data-path$="/AppFrame.module.css"]')
    sheet.textContent = sheet.textContent.replaceAll('shell_', 'updated_')
    for (const node of document.querySelectorAll('[class^="shell_"]')) node.className = node.className.replace('shell_', 'updated_')
  })
  await settle()
  assert.equal(await bodyAttr('desktop'), 'ready', 'Re-resolve module names after DSH replaces its CSS')
  await page.evaluate(() => window.dispose())
  assert.equal(await computed('.updated_frame', 'paddingTop'), '40px')
  assert.equal(await page.locator('#mornye-skin-layer,[data-mornye-frame]').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Desktop 0.3.0-rc.4 compatibility checks passed.')
} finally { await browser.close() }
