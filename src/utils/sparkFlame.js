// 萤火火花 · 火焰动效
// 灯盏样式参考 temp_20261223_01（灯盏演示）：静态底图 light.png + CSS 呼吸光晕 + Pixi 粒子层，
// 焰度 0–99 连续映射（不换素材、不跳档）：焰色 青 → 暖橙 → 过载粉，光晕/粒子/亮度随数值实时变化。
// 亮牌演出参考 cards.html：星尘上浮 + 中心爆散。

const WICK = { x: 253, y: 304 } // 512×512 底图坐标系：灯芯 / 火焰根部

const CYAN = [62, 224, 200]
const EMBER = [255, 158, 120]
const OVER = [255, 107, 138]
const OFF_UI = [150, 138, 120]

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const mixRgb = (a, b, t) => [
  Math.round(lerp(a[0], b[0], t)),
  Math.round(lerp(a[1], b[1], t)),
  Math.round(lerp(a[2], b[2], t)),
]
const rgbCss = (c) => `${c[0]}, ${c[1]}, ${c[2]}`
const tintNum = (c) => (c[0] << 16) | (c[1] << 8) | c[2]

// 焰色：青 → 暖橙 → 过载粉红，随焰度连续插值
function flameColor(fire) {
  const mix = smoothstep(60, 96, fire)
  const rgb = mix < 0.55
    ? mixRgb(CYAN, EMBER, mix / 0.55)
    : mixRgb(EMBER, OVER, (mix - 0.55) / 0.45)
  return { rgb, mix }
}

export function stateOf(fire) {
  if (fire < 1) return { name: '熄灭', key: 'off' }
  if (fire < 30) return { name: '低焰', key: 'low' }
  if (fire < 62) return { name: '燃焰', key: 'normal' }
  if (fire < 84) return { name: '炽焰', key: 'high' }
  return { name: '过载', key: 'overload' }
}

// 所有视觉参数都由同一个 0–99 连续值推导
export function metricsOf(fire) {
  const intensity = clamp(fire / 99, 0, 1)
  const lit = smoothstep(0, 2.5, fire)
  const { rgb } = flameColor(fire)
  const glowA = (0.22 + intensity * 0.56) * lit
  return {
    intensity,
    lit,
    rgb,
    glowA,
    glowR: 4 + intensity * 14,
    bright: 0.9 + intensity * 0.22,
    sat: 0.84 + intensity * 0.3,
    spawnRate: lit === 0 ? 0 : 3.5 + intensity * 46,
    speed: 16 + intensity * 62,
    life: 0.85 + intensity * 0.95,
    size: 1.5 + intensity * 2.7,
    spriteGlow: (0.16 + intensity * 0.52) * lit,
  }
}

// 给灯盏元素拼一份 CSS 变量（对应 demo 里挂在 :root 上的那组变量）
// 页面是项目统一的「纸感浅底」：--glow-rgb 用原本的亮焰色做光晕，--ui-rgb 压深一档给文字/描边用
export function lanternCssVars(fire, overrideRgb) {
  const p = metricsOf(fire)
  const rgb = overrideRgb || (fire < 1 ? OFF_UI : p.rgb)
  const ink = mixRgb(rgb, [58, 42, 26], 0.45)
  return {
    '--glow-rgb': rgbCss(rgb),
    '--glow-a': p.glowA.toFixed(3),
    '--glow-r': p.glowR.toFixed(2),
    '--bright': p.bright.toFixed(3),
    '--sat': p.sat.toFixed(3),
    '--ui-rgb': rgbCss(ink),
  }
}

/* ------------------------------------------------------------------ *
 *  Pixi 运行时（pixi.js v8，按需动态 import，失败就纯 CSS 降级）
 * ------------------------------------------------------------------ */

let pixiPromise = null
function loadPixi() {
  if (!pixiPromise) pixiPromise = import('pixi.js').catch((e) => {
    console.warn('[萤火火花] pixi.js 加载失败，火焰动效降级为纯 CSS：', e)
    return null
  })
  return pixiPromise
}

function makeRadialTexture(PIXI, size, stops) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  stops.forEach(([offset, alpha]) => g.addColorStop(offset, `rgba(255,255,255,${alpha})`))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return PIXI.Texture.from(canvas)
}

/**
 * 灯盘火焰粒子层：整个灯盘共用一个 Pixi 画布，每个灯盏一个 emitter。
 * sync(list) —— list: [{ id, cx, cy, size, fire }]（cx/cy 为灯盏中心在宿主内的像素坐标，size 为灯盏边长）
 */
export async function createFlameStage(hostEl) {
  const PIXI = await loadPixi()
  if (!PIXI || !hostEl) return null

  const w = Math.max(1, hostEl.clientWidth)
  const h = Math.max(1, hostEl.clientHeight)
  const app = new PIXI.Application()
  try {
    await app.init({
      width: w,
      height: h,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: 'webgl',
    })
  } catch (e) {
    console.warn('[萤火火花] Pixi 初始化失败，火焰动效降级为纯 CSS：', e)
    return null
  }
  app.ticker.stop()
  const canvas = app.canvas
  canvas.classList.add('spark-flame-canvas')
  hostEl.appendChild(canvas)

  const dotTex = makeRadialTexture(PIXI, 64, [[0, 1], [0.28, 0.85], [0.6, 0.22], [1, 0]])
  const glowTex = makeRadialTexture(PIXI, 256, [[0, 0.95], [0.22, 0.6], [0.55, 0.16], [1, 0]])

  const root = new PIXI.Container()
  app.stage.addChild(root)

  const MAX_PARTICLES = 90
  const emitters = new Map()
  let running = true
  let raf = 0
  let last = performance.now()
  let time = 0

  function createEmitter(id) {
    const halo = new PIXI.Sprite(glowTex)
    halo.anchor.set(0.5)
    halo.blendMode = 'add'
    root.addChild(halo)
    const core = new PIXI.Sprite(glowTex)
    core.anchor.set(0.5)
    core.blendMode = 'add'
    root.addChild(core)
    const layer = new PIXI.Container()
    root.addChild(layer)
    const particles = []
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const sprite = new PIXI.Sprite(dotTex)
      sprite.anchor.set(0.5)
      sprite.visible = false
      sprite.blendMode = 'add'
      layer.addChild(sprite)
      particles.push({
        sprite, active: false, age: 0, maxLife: 1, x: 0, y: 0, vx: 0, vy: 0,
        size: 1, phase: 0, freq: 1, wobble: 8,
      })
    }
    return {
      id, halo, core, layer, particles,
      cx: 0, cy: 0, size: 120,
      curFire: 0, targetFire: 0,
      spawnAcc: 0, cursor: 0,
      lastTint: -1, lastSpark: -1,
    }
  }

  function destroyEmitter(em) {
    try {
      root.removeChild(em.halo, em.core, em.layer)
      em.halo.destroy()
      em.core.destroy()
      em.particles.forEach((p) => p.sprite.destroy())
      em.layer.destroy()
    } catch (e) { /* 忽略销毁异常 */ }
  }

  function spawnOne(em, p) {
    let pt = em.particles.find((q) => !q.active)
    if (!pt) {
      pt = em.particles[em.cursor % MAX_PARTICLES]
      em.cursor++
    }
    pt.active = true
    pt.age = 0
    pt.maxLife = p.life * (0.6 + Math.random() * 0.7)
    pt.x = WICK.x + (Math.random() - 0.5) * (16 + p.intensity * 30)
    pt.y = WICK.y + (Math.random() - 0.5) * 14
    pt.vx = (Math.random() - 0.5) * 14
    pt.vy = -(p.speed * (0.55 + Math.random() * 0.75))
    pt.size = p.size * (0.55 + Math.random() * 0.95)
    pt.phase = Math.random() * Math.PI * 2
    pt.freq = 1.6 + Math.random() * 2.2
    pt.wobble = 5 + Math.random() * 16
    pt.sprite.visible = true
    pt.sprite.alpha = 0
  }

  // 512 基准坐标 → 宿主像素坐标
  const toX = (em, x512) => em.cx + (x512 - 256) * (em.size / 512)
  const toY = (em, y512) => em.cy + (y512 - 256) * (em.size / 512)

  function updateEmitter(em, dt) {
    // 数值平滑追随目标，焰度变化时颜色/光晕连续过渡
    const k = 1 - Math.exp(-dt * 7.5)
    em.curFire += (em.targetFire - em.curFire) * k
    if (Math.abs(em.targetFire - em.curFire) < 0.02) em.curFire = em.targetFire
    const fire = em.curFire
    const p = metricsOf(fire)
    const s = em.size / 512

    const glowTint = tintNum(p.rgb)
    const sparkTint = tintNum(mixRgb(p.rgb, [255, 255, 255], 0.42))
    const flicker = 0.93 + 0.05 * Math.sin(time * 3.1) + 0.03 * Math.sin(time * 7.7 + 1.3)

    em.core.tint = glowTint
    em.core.position.set(toX(em, WICK.x) - 3 * s, toY(em, 288))
    em.core.alpha = p.spriteGlow * 0.78 * flicker
    em.core.scale.set((0.84 + p.intensity * 0.4) * (0.96 + 0.05 * Math.sin(time * 5.3)) * s)

    em.halo.tint = glowTint
    em.halo.position.set(toX(em, WICK.x) - 3 * s, toY(em, 282))
    em.halo.alpha = p.spriteGlow * 0.58 * flicker
    em.halo.scale.set((1.5 + p.intensity * 0.6) * s)

    em.spawnAcc += p.spawnRate * dt
    let guard = 0
    while (em.spawnAcc >= 1 && guard++ < 12) {
      em.spawnAcc -= 1
      if (p.lit > 0) spawnOne(em, p)
    }
    if (p.lit === 0) em.spawnAcc = 0

    for (const pt of em.particles) {
      if (!pt.active) continue
      pt.age += dt
      const t = pt.age / pt.maxLife
      if (t >= 1) {
        pt.active = false
        pt.sprite.visible = false
        continue
      }
      pt.x += (pt.vx + Math.sin(time * pt.freq + pt.phase) * pt.wobble) * dt
      pt.y += pt.vy * dt
      pt.vy *= 1 - 0.35 * dt

      const fadeIn = Math.min(1, t / 0.12)
      const fadeOut = Math.pow(1 - t, 1.5)
      const alpha = Math.sin((fadeIn * Math.PI) / 2) * fadeOut * (0.55 + p.intensity * 0.45)
      const scale = pt.size * 0.15 * (0.8 + 0.3 * Math.sin(time * 6 + pt.phase)) * (0.7 + t * 0.5)

      pt.sprite.position.set(toX(em, pt.x), toY(em, pt.y))
      pt.sprite.alpha = alpha
      pt.sprite.scale.set(scale * s)
      pt.sprite.tint = sparkTint
    }
  }

  function frame(now) {
    if (!running) return
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    time += dt
    for (const em of emitters.values()) updateEmitter(em, dt)
    app.renderer.render(app.stage)
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  return {
    sync(list) {
      const seen = new Set()
      for (const item of list) {
        seen.add(item.id)
        let em = emitters.get(item.id)
        if (!em) {
          em = createEmitter(item.id)
          em.curFire = item.fire
          em.targetFire = item.fire
          emitters.set(item.id, em)
        }
        em.cx = item.cx
        em.cy = item.cy
        em.size = item.size
        em.targetFire = item.fire
      }
      for (const [id, em] of Array.from(emitters.entries())) {
        if (!seen.has(id)) {
          destroyEmitter(em)
          emitters.delete(id)
        }
      }
    },
    resize() {
      if (!hostEl) return
      const nw = Math.max(1, hostEl.clientWidth)
      const nh = Math.max(1, hostEl.clientHeight)
      try { app.renderer.resize(nw, nh) } catch (e) { /* 忽略 */ }
    },
    destroy() {
      running = false
      cancelAnimationFrame(raf)
      try { app.destroy({ removeView: true }, { children: true }) } catch (e) { /* 忽略 */ }
      emitters.clear()
    },
  }
}

/**
 * 亮牌演出粒子：环境星尘上浮 + 中心爆散（参考 cards.html）
 */
export async function createRevealStage(hostEl) {
  const PIXI = await loadPixi()
  if (!PIXI || !hostEl) return null

  let app
  try {
    app = new PIXI.Application()
    await app.init({
      resizeTo: window,
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      autoStart: false,
    })
  } catch (e) {
    console.warn('[萤火火花] 亮牌粒子初始化失败：', e)
    return null
  }
  app.ticker.stop()
  const canvas = app.canvas
  hostEl.appendChild(canvas)

  const dotTex = makeRadialTexture(PIXI, 64, [[0, 1], [0.25, 0.85], [0.6, 0.2], [1, 0]])
  const layer = new PIXI.Container()
  app.stage.addChild(layer)

  const PALETTE = [0x3ee0c8, 0x9a8cff, 0xf0c474, 0xffe9c2]

  const motes = []
  const MOTE_COUNT = 64
  for (let i = 0; i < MOTE_COUNT; i++) {
    const sprite = new PIXI.Sprite(dotTex)
    sprite.anchor.set(0.5)
    sprite.blendMode = 'add'
    sprite.tint = PALETTE[i % PALETTE.length]
    layer.addChild(sprite)
    motes.push({
      sprite,
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 14,
      vy: -(8 + Math.random() * 24),
      size: 0.05 + Math.random() * 0.12,
      baseAlpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      freq: 1 + Math.random() * 2,
    })
  }

  const bursts = []
  const BURST_COUNT = 58
  for (let i = 0; i < BURST_COUNT; i++) {
    const sprite = new PIXI.Sprite(dotTex)
    sprite.anchor.set(0.5)
    sprite.visible = false
    sprite.blendMode = 'add'
    layer.addChild(sprite)
    bursts.push({ sprite, active: false, age: 0, life: 1, x: 0, y: 0, vx: 0, vy: 0, size: 0.1 })
  }

  let running = false
  let raf = 0
  let last = 0
  let time = 0

  function spawnBurst() {
    const cx = app.screen.width / 2
    const cy = app.screen.height * 0.46
    for (const b of bursts) {
      const angle = Math.random() * Math.PI * 2
      const speed = 90 + Math.random() * 360
      b.active = true
      b.age = 0
      b.life = 0.7 + Math.random() * 0.65
      b.x = cx + Math.cos(angle) * (20 + Math.random() * 30)
      b.y = cy + Math.sin(angle) * (40 + Math.random() * 40)
      b.vx = Math.cos(angle) * speed
      b.vy = Math.sin(angle) * speed
      b.size = 0.07 + Math.random() * 0.16
      b.sprite.tint = PALETTE[Math.floor(Math.random() * PALETTE.length)]
      b.sprite.visible = true
      b.sprite.alpha = 0
    }
  }

  function update(dt) {
    const w = app.screen.width
    const h = app.screen.height
    for (const m of motes) {
      m.x += (m.vx + Math.sin(time * m.freq + m.phase) * 8) * dt
      m.y += m.vy * dt
      if (m.y < -24 || m.x < -30 || m.x > w + 30) {
        m.x = Math.random() * w
        m.y = h + 20
      }
      const twinkle = 0.55 + 0.45 * Math.sin(time * m.freq * 1.7 + m.phase)
      m.sprite.position.set(m.x, m.y)
      m.sprite.scale.set(m.size)
      m.sprite.alpha = m.baseAlpha * twinkle
    }
    for (const b of bursts) {
      if (!b.active) continue
      b.age += dt
      const t = b.age / b.life
      if (t >= 1) {
        b.active = false
        b.sprite.visible = false
        continue
      }
      b.vx *= 1 - 2.2 * dt
      b.vy = b.vy * (1 - 1.6 * dt) + 20 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      const fadeIn = Math.min(1, t / 0.08)
      b.sprite.position.set(b.x, b.y)
      b.sprite.alpha = Math.pow(1 - t, 1.4) * Math.sin((fadeIn * Math.PI) / 2)
      b.sprite.scale.set(b.size * (0.7 + t * 0.6))
    }
  }

  function frame(now) {
    if (!running) return
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    time += dt
    update(dt)
    app.renderer.render(app.stage)
    raf = requestAnimationFrame(frame)
  }

  function resume() {
    if (running) return
    running = true
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
  function pause() {
    running = false
    cancelAnimationFrame(raf)
  }

  return {
    burst() {
      spawnBurst()
      resume()
    },
    pause,
    destroy() {
      pause()
      try { app.destroy({ removeView: true }, { children: true }) } catch (e) { /* 忽略 */ }
    },
  }
}
