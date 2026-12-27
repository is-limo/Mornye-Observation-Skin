import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { buildDesktop, root } from '../scripts/build-desktop.mjs'

const { destination } = buildDesktop()
const folder = resolve(root, 'packages/mornye-desktop')
const read = file => readFileSync(resolve(folder, file))
const parse = file => JSON.parse(read(file))
const pkg = parse('package.json')
const original = JSON.parse(readFileSync(resolve(destination, 'package.json')))
assert.notEqual(pkg.private, true)
assert.equal(pkg.name, 'dsh-mornye-desktop-skin')
assert.equal(pkg.version, '0.5.0')
assert.deepEqual(pkg.mornye.supportedDesktopVersions, ['0.3.0-rc.5', '0.4.0-rc.1'])
assert.equal(pkg.engines.dsh, pkg.mornye.supportedDesktopVersions.join(' || '))
assert.equal(pkg.mornye.desktopVersion, '0.4.0-rc.1')
assert.equal(pkg.repository.directory, 'packages/mornye-desktop')
assert.ok(pkg.keywords.includes('dsh-plugin'))
assert.equal(pkg.dsh.client.platform, 'web')
assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
assert.match(read(pkg.dsh.bundle.patch).toString(), /name: dsh-mornye-desktop-skin\s*$/)
assert.equal(pkg.exports['./client'], './client.js')
for (const key of ['scripts', 'dependencies', 'devDependencies', 'optionalDependencies']) {
  assert.equal(pkg[key], undefined, key + ' must not be needed at install time')
}
for (const key of Object.keys(original).filter(key => !['files', 'exports'].includes(key))) {
  assert.deepEqual(pkg[key], original[key], 'Rebuild market metadata for ' + key)
}
for (const file of original.files) {
  assert.deepEqual(read(file), readFileSync(resolve(destination, file)), 'Stale market file ' + file)
}
for (const [file, source] of [
  ['icon.png', 'assets/mornye-avatar.png'], ['preview.png', 'docs/desktop-preview.png'],
  ['LICENSE', 'LICENSE'], ['ASSETS-NOTICE.md', 'ASSETS-NOTICE.md'], ['PRIVACY.md', 'PRIVACY.md']
]) assert.deepEqual(read(file), readFileSync(resolve(root, source)), 'Stale ' + file)
assert.equal(pkg.exports['./icon'], pkg.icon)
assert.ok(statSync(resolve(folder, pkg.icon)).size <= 256 * 1024)
assert.deepEqual(parse('screenshots.json'), ['preview.png'])
for (const lang of ['zh', 'en']) {
  const { meta } = parse('locale/' + lang + '.json')
  assert.ok(meta.title.trim() && meta.description.trim())
}
assert.deepEqual(readdirSync(folder).sort(), ['package.json', 'README.md', 'LICENSE', ...pkg.files].sort())
assert.deepEqual(readdirSync(resolve(folder, 'locale')).sort(), ['en.json', 'zh.json'])
const client = read('client.js').toString()
let registration
vm.runInNewContext(client, { window: { __ModuleLoader__: { load(entry) { registration = entry } } } })
assert.equal(registration.id, pkg.name)
assert.equal(typeof registration.factory().apply, 'function')
assert.doesNotMatch(client, /__MORNYE_AVATAR__|\bfetch\s*\(|XMLHttpRequest|sendBeacon|new WebSocket/)
console.log('Market package passed: exact payload, loader, manifest, locales, images and file list.')
