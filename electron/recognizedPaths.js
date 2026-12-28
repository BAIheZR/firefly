// 已确认萤宝图片路径文件（纯路径，一行一条，去重）
// 存放位置：优先放在安装目录（exe 同级，随安装走、方便查看/携带）；
// 若安装目录只读（如装在 C:\Program Files 且非管理员运行），自动回退到 userData，
// 并在两处合并读取 + 双写备份，保证覆盖安装 / 换安装目录时不丢清单。
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

const FILE_NAME = 'firefly_recognized_image_paths.txt'
const MAX_IMAGE_BYTES = 20 * 1024 * 1024

const getInstallDir = () => path.dirname(app.getPath('exe'))
const getInstallFile = () => path.join(getInstallDir(), FILE_NAME)
const getUserFile = () => path.join(app.getPath('userData'), FILE_NAME)

let installWritableCache = null
function isInstallWritable() {
  if (installWritableCache != null) return installWritableCache
  try {
    const dir = getInstallDir()
    if (!fs.existsSync(dir)) return (installWritableCache = false)
    const probe = path.join(dir, `.write_probe_${process.pid}_${Date.now()}`)
    fs.writeFileSync(probe, '', 'utf8')
    fs.unlinkSync(probe)
    installWritableCache = true
  } catch (_) {
    installWritableCache = false
  }
  return installWritableCache
}

// 界面展示用的主文件路径（安装目录可写时＝安装目录，否则＝userData）
export function getRecognizedPathsFile() {
  return isInstallWritable() ? getInstallFile() : getUserFile()
}

function samePath(a, b) {
  return path.normalize(String(a)).toLowerCase() === path.normalize(String(b)).toLowerCase()
}

function readLinesFromFile(file) {
  try {
    if (!fs.existsSync(file)) return []
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  } catch (_) {
    return []
  }
}

function writeLinesToFile(file, list) {
  try {
    fs.writeFileSync(file, list.join('\n') + (list.length ? '\n' : ''), 'utf8')
    return true
  } catch (_) {
    return false
  }
}

// 合并安装目录 + userData 两处，去重后返回规范化路径
export function readRecognizedPaths() {
  const out = []
  const seen = new Set()
  for (const raw of [...readLinesFromFile(getInstallFile()), ...readLinesFromFile(getUserFile())]) {
    const norm = path.normalize(raw)
    const key = norm.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(norm)
  }
  return out
}

// 写回清单：主位置写入；主位置是安装目录时，同步写一份 userData 备份
function writeRecognizedPaths(list) {
  const primary = getRecognizedPathsFile()
  const ok = writeLinesToFile(primary, list)
  if (isInstallWritable()) {
    writeLinesToFile(getUserFile(), list) // 备份，失败不影响主流程
    return ok
  }
  return ok
}

export function addRecognizedPath(p) {
  const norm = path.normalize(String(p || '').trim())
  if (!norm) return false
  const list = readRecognizedPaths()
  if (list.some((x) => samePath(x, norm))) return false
  list.push(norm)
  return writeRecognizedPaths(list)
}

export function removeRecognizedPath(p) {
  const norm = String(p || '').trim()
  if (!norm) return false
  const list = readRecognizedPaths().filter((x) => !samePath(x, norm))
  return writeRecognizedPaths(list)
}

// FNV-1a：把日期字符串稳定映射成整数，保证同一天永远挑到同一张图
function dateHash(dateKey) {
  let h = 2166136261
  const s = String(dateKey || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// 按 dateKey 从已确认路径中稳定挑一张可读图片，返回图片数据供日历每日故事展示。
// usedPaths：其它日期已经用过的图片来源路径（不可复用）；若没有剩余可用图片，
// 返回 { success:true, empty:true }，界面直接显示「今日无事发生」。
export function pickStoryImageForDate(dateKey, usedPaths = []) {
  const all = readRecognizedPaths()
  const valid = all.filter((p) => {
    try {
      const st = fs.statSync(p)
      return st.isFile() && st.size > 0 && st.size <= MAX_IMAGE_BYTES
    } catch (_) {
      return false
    }
  })
  const usedSet = new Set(
    (Array.isArray(usedPaths) ? usedPaths : [])
      .map((p) => {
        try { return path.normalize(String(p || '').trim()).toLowerCase() } catch (_) { return '' }
      })
      .filter(Boolean)
  )
  const unused = valid.filter((p) => !usedSet.has(path.normalize(p).toLowerCase()))
  if (!unused.length) {
    return {
      success: true,
      empty: true,
      reason: valid.length ? 'all-used' : 'no-confirmed',
      confirmedCount: all.length,
      candidateCount: 0,
    }
  }
  const chosen = unused[dateHash(dateKey) % unused.length]
  try {
    const imageExt = (path.extname(chosen) || '.png').replace(/^\./, '').toLowerCase()
    const imageData = fs.readFileSync(chosen).toString('base64')
    return {
      success: true,
      path: chosen,
      imageExt,
      imageData,
      confirmedCount: all.length,
      candidateCount: unused.length,
    }
  } catch (e) {
    return { success: false, error: e?.message || '读取图片失败', confirmedCount: all.length }
  }
}
