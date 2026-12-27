// Child of desktop-native.test.mjs only. Electron reads its own packaged modules.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [runtime, profileDir] = process.argv.slice(2)
const home = process.cwd()
assert.ok(process.send && process.env.ELECTRON_RUN_AS_NODE === '1')
assert.equal(resolve(process.env.DSH_HOME), home)
assert.equal(resolve(profileDir), join(home, 'profiles/desktop'))
assert.match(home, /[\\/]work[\\/]native-mornye-[a-z0-9]+$/i)
const require = createRequire(join(runtime, 'package.json'))
const fromDsh = name => import(pathToFileURL(require.resolve('@deepseek-ai/' + name)))
let app
try {
  const { loadProfileDirectory, loadLayeredEnv } = await fromDsh('dsh-app-boot')
  const { runProfile } = await fromDsh('dsh/profile-boot')
  const { createUserMessage, createAssistantMessage } = await fromDsh('dsh-llm')
  const installAnchor = require.resolve('@deepseek-ai/dsh/package.json')
  const version = JSON.parse(readFileSync(installAnchor, 'utf8')).version
  const pkg = JSON.parse(readFileSync(join(profileDir, 'node_modules/dsh-mornye-desktop-skin/package.json'), 'utf8'))
  assert.ok(pkg.mornye.supportedDesktopVersions.includes(version), 'Unsupported DSH version ' + version)
  const profile = loadProfileDirectory('dsh', profileDir, installAnchor)
  app = await runProfile({
    environment: loadLayeredEnv('dsh'), profile: 'desktop', resolvedProfile: { profile, installAnchor },
    patchFiles: [], args: ['--host', '127.0.0.1', '--no-open', '--port', '0'],
  })
  process.on('message', message => { if (message.type === 'shutdown') void app.shutdown.shutdown(0) })
  process.once('disconnect', () => void app.shutdown.shutdown(0))
  const { ctx } = app
  await ctx.get('loader')?.await()
  const cwd = join(home, '观测记录')
  mkdirSync(cwd)
  writeFileSync(join(cwd, 'observation.txt'), 'Synthetic workspace for sidebar testing.\n')
  const workspace = await ctx.workspaceRegistry.create(cwd)
  const { agent } = await ctx.agents.create({ sessionId: 'session-' + crypto.randomUUID(), meta: { cwd } })
  await workspace.attachSession(agent.id)
  // Append fixtures directly. No model, credentials or user logs are involved.
  const log = agent.session
  const append = (turn, question, answer) => {
    const step = 1
    log.append('turn/start', { turn })
    log.append('user/message', createUserMessage({
      content: [{ type: 'text', text: question }], source: { kind: 'user' },
    }), { surfaceOp: 'append' })
    log.append('step/start', { turn, step })
    const message = createAssistantMessage({
      content: [{ type: 'reasoning', text: 'EXCLUDED_THOUGHT' }, { type: 'text', text: answer }],
      source: { provider: 'test', model: 'sample' },
    })
    log.append('assistant/message', {
      turn, step, message, usage: { inputTokens: 1000, outputTokens: 120, cacheReadTokens: 870 }, stream: [],
    }, { surfaceOp: 'append' })
    log.append('step/end', { turn, step })
    log.append('turn/end', { turn, reason: { kind: 'completed' } })
  }
  append(1, '整理今天的观测笔记。', '傍晚的云层已经散开。今晚先记录木星的位置，再观察它旁边的四颗卫星。')
  append(2, '第二次观测要记录哪些变化？', '建议在一小时后回到同一位置，记录卫星的排列顺序和相对距离。\n\n把两次草图放在一起，就能看出哪些光点移动了。')
  await log.flush?.()
  const entries = []
  const origin = ctx.webServer.getOrigin()
  await ctx.emit(ctx.webServer, 'webserver/entry-url', origin, entries)
  const entry = entries.find(item => item.open) || entries[0]
  process.send({ type: 'ready', version, url: entry?.url || origin })
} catch (error) {
  process.send({ type: 'failed', message: error.message })
  if (app) await app.shutdown.shutdown(1)
  process.exitCode = 1
}
