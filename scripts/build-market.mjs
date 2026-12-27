// Produce a self-contained Git subpackage without changing the legacy Web entry point.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildDesktop, root } from './build-desktop.mjs'

const dest = resolve(root, 'packages/mornye-desktop')
const { destination } = buildDesktop()
const pkg = JSON.parse(readFileSync(resolve(destination, 'package.json'), 'utf8'))
for (const file of pkg.files) copyFileSync(resolve(destination, file), resolve(dest, file))
for (const [src, name] of [
  ['assets/mornye-avatar.png', 'icon.png'], ['docs/desktop-preview.png', 'preview.png'],
  ['LICENSE', 'LICENSE'], ['ASSETS-NOTICE.md', 'ASSETS-NOTICE.md'], ['PRIVACY.md', 'PRIVACY.md'],
]) copyFileSync(resolve(root, src), resolve(dest, name))
pkg.icon = './icon.png'
pkg.exports['./icon'] = pkg.icon
pkg.exports['./locale/*.json'] = './locale/*.json'
pkg.files.push('locale', 'icon.png', 'preview.png', 'screenshots.json', 'ASSETS-NOTICE.md', 'PRIVACY.md')
writeFileSync(resolve(dest, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
console.log('Built ' + pkg.name + '@' + pkg.version + ' in ' + dest)
