// Compila o motor para WebAssembly. O resultado fica no repositório: quem publica o app não precisa de Rust.
//   node scripts/build-engine.mjs           compila e atualiza src/engine/engine.wasm
//   node scripts/build-engine.mjs --check   compila e exige que o arquivo publicado seja idêntico
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url))
const target = 'wasm32-unknown-unknown'
execFileSync('cargo', ['build', '--release', '--lib', '--locked', '--target', target], { cwd: path('../engine/'), stdio: 'inherit' })

const built = path(`../engine/target/${target}/release/poker_engine.wasm`)
const published = path('../src/engine/engine.wasm')
if (process.argv.includes('--check')) {
  if (!readFileSync(built).equals(readFileSync(published))) {
    console.error('src/engine/engine.wasm não corresponde ao código. Rode: npm run engine:build')
    process.exit(1)
  }
  console.log('src/engine/engine.wasm corresponde ao código')
} else {
  copyFileSync(built, published)
  console.log(`src/engine/engine.wasm: ${readFileSync(published).length} bytes`)
}
