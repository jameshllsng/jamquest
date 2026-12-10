// Packs the native bundle (dist-native) as a live update for the Android app:
//   dist/app-update/faceres-quiz-<version>.zip
//   dist/app-update/manifest.json  { version, url, checksum }
// Run after `vite build` (PWA) and `vite build --mode native`.

import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'

const root = fileURLToPath(new URL('..', import.meta.url))
const source = join(root, 'dist-native')
const target = join(root, 'dist', 'app-update')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

if (!existsSync(join(source, 'index.html'))) {
  throw new Error('dist-native/index.html not found: run build:native first.')
}

function collect(directory, files = {}) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) {
      collect(path, files)
    } else {
      files[relative(source, path).split(sep).join('/')] = readFileSync(path)
    }
  }
  return files
}

const zip = zipSync(collect(source), { level: 9 })
const fileName = `faceres-quiz-${version}.zip`
const checksum = createHash('sha256').update(zip).digest('hex')

mkdirSync(target, { recursive: true })
writeFileSync(join(target, fileName), zip)
writeFileSync(
  join(target, 'manifest.json'),
  `${JSON.stringify({ version, url: fileName, checksum }, null, 2)}\n`,
)

console.log(`app-update: ${fileName} (${zip.length} bytes, sha256 ${checksum})`)
