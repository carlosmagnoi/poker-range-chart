import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const TEMPLATE = fileURLToPath(new URL('./service-worker.js', import.meta.url))
const OUTPUT = 'sw.js'

/** Depois do build, gera sw.js com a lista de arquivos e uma versão derivada do conteúdo deles. */
export function serviceWorker(): Plugin {
  let outDir = ''
  return {
    name: 'poker-range-chart:service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir)
    },
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .filter((file) => file !== OUTPUT && !file.endsWith('.map'))
        .sort()

      const template = readFileSync(TEMPLATE, 'utf8')
      const hash = createHash('sha256').update(template)
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)))

      writeFileSync(
        join(outDir, OUTPUT),
        template
          .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
          // "./" é a página inicial. Algumas hospedagens redirecionam /index.html, e o
          // navegador recusa uma resposta redirecionada vinda do cache.
          .replace("['__FILES__']", JSON.stringify(files.map((file) => (file === 'index.html' ? './' : file)))),
      )
    },
  }
}
