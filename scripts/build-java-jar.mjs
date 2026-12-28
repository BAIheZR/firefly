// 重新编译 resources/model-advisor/ModelAdvisor.java → ModelAdvisor.jar
// 用法：npm run build:java（改了 ModelAdvisor.java 后执行一次，再打包发布）
// 运行时优先用 jar（只需 JRE 17+，下载的 JRE 也能跑），jar 不存在才回退源码模式（需 JDK）
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'resources', 'model-advisor')
const build = path.join(dir, '.build')
const exe = (n) => (process.platform === 'win32' ? n + '.exe' : n)

// 找同时带 javac 与 jar 的 JDK bin 目录：JAVA_HOME → PATH → 常见安装位置
function findJdkBin() {
  const dirs = []
  if (process.env.JAVA_HOME) dirs.push(path.join(process.env.JAVA_HOME, 'bin'))
  for (const seg of String(process.env.PATH || '').split(path.delimiter)) {
    const s = seg.trim().replace(/^"+|"+$/g, '')
    if (s) dirs.push(s)
  }
  if (process.platform === 'win32') {
    const bases = [
      process.env.ProgramFiles, process.env['ProgramFiles(x86)'],
      'C:\\Program Files', 'C:\\Program Files (x86)',
    ].filter(Boolean)
    for (const base of [...new Set(bases)]) {
      for (const sub of ['Java', 'Eclipse Adoptium', 'Microsoft', 'Zulu', 'BellSoft', 'Amazon Corretto', 'AdoptOpenJDK']) {
        try {
          for (const name of fs.readdirSync(path.join(base, sub))) {
            dirs.push(path.join(base, sub, name, 'bin'))
          }
        } catch (_) { /* 目录不存在则跳过 */ }
      }
    }
  }
  for (const d of dirs) {
    if (d && fs.existsSync(path.join(d, exe('javac'))) && fs.existsSync(path.join(d, exe('jar')))) return d
  }
  return ''
}

const bin = findJdkBin()
if (!bin) {
  console.error('未找到 JDK（需要同时带 javac 和 jar 的 JDK 17+，请安装 JDK 或检查 JAVA_HOME / PATH）')
  process.exit(1)
}

fs.rmSync(build, { recursive: true, force: true })
fs.mkdirSync(build, { recursive: true })
execFileSync(
  path.join(bin, exe('javac')),
  ['--release', '17', '-encoding', 'UTF-8', '-d', build, path.join(dir, 'ModelAdvisor.java')],
  { stdio: 'inherit' }
)
execFileSync(
  path.join(bin, exe('jar')),
  ['--create', '--file', path.join(dir, 'ModelAdvisor.jar'), '--main-class', 'ModelAdvisor', '-C', build, '.'],
  { stdio: 'inherit' }
)
fs.rmSync(build, { recursive: true, force: true })
console.log('已生成 resources/model-advisor/ModelAdvisor.jar（JDK: ' + bin + '）')
