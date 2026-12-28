<template>
  <div class="spark-page">
    <div class="spark-shell">
      <div class="spark-board">
        <!-- 顶栏 HUD：返回 / 标题 / 等级 / 轮次 / TURN / 金币 / 蜡烛 -->
        <header class="spark-top">
          <button class="spark-back" title="返回游乐场" @click="goBack">
            <i class="fa-solid fa-arrow-left"></i><span>返回</span>
          </button>
          <div class="spark-title">
            <i class="fa-solid fa-fire-flame-curved"></i>
            <span>萤火火花</span>
            <em>三盏轮盘</em>
          </div>
          <div class="hud-row">
            <span class="hud-chip hud-level" :title="`等级 ${level}/${R.levelMax} · 段位「${stageInfo.name}」 · 经验 ${exp}/${expNeed}（升级提升灼度上限 +1 与蜡烛存放上限：Lv.1 存 1 根、Lv.6 存 2 根；Lv.6/11/16 升段：萤宝上限 56/104/168；蜡烛默认 0 根，须在商店购买）`">
              <span class="hud-level-top">等级 <b>{{ level }}</b><i>/{{ R.levelMax }}</i></span>
              <span class="hud-exp-track"><span class="hud-exp-fill" :style="{ width: expPct + '%' }"></span></span>
              <span class="hud-exp-num">{{ level >= R.levelMax ? 'MAX' : `${exp}/${expNeed}` }}</span>
            </span>
            <span v-if="state.phase !== 'idle'" class="hud-chip" :title="`当前段位「${stageInfo.name}」· 灯盏焰度范围 ${stageInfo.light}~${stageInfo.strong}`">段 <b>{{ stageInfo.name }}</b></span>
            <span v-if="state.phase !== 'idle'" class="hud-chip" :title="`当前轮次 · 萤宝上限 ${state.oppMax}`">轮 <b>{{ state.round }}</b></span>
            <span v-if="state.phase !== 'idle'" class="hud-chip" title="当前手数">TURN <b>{{ state.turn }}</b></span>
            <span class="hud-chip is-gold" title="当前金币"><i class="fa-solid fa-coins"></i><b>{{ goldStore.gold }}</b></span>
            <span v-if="state.phase !== 'idle'" class="hud-chip is-chips" title="萤火筹码（唯一来源：喝下灯盏 floor(焰度÷6)，在商店消费）"><i class="fa-solid fa-gem"></i><b>{{ state.chips }}</b></span>
            <button
              v-if="state.phase !== 'idle' && state.phase !== 'over' && !result"
              class="hud-chip hud-shop"
              type="button"
              :disabled="!canOpenShop"
              :title="canOpenShop ? '打开萤火商店，用筹码强化自己' : '当前阶段暂不可进商店'"
              @click="openShop"
            >
              <i class="fa-solid fa-store"></i>商店
            </button>
            <span v-if="state.phase !== 'idle'" class="hud-chip is-candle" :title="`蜡烛 ${state.candles}/${candleCap} 根（默认 0 根，商店购买，熄灭时消耗 1 根续命）`">
              <svg class="candle-ico" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2c1.5 2 2.2 3.2 2.2 4.4a2.2 2.2 0 0 1-4.4 0C9.8 5.2 10.5 4 12 2Z" fill="#efc37a" />
                <rect x="9" y="9" width="6" height="11" rx="1.2" fill="#f6ecd8" stroke="#c8a86a" stroke-width="1" />
              </svg>
              <b>×{{ state.candles }}</b>
            </span>
            <button v-if="state.phase !== 'idle'" class="hud-chip hud-rules" type="button" title="查看萤火火花完整规则" @click="rulesOpen = true">
              <i class="fa-solid fa-book-open"></i>规则
            </button>
            <button class="hud-chip hud-rules" type="button" title="临时调整立绘与灯盘上下位置（仅本次打开有效）" @click="posPanelOpen = !posPanelOpen">
              <i class="fa-solid fa-arrows-up-down"></i>排版位置
            </button>
          </div>
        </header>

        <!-- 临时排版位置控件：立绘与灯盘区上下位移，不持久化，仅本次打开有效 -->
        <div v-if="posPanelOpen" class="spark-pos-panel">
          <div class="spark-pos-head">
            <span>排版位置</span>
            <button type="button" class="spark-pos-close" title="收起" @click="posPanelOpen = false"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="spark-pos-row">
            <label>立绘上下</label>
            <input type="range" min="-30" max="30" step="0.5" :value="oppY" @input="oppY = Number($event.target.value)" />
            <span>{{ oppY }}vh</span>
          </div>
          <div class="spark-pos-row">
            <label>灯盘上下</label>
            <input type="range" min="-20" max="40" step="0.5" :value="centerY" @input="centerY = Number($event.target.value)" />
            <span>{{ centerY }}vh</span>
          </div>
          <button type="button" class="spark-pos-reset" @click="resetLayoutPos">恢复默认</button>
        </div>

        <!-- 主舞台：萤宝居中放大（只露上半身），灯盏在前，灼度卡与亮牌区分布两侧 -->
        <main class="spark-main" :style="{ '--opp-y': oppY + 'vh', '--center-y': centerY + 'vh' }">
          <!-- 立绘背后的固定光晕：独立于立绘，不随立绘上下移动 / 缩放联动 -->
          <div class="opp-glow" aria-hidden="true"></div>
          <!-- 萤宝居中放大 · 只露上半身 -->
          <div class="opp-center" :class="oppReaction ? `is-${oppReaction}` : ''">
            <div class="opp-frame" :class="{ 'is-hit': oppHit }">
              <img class="opp-img" :src="oppImg" alt="萤宝" draggable="false" />
            </div>
            <transition name="bubble">
              <div v-if="bubbleText" class="opp-bubble">{{ bubbleText }}</div>
            </transition>
            <div v-if="activeVariants.length" class="deception-tag" :title="activeVariants.map((v) => `${v.name}：${v.desc}`).join(' / ')">
              <i class="fa-solid fa-shuffle"></i>
              <span>{{ activeVariants.length > 1 ? '双重梵诡' : '萤宝的诡计' }} · <b>{{ activeVariants.map((v) => v.name).join(' + ') }}</b></span>
            </div>
          </div>

          <!-- 萤宝灼度牌（左上）：黑底衬线大字 + 细线三角标记，按参考截图样式 -->
          <div class="burn-card is-opp" :class="{ 'is-hit': oppHit, 'is-out': state.oppBurn >= state.oppMax }">
            <div class="burn-name">FEMME<em>萤宝</em></div>
            <div class="burn-num"><b :class="{ 'is-bump': burnPulse.opp }">{{ shownBurn.opp }}</b></div>
            <div class="burn-rule" :style="{ '--p': pctNum(state.oppBurn, state.oppMax) }">
              <span class="burn-rule__fill"></span>
              <i class="burn-rule__tri"></i>
            </div>
            <div class="burn-max">{{ state.oppMax }}</div>
            <span v-if="burnTagOf('opp')" class="burn-state">{{ burnTagOf('opp') }}</span>
          </div>

          <!-- 你的灼度牌（右上） -->
          <div class="burn-card is-self" :class="{ 'is-hit': selfHit, 'is-out': state.playerBurn >= state.playerMax }">
            <div class="burn-name">YOU<em>你</em></div>
            <div class="burn-num"><b :class="{ 'is-bump': burnPulse.self }">{{ shownBurn.self }}</b></div>
            <div class="burn-rule" :style="{ '--p': pctNum(state.playerBurn, state.playerMax) }">
              <span class="burn-rule__fill"></span>
              <i class="burn-rule__tri"></i>
            </div>
            <div class="burn-max">{{ state.playerMax }}</div>
            <span v-if="burnTagOf('self')" class="burn-state">{{ burnTagOf('self') }}</span>
          </div>

          <!-- 灯盘（萤宝身前，居中偏下；每轮发盏带换位动画） -->
          <section class="spark-center">
            <div ref="trayEl" class="spark-tray" :class="{ 'is-previewing': previewing, 'is-dealing': dealing, 'is-shuffling': shuffling }">
              <transition-group
                name="lantern"
                tag="div"
                class="tray-row"
                :class="{
                  'is-dealing': dealing,
                  'is-shuffling': shuffling,
                  'is-cw': dealing && dealDir === 'cw',
                  'is-ccw': dealing && dealDir === 'ccw',
                }"
              >
                <SparkLantern
                  v-for="(l, i) in state.lanterns"
                  :key="l.uid"
                  :data-lantern="l.uid"
                  :lantern="l"
                  :revealed="valueShown(l)"
                  :fire="displayFire(l)"
                  :label="stateOf(displayFire(l)).name"
                  :state-key="stateOf(displayFire(l)).key"
                  :targetable="!!targetCard"
                  :target-picked="targetCard ? targetCard.picks.includes(i) : false"
                  :selected="!targetCard && selectedUid === l.uid"
                  :disabled="!canPickLantern"
                  @pick="onLanternPick(i)"
                />
              </transition-group>
              <div v-if="state.phase !== 'idle' && !state.lanterns.length && !waitNext && !animating" class="tray-empty">
                灯盘空了，点「下一杯」重新发盏…
              </div>
            </div>
            <div class="spark-prompt">
              <template v-if="state.phase === 'idle'">
                <span class="prompt-text is-wait">三盏灯盏已经备好，点「好吧，开杯」开始</span>
              </template>
              <template v-else-if="previewing">
                <span class="prompt-text is-preview"><i class="fa-solid fa-eye"></i> 焰度展示 · 记好这三盏，展示完就开始换位交换</span>
              </template>
              <template v-else-if="targetCard">
                <span class="prompt-text is-target">{{ targetPrompt }}</span>
                <button class="prompt-cancel" type="button" @click="cancelTarget">取消</button>
              </template>
              <template v-else-if="needNextCup">
                <span class="prompt-text">这一杯喝完了 · 筹码 <b>{{ state.chips }}</b>，可先逛商店再开下一杯</span>
                <button class="shop-open" type="button" @click="openShop">
                  <i class="fa-solid fa-store"></i>萤火商店
                </button>
                <button class="next-cup" type="button" @click="goNextCup">
                  <i class="fa-solid fa-fire"></i>下一杯
                </button>
              </template>
              <template v-else-if="selectedUid != null">
                <span class="prompt-text is-selected-hint">已选好这盏灯 · 仍可打牌，随时点揭晓</span>
                <button class="reveal-cup" type="button" @click="revealSelected">
                  <i class="fa-solid fa-eye"></i>揭晓
                </button>
              </template>
              <template v-else>
                <span class="prompt-text" :class="{ 'is-wait': busy || animating || state.phase === 'opponent' }">{{ phaseHint }}</span>
              </template>
            </div>
          </section>

          <!-- 战报（左下） -->
          <div v-if="log.length" class="spark-log">
            <div v-for="it in log" :key="it.id" class="log-line" :class="`is-${it.tone}`">{{ it.text }}</div>
          </div>

          <!-- 右侧亮牌区：拖入手牌即亮牌；已打出的牌固定留在区域内，还没打出的牌可拖回手牌 -->
          <div ref="dropZoneEl" class="drop-zone" :class="{ 'is-over': dragActiveOverZone, 'is-inactive': !canPlayCards }">
            <div class="drop-zone-label"><i class="fa-solid fa-fire"></i> 亮牌区</div>
            <span class="drop-zone-hint">{{ !canPlayCards ? '当前不可出牌' : pendingPlaced ? '选目标中的牌 · 可拖回手牌区收回' : '将萤火牌拖入此处亮牌' }}</span>
            <div
              v-for="c in placedCards"
              :key="c.uid"
              class="placed-card"
              :class="{ 'is-pending': c.status === 'pending', 'is-returnable': dragOverHand && drag && drag.kind === 'placed' && drag.active && drag.item.uid === c.uid }"
              :style="{ left: c.x + 'px', top: c.y + 'px' }"
              :aria-label="`${c.status === 'pending' ? '待选目标' : '已亮牌'}：${defOf(c.cardId).skill}`"
              @pointerdown="onPlacedPointerDown($event, c)"
            >
              <img :src="artOf(c.cardId)" :alt="defOf(c.cardId).char" draggable="false" />
              <span v-if="c.status === 'pending'" class="placed-card__tag">待打出</span>
            </div>
          </div>
        </main>

        <!-- 牌堆（10 张卡背堆叠的卡池，不缩减）+ 手牌区（抽牌飞入动画 · 3 张起扇形展开） -->
        <footer class="spark-deck-footer">
          <div ref="pileEl" class="deck-pile" title="萤火牌堆：固定 10 张卡池，抽牌不缩减">
            <div class="deck-pile-head">
              <span>萤火牌堆</span>
              <b>{{ SPARK_CARDS.length }} 张</b>
            </div>
            <div class="deck-pile-cards">
              <div
                v-for="(c, i) in SPARK_CARDS"
                :key="c.id"
                class="deck-mini"
                :style="{ '--i': i }"
                :title="`${c.char} · ${c.skill}（${c.targets === 0 ? '选 0 盏' : `选 ${c.targets} 盏`}）`"
              >
                <div class="deck-back">
                  <svg class="deck-back__ico" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 0c1.4 4.8 6.9 7.8 6.9 14A6.9 6.9 0 0 1 12 21a6.9 6.9 0 0 1-6.9-7c0-2.1.9-3.9 2.1-5.1.2 2.2 1.4 3.4 2.6 3.8C9 9 9.9 4.5 12 0Z" />
                  </svg>
                  <span class="deck-back__txt">萤火</span>
                </div>
              </div>
            </div>
            <span class="deck-pile-tip">卡牌池 · 抽取不缩减</span>
          </div>

          <div ref="handAreaEl" class="hand-area" :class="{ 'is-inactive': !canPlayCards }">
            <div class="hand-label">
              <span>手牌</span>
              <b>{{ state.hand.length }}/{{ maxHand }}</b>
              <em class="hand-phase" :class="canPlayCards ? 'is-open' : 'is-closed'">{{ canPlayCards ? '可出牌' : '不可出牌' }}</em>
              <i v-if="targetCard" class="hand-tip">点灯盏选目标，Esc 取消</i>
              <i v-else-if="canPlayCards" class="hand-tip">灼度达卡片要求才能打出 · 同类型牌每轮限用 1 次 · 锁定的牌也可点按查看效果 · 拖到右侧亮牌区</i>
              <i v-else class="hand-tip">当前阶段暂不可出牌 · 点手牌可查看效果 · 喝下灯盏可获得筹码</i>
            </div>
            <div class="hand-row">
              <transition-group name="hand" tag="div" class="hand-track" @enter="onCardEnter">
                <div
                  v-for="(h, i) in state.hand"
                  :key="h.uid"
                  class="hand-slot"
                  :style="fanStyle(i, state.hand.length)"
                  :class="{
                    'is-dragging': drag && drag.kind === 'hand' && drag.item.uid === h.uid && drag.active,
                    'is-denied': denyUid === h.uid,
                    'is-pending-out': targetCard && targetCard.handItem.uid === h.uid,
                  }"
                  @pointerdown="onCardPointerDown($event, h)"
                >
                  <div class="hand-fan">
                    <SparkCard
                      :def="defOf(h.cardId)"
                      :art="artOf(h.cardId)"
                      :state="handCardState(h)"
                      :lock-text="cardLockText(h)"
                      :level="h.level || Game.cardLevelOf(state, h.cardId)"
                    />
                  </div>
                </div>
              </transition-group>
              <div v-if="!state.hand.length" class="hand-empty">喝下灯盏会从牌堆抽萤火牌</div>
            </div>
          </div>
        </footer>
      </div>
    </div>

    <!-- 画面右上角常驻「规则」（开场遮罩时固定在页面右上角，开局后在顶栏右上角） -->
    <button v-if="state.phase === 'idle' && !storyOpen" class="hud-chip hud-rules rules-fab" type="button" title="查看萤火火花完整规则" @click="rulesOpen = true">
      <i class="fa-solid fa-book-open"></i>规则
    </button>

    <!-- 拖拽中的卡牌预览（跟随鼠标） -->
    <div v-if="drag && drag.active" class="drag-ghost" :class="{ 'is-back': drag.kind === 'placed' && dragOverHand }" :style="{ left: drag.x + 'px', top: drag.y + 'px' }" aria-hidden="true">
      <img :src="artOf(drag.item.cardId)" :alt="defOf(drag.item.cardId).skill" />
      <span>{{ defOf(drag.item.cardId).skill }}</span>
    </div>

    <!-- 开场说明：拒绝 / 好吧 -->
    <div v-if="state.phase === 'idle'" class="intro-mask">
      <div class="intro-panel">
        <h1 class="intro-title">萤火火花</h1>
        <p class="intro-desc">三盏灯盏藏起焰度。点一盏自己喝，把萤宝先灌到熄灭。</p>

        <div class="stat-strip">
          <span>等级 <b>{{ level }}</b>/{{ R.levelMax }} · {{ stageInfo.name }}</span>
          <span>你的上限 <b>{{ playerBaseMax }}</b></span>
          <span>萤宝上限 <b>{{ stageInfo.aiMax }}</b>（起）</span>
          <span>灯盏焰度 <b>{{ stageInfo.light }}~{{ stageInfo.strong }}</b></span>
          <span>手牌上限 <b>{{ R.handMax }}</b></span>
          <span>蜡烛 <b>0</b>/{{ candleCap }}（商店购买）</span>
          <span>牌堆 <b>{{ SPARK_CARDS.length }}</b> 张</span>
        </div>

        <p class="intro-rules-hint"><i class="fa-solid fa-book-open"></i> 完整规则与数值见页面右上角「规则」</p>

        <div class="intro-reward">
          胜利 <b>+{{ reward.win }}</b> · 同熄 <b>+{{ reward.draw }}</b> · 失败 <b>+{{ reward.lose }}</b> 金币
          · 每轮 <b>+{{ reward.roundBonus }}</b> · 每消耗 1 根蜡烛 <b>+{{ reward.candleBonus }}</b>（胜负都发）
          · 超燃 <b>+{{ reward.overdrinkBonus }}</b>
          · 经验 = 本局累计喝下的焰度（输了也给）
          <span class="intro-daily">今日加成 {{ Math.min(dailyWins, reward.dailyWinGames) }}/{{ reward.dailyWinGames }}（前 {{ reward.dailyWinGames }} 胜各额外 +{{ reward.dailyWinBonus }}）</span>
        </div>
        <div class="intro-actions">
          <button class="intro-start" type="button" @click="openStory">
            <i class="fa-solid fa-fire"></i>好吧，开盏
          </button>
          <button class="intro-refuse" type="button" @click="refuseInvite">拒绝</button>
        </div>
      </div>
    </div>

    <!-- 开场剧情（点击「好吧，开盏」后进入；文字 + 程序化光效 + 静态图 CSS 动效） -->
    <transition name="story">
      <div
        v-if="storyOpen"
        class="story-mask"
        :class="[`scene-${storyScene}`, { 'is-typing': !storyTyped }]"
        @click="advanceStory"
      >
        <!-- 背景：纸感暖光底 + 棕金呼吸光晕 + 上升余烬（配色同项目主题） -->
        <div class="story-bg" aria-hidden="true">
          <span class="story-glow"></span>
          <span v-for="n in 14" :key="n" class="story-ember" :style="{ '--n': n }"></span>
          <span class="story-flash"></span>
        </div>

        <!-- 三盏灯：始终在场，作为视觉锚点 -->
        <div class="story-lamps" aria-hidden="true">
          <div v-for="(lamp, i) in storyLamps" :key="i" class="story-lamp" :style="{ '--i': i }">
            <span class="story-lamp__halo"></span>
            <img :src="lamp.img" alt="" draggable="false" />
          </div>
        </div>

        <!-- 第三幕：萤火牌展示（已有立绘卡，CSS 滑入 + 3D 倾斜 + 流光边） -->
        <transition name="story-cards">
          <div v-if="storyScene === 'cards'" class="story-cards" aria-hidden="true">
            <div v-for="(c, i) in storyShowCards" :key="c.id" class="story-card" :style="{ '--i': i, '--rot': `${(i - 1) * 4}deg` }">
              <img :src="artOf(c.id)" :alt="c.skill" draggable="false" />
              <div class="story-card__shade"></div>
              <div class="story-card__meta">
                <b>{{ c.skill }}</b>
                <span>{{ c.char }}</span>
              </div>
            </div>
          </div>
        </transition>

        <!-- 第四幕：开发者留言卡（独立成卡，与流萤台词分开） -->
        <transition name="story-note">
          <div v-if="storyStep && storyStep.card" class="story-note" @click.stop="advanceStory">
            <div class="story-note__head"><i class="fa-solid fa-feather-pointed"></i> 开发者留言</div>
            <p
              v-for="(ln, i) in storyNoteLines"
              :key="i"
              class="story-note__line"
              :class="{ 'is-current': i === storyNoteLines.length - 1 }"
            >{{ ln }}<i v-if="i === storyNoteLines.length - 1 && !storyTyped" class="story-caret"></i></p>
            <span v-if="storyTyped" class="story-note__hint">点击继续</span>
          </div>
        </transition>

        <!-- 跳过剧情（终幕由「点火」代替） -->
        <button v-if="!storyStep || !storyStep.final" class="story-skip" type="button" @click.stop="skipStory">
          跳过剧情 <i class="fa-solid fa-forward-step"></i>
        </button>

        <!-- 底部对话框（开发者留言卡显示时隐藏） -->
        <div
          v-if="!(storyStep && storyStep.card)"
          class="story-dialog"
          :class="{ 'is-narration': storyWho === '旁白' }"
        >
          <div class="story-dialog__who"><span>{{ storyWho }}</span></div>
          <p class="story-dialog__text">{{ storyTypedText }}<i v-if="!storyTyped" class="story-caret"></i></p>

          <div v-if="storyChoices.length" class="story-choices">
            <button
              v-for="(opt, i) in storyChoices"
              :key="i"
              class="story-choice"
              type="button"
              @click.stop="pickStoryChoice(opt)"
            >{{ opt.label }}</button>
          </div>

          <div v-else-if="storyStep && storyStep.final && storyTyped" class="story-final">
            <button class="story-start" type="button" @click.stop="finishStory">
              <i class="fa-solid fa-fire"></i> 点火 · 开始这一局
            </button>
            <button class="story-rules" type="button" @click.stop="rulesOpen = true">
              <i class="fa-solid fa-book-open"></i> 先看规则
            </button>
          </div>

          <span v-else-if="storyTyped" class="story-dialog__next">点击继续 <i class="fa-solid fa-angle-down"></i></span>
        </div>
      </div>
    </transition>

    <!-- 规则说明（右上角「规则」按钮打开） -->
    <div v-if="rulesOpen" class="rules-mask" @click.self="rulesOpen = false">
      <div class="rules-panel">
        <div class="rules-head">
          <div class="rules-title"><i class="fa-solid fa-book-open"></i> 萤火火花 · 规则</div>
          <button class="rules-close" type="button" aria-label="关闭规则" @click="rulesOpen = false"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <ol class="rule-doc">
          <li>
            <h4>一、目标与胜负</h4>
            <ul class="rule-sub">
              <li>双方灼度从 0 累计，先达到自身灼度上限的一方「熄灭」：玩家先熄判负，萤宝先熄判胜。</li>
              <li>同一回合双方同时达到上限 →「同熄」平局（变数「萤宝偏心」生效时判玩家胜）。</li>
              <li>灼度 ≥ 自身上限 + 10 为「超燃」：玩家超燃则落败；萤宝超燃且玩家获胜时额外发金币。</li>
              <li>灼度最多记到「自身当前上限 + 40」（仅用于判定超燃，不会无限累加）。</li>
            </ul>
          </li>
          <li>
            <h4>二、每轮流程</h4>
            <ul class="rule-sub">
              <li>① 发盏：生成三盏，先亮出真实焰度。</li>
              <li>② 换位：播放换位与交换动画</li>
              <li>③ 玩家：可先打出手牌，再点一盏灯盏 → 按「揭晓」喝下。</li>
              <li>④ 萤宝：由程序自行从剩余灯盏中挑一盏喝下（「反客为主」可令它跳过）。</li>
              <li>⑤ 下一杯：灯盘已空或萤宝被跳过时，轮数 +1 并重发三盏。</li>
              <li>对饮间隙可随时开萤火商店（动画、选目标、待揭晓、结算时不可）。</li>
            </ul>
          </li>
          <li>
            <h4>三、灼度上限与等级</h4>
            <ul class="rule-sub">
              <li>玩家上限 = 20 +（等级 − 1） + 炼火淬火次数 × 5 − 静心累计减值，最低 8。</li>
              <li>萤宝上限 = 段位固定值（Lv.1–5 为 26；Lv.6–10 为 56；Lv.11–15 为 104；Lv.16–20 为 168） + floor((轮数 − 1) ÷ 2)，且至少为玩家上限 + 6；不乘玩家任何数值。</li>
              <li>「一线熄」：双方当前上限 × 70%（向下取整，最低 8），仍保持萤宝上限 ≥ 玩家上限 + 6。</li>
              <li>静心的上限减值本局永久保留（续命后仍在），下一局清零。</li>
              <li>等级 1~20，升下一级需「当前等级 × 50」经验；每局经验 = 本局实际喝下的累计焰度（含续命前，输了也给）。每级玩家上限 +1；Lv.6 起蜡烛可存 2 根；Lv.6 / 11 / 16 进入第 2 / 3 / 4 段位。</li>
            </ul>
          </li>
          <li>
            <h4>四、灯盏与焰度</h4>
            <ul class="rule-sub">
              <li>单盏焰度最低 1；基础范围（含端点整数）：Lv.1–5 为 1~3；Lv.6–10 为 2~8；Lv.11–15 为 4~15；Lv.16–20 为 7~36。</li>
              <li>36 只是基础范围的上限，不是硬封顶：萤火牌与变数的放大 / 追加可超过 36，不设上限。</li>
              <li>段内平分两档、档内均匀随机：淡 1~2 / 烈 3；淡 2~5 / 烈 6~8；淡 4~9 / 烈 10~15；淡 7~21 / 烈 22~36。</li>
              <li>三盏组合：三淡 5%、一烈两淡 45%、两烈一淡 45%、三烈 5%；组合只决定淡 / 烈配比，不产筹码。</li>
              <li>星火盏：每盏 12% 概率（「三叠火」时翻倍，最高 60%）；玩家喝下额外抽 1 张萤火牌。</li>
            </ul>
          </li>
          <li>
            <h4>五、萤火牌</h4>
            <ul class="rule-sub">
              <li>牌池固定 10 张，抽牌按权重独立随机、不缩减；起手 0 张，手牌上限 10 张；静心 Lv.11 前不入池。</li>
              <li>抽牌权重（Lv.11 起即百分比）：观火 18、换盏 16、掀盏 14、移花接木 12、硬扛 12、压焰 10、火上浇油 8、反客为主 5、有难同当 3、静心 2；Lv.11 前静心不在池，其余 9 张按 98 权重等比放大。强度与概率成反比：越常见越偏辅助，越稀有越强。</li>
              <li>抽牌时机：玩家每喝 1 盏抽 1 张；星火盏再 +1；观火 Lv.3、掀盏 Lv.2/3、反客为主 Lv.2/3 额外抽。手牌满 10 张时抽牌作废，不折算筹码。</li>
              <li>出牌条件：玩家可出牌阶段、灼度 ≥ 门槛、已达解锁等级（静心 Lv.11）、<b>同类型卡牌每轮限用 1 次</b>（下一轮 / 续命 / 新局重置）。不满足则锁定不可打出，但仍可点按查看效果。</li>
              <li>操作：把牌拖入亮牌区；无目标牌放下即生效，需选 1 / 2 盏的选满才生效；未选满可拖回或按 Esc 取消，不消耗该牌。</li>
              <li>卡牌效果格式：Lv.1 / Lv.2 / Lv.3（商店可强化）。</li>
              <li><b>观火</b>（门槛 0）：看 3 盏焰度 / 无视「灯火脑雾」 / 看全部并额外抽 1。</li>
              <li><b>换盏</b>（门槛 0）：重发 1 盏 / 新盏焰度 −4 / 新盏焰度 −8（最低 1）。</li>
              <li><b>掀盏</b>（门槛 2）：掀翻 1 盏作废不补发 / 额外抽 1 / 额外抽 2。</li>
              <li><b>移花接木</b>（门槛 4）：交换两盏 / 较低一盏 −5 / 较低一盏 −10（最低 1）。</li>
              <li><b>硬扛</b>（门槛 4）：本回合自己喝下的灼度算 1/2 / 1/3 / 1/4（向下取整）。</li>
              <li><b>压焰</b>（门槛 6）：一盏焰度 −7 / −11 / −16（最低 1）。</li>
              <li><b>火上浇油</b>（门槛 8）：一盏焰度 ×2 / ×3 / ×4（不设上限，可超 36）。</li>
              <li><b>反客为主</b>（门槛 10）：萤宝立刻喝下选中那盏并跳过选盏 / 额外抽 1 / 额外抽 2。</li>
              <li><b>有难同当</b>（门槛 12）：本回合自己的灼度 50% / 65% / 80% 转给萤宝（向下取整）。</li>
              <li><b>静心</b>（门槛 30，Lv.11 解锁）：自身灼度 −15 / −22 / −30，本局上限 −5 / −3 / −2（降上限后若灼度 ≥ 上限则压到上限 −1）。</li>
              <li>本回合增益（硬扛、有难同当、反客为主跳过选盏）只在本杯有效，下一杯重置。</li>
            </ul>
          </li>
          <li>
            <h4>六、筹码与商店</h4>
            <ul class="rule-sub">
              <li>筹码唯一来源：玩家喝下一盏得 floor(该盏焰度 ÷ 6) 枚（向下取整，小数全舍）；其他途径不产筹码。</li>
              <li>商店价格随购买次数按「涨幅」递增，限购用完即售罄。</li>
              <li><b>炼火淬火</b>：18 起，每次 +8，限 3 次 → 本局玩家上限 +5。</li>
              <li><b>强化萤火牌</b>：22 起，每次 +10 → 选一张手牌 +1 级（同名牌共享，最高 Lv.3）。</li>
              <li><b>换一批灯</b>：14 起，每次 +6 → 重发当前这一杯的三盏。</li>
              <li><b>驱散诡计</b>：26 起，每次 +10 → 清除全部变数，萤宝已喝盏数归 0。</li>
              <li><b>添一根蜡烛</b>：16，限 2 根 → 蜡烛 +1，不超过等级存放上限（Lv.1–5 为 1 根，Lv.6 起 2 根）。</li>
            </ul>
          </li>
          <li>
            <h4>七、蜡烛与续命</h4>
            <ul class="rule-sub">
              <li>开局蜡烛 0 根，只能商店购买。</li>
              <li>玩家达到上限且持有蜡烛时自动消耗 1 根，本杯作废并重开。保留：轮数、筹码、牌强化、商店价格进度、累计经验、静心减值；重置：双方灼度、灯盘、变数与「本回合增益」。</li>
              <li>蜡烛为 0 时达到上限才真正判负结算。</li>
            </ul>
          </li>
          <li>
            <h4>八、萤宝的诡计（变数）</h4>
            <ul class="rule-sub">
              <li>萤宝每累计喝 3 盏触发 1 条变数：从未生效的变数中随机 1 条替换主变数。</li>
              <li>变数累计触发满 2 次后，再触发时同时挂上第 2 条（双重梵诡）：此后只轮换主变数，第 2 条保留至被「驱散诡计」清除；第 4 轮起若仍无第 2 条会强制补上。</li>
              <li>变数修正焰度时只保底 1、不设上限。</li>
              <li>亮灯明牌：全部焰度公开。｜萤宝偏心：同熄判玩家胜。</li>
              <li>火势渐旺：新盏焰度 ×1.25（四舍五入）。｜三叠火：新盏焰度 ×1.5（四舍五入），星火盏概率翻倍。｜风助火势：低于本段位烈档下限的新盏，抬到烈档上限的 1.4~2 倍。</li>
              <li>少一盏：灯盘只补 2 盏。｜回火：萤宝喝盏时，你额外承受该盏 30%（向下取整）。</li>
              <li>一线熄：双方上限 ×70%（向下取整，最低 8），仍保持萤宝上限 ≥ 玩家上限 + 6。｜灯火脑雾：观火 Lv.1 只能随机看清 1 盏。</li>
              <li>烈酿：本轮新发三盏中随机一盏的焰度 = floor(萤宝当前灼度 ÷ 2)。</li>
            </ul>
          </li>
          <li>
            <h4>九、金币与好感度</h4>
            <ul class="rule-sub">
              <li>单局金币 = 基础（胜 180 / 同熄 80 / 落败 40） + 轮数 × 8 + 已消耗蜡烛 × 40 + 超燃胜利 60 + 每日前 3 场胜利各 +120（长局与蜡烛补贴胜负均发）。</li>
              <li>好感度：胜 +8；同熄 / 落败 +3（受每日互动额度限制，超额则本次 +0）。</li>
            </ul>
          </li>
        </ol>
        <div class="rules-foot">
          <button class="rules-ok" type="button" @click="rulesOpen = false">知道了</button>
        </div>
      </div>
    </div>

    <!-- 亮牌演出 -->
    <transition name="reveal">
      <div v-if="reveal" class="reveal" @click="onRevealBackdrop">
        <div class="reveal__glow" aria-hidden="true"></div>
        <div ref="revealFxEl" class="reveal__fx" aria-hidden="true"></div>
        <div class="reveal__stage">
          <div class="reveal__cardWrap">
            <div class="reveal__ring" aria-hidden="true"></div>
            <div class="reveal__card">
              <img :src="artOf(reveal.cardId)" :alt="defOf(reveal.cardId).char" />
            </div>
          </div>
          <div class="reveal__title">
            <span class="reveal__eyebrow">萤火牌 · {{ defOf(reveal.cardId).char }} · {{ reveal.mode === 'peek' ? '牌面' : '亮牌' }}</span>
            <span class="reveal__skill">{{ defOf(reveal.cardId).skill }}</span>
            <span class="reveal__sub">{{ revealSub }}</span>
          </div>
        </div>
        <button class="reveal__close" type="button" @click.stop="onRevealBackdrop">{{ reveal.mode === 'peek' ? '点击任意处关闭 · Esc' : '点击任意处继续' }}</button>
      </div>
    </transition>

    <!-- 萤火商店（对饮间隙用筹码消费） -->
    <div v-if="shopOpen" class="shop-mask" @click.self="closeShop">
      <div class="shop-panel">
        <div class="shop-head">
          <div class="shop-title"><i class="fa-solid fa-store"></i> 萤火商店</div>
          <div class="shop-wallet"><i class="fa-solid fa-gem"></i> 筹码 <b>{{ state.chips }}</b></div>
          <button class="shop-close" type="button" aria-label="关闭商店" @click="closeShop"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <p class="shop-sub">喝下灯盏攒筹码，随时逛商店强化自己、换灯或驱散诡计。</p>

        <div v-if="shopMsg" class="shop-msg">{{ shopMsg }}</div>

        <div class="shop-grid">
          <div v-for="item in SPARK_SHOP_ITEMS" :key="item.id" class="shop-item" :class="{ 'is-sold': shopStockOf(item.id) <= 0 }">
            <div class="shop-item__top">
              <i class="fa-solid" :class="item.icon"></i>
              <b>{{ item.name }}</b>
            </div>
            <p class="shop-item__desc">{{ item.desc }}</p>
            <div v-if="item.id === 'cardUp'" class="shop-pick">
              <label>强化手牌：</label>
              <select v-model="shopPickUid" class="shop-select">
                <option v-for="h in state.hand.filter((x) => Game.cardLevelOf(state, x.cardId) < R.cardLevelMax)" :key="h.uid" :value="h.uid">
                  {{ defOf(h.cardId).skill }} Lv.{{ Game.cardLevelOf(state, h.cardId) }} → Lv.{{ Game.cardLevelOf(state, h.cardId) + 1 }}
                </option>
              </select>
            </div>
            <div class="shop-item__foot">
              <span class="shop-price"><i class="fa-solid fa-gem"></i>{{ shopPriceOf(item.id) }}</span>
              <button class="shop-buy" type="button" :disabled="!shopCanBuy(item.id)" @click="doBuy(item.id)">
                {{ shopStockOf(item.id) <= 0 ? '已售罄' : '购买' }}
              </button>
            </div>
          </div>
        </div>
        <div class="shop-foot">
          <button class="shop-go" type="button" @click="shopGoNext"><i class="fa-solid fa-fire"></i>{{ needNextCup ? '逛好了，开下一杯' : '逛好了，继续对饮' }}</button>
        </div>
      </div>
    </div>

    <!-- 结算面板 -->
    <div v-if="result" class="result-mask">
      <div class="result-card" :class="`is-${result.outcome}`">
        <div class="result-mark">
          <i class="fa-solid" :class="result.outcome === 'player_win' ? 'fa-trophy' : result.outcome === 'draw' ? 'fa-scale-balanced' : 'fa-fire'"></i>
        </div>
        <div class="result-eyebrow">萤火火花 · 对局结算</div>
        <h2 class="result-title">{{ result.title }}</h2>
        <p class="result-sub">{{ result.sub }}</p>

        <div class="result-total">
          <span class="result-total__label">本局获得金币</span>
          <b class="result-total__num">+{{ result.gold }}</b>
          <span class="result-total__now"><i class="fa-solid fa-coins"></i> 现有 {{ goldStore.gold }}</span>
        </div>

        <ul class="result-list">
          <li><span>基础金币（{{ result.baseLabel }}）</span><b>+{{ result.base }}</b></li>
          <li><span>长局加成（{{ result.roundCount }} 轮 × {{ reward.roundBonus }}）</span><b>+{{ result.roundBonus }}</b></li>
          <li v-if="result.candleBonus"><span>蜡烛补贴（消耗 {{ result.candlesUsed }} 根 × {{ reward.candleBonus }}）</span><b>+{{ result.candleBonus }}</b></li>
          <li v-if="result.overdrinkBonus"><span>超燃胜利加成</span><b>+{{ result.overdrinkBonus }}</b></li>
          <li v-if="result.bonus"><span>今日前三胜加成</span><b>+{{ result.bonus }}</b></li>
          <li class="is-total"><span>金币合计</span><b>+{{ result.gold }}</b></li>
        </ul>

        <div class="result-gains">
          <div class="result-gain">
            <span class="result-gain__label">经验</span>
            <b class="result-gain__num">+{{ result.expGain }}</b>
            <em class="result-gain__note">
              累计喝下焰度{{ result.levelAfter > result.levelBefore ? ` · 升至 Lv.${result.levelAfter}` : ` · Lv.${result.levelAfter}` }}
            </em>
          </div>
          <div class="result-gain">
            <span class="result-gain__label">萤宝好感度</span>
            <b class="result-gain__num">{{ result.aff > 0 ? `+${result.aff}` : '+0' }}</b>
            <em class="result-gain__note">{{ result.aff > 0 ? '已计入好感度' : '今日互动额度已达上限' }}</em>
          </div>
        </div>

        <div class="result-stats">
          <div class="result-stats__head">本局统计</div>
          <div class="result-stats__grid">
            <div class="result-stat"><b>{{ result.stats.rounds }}</b><span>轮数</span></div>
            <div class="result-stat"><b>{{ result.stats.cardsPlayed }}</b><span>亮牌张数</span></div>
            <div class="result-stat"><b>{{ result.stats.playerDrinks }}</b><span>喝下盏数</span></div>
            <div class="result-stat"><b>{{ result.stats.drunkTotal }}</b><span>累计焰度</span></div>
            <div class="result-stat"><b>{{ result.stats.chipsEarned }}</b><span>获得筹码</span></div>
          </div>
        </div>

        <div class="result-actions">
          <button class="result-btn is-primary" type="button" @click="startGame">再来一局</button>
          <button class="result-btn" type="button" @click="goBack">返回游乐场</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, nextTick, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { goBackOrHome } from '@/utils/nav'
import { useGoldStore } from '@/config/gold'
import { changeAffection } from '@/config/inventory'
import { takeDailyQuota, DAILY_CAPS } from '@/utils/affectionDaily'
import {
  SPARK_RULES as R,
  SPARK_CARDS,
  SPARK_REWARD,
  SPARK_CARD_MAP,
  SPARK_SHOP_ITEMS,
  SPARK_VARIANTS,
  SPARK_LINES,
  SPARK_STORY,
  pickLine,
} from '@/config/fireflySpark'
import * as Game from '@/utils/sparkGame'
import {
  stateOf,
  createFlameStage,
  createRevealStage,
} from '@/utils/sparkFlame'
import SparkCard from '@/components/spark/SparkCard.vue'
import SparkLantern from '@/components/spark/SparkLantern.vue'
import opponentImg from '@/images/game/firefly_yuan.png'
import lightSrc from '@/images/game/fireflySpark/light.png'

const router = useRouter()
const goldStore = useGoldStore()
const goBack = () => goBackOrHome(router)

const reward = SPARK_REWARD
const maxHand = R.handMax
const oppImg = opponentImg
// 临时排版位置（单位 vh，仅本次打开有效，不持久化）
const DEFAULT_OPP_Y = -7
const DEFAULT_CENTER_Y = 27.5
const oppY = ref(DEFAULT_OPP_Y)       // 立绘上下偏移
const centerY = ref(DEFAULT_CENTER_Y) // 灯盘区上下偏移
const posPanelOpen = ref(false)
const resetLayoutPos = () => {
  oppY.value = DEFAULT_OPP_Y
  centerY.value = DEFAULT_CENTER_Y
}

/* ---------------- 卡面素材 ---------------- */
const cardArtFiles = import.meta.glob('../images/game/fireflySpark/card_*', { eager: true, import: 'default' })
const artMap = {}
for (const [p, url] of Object.entries(cardArtFiles)) {
  const m = p.match(/card_([\w.]+)\.(jpe?g|png|webp)$/i)
  if (m) artMap['card_' + m[1]] = url
}
function defOf(cardId) {
  return SPARK_CARD_MAP[cardId] || SPARK_CARD_MAP.walter
}
function artOf(cardId) {
  return artMap[defOf(cardId).art] || ''
}

/* ---------------- 对局状态 ---------------- */
const state = reactive(Game.createSparkState())

const trayEl = ref(null)
const pileEl = ref(null)
const dropZoneEl = ref(null)
const handAreaEl = ref(null)
const revealFxEl = ref(null)

const level = ref(1)
const exp = ref(0)
const busy = ref(false)
const dealing = ref(false)          // 一轮发盏动画：换位舞 + 三盏交换（≥3s，期间不可选盏）
const dealDir = ref('cw')           // 本轮交换方向随机：cw 顺时针（1→2→3→1）/ ccw 逆时针（1→3→2→1）
const shuffling = ref(false)        // 卡牌效果引发的纯换位重排动画（换盏 / 移花接木）
const previewing = ref(false)       // 发盏后先展示这一局三盏的焰度
const waitNext = ref(false)         // 这一杯已结束，等玩家点「下一杯」再发盏
const selectedUid = ref(null)       // 玩家已点选、等待「揭晓」的灯盏 uid（选好后仍可打牌）
const targetCard = ref(null)        // { handItem, def, picks: [] }
const reveal = ref(null)            // { cardId, handUid, mode: 'auto' | 'peek' }
const shopOpen = ref(false)         // 对饮间隙的「萤火商店」弹层
const rulesOpen = ref(false)        // 右上角「规则」按钮打开的规则说明弹层
const shopPickUid = ref(null)       // 强化萤火牌时选中的手牌 uid
const shopMsg = ref('')
const result = ref(null)
const bubbleText = ref('')
const log = ref([])
const oppReaction = ref('')
const oppHit = ref(false)
const selfHit = ref(false)
const dailyWins = ref(0)

// 右侧亮牌区已放下的卡牌：status = 'pending' 待选目标（可拖回手牌）/ 'played' 已打出（固定不动）
const placedCards = ref([])

// 拖拽状态：{ kind: 'hand' | 'placed', item, x, y, originX, originY, active }
const drag = ref(null)
const dragActiveOverZone = ref(false)
const dragOverHand = ref(false)
const denyUid = ref(null)
let denyTimer = 0
let dealTimer = 0
let dealResolve = null
let shuffleTimer = 0
let roundFlowSeq = 0
let previewTimer = 0
let previewResolve = null
const EXCHANGE_ANIM_MS = 3200 // 三盏交换位置（三盏各自落到新位）
const DEAL_ANIM_MS = 3300 + EXCHANGE_ANIM_MS // 换位舞 3.3s + 三盏交换 3.2s = 6.5s（与 CSS .is-dealing 6.5s 对齐）
const SHUFFLE_ANIM_MS = 3300 // 纯换位重排（与 CSS .is-shuffling 3.3s 对齐）
const PREVIEW_MS = 1900      // 发盏后展示焰度的时长
const PLACED_W = 88
const PLACED_H = 132

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pctNum = (v, max) => Math.min(100, Math.round((v / Math.max(1, max)) * 100))

const isKnown = (l) => Game.knownOf(l)
const HIDDEN_FIRE = 46
// 动画 / 展示期间锁住一切操作
const animating = computed(() => dealing.value || shuffling.value || previewing.value)
// 展示阶段（previewing）把三盏的真实焰度亮出来；
// 动画期间（换位舞/交换/卡牌换盏）即使 known/pub 为真（观火、明牌变数）也一律隐藏，
// 避免焰度在播放动画时直接显示出来，也杜绝靠动画轨迹对应焰度作弊
const valueShown = (l) => previewing.value || (!animating.value && isKnown(l))
const displayFire = (l) => (valueShown(l) ? l.value : HIDDEN_FIRE)
// 蜡烛存放上限（等级决定；默认 0 根，须在商店购买）
const candleCap = computed(() => Game.candleCapOf(level.value))
// 当前等级所在段位（决定萤宝固定上限与灯盏淡/烈档位）
const stageInfo = computed(() => Game.stageOf(level.value))
// 玩家基础上限（未计商店淬火与静心）
const playerBaseMax = computed(() => R.burnMax + (level.value - 1) * R.burnPerLevel)
// 当前等级升级所需经验（与 gainExp 的 level*expPerLevel 一致），满级显示 100%
const expNeed = computed(() => level.value * R.expPerLevel)
const expPct = computed(() => level.value >= R.levelMax ? 100 : Math.min(100, Math.round((exp.value / expNeed.value) * 100)))
// 当前生效的变数列表（主 + 双重梵诡第二条）
const activeVariants = computed(() => Game.activeVariantIds(state).map((id) =>
  SPARK_VARIANTS.find((v) => v.id === id),
).filter(Boolean))
// 亮牌 / 查看牌面时显示的副标题：灼度要求 + 解锁条件 + 当前等级效果（锁定的牌也能看清效果）
const revealSub = computed(() => {
  const r = reveal.value
  if (!r) return ''
  const def = defOf(r.cardId)
  const h = state.hand.find((x) => x.uid === r.handUid)
  const lv = Math.min(R.cardLevelMax, Math.max(1, h?.level || Game.cardLevelOf(state, def.id)))
  const eff = def.upgrades?.[lv - 1] || def.hint
  const parts = [`灼度要求 ${def.cost}`]
  const lock = Game.unlockLockOf(state, def)
  if (lock) parts.push(`${lock} 前仅可查看`)
  if (Game.cardUsedThisRound(state, def.id)) parts.push('同类型牌本轮已使用（每轮限用 1 次）')
  parts.push(`Lv.${lv} 效果：${eff}`)
  return parts.join(' · ')
})

/* ---------------- 灼度显示：数字滚动增长动画 ---------------- */
const shownBurn = reactive({ self: 0, opp: 0 })
const burnPulse = reactive({ self: false, opp: false })
const burnAnim = { self: null, opp: null }
let burnRaf = 0
const BURN_TWEEN_MS = 720

function burnStep(ts) {
  let any = false
  for (const who of ['self', 'opp']) {
    const a = burnAnim[who]
    if (!a) continue
    const t = Math.min(1, (ts - a.start) / BURN_TWEEN_MS)
    const e = 1 - Math.pow(1 - t, 3)
    shownBurn[who] = Math.round(a.from + (a.to - a.from) * e)
    if (t >= 1) {
      shownBurn[who] = a.to
      burnAnim[who] = null
      burnPulse[who] = false
    } else {
      any = true
    }
  }
  burnRaf = any ? requestAnimationFrame(burnStep) : 0
}

function setBurnDisplay(self, opp, { instant = false } = {}) {
  if (instant) {
    burnAnim.self = null
    burnAnim.opp = null
    shownBurn.self = self
    shownBurn.opp = opp
    burnPulse.self = false
    burnPulse.opp = false
    return
  }
  const now = performance.now()
  let any = false
  for (const [who, to] of [['self', self], ['opp', opp]]) {
    if (shownBurn[who] === to) continue
    burnAnim[who] = { from: shownBurn[who], to, start: now }
    if (burnPulse[who]) {
      burnPulse[who] = false
      requestAnimationFrame(() => { if (burnAnim[who]) burnPulse[who] = true })
    } else {
      burnPulse[who] = true
    }
    any = true
  }
  if (any && !burnRaf) burnRaf = requestAnimationFrame(burnStep)
}

watch(() => [state.playerBurn, state.oppBurn], ([p, o]) => setBurnDisplay(p, o))

function burnTagOf(which) {
  if (which === 'opp') {
    if (state.oppBurn >= state.oppMax + R.overdrinkMargin) return '超燃'
    if (state.oppBurn >= state.oppMax) return '已熄灭'
    return ''
  }
  if (state.playerBurn >= state.playerMax + R.overdrinkMargin) return '超燃'
  if (state.playerBurn >= state.playerMax) return '已熄灭'
  if (state.playerMax < state.baseMax) return `上限 ${state.playerMax}`
  return ''
}

/* ---------------- 手牌扇形排布 ---------------- */
function fanStyle(i, n) {
  if (n < 3) return { zIndex: i + 1 }
  const mid = (n - 1) / 2
  const step = n >= 9 ? 4.6 : n >= 7 ? 5.6 : 6.6
  const rot = (i - mid) * step
  const pull = Math.min(30, Math.max(0, (n - 4) * 4.2))
  return {
    '--fan-rot': `${rot.toFixed(2)}deg`,
    '--fan-pull': `${pull.toFixed(1)}px`,
    zIndex: i + 1,
  }
}

const pendingPlaced = computed(() => placedCards.value.some((c) => c.status === 'pending'))

/* ---------------- 等级存档 ---------------- */
function loadLevel() {
  try {
    const raw = JSON.parse(localStorage.getItem('spark_level') || 'null')
    level.value = Math.min(R.levelMax, Math.max(1, Number(raw?.level) || 1))
    exp.value = Math.max(0, Number(raw?.exp) || 0)
  } catch (e) {
    level.value = 1
    exp.value = 0
  }
}
function gainExp(amount) {
  if (amount <= 0) return
  exp.value += amount
  while (level.value < R.levelMax && exp.value >= level.value * R.expPerLevel) {
    exp.value -= level.value * R.expPerLevel
    level.value += 1
  }
  if (level.value >= R.levelMax) exp.value = Math.min(exp.value, R.levelMax * R.expPerLevel)
  try {
    localStorage.setItem('spark_level', JSON.stringify({ level: level.value, exp: exp.value }))
  } catch (e) { /* 忽略 */ }
}

/* ---------------- 气泡 / 日志 ---------------- */
let bubbleTimer = 0
function say(text, ms = 4600) {
  if (!text) return
  bubbleText.value = text
  clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => {
    if (bubbleText.value === text) bubbleText.value = ''
  }, ms)
}

let logSeq = 0
function pushLog(text, tone = 'info') {
  if (!text) return
  log.value.unshift({ id: ++logSeq, text, tone })
  if (log.value.length > 4) log.value.length = 4
}

let reactTimer = 0
function reactOpp(kind, hit = false) {
  oppReaction.value = kind
  if (hit) {
    oppHit.value = false
    nextTick(() => { oppHit.value = true })
    setTimeout(() => { oppHit.value = false }, 520)
  }
  clearTimeout(reactTimer)
  reactTimer = setTimeout(() => { oppReaction.value = '' }, 720)
}

function flashSelf() {
  selfHit.value = false
  nextTick(() => { selfHit.value = true })
  setTimeout(() => { selfHit.value = false }, 520)
}

/* ---------------- 提示文案 ---------------- */
const targetPrompt = computed(() => {
  const tc = targetCard.value
  if (!tc) return ''
  if (tc.def.targets === 1) return `「${tc.def.skill}」：点一盏灯盏作为目标`
  return `「${tc.def.skill}」：再点第 ${tc.picks.length + 1} 盏灯盏（共 2 盏）`
})

const phaseHint = computed(() => {
  if (previewing.value) return ''
  if (dealing.value) return '灯盏正在换位、三盏交换…'
  if (shuffling.value) return '灯盏正在重新换位…'
  if (state.phase === 'opponent') return '萤宝正在挑灯盏…'
  if (state.phase === 'over') return '本局结束'
  if (busy.value) return '结算中…'
  if (targetCard.value) return targetPrompt.value
  if (state.playerBurn >= state.playerMax) return '你已熄灭'
  return '点一盏灯盏选中 · 点手牌看详情 · 拖牌到亮牌区打出'
})

// 可出牌时间段：玩家回合、非结算、非展示/动画、非等待下一杯、非选目标中
const canPlayCards = computed(() =>
  state.phase === 'player' && !busy.value && !animating.value && !waitNext.value && !targetCard.value && !result.value,
)

// 这一杯已经喝完（或灯盘已空）→ 需要玩家点「下一杯」才会重新发盏
const needNextCup = computed(() =>
  state.phase === 'player' && !busy.value && !animating.value && !targetCard.value && selectedUid.value == null &&
  (waitNext.value || state.lanterns.length === 0),
)

const canPickLantern = computed(() => {
  if (state.phase !== 'player' || busy.value || animating.value) return false
  if (targetCard.value) return true
  if (waitNext.value) return false
  return state.lanterns.length > 0
})

function handCardState(h) {
  if (targetCard.value && targetCard.value.handItem.uid === h.uid) return 'selected'
  const def = defOf(h.cardId)
  if (Game.unlockLockOf(state, def)) return 'locked'
  if (Game.cardUsedThisRound(state, def.id)) return 'locked'
  if (state.playerBurn < def.cost) return 'locked'
  return 'ready'
}
// 手牌锁定角标：等级未解锁优先显示「Lv.11 解锁」，其次「本轮已用」，否则显示灼度要求
function cardLockText(h) {
  const def = defOf(h.cardId)
  return Game.unlockLockOf(state, def)
    || (Game.cardUsedThisRound(state, def.id) ? '本轮已用' : `灼度 ≥ ${def.cost}`)
}

/* ---------------- 每日胜场 ---------------- */
function loadDailyWins() {
  try {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const raw = JSON.parse(localStorage.getItem('spark_daily_wins') || 'null')
    dailyWins.value = raw && raw.date === today ? Number(raw.wins) || 0 : 0
  } catch (e) {
    dailyWins.value = 0
  }
}

function saveDailyWins() {
  try {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    localStorage.setItem('spark_daily_wins', JSON.stringify({ date: today, wins: dailyWins.value }))
  } catch (e) { /* 忽略 */ }
}

/* ---------------- 灯盏动画：先展示三盏焰度 → 换位 + 三盏之间交换 ---------------- */
function cancelRoundFlow() {
  roundFlowSeq += 1
  clearTimeout(previewTimer)
  previewTimer = 0
  const pr = previewResolve
  previewResolve = null
  if (pr) pr()
  clearTimeout(dealTimer)
  dealTimer = 0
  previewing.value = false
  dealing.value = false
  const done = dealResolve
  dealResolve = null
  if (done) done(false)
}

// 交换段只是视觉表演：动画方向仅决定 DOM 落点顺序（避免动画结束时跳变），
// 三盏的焰度与动画完全不绑定，另由 shuffleLanternValues() 独立随机重排。
function permuteAfterExchange(dir) {
  if (state.lanterns.length !== 3) return
  const [a, b, c] = state.lanterns
  if (dir === 'ccw') state.lanterns.splice(0, 3, b, c, a)
  else state.lanterns.splice(0, 3, c, a, b)
}

// 焰度单独随机重排（Fisher-Yates 洗牌）：与动画方向、轨迹完全无关。
// 展示焰度收起后调用，把 value / 星火盏 / 公开与已知状态重新分配到三盏上，
// 这样「记住最低焰度那一盏 + 追动画轨迹」也无法推断结果。
function shuffleLanternValues(rng = Math.random) {
  const lamps = state.lanterns
  if (lamps.length < 2) return
  const payloads = lamps.map((l) => ({
    value: l.value,
    special: l.special,
    pub: l.pub,
    known: l.known,
    est: l.est,
  }))
  for (let i = payloads.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = payloads[i]
    payloads[i] = payloads[j]
    payloads[j] = t
  }
  lamps.forEach((l, i) => Object.assign(l, payloads[i]))
}

// 一轮发盏：① 亮出这一局三盏的真实焰度，看完收起；② 播放灯盏换位舞 + 三盏交换动画（纯视觉）；
// ③ 动画结束后用独立程序随机重排焰度，与动画不绑定
async function playRoundDealFlow() {
  cancelRoundFlow()
  clearTimeout(shuffleTimer)
  shuffleTimer = 0
  shuffling.value = false
  const seq = roundFlowSeq
  const withExchange = state.lanterns.length === 3

  // ① 焰度展示
  previewing.value = true
  syncFlame()
  await new Promise((resolve) => {
    previewResolve = resolve
    previewTimer = setTimeout(() => {
      previewTimer = 0
      previewResolve = null
      resolve()
    }, PREVIEW_MS)
  })
  if (seq !== roundFlowSeq) return false
  previewing.value = false

  // ② 换位舞 + 交换（纯视觉，方向每轮随机；结束后焰度另由程序独立洗牌）
  const dir = Math.random() < 0.5 ? 'cw' : 'ccw'
  dealDir.value = dir
  const animMs = withExchange ? DEAL_ANIM_MS : SHUFFLE_ANIM_MS
  // 与 previewing 结束无缝衔接，避免中间出现 animating=false 的空档帧导致焰度闪现/可点
  if (withExchange) dealing.value = true
  else shuffling.value = true
  const finished = await new Promise((resolve) => {
    dealResolve = resolve
    dealTimer = setTimeout(() => {
      dealTimer = 0
      if (seq !== roundFlowSeq) return
      if (withExchange) {
        dealing.value = false
        permuteAfterExchange(dir)
      } else {
        shuffling.value = false
      }
      // 焰度单独随机排序，与动画方向/轨迹解耦
      shuffleLanternValues(Math.random)
      const done = dealResolve
      dealResolve = null
      if (done) done(true)
      syncFlame()
    }, animMs)
    nextTick(syncFlame)
  })
  return finished
}

// 卡牌效果（换盏 / 移花接木）引发的纯换位重排动画：不展示焰度、不交换位置
function triggerShuffleAnim() {
  shuffling.value = false
  clearTimeout(shuffleTimer)
  shuffleTimer = setTimeout(() => {
    shuffleTimer = 0
    shuffling.value = false
    syncFlame()
  }, SHUFFLE_ANIM_MS)
  nextTick(() => {
    if (!shuffleTimer) return
    shuffling.value = true
    syncFlame()
  })
}

/* ---------------- 开局 / 回合 ---------------- */
function resetUi() {
  closeReveal()
  targetCard.value = null
  selectedUid.value = null
  busy.value = false
  waitNext.value = false
  cancelRoundFlow()
  clearTimeout(shuffleTimer)
  shuffleTimer = 0
  shuffling.value = false
  result.value = null
  shopOpen.value = false
  rulesOpen.value = false
  shopPickUid.value = null
  shopMsg.value = ''
  log.value = []
  placedCards.value = []
  cleanupDrag()
  setBurnDisplay(0, 0, { instant: true })
}

/* ---------------- 开场剧情（点「好吧，开盏」后播放；文字 + 程序化光效 + 静态图 CSS 动效） ---------------- */
const storyOpen = ref(false)
const storyIdx = ref(0)       // 当前句下标（SPARK_STORY）
const storyLen = ref(0)       // 打字机已显示字数
const storyReply = ref(null)  // 选项回应（临时台词，播完点一下进入下一句）
const storyExit = ref(false)  // 选中的选项带 exit: true → 读完 reply 后退出小游戏
const storyStep = computed(() => SPARK_STORY[storyIdx.value] || null)
const storyScene = computed(() => storyStep.value?.scene || 'lanterns')
const storyWho = computed(() => (storyReply.value != null ? '流萤' : (storyStep.value?.who || '')))
const storyFullText = computed(() => (storyReply.value != null ? storyReply.value : (storyStep.value?.text || '')))
const storyTypedText = computed(() => storyFullText.value.slice(0, storyLen.value))
const storyTyped = computed(() => storyLen.value >= storyFullText.value.length)
const storyChoices = computed(() => (storyTyped.value && storyReply.value == null ? (storyStep.value?.choice || []) : []))
// 开发者留言卡：把当前连续 card 句累积显示（当前句按打字机进度截断）
const storyNoteLines = computed(() => {
  const out = []
  let start = storyIdx.value
  while (start > 0 && SPARK_STORY[start - 1]?.card) start -= 1
  for (let i = start; i <= storyIdx.value; i++) {
    const st = SPARK_STORY[i]
    if (!st?.card) break
    out.push(i === storyIdx.value ? storyTypedText.value : st.text)
  }
  return out
})
// 三盏灯与展示用萤火牌（全部复用已有静态图：light.png 与 10 张角色立绘卡）
const storyLamps = [{ img: lightSrc }, { img: lightSrc }, { img: lightSrc }]
const storyShowCards = ['walter', 'ji', 'yinlang999'].map((id) => SPARK_CARD_MAP[id]).filter(Boolean)

let storyTimer = 0
const STORY_TYPE_MS = 34
function stopStoryTyping() {
  if (storyTimer) clearInterval(storyTimer)
  storyTimer = 0
}
function startStoryTyping() {
  stopStoryTyping()
  storyLen.value = 0
  const full = storyFullText.value
  if (!full) return
  storyTimer = setInterval(() => {
    if (storyLen.value >= full.length) { stopStoryTyping(); return }
    storyLen.value += 1
  }, STORY_TYPE_MS)
}
function openStory() {
  stopStoryTyping()
  storyReply.value = null
  storyExit.value = false
  storyIdx.value = 0
  storyOpen.value = true
  startStoryTyping()
}
function advanceStory() {
  if (!storyOpen.value) return
  if (!storyTyped.value) {
    // 打字中 → 先补全当前句
    stopStoryTyping()
    storyLen.value = storyFullText.value.length
    return
  }
  const st = storyStep.value
  if (!st) return
  if (storyChoices.value.length) return // 等玩家选
  if (st.final) return                 // 终幕等按钮
  if (storyReply.value != null) {
    // 「还没有」这类选项：读完 reply 后直接退出小游戏（与开场「拒绝」同一出口）
    if (storyExit.value) {
      closeStory()
      refuseInvite()
      return
    }
    storyReply.value = null
  }
  storyIdx.value += 1
  startStoryTyping()
}
function pickStoryChoice(opt) {
  storyReply.value = opt?.reply || ''
  storyExit.value = !!opt?.exit
  startStoryTyping()
}
function closeStory() {
  stopStoryTyping()
  storyOpen.value = false
  storyIdx.value = 0
  storyLen.value = 0
  storyReply.value = null
  storyExit.value = false
}
function skipStory() {
  closeStory()
  startGame()
}
function finishStory() {
  closeStory()
  startGame()
}

function startGame() {
  beginMatch()
}

function logCombo() {
  const c = state.combo
  if (c) pushLog(`本轮灯盏组合「${c.label}」`, 'card')
}

function beginMatch() {
  resetUi()
  loadDailyWins()
  Game.startGame(state, Math.random, { level: level.value })
  pushLog(`开杯！蜡烛 ${state.candles} 根（默认 0 根，须在商店购买）`, 'round')
  logCombo()
  say(pickLine(SPARK_LINES.greet))
  reactOpp('nod')
  playRoundDealFlow()
}

function refuseInvite() {
  ElMessage.info(pickLine(SPARK_LINES.refuse))
  goBack()
}

async function beginNextRound() {
  if (targetCard.value) {
    removePendingPlaced(targetCard.value.handItem.uid)
    targetCard.value = null
  }
  selectedUid.value = null
  waitNext.value = false
  const nr = Game.nextRound(state, Math.random)
  pushLog(`第 ${state.round} 轮 · 先亮焰度，再换位交换`, 'round')
  logCombo()
  if (nr.doubleAdded && state.variant2) {
    pushLog(`双重梵诡叠加：${state.variant2.name} —— ${state.variant2.desc}`, 'variant')
    say(pickLine(SPARK_LINES.variant))
  }
  await playRoundDealFlow()
}

// 「下一杯」按钮：等玩家点了才重新发盏（先展示焰度，再播换位交换动画）
async function goNextCup() {
  if (state.phase !== 'player' || busy.value || animating.value || targetCard.value) return
  if (!waitNext.value && state.lanterns.length > 0) return
  busy.value = true
  await beginNextRound()
  busy.value = false
}

/* ---------------- 鼠标点灯盏：先选中，点「揭晓」才喝下 ---------------- */
function onLanternPick(i) {
  if (state.phase === 'idle' || state.phase === 'over') return
  if (animating.value) return
  if (targetCard.value) {
    pickTarget(i)
    return
  }
  if (busy.value || waitNext.value || state.phase !== 'player') return
  const lantern = state.lanterns[i]
  if (!lantern) return
  // 点灯盏只做选中（可再点取消或改选），按下「揭晓」前仍可打牌
  selectedUid.value = selectedUid.value === lantern.uid ? null : lantern.uid
}

function revealSelected() {
  if (busy.value || animating.value || state.phase !== 'player' || selectedUid.value == null) return
  const idx = state.lanterns.findIndex((l) => l.uid === selectedUid.value)
  if (idx < 0) {
    selectedUid.value = null
    return
  }
  doSelfDrink(idx)
}

function pickTarget(i) {
  const tc = targetCard.value
  if (!tc) return
  if (tc.picks.includes(i)) {
    tc.picks = tc.picks.filter((x) => x !== i)
    return
  }
  if (tc.picks.length >= tc.def.targets) return
  tc.picks.push(i)
  if (tc.picks.length >= tc.def.targets) {
    const handItem = tc.handItem
    const picks = [...tc.picks]
    targetCard.value = null
    applyCard(handItem, picks)
  }
}

function cancelTarget() {
  const tc = targetCard.value
  targetCard.value = null
  if (!tc) return
  const i = placedCards.value.findIndex((c) => c.uid === tc.handItem.uid && c.status === 'pending')
  if (i >= 0) placedCards.value.splice(i, 1)
  pushLog(`收回「${tc.def.skill}」到手牌`, 'card')
}

/* ---------------- 玩家自己喝一盏 ---------------- */
async function doSelfDrink(idx) {
  if (busy.value || state.phase !== 'player') return
  const lantern = state.lanterns[idx]
  if (!lantern) return
  busy.value = true
  targetCard.value = null
  selectedUid.value = null

  const res = Game.playerDrinks(state, idx, Math.random)
  logPlayerDrink('自燃', res)
  if (res.gain >= 40) say(pickLine(SPARK_LINES.highBurn))
  flashSelf()
  if (res.gain >= 25) reactOpp('nod')

  await settleAfterPlayerAction()
}

function logPlayerDrink(verb, res) {
  let line = `${verb}：喝下焰度 ${res.lantern.value} 的灯盏`
  if (res.halved) line += '（硬扛：只算一半）'
  if (res.transferred) line += `（有难同当：转给萤宝 ${res.transferred}）`
  pushLog(line, 'self')
  if (res.lantern.special) pushLog('星火盏：额外抽 1 张萤火牌', 'variant')
  pushLog(`获得萤火筹码 +${res.chipsGain}（唯一来源：floor(焰度 ${res.lantern.value} ÷ ${R.chipsDivisor})，现有 ${state.chips}）`, 'card')
  if (res.drawn) pushLog(`抽到萤火牌「${defOf(res.drawn.cardId).skill}」`, 'card')
  if (res.extra) pushLog(`星火盏再抽到「${defOf(res.extra.cardId).skill}」`, 'card')
  if (res.overflow) pushLog(`手牌已满（${maxHand} 张）：${res.overflow} 次抽牌作废`, 'warn')
}

async function settleAfterPlayerAction() {
  await sleep(460)
  if (finishIfEnded()) {
    busy.value = false
    return
  }
  if (state.lanterns.length === 0) {
    waitNext.value = true
    busy.value = false
    return
  }

  state.phase = 'opponent'
  await sleep(620)
  const pick = Game.aiPick(state, Math.random)
  if (!pick) {
    waitNext.value = true
    busy.value = false
    return
  }
  const res = Game.oppDrinks(state, pick.idx, Math.random)
  pushLog(`萤宝自饮：喝下焰度 ${res.gain} 的灯盏` + (res.backfire ? `（回火：你也受到 ${res.backfire}）` : ''), 'opp')
  if (res.backfire) flashSelf()
  say(pickLine(res.gain >= 60 ? SPARK_LINES.selfHigh : SPARK_LINES.self))
  reactOpp(res.gain >= 60 ? 'shake' : 'sip', res.gain >= 30)
  if (res.lantern.special) pushLog('萤宝喝到了星火盏', 'variant')
  if (res.variantChanged) notifyVariant(res.variant)

  nextTick(syncFlame)
  await sleep(620)
  if (finishIfEnded()) {
    busy.value = false
    return
  }
  // 不再自动开下一杯：停下来等玩家点「下一杯」
  state.phase = 'player'
  waitNext.value = true
  busy.value = false
}

function notifyVariant(variant) {
  if (!variant) return
  pushLog(`萤火变数：${variant.name} —— ${variant.desc}`, 'variant')
  if (state.variant2) {
    pushLog(`双重梵诡叠加：${state.variant2.name} —— ${state.variant2.desc}`, 'variant')
  }
  say(pickLine(SPARK_LINES.variant))
  reactOpp('nod')
}

/* ---------------- 局内萤火商店 ---------------- */
// 对饮间隙随时可逛：非结算、非展示/动画、非选目标、非已选盏待揭晓
const canOpenShop = computed(() =>
  state.phase === 'player' && !busy.value && !animating.value && !targetCard.value &&
  selectedUid.value == null && !result.value,
)
function openShop() {
  if (!canOpenShop.value) return
  shopMsg.value = ''
  // 默认选中第一张未满级的手牌，方便直接强化
  const cand = state.hand.find((h) => Game.cardLevelOf(state, h.cardId) < R.cardLevelMax)
  shopPickUid.value = cand ? cand.uid : null
  shopOpen.value = true
}
function closeShop() {
  shopOpen.value = false
  shopMsg.value = ''
}
function shopGoNext() {
  const goNext = needNextCup.value
  closeShop()
  if (goNext) goNextCup()
}
function shopPriceOf(itemId) {
  return Game.shopPrice(state, itemId)
}
function shopStockOf(itemId) {
  return Game.shopStockLeft(state, itemId)
}
function shopCanBuy(itemId) {
  if (shopStockOf(itemId) <= 0 || state.chips < shopPriceOf(itemId)) return false
  if (itemId === 'candle' && state.candles >= candleCap.value) return false
  if (itemId === 'cardUp') {
    return state.hand.some((h) => Game.cardLevelOf(state, h.cardId) < R.cardLevelMax)
  }
  return true
}
function doBuy(itemId) {
  const payload = itemId === 'cardUp' ? { handUid: shopPickUid.value } : {}
  const res = Game.buyShopItem(state, itemId, payload, Math.random)
  shopMsg.value = res.ok ? `已购买：${res.msg}（−${res.price} 筹码）` : (res.error || '购买失败')
  if (res.ok) {
    pushLog(`萤火商店：${res.msg}`, 'card')
    nextTick(syncFlame)
    const cand = state.hand.find((h) => Game.cardLevelOf(state, h.cardId) < R.cardLevelMax)
    shopPickUid.value = cand ? cand.uid : null
  }
}

/* ---------------- 手牌：点按看详情 / 拖入亮牌区 / 亮牌区待选牌拖回手牌 ---------------- */
function denyCard(uid) {
  denyUid.value = null
  nextTick(() => {
    denyUid.value = uid
    clearTimeout(denyTimer)
    denyTimer = setTimeout(() => { denyUid.value = null }, 400)
  })
}

function isOverZone(x, y) {
  const r = dropZoneEl.value?.getBoundingClientRect()
  return !!(r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
}

function isOverHand(x, y) {
  const r = handAreaEl.value?.getBoundingClientRect()
  return !!(r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
}

function addDragListeners() {
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragUp)
  window.addEventListener('pointercancel', cleanupDrag)
}

function onCardPointerDown(e, h) {
  if (e.button !== undefined && e.button !== 0) return
  if (result.value || reveal.value) return
  if (state.phase === 'idle' || state.phase === 'over') return
  drag.value = {
    kind: 'hand',
    item: h,
    canDrag: canPlayCards.value,
    denied: false,
    x: e.clientX,
    y: e.clientY,
    originX: e.clientX,
    originY: e.clientY,
    active: false,
  }
  addDragListeners()
}

// 亮牌区里「还没打出」的牌（待选目标）可以拖回手牌区收回
function onPlacedPointerDown(e, c) {
  if (c.status !== 'pending') return
  if (e.button !== undefined && e.button !== 0) return
  if (reveal.value) return
  drag.value = {
    kind: 'placed',
    item: c,
    x: e.clientX,
    y: e.clientY,
    originX: e.clientX,
    originY: e.clientY,
    active: false,
  }
  addDragListeners()
}

function onDragMove(e) {
  const d = drag.value
  if (!d) return
  d.x = e.clientX
  d.y = e.clientY
  if (!d.active && !d.denied && Math.hypot(e.clientX - d.originX, e.clientY - d.originY) > 8) {
    if (d.kind === 'hand') {
      // 当前阶段不可出牌（动画/对手回合/待开下一杯等）：不进入拖拽，松手仍按点按查看效果
      if (d.canDrag === false) return
      const def = defOf(d.item.cardId)
      const unlockLock = Game.unlockLockOf(state, def)
      if (unlockLock) {
        // 等级未解锁（静心 Lv.11）：拖不动，抖一下并提示；松手仍可查看卡牌效果
        d.denied = true
        denyCard(d.item.uid)
        ElMessage.warning(`「${def.skill}」尚未解锁：${unlockLock}`)
        return
      }
      if (Game.cardUsedThisRound(state, def.id)) {
        // 同类型卡牌每轮限用 1 次：本轮已用过，拖不动，抖一下提示；松手仍可查看效果
        d.denied = true
        denyCard(d.item.uid)
        ElMessage.warning(`同类型卡牌每轮限用一次：「${def.skill}」本轮已使用`)
        return
      }
      if (state.playerBurn < def.cost) {
        // 灼度不足：拖不动，抖一下提示；松手仍可查看卡牌效果
        d.denied = true
        denyCard(d.item.uid)
        return
      }
    }
    d.active = true
  }
  if (d.kind === 'hand') {
    dragActiveOverZone.value = d.active && isOverZone(e.clientX, e.clientY)
    dragOverHand.value = false
  } else {
    dragActiveOverZone.value = false
    dragOverHand.value = d.active && isOverHand(e.clientX, e.clientY)
  }
}

function onDragUp(e) {
  const d = drag.value
  const overZone = isOverZone(e.clientX, e.clientY)
  const overHand = isOverHand(e.clientX, e.clientY)
  cleanupDrag()
  if (!d) return
  if (d.kind === 'placed') {
    if (d.active && overHand) returnPlacedToHand(d.item)
    return
  }
  if (!d.active) {
    // 没有拖动 → 视为点击，查看这张手牌的详细效果
    inspectCard(d.item)
    return
  }
  if (!overZone) return
  onCardDroppedInZone(d.item, e.clientX, e.clientY)
}

function cleanupDrag() {
  drag.value = null
  dragActiveOverZone.value = false
  dragOverHand.value = false
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragUp)
  window.removeEventListener('pointercancel', cleanupDrag)
}

function onCardDroppedInZone(handItem, clientX, clientY) {
  if (!canPlayCards.value) return
  const def = defOf(handItem.cardId)
  const unlockLock = Game.unlockLockOf(state, def)
  if (unlockLock) {
    denyCard(handItem.uid)
    ElMessage.warning(`「${def.skill}」尚未解锁：${unlockLock}`)
    return
  }
  if (Game.cardUsedThisRound(state, def.id)) {
    denyCard(handItem.uid)
    ElMessage.warning(`同类型卡牌每轮限用一次：「${def.skill}」本轮已使用`)
    return
  }
  if (state.playerBurn < def.cost) {
    denyCard(handItem.uid)
    return
  }
  // 卡牌放进亮牌区后按放下坐标固定陈列；已打出的不再变动，待选目标的可以拖回手牌
  const r = dropZoneEl.value.getBoundingClientRect()
  placedCards.value.push({
    uid: handItem.uid,
    cardId: handItem.cardId,
    x: Math.max(4, Math.min(r.width - PLACED_W - 4, clientX - r.left - PLACED_W / 2)),
    y: Math.max(34, Math.min(r.height - PLACED_H - 4, clientY - r.top - PLACED_H / 2)),
    status: def.targets === 0 ? 'played' : 'pending',
  })
  if (def.targets === 0) {
    applyCard(handItem, [])
  } else {
    openReveal({ cardId: handItem.cardId, handUid: handItem.uid, mode: 'auto' })
    targetCard.value = { handItem, def, picks: [] }
  }
}

function returnPlacedToHand(c) {
  const i = placedCards.value.findIndex((x) => x.uid === c.uid)
  if (i >= 0) placedCards.value.splice(i, 1)
  if (targetCard.value && targetCard.value.handItem.uid === c.uid) targetCard.value = null
  pushLog(`收回「${defOf(c.cardId).skill}」到手牌`, 'card')
}

// 点击手牌 → 弹出牌面查看这张牌的详细效果（不打出）
function inspectCard(h) {
  if (!h || result.value || reveal.value) return
  if (state.phase === 'idle' || state.phase === 'over') return
  openReveal({ cardId: h.cardId, handUid: h.uid, mode: 'peek' })
}

/* ---------------- 抽牌飞入动画：从牌堆飞到手牌对应位置 ---------------- */
function onCardEnter(el, done) {
  const pile = pileEl.value?.getBoundingClientRect()
  const to = el.getBoundingClientRect()
  if (!pile || !to.width) return done()
  const dx = pile.left + pile.width / 2 - (to.left + to.width / 2)
  const dy = pile.top + pile.height / 2 - (to.top + to.height / 2)
  el.style.transition = 'none'
  el.style.opacity = '0'
  el.style.transform = `translate(${dx}px, ${dy}px) scale(0.32) rotate(-10deg)`
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.style.transition = 'transform 0.52s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.38s ease'
      el.style.transform = ''
      el.style.opacity = ''
      setTimeout(done, 540)
    })
  })
}

/* ---------------- 打出卡牌效果 ---------------- */
function removePendingPlaced(uid) {
  const i = placedCards.value.findIndex((c) => c.uid === uid && c.status === 'pending')
  if (i >= 0) placedCards.value.splice(i, 1)
}

function markPlacedPlayed(uid) {
  const pc = placedCards.value.find((c) => c.uid === uid)
  if (pc) pc.status = 'played'
}

function applyCard(handItem, targets) {
  const res = Game.playCard(state, handItem, targets, Math.random)
  if (!res.ok) {
    removePendingPlaced(handItem.uid)
    if (targetCard.value && targetCard.value.handItem.uid === handItem.uid) targetCard.value = null
    pushLog(res.error || '这张牌现在不能用', 'warn')
    ElMessage.warning(res.error || '这张牌现在不能用')
    return
  }
  markPlacedPlayed(handItem.uid)
  openReveal({ cardId: handItem.cardId, handUid: handItem.uid, mode: 'auto' })
  handleCardEvents(res.def, res.events)
  nextTick(syncFlame)
  afterCardSettled()
}

function handleCardEvents(def, events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'reveal':
        pushLog('观火：看清了灯盏的焰度（只有你自己知道）', 'card')
        break
      case 'replace':
        pushLog('换盏：一盏灯盏被倒掉，重新发了一盏（焰度重新随机）', 'card')
        triggerShuffleAnim()
        break
      case 'swap':
        pushLog('移花接木：两盏灯盏的焰度对调了', 'card')
        triggerShuffleAnim()
        break
      case 'remove':
        pushLog(`掀盏：一盏灯盏被掀翻作废${ev.special ? '（星火盏）' : ''}，之后不再补发${ev.lv > 1 ? `，额外抽 ${ev.lv - 1} 张` : ''}${ev.overflow ? '（手牌已满，额外抽牌作废）' : ''}`, 'card')
        break
      case 'buff':
        pushLog(ev.text, 'card')
        break
      case 'modify':
        pushLog(
          typeof ev.delta === 'string'
            ? `${def.skill}：一盏灯盏的焰度 ×${ev.delta.replace('+x', '')}（不设上限）`
            : `${def.skill}：一盏灯盏的焰度被压低 ${Math.abs(ev.delta)}（最低 1）`,
          'card',
        )
        break
      case 'selfCare':
        pushLog(`静心：自身灼度 −${ev.heal}，灼度上限永久 −${ev.maxLoss}（现在 ${state.playerMax}）`, 'card')
        break
      case 'oppBurn':
        pushLog(`反客为主：萤宝喝下焰度 ${ev.gain} 的灯盏`, 'opp')
        say(pickLine(ev.gain >= 60 ? SPARK_LINES.selfHigh : SPARK_LINES.self))
        reactOpp(ev.gain >= 60 ? 'shake' : 'sip', ev.gain >= 30)
        if (ev.lantern && ev.lantern.special) pushLog('萤宝喝到了星火盏', 'variant')
        if (ev.overflow) pushLog('手牌已满：额外抽牌作废', 'card')
        if (ev.variantChanged) notifyVariant(ev.variant)
        break
      default:
        break
    }
  }
}

async function afterCardSettled() {
  await sleep(260)
  if (finishIfEnded()) return
  // 反客为主：本回合玩家不再选盏、萤宝已喝下，直接停下来等下一杯
  if (state.roundFlags.oppSkip || state.lanterns.length === 0) {
    waitNext.value = true
  }
}

/* ---------------- 结算 ---------------- */
function finishIfEnded() {
  const outcome = Game.checkEnd(state)
  if (!outcome) return false

  // 蜡烛续命：玩家熄灭但还有蜡烛 → 消耗 1 根，重开这一杯（保留轮数/筹码/卡牌强化/静心压掉的上限，不计胜负、不发奖）
  if (outcome === 'player_lose' && state.candles > 0 && Game.consumeCandle(state)) {
    const left = state.candles
    resetUi()
    Game.reviveRound(state, Math.random)
    pushLog(`蜡烛续命：消耗 1 根，这一杯不算数，重新开杯（还剩 ${left} 根）`, 'variant')
    say(pickLine(SPARK_LINES.candle))
    flashSelf()
    playRoundDealFlow()
    return true
  }

  state.phase = 'over'
  targetCard.value = null
  cleanupDrag()

  const overWin = outcome === 'player_win' && Game.isOverdrink(state, 'opp')
  const overLose = outcome === 'player_lose' && Game.isOverdrink(state, 'player')
  let base = 0
  let bonus = 0
  let overdrinkBonus = 0
  let baseLabel = '落败'
  if (outcome === 'player_win') {
    base = SPARK_REWARD.win
    baseLabel = '胜利'
    if (dailyWins.value < SPARK_REWARD.dailyWinGames) {
      bonus = SPARK_REWARD.dailyWinBonus
      dailyWins.value += 1
      saveDailyWins()
    }
    if (overWin) overdrinkBonus = SPARK_REWARD.overdrinkBonus
  } else if (outcome === 'draw') {
    base = SPARK_REWARD.draw
    baseLabel = '同熄'
  } else {
    base = SPARK_REWARD.lose
  }
  // 长局加成（每轮 +8，不封顶）与蜡烛补贴（每消耗 1 根 +40，胜负都发）
  const roundCount = state.round
  const roundBonus = roundCount * SPARK_REWARD.roundBonus
  const candlesUsed = state.candlesUsed || 0
  const candleBonus = candlesUsed * SPARK_REWARD.candleBonus
  const total = base + bonus + overdrinkBonus + roundBonus + candleBonus
  if (total > 0) goldStore.addGold(total, '萤火火花对局奖励')

  // 经验改为整局自己累计喝下的焰度（含续命前，输了照给）
  const expGain = state.drunkTotal || 0
  const levelBefore = level.value
  gainExp(expGain)
  const levelAfter = level.value

  let aff = 0
  const want = outcome === 'player_win' ? SPARK_REWARD.affWin : SPARK_REWARD.affLose
  try {
    aff = takeDailyQuota('game', DAILY_CAPS.game, want)
    if (aff > 0) changeAffection(aff)
  } catch (e) { /* 好感度发放失败不影响结算 */ }

  const meta = overWin
    ? { title: '超燃胜利', sub: '萤宝被烧到溢出，连灵魂都吐出来了。', line: SPARK_LINES.overdrinkWin }
    : overLose
      ? { title: '超燃落败', sub: '自己烧过了头，蜡烛也挡不住了。', line: SPARK_LINES.overdrinkLose }
      : {
          player_win: { title: '萤宝先熄灭了', sub: '三盏轮盘，这一局你赢下来了。', line: SPARK_LINES.playerWin },
          draw: { title: '同熄', sub: '你和萤宝同时熄灭，这局算平。', line: SPARK_LINES.draw },
          player_lose: { title: '你先熄灭了', sub: '灼度到顶，这局萤宝赢了。', line: SPARK_LINES.playerLose },
        }[outcome]

  result.value = {
    outcome,
    title: meta.title,
    sub: meta.sub,
    gold: total,
    base,
    baseLabel,
    bonus,
    overdrinkBonus,
    roundBonus,
    roundCount,
    candleBonus,
    candlesUsed,
    expGain,
    levelBefore,
    levelAfter,
    aff,
    stats: {
      rounds: roundCount,
      cardsPlayed: state.stats.cardsPlayed || 0,
      playerDrinks: state.stats.playerDrinks || 0,
      drunkTotal: expGain,
      chipsEarned: state.stats.chipsEarned || 0,
    },
  }
  pushLog(
    outcome === 'player_win'
      ? `胜利：+${total} 金币（基础 +${base} · 长局 +${roundBonus}${candleBonus ? ` · 蜡烛补贴 +${candleBonus}` : ''}${overdrinkBonus ? ` · 超燃 +${overdrinkBonus}` : ''}${bonus ? ` · 今日前三胜 +${bonus}` : ''}）`
      : outcome === 'draw'
        ? `同熄：+${total} 金币（基础 +${base} · 长局 +${roundBonus}${candleBonus ? ` · 蜡烛补贴 +${candleBonus}` : ''}）`
        : `落败：+${total} 金币（基础 +${base} · 长局 +${roundBonus}${candleBonus ? ` · 蜡烛补贴 +${candleBonus}` : ''}）`,
    'round',
  )
  say(pickLine(meta.line), 8000)
  reactOpp(outcome === 'player_lose' ? 'nod' : 'shake')
  return true
}

/* ---------------- 亮牌演出 ---------------- */
let revealTimer = 0
let revealFx = null

async function openReveal(r) {
  clearTimeout(revealTimer)
  reveal.value = r
  await nextTick()
  if (!revealFx && revealFxEl.value) {
    try {
      revealFx = await createRevealStage(revealFxEl.value)
    } catch (e) {
      revealFx = null
    }
  }
  if (reveal.value !== r) return
  if (revealFx) revealFx.burst()
  // 查看牌面（peek）不自动关闭，等玩家点任意处 / Esc；亮牌演出 1.5s 后自动收
  if (r.mode === 'peek') {
    revealTimer = 0
  } else {
    revealTimer = setTimeout(() => closeReveal(), 1500)
  }
}

function closeReveal() {
  clearTimeout(revealTimer)
  if (!reveal.value && !revealFx) return
  reveal.value = null
  if (revealFx) {
    revealFx.pause()
    revealFx.destroy()
    revealFx = null
  }
}

function onRevealBackdrop() {
  closeReveal()
}

/* ---------------- 键盘 ---------------- */
function onKeydown(e) {
  if (e.key !== 'Escape') return
  if (rulesOpen.value) rulesOpen.value = false
  else if (shopOpen.value) closeShop()
  else if (reveal.value) closeReveal()
  else if (targetCard.value) cancelTarget()
  else cleanupDrag()
}

/* ---------------- 火焰粒子层 ---------------- */
let flameStage = null
let trayRO = null
let flameTrackRaf = 0

function syncFlame() {
  if (!flameStage || !trayEl.value) return
  const host = trayEl.value
  const hr = host.getBoundingClientRect()
  const list = []
  host.querySelectorAll('[data-lantern]').forEach((el) => {
    const btn = el.querySelector('.lantern') || el
    const br = btn.getBoundingClientRect()
    const uid = Number(el.getAttribute('data-lantern'))
    const lamp = state.lanterns.find((l) => l.uid === uid)
    if (!lamp) return
    list.push({
      id: uid,
      cx: br.left - hr.left + br.width / 2,
      cy: br.top - hr.top + br.height / 2,
      size: br.width,
      fire: displayFire(lamp),
    })
  })
  flameStage.sync(list)
}

function onWinResize() {
  if (flameStage) flameStage.resize()
  syncFlame()
}

// 每帧跟随灯盏真实位置：换位动画 / 过渡 / FLIP 落位后粒子立刻对齐，不再停在旧坐标
function flameTrackLoop() {
  flameTrackRaf = requestAnimationFrame(flameTrackLoop)
  syncFlame()
}

watch(
  () => [
    state.phase,
    state.round,
    state.lanterns.map((l) => `${l.uid}:${l.value}:${l.pub ? 1 : 0}:${l.known ? 1 : 0}`).join('|'),
  ].join('#'),
  () => nextTick(syncFlame),
)

onMounted(async () => {
  loadLevel()
  loadDailyWins()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onWinResize)
  try {
    flameStage = await createFlameStage(trayEl.value)
  } catch (e) {
    flameStage = null
  }
  if (trayEl.value) {
    trayRO = new ResizeObserver(() => {
      if (flameStage) flameStage.resize()
      syncFlame()
    })
    trayRO.observe(trayEl.value)
  }
  syncFlame()
  if (flameStage) flameTrackLoop()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onWinResize)
  cleanupDrag()
  cancelRoundFlow()
  clearTimeout(shuffleTimer)
  shuffleTimer = 0
  if (flameTrackRaf) cancelAnimationFrame(flameTrackRaf)
  flameTrackRaf = 0
  if (burnRaf) cancelAnimationFrame(burnRaf)
  burnRaf = 0
  if (trayRO) trayRO.disconnect()
  trayRO = null
  if (flameStage) flameStage.destroy()
  flameStage = null
  if (revealFx) revealFx.destroy()
  revealFx = null
  clearTimeout(bubbleTimer)
  clearTimeout(revealTimer)
  clearTimeout(denyTimer)
  clearTimeout(reactTimer)
  stopStoryTyping()
})
</script>

<style scoped>
/* 萤火火花 · 页面走项目统一的「纸感棕金」主题（对齐 chess.css 的 .chess-page / .chess-card） */

.spark-page {
  height: 100vh;
  overflow: hidden;
  width: 100%;
  padding: 8px 0;
  box-sizing: border-box;
  color: #3a3126;
}

.spark-shell {
  width: min(1180px, 95vw);
  height: 100%;
  margin: 0 auto;
}

.spark-board {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 22px 8px;
  border-radius: 20px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: var(--page-content-bg, #fbf7ee);
  backdrop-filter: blur(var(--page-blur, 16px));
  -webkit-backdrop-filter: blur(var(--page-blur, 16px));
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.15);
  opacity: var(--page-content-opacity, 1);
  -webkit-font-smoothing: antialiased;
}

/* ---------- 顶栏 HUD ---------- */

.spark-top {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  flex: 0 0 auto;
}

.spark-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 16px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: rgba(251, 247, 238, 0.86);
  color: #6b5a40;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}

.spark-back:hover {
  color: #8a6a2e;
  border-color: rgba(176, 138, 74, 0.68);
  background: rgba(255, 250, 240, 0.96);
}

.spark-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #B08A4A;
}

.spark-title i { color: #C8982E; }

.spark-title em {
  font-style: normal;
  font-weight: 400;
  font-size: 12px;
  letter-spacing: 0.14em;
  color: #9a8a74;
}

.hud-row {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.hud-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.3);
  background: rgba(255, 255, 255, 0.55);
  font-size: 11.5px;
  letter-spacing: 0.04em;
  color: #6b5a40;
}

.hud-chip b { color: #B08A4A; font-weight: 700; font-family: "Cascadia Mono", Consolas, monospace; }
.hud-chip i { font-style: normal; font-size: 10px; color: #a3947f; }
.hud-chip.is-gold { border-color: rgba(200, 152, 46, 0.42); background: rgba(239, 195, 122, 0.16); }
.hud-chip.is-gold i { color: #C8982E; }
.hud-chip.is-candle .candle-ico { width: 13px; height: 13px; filter: drop-shadow(0 0 3px rgba(239, 195, 122, 0.6)); }

/* 等级经验进度条 */
.hud-chip.hud-level {
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  padding: 4px 11px 5px;
  border-radius: 10px;
  min-width: 94px;
}
.hud-level-top { display: flex; align-items: baseline; gap: 4px; white-space: nowrap; }
.hud-exp-track {
  display: block;
  height: 4px;
  border-radius: 999px;
  background: rgba(176, 138, 74, 0.22);
  overflow: hidden;
}
.hud-exp-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #f0bd62, #c98f3a);
  transition: width 0.45s ease;
}
.hud-exp-num {
  display: block;
  text-align: right;
  font-size: 9px;
  font-family: "Cascadia Mono", Consolas, monospace;
  color: #a3947f;
  line-height: 1.1;
}

/* ---------- 主舞台：萤宝居中 / 灯盘在前 / 灼度卡与亮牌区分列两侧 ---------- */

.spark-main {
  /* 立绘缩放倍率（唯一来源）：立绘尺寸与舞台高度、侧栏宽度、灯盘留白均由此联动 */
  --opp-scale: 1.75; /* 立绘放大 75% → 175% */
  --opp-w: min(56vh, 44vw, 640px);
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  /* 只裁立绘上移溢出到 HUD 的部分；底部放行 32vh，让灯盘下移 27.5vh 不被裁 */
  clip-path: inset(0 -50vw -32vh -50vw);
  display: grid;
  grid-template-columns:
    minmax(166px, calc(210px * (0.55 + 0.45 * var(--opp-scale))))
    minmax(0, 1fr)
    minmax(206px, calc(256px * (0.55 + 0.45 * var(--opp-scale))));
  grid-template-rows: auto 1fr;
  align-items: start;
  gap: 8px clamp(8px, 1.8vw, 24px);
  padding: 4px 0;
}

/* 萤宝居中放大 · 只露上半身（尺寸随 --opp-scale 联动，默认 175%）
   max-height + overflow 裁在舞台内，避免放大后向下溢出盖住底部卡牌区 */
.opp-center {
  position: absolute;
  left: 50%;
  top: var(--opp-y, -7vh); /* 立绘上下偏移，由排版位置控件控制 */
  transform: translateX(-50%);
  z-index: 1;
  width: calc(var(--opp-w) * var(--opp-scale));
  max-height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
}

.opp-glow {
  position: absolute;
  z-index: 0; /* 固定在立绘（z-index:1）之后，不与立绘位移/缩放绑定 */
  left: 50%;
  top: 42%;
  width: min(60vh, 48vw, 700px);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 196, 130, 0.5), rgba(91, 201, 160, 0.2) 46%, transparent 70%);
  filter: blur(18px);
  pointer-events: none;
}

.opp-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 100 / 94;
  overflow: hidden;
  /* 只露上半身：顶部对齐，下半身被容器裁掉，底部柔化融入纸感背景 */
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 80%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 80%, transparent 100%);
}

.opp-img {
  position: absolute;
  left: 50%;
  top: 0;
  width: 100%;
  height: auto;
  transform: translateX(-50%);
  transform-origin: 50% 12%;
  filter: drop-shadow(0 8px 20px rgba(90, 70, 40, 0.24));
  animation: oppFloat 5.6s ease-in-out infinite;
  user-select: none;
  pointer-events: none;
}

@keyframes oppFloat {
  0%, 100% { transform: translateX(-50%) translateY(0) rotate(0deg); }
  50% { transform: translateX(-50%) translateY(-5px) rotate(-0.3deg); }
}

.opp-center.is-nod .opp-img { animation: oppNod 0.6s ease; }
@keyframes oppNod {
  0%, 100% { transform: translateX(-50%) translateY(0) scale(1); }
  40% { transform: translateX(-50%) translateY(6px) scale(1.02); }
  70% { transform: translateX(-50%) translateY(0) scale(1.01); }
}

.opp-center.is-sip .opp-img { animation: oppSip 0.7s ease; }
@keyframes oppSip {
  0%, 100% { transform: translateX(-50%) translateY(0) scale(1); }
  45% { transform: translateX(-50%) translateY(5px) scale(1.03) rotate(1deg); }
}

.opp-center.is-shake .opp-img { animation: oppShake 0.55s linear; }
@keyframes oppShake {
  0%, 100% { transform: translateX(-50%) translateY(0) rotate(0deg); }
  20% { transform: translateX(-50%) translateY(0) rotate(-1.2deg); }
  45% { transform: translateX(-50%) translateY(0) rotate(1.2deg); }
  70% { transform: translateX(-50%) translateY(0) rotate(-0.6deg); }
}

.opp-frame.is-hit .opp-img {
  filter: drop-shadow(0 8px 20px rgba(90, 70, 40, 0.24)) drop-shadow(0 0 22px rgba(232, 145, 122, 0.65));
}

.opp-bubble {
  position: absolute;
  left: 50%;
  top: 8vh; /* 补偿立绘上移 -7vh 并留 1vh 余量，气泡不被舞台顶边裁掉 */
  transform: translateX(-50%);
  z-index: 3;
  max-width: 220px;
  padding: 8px 13px;
  border-radius: 14px;
  border-bottom-left-radius: 4px;
  border: 1px solid rgba(176, 138, 74, 0.55);
  background: rgba(255, 255, 255, 0.94);
  color: #4a3a10;
  font-size: 11.5px;
  line-height: 1.55;
  letter-spacing: 0.02em;
  text-align: left;
  box-shadow: 0 4px 14px rgba(176, 138, 74, 0.2);
}

.bubble-enter-active, .bubble-leave-active { transition: opacity 0.22s ease, transform 0.22s ease; }
.bubble-enter-from, .bubble-leave-to { opacity: 0; transform: translateX(-50%) translateY(6px) scale(0.96); }

.deception-tag {
  position: absolute;
  left: 50%;
  bottom: 2px;
  transform: translateX(-50%);
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid rgba(200, 152, 46, 0.45);
  background: rgba(255, 250, 238, 0.95);
  color: #7a5a1e;
  font-size: 10px;
  letter-spacing: 0.04em;
  white-space: nowrap;
  box-shadow: 0 3px 10px rgba(176, 138, 74, 0.2);
}

.deception-tag i { color: #C8982E; }
.deception-tag b { color: #6b4a12; }

/* 灼度牌（参考截图样式）：深色底 + 衬线大字 + 细线与三角标记 + 上限小字 */
.burn-card {
  position: relative;
  z-index: 3;
  width: 100%;
  padding: 10px 12px 11px 17px;
  border-radius: 14px;
  border: 1px solid rgba(200, 152, 46, 0.24);
  background:
    radial-gradient(120% 80% at 50% 0%, rgba(200, 152, 46, 0.12), transparent 62%),
    linear-gradient(162deg, #241c13 0%, #15110c 56%, #0c0a07 100%);
  box-shadow: 0 10px 22px rgba(30, 20, 8, 0.3), inset 0 1px 0 rgba(255, 226, 170, 0.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  overflow: hidden;
  transition: border-color 0.25s, box-shadow 0.25s;
}

/* 左侧竖向细线（截图左边的描边） */
.burn-card::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 9%;
  bottom: 9%;
  width: 2px;
  border-radius: 2px;
  background: linear-gradient(to bottom, rgba(196, 92, 74, 0), rgba(196, 92, 74, 0.95) 22%, rgba(196, 92, 74, 0.95) 78%, rgba(196, 92, 74, 0));
}
.burn-card.is-opp::before {
  background: linear-gradient(to bottom, rgba(72, 176, 146, 0), rgba(72, 176, 146, 0.95) 22%, rgba(72, 176, 146, 0.95) 78%, rgba(72, 176, 146, 0));
}

.burn-card.is-opp { grid-column: 1; grid-row: 1; }
.burn-card.is-self { grid-column: 3; grid-row: 1; }
.burn-card.is-hit {
  border-color: rgba(232, 145, 122, 0.9);
  box-shadow: 0 0 20px rgba(232, 145, 122, 0.45), inset 0 1px 0 rgba(255, 226, 170, 0.1);
}
.burn-card.is-out { border-color: rgba(232, 145, 122, 0.55); }

.burn-name {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-family: "Times New Roman", "Noto Serif SC", "Songti SC", serif;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-indent: 0.22em;
  color: #ece2cf;
}
.burn-name em {
  font-style: normal;
  font-weight: 400;
  font-family: "Noto Serif SC", "Songti SC", "STSong", serif;
  font-size: 10px;
  letter-spacing: 0.16em;
  text-indent: 0;
  color: rgba(236, 226, 207, 0.52);
}

.burn-num {
  line-height: 1;
  margin-top: 5px;
  perspective: 400px;
}
.burn-num b {
  display: inline-block;
  font-family: "Times New Roman", "Noto Serif SC", "Songti SC", "STSong", serif;
  font-weight: 700;
  font-size: clamp(34px, 5.2vh, 46px);
  line-height: 0.95;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  color: #f5eee0;
  text-shadow: 0 0 18px rgba(239, 195, 122, 0.2), 0 2px 0 rgba(0, 0, 0, 0.35);
  transform-origin: 50% 60%;
}
.burn-num b.is-bump { animation: burnBump 0.72s cubic-bezier(0.2, 0.8, 0.2, 1); }
@keyframes burnBump {
  0% { transform: scale(1); }
  26% { transform: scale(1.16); color: #ffd9a2; text-shadow: 0 0 24px rgba(239, 195, 122, 0.85); }
  58% { transform: scale(0.98); }
  100% { transform: scale(1); }
}

/* 细线 + 居中三角标记：线身随灼度填充，三角固定在中间 */
.burn-rule {
  position: relative;
  width: 78%;
  height: 11px;
  margin: 5px 0 3px;
}
.burn-rule::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 5px;
  height: 1px;
  background: rgba(236, 226, 207, 0.2);
}
.burn-rule__fill {
  position: absolute;
  left: 0;
  top: 5px;
  height: 1px;
  width: calc(var(--p, 0) * 1%);
  background: linear-gradient(90deg, rgba(200, 152, 46, 0.85), #e8917a);
  box-shadow: 0 0 6px rgba(239, 195, 122, 0.55);
  transition: width 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.burn-card.is-opp .burn-rule__fill {
  background: linear-gradient(90deg, rgba(200, 152, 46, 0.85), #5bc9a0);
  box-shadow: 0 0 6px rgba(91, 201, 160, 0.55);
}
.burn-rule__tri {
  position: absolute;
  left: 50%;
  top: 4px;
  width: 0;
  height: 0;
  transform: translateX(-50%);
  border-left: 5px solid transparent;
  border-right: 5px solid transparent;
  border-top: 7px solid #a9766f;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
}
.burn-card.is-opp .burn-rule__tri { border-top-color: #6f9d8d; }

.burn-max {
  font-family: "Times New Roman", "Noto Serif SC", "Songti SC", serif;
  font-weight: 700;
  font-size: clamp(16px, 2.4vh, 22px);
  line-height: 1;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  color: #e8dcc4;
}
.burn-state {
  margin-top: 3px;
  font-size: 10px;
  letter-spacing: 0.16em;
  text-indent: 0.16em;
  color: #e8917a;
}
.burn-card.is-opp .burn-state { color: #7fd3b8; }

/* 战报（左下） */
.spark-log {
  position: relative;
  z-index: 3;
  grid-column: 1;
  grid-row: 2;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-self: end;
}

.log-line {
  padding: 4px 8px;
  border-radius: 8px;
  font-size: 10.5px;
  line-height: 1.45;
  letter-spacing: 0.01em;
  color: #5c5142;
  background: rgba(255, 255, 255, 0.7);
  border-left: 2px solid #c9bda6;
  box-shadow: 0 1px 4px rgba(176, 138, 74, 0.08);
}
.log-line.is-self { border-left-color: #C8982E; color: #6b4f1c; background: rgba(255, 250, 238, 0.86); }
.log-line.is-opp { border-left-color: #3FA98A; color: #2a5c4a; background: rgba(244, 252, 248, 0.86); }
.log-line.is-give { border-left-color: #E8917A; color: #8a4a34; background: rgba(255, 246, 242, 0.86); }
.log-line.is-card { border-left-color: #B08A4A; color: #6b5a40; }
.log-line.is-variant { border-left-color: #D9A23C; color: #7a5a1e; background: rgba(255, 250, 236, 0.9); }
.log-line.is-round { border-left-color: #c9bda6; color: #7d7360; }
.log-line.is-warn { border-left-color: #d0574a; color: #a33a2e; background: rgba(255, 244, 242, 0.9); }

/* 右侧亮牌区（右下） */
.drop-zone {
  position: relative;
  z-index: 3;
  grid-column: 3;
  grid-row: 2;
  align-self: end;
  width: 100%;
  min-height: clamp(180px, 22vh, 220px);
  padding: 8px 6px 6px;
  border-radius: 14px;
  border: 1.5px dashed rgba(176, 138, 74, 0.5);
  background: rgba(255, 250, 238, 0.62);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 2px;
  overflow: hidden;
  transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;
}

.drop-zone.is-over {
  border-color: rgba(200, 152, 46, 0.95);
  background: rgba(239, 195, 122, 0.28);
  box-shadow: inset 0 0 22px rgba(239, 195, 122, 0.35), 0 0 18px rgba(200, 152, 46, 0.28);
}

/* 不可出牌时间段：亮牌区与手牌区一起降饱和、置灰，明确区分可/不可出手 */
.drop-zone.is-inactive {
  border-color: rgba(163, 148, 127, 0.32);
  background: rgba(240, 233, 219, 0.42);
}
.drop-zone.is-inactive .drop-zone-label { color: #a3947f; }

.drop-zone-label {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  letter-spacing: 0.14em;
  color: #B08A4A;
  font-weight: 600;
  pointer-events: none;
}

.drop-zone-hint { position: relative; z-index: 1; font-size: 10px; letter-spacing: 0.04em; color: #a3947f; pointer-events: none; line-height: 1.35; text-align: center; }

.placed-card {
  position: absolute;
  z-index: 2;
  width: 88px;
  height: 132px;
  border-radius: 9px;
  border: 1px solid rgba(200, 152, 46, 0.6);
  box-shadow: 0 8px 18px rgba(90, 70, 40, 0.3);
  overflow: hidden;
  pointer-events: none;
  animation: placedPop 0.35s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  transition: box-shadow 0.2s ease, border-color 0.2s ease;
}

.placed-card img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }

/* 待选目标（还没打出）的牌：可以按住拖回手牌区收回 */
.placed-card.is-pending {
  pointer-events: auto;
  cursor: grab;
  border-color: rgba(200, 152, 46, 0.95);
  animation: placedPop 0.35s cubic-bezier(0.2, 0.8, 0.2, 1) both, pendingGlow 1.9s ease-in-out 0.35s infinite;
}
.placed-card.is-pending:active { cursor: grabbing; }
.placed-card.is-returnable {
  border-color: rgba(91, 201, 160, 0.95);
  box-shadow: 0 0 0 2px rgba(91, 201, 160, 0.85), 0 0 22px rgba(91, 201, 160, 0.6);
}
.placed-card__tag {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 2px 0;
  font-size: 9px;
  letter-spacing: 0.14em;
  text-indent: 0.14em;
  text-align: center;
  color: #2c2110;
  background: linear-gradient(180deg, rgba(246, 215, 155, 0.95), rgba(226, 174, 98, 0.95));
  pointer-events: none;
}
@keyframes pendingGlow {
  0%, 100% { box-shadow: 0 8px 18px rgba(90, 70, 40, 0.34), 0 0 0 2px rgba(239, 195, 122, 0.5), 0 0 14px rgba(239, 195, 122, 0.35); }
  50% { box-shadow: 0 8px 18px rgba(90, 70, 40, 0.34), 0 0 0 2px rgba(239, 195, 122, 0.85), 0 0 24px rgba(239, 195, 122, 0.65); }
}
@keyframes placedPop {
  from { opacity: 0; transform: scale(0.55) rotate(-8deg); }
  to { opacity: 1; transform: scale(1) rotate(0deg); }
}

/* 灯盘（中央前方） */
.spark-center {
  position: relative;
  z-index: 4;
  grid-column: 2;
  grid-row: 1 / span 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
  padding-bottom: 0;
  transform: translateY(var(--center-y, 27.5vh)); /* 灯盘区上下偏移，由排版位置控件控制 */
}

.spark-tray {
  position: relative;
  width: 100%;
  display: flex;
  justify-content: center;
  padding: 6px 0 2px;
}

.tray-row {
  --slot-gap: clamp(6px, 2vw, 26px);
  /* 相邻灯盏的位距：一盏宽 + 间隙（在灯盏自身上解析 100%） */
  --pitch: calc(100% + var(--slot-gap));
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: var(--slot-gap);
  width: 100%;
}

.tray-row > * {
  flex: 0 1 clamp(84px, 14.5vh, 142px);
  min-width: 0;
  max-width: 142px;
}

/* ① 纯换位重排（卡牌效果：换盏 / 移花接木），3.3s，结束回到原位 */
.tray-row.is-shuffling > *:nth-child(1) { animation: shuffleSlotA 3.3s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-shuffling > *:nth-child(2) { animation: shuffleSlotB 3.3s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-shuffling > *:nth-child(3) { animation: shuffleSlotC 3.3s cubic-bezier(0.37, 0, 0.3, 1) both; }

@keyframes shuffleSlotA {
  0% { transform: translateX(-165%) translateY(14px) scale(0.6) rotate(-10deg); opacity: 0.12; }
  7% { opacity: 1; }
  30% { transform: translateX(-8%) translateY(-34px) scale(1.04) rotate(-6deg); }
  48% { transform: translateX(84%) translateY(-4px) scale(1.1) rotate(7deg); }
  60% { transform: translateX(88%) translateY(6px) scale(1.04) rotate(3deg); }
  74% { transform: translateX(14%) translateY(-16px) scale(1.02) rotate(-2deg); }
  86% { transform: translateX(-8%) translateY(-2px) scale(1) rotate(1deg); }
  94% { transform: translateX(3%) scale(1); }
  100% { transform: translateX(0) scale(1) rotate(0deg); opacity: 1; }
}

@keyframes shuffleSlotB {
  0% { transform: translateY(-46%) scale(0.6) rotate(6deg); opacity: 0.12; }
  7% { opacity: 1; }
  24% { transform: translateY(14%) scale(1.08) rotate(-4deg); }
  42% { transform: translateY(-16%) scale(1.03) rotate(3deg); }
  60% { transform: translateY(10%) scale(1.06) rotate(-2deg); }
  76% { transform: translateY(-6%) scale(1) rotate(0deg); }
  88% { transform: translateY(3%) scale(1); }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}

@keyframes shuffleSlotC {
  0% { transform: translateX(165%) translateY(14px) scale(0.6) rotate(10deg); opacity: 0.12; }
  7% { opacity: 1; }
  30% { transform: translateX(8%) translateY(-34px) scale(1.04) rotate(6deg); }
  48% { transform: translateX(-84%) translateY(-4px) scale(1.1) rotate(-7deg); }
  60% { transform: translateX(-88%) translateY(6px) scale(1.04) rotate(-3deg); }
  74% { transform: translateX(-14%) translateY(-16px) scale(1.02) rotate(2deg); }
  86% { transform: translateX(8%) translateY(-2px) scale(1) rotate(-1deg); }
  94% { transform: translateX(-3%) scale(1); }
  100% { transform: translateX(0) scale(1) rotate(0deg); opacity: 1; }
}

/* ② 一轮发盏动画（6.5s）：0–51% 换位舞（3.3s）+ 51%–100% 三盏交换（3.2s）
   交换段三盏全部换位、没有一盏留在原位：
     cw ：1 → 2、2 → 3、3 → 1        ccw：1 → 3、2 → 1、3 → 2
   方向每轮随机 50/50；交换时三盏先聚拢叠在中间边旋转边错开再散开（星火盏标签同步隐藏），
   既看不出哪盏是哪盏，也追不上轨迹，避免「记住最低焰度 + 追动画」作弊。
   动画结束由 permuteAfterExchange(dir) 按同方向重排数组，DOM 落点与视觉一致 */
.tray-row.is-cw > *:nth-child(1) { animation: dealCwA 6.5s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-cw > *:nth-child(2) { animation: dealCwB 6.5s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-cw > *:nth-child(3) { animation: dealCwC 6.5s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-ccw > *:nth-child(1) { animation: dealCcwA 6.5s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-ccw > *:nth-child(2) { animation: dealCcwB 6.5s cubic-bezier(0.37, 0, 0.3, 1) both; }
.tray-row.is-ccw > *:nth-child(3) { animation: dealCcwC 6.5s cubic-bezier(0.37, 0, 0.3, 1) both; }

/* —— cw 顺时针：1→2、2→3、3→1 —— */
@keyframes dealCwA {
  0% { transform: translateX(-165%) translateY(14px) scale(0.6) rotate(-10deg); opacity: 0.12; }
  4% { opacity: 1; }
  15% { transform: translateX(-8%) translateY(-34px) scale(1.04) rotate(-6deg); }
  24% { transform: translateX(84%) translateY(-4px) scale(1.1) rotate(7deg); }
  30% { transform: translateX(88%) translateY(6px) scale(1.04) rotate(3deg); }
  38% { transform: translateX(14%) translateY(-16px) scale(1.02) rotate(-2deg); }
  44% { transform: translateX(-8%) translateY(-2px) scale(1) rotate(1deg); }
  48% { transform: translateX(3%) translateY(0) scale(1) rotate(0deg); }
  51% { transform: translateX(0) translateY(0) scale(1) rotate(0deg); opacity: 1; }
  /* 交换段：1 号位 → 聚到中间 → 落在 2 号位 */
  55% { transform: translateX(calc(var(--pitch) * 0.16)) translateY(-12px) scale(0.94) rotate(-12deg); }
  66% { transform: translateX(var(--pitch)) translateY(-22px) scale(1.02) rotate(20deg); }
  72% { transform: translateX(var(--pitch)) translateY(-32px) scale(1.1) rotate(120deg); }
  79% { transform: translateX(var(--pitch)) translateY(-26px) scale(1.06) rotate(236deg); }
  86% { transform: translateX(var(--pitch)) translateY(-13px) scale(1.04) rotate(326deg); }
  92% { transform: translateX(var(--pitch)) translateY(6px) scale(1.01) rotate(360deg); }
  96% { transform: translateX(var(--pitch)) translateY(-3px) scale(1) rotate(360deg); }
  100% { transform: translateX(var(--pitch)) translateY(0) scale(1) rotate(360deg); opacity: 1; }
}

@keyframes dealCwB {
  0% { transform: translateY(-46%) scale(0.6) rotate(6deg); opacity: 0.12; }
  4% { opacity: 1; }
  12% { transform: translateY(14%) scale(1.08) rotate(-4deg); }
  21% { transform: translateY(-16%) scale(1.03) rotate(3deg); }
  30% { transform: translateY(10%) scale(1.06) rotate(-2deg); }
  38% { transform: translateY(-6%) scale(1) rotate(0deg); }
  44% { transform: translateY(3%) scale(1) rotate(0deg); }
  48% { transform: translateY(-1%) scale(1) rotate(0deg); }
  51% { transform: translateX(0) translateY(0) scale(1) rotate(0deg); opacity: 1; }
  /* 交换段：2 号位 → 中间缩身 → 落在 3 号位 */
  55% { transform: translateX(calc(var(--pitch) * -0.08)) translateY(-14px) scale(0.92) rotate(12deg); }
  66% { transform: translateX(calc(var(--pitch) * -0.04)) translateY(-24px) scale(0.92) rotate(-16deg); }
  72% { transform: translateX(calc(var(--pitch) * -0.02)) translateY(-32px) scale(1) rotate(-120deg); }
  79% { transform: translateX(calc(var(--pitch) * 0.02)) translateY(-26px) scale(1) rotate(-236deg); }
  86% { transform: translateX(calc(var(--pitch) * 0.48)) translateY(-36px) scale(1.06) rotate(-326deg); }
  92% { transform: translateX(calc(var(--pitch) * 0.94)) translateY(-16px) scale(1.04) rotate(-360deg); }
  96% { transform: translateX(var(--pitch)) translateY(6px) scale(1.01) rotate(-360deg); }
  100% { transform: translateX(var(--pitch)) translateY(0) scale(1) rotate(-360deg); opacity: 1; }
}

@keyframes dealCwC {
  0% { transform: translateX(165%) translateY(14px) scale(0.6) rotate(10deg); opacity: 0.12; }
  4% { opacity: 1; }
  15% { transform: translateX(8%) translateY(-34px) scale(1.04) rotate(6deg); }
  24% { transform: translateX(-84%) translateY(-4px) scale(1.1) rotate(-7deg); }
  30% { transform: translateX(-88%) translateY(6px) scale(1.04) rotate(-3deg); }
  38% { transform: translateX(-14%) translateY(-16px) scale(1.02) rotate(2deg); }
  44% { transform: translateX(8%) translateY(-2px) scale(1) rotate(-1deg); }
  48% { transform: translateX(-3%) translateY(0) scale(1) rotate(0deg); }
  51% { transform: translateX(0) translateY(0) scale(1) rotate(0deg); opacity: 1; }
  /* 交换段：3 号位 → 中间压在最上层 → 落在 1 号位 */
  55% { transform: translateX(calc(var(--pitch) * -0.18)) translateY(-10px) scale(0.94) rotate(12deg); }
  66% { transform: translateX(calc(var(--pitch) * -1)) translateY(-22px) scale(1.04) rotate(-20deg); }
  72% { transform: translateX(calc(var(--pitch) * -1)) translateY(-36px) scale(1.12) rotate(-120deg); }
  79% { transform: translateX(calc(var(--pitch) * -1)) translateY(-28px) scale(1.08) rotate(-236deg); }
  86% { transform: translateX(calc(var(--pitch) * -1.55)) translateY(-34px) scale(1.06) rotate(-326deg); }
  92% { transform: translateX(calc(var(--pitch) * -1.92)) translateY(-16px) scale(1.04) rotate(-360deg); }
  96% { transform: translateX(calc(var(--pitch) * -2)) translateY(6px) scale(1.01) rotate(-360deg); }
  100% { transform: translateX(calc(var(--pitch) * -2)) translateY(0) scale(1) rotate(-360deg); opacity: 1; }
}

/* —— ccw 逆时针：1→3、2→1、3→2 —— */
@keyframes dealCcwA {
  0% { transform: translateX(-165%) translateY(14px) scale(0.6) rotate(-10deg); opacity: 0.12; }
  4% { opacity: 1; }
  15% { transform: translateX(-8%) translateY(-34px) scale(1.04) rotate(-6deg); }
  24% { transform: translateX(84%) translateY(-4px) scale(1.1) rotate(7deg); }
  30% { transform: translateX(88%) translateY(6px) scale(1.04) rotate(3deg); }
  38% { transform: translateX(14%) translateY(-16px) scale(1.02) rotate(-2deg); }
  44% { transform: translateX(-8%) translateY(-2px) scale(1) rotate(1deg); }
  48% { transform: translateX(3%) translateY(0) scale(1) rotate(0deg); }
  51% { transform: translateX(0) translateY(0) scale(1) rotate(0deg); opacity: 1; }
  /* 交换段：1 号位 → 聚到中间 → 继续向右落在 3 号位 */
  55% { transform: translateX(calc(var(--pitch) * 0.16)) translateY(-12px) scale(0.94) rotate(-12deg); }
  66% { transform: translateX(var(--pitch)) translateY(-22px) scale(1.02) rotate(20deg); }
  72% { transform: translateX(var(--pitch)) translateY(-32px) scale(1.1) rotate(120deg); }
  79% { transform: translateX(var(--pitch)) translateY(-26px) scale(1.04) rotate(236deg); }
  86% { transform: translateX(calc(var(--pitch) * 1.52)) translateY(-36px) scale(1.07) rotate(326deg); }
  92% { transform: translateX(calc(var(--pitch) * 1.93)) translateY(-16px) scale(1.04) rotate(360deg); }
  96% { transform: translateX(calc(var(--pitch) * 2)) translateY(6px) scale(1.01) rotate(360deg); }
  100% { transform: translateX(calc(var(--pitch) * 2)) translateY(0) scale(1) rotate(360deg); opacity: 1; }
}

@keyframes dealCcwB {
  0% { transform: translateY(-46%) scale(0.6) rotate(6deg); opacity: 0.12; }
  4% { opacity: 1; }
  12% { transform: translateY(14%) scale(1.08) rotate(-4deg); }
  21% { transform: translateY(-16%) scale(1.03) rotate(3deg); }
  30% { transform: translateY(10%) scale(1.06) rotate(-2deg); }
  38% { transform: translateY(-6%) scale(1) rotate(0deg); }
  44% { transform: translateY(3%) scale(1) rotate(0deg); }
  48% { transform: translateY(-1%) scale(1) rotate(0deg); }
  51% { transform: translateX(0) translateY(0) scale(1) rotate(0deg); opacity: 1; }
  /* 交换段：2 号位 → 中间缩身 → 向左落在 1 号位 */
  55% { transform: translateX(calc(var(--pitch) * -0.08)) translateY(-14px) scale(0.92) rotate(12deg); }
  66% { transform: translateX(calc(var(--pitch) * -0.04)) translateY(-24px) scale(0.92) rotate(-16deg); }
  72% { transform: translateX(calc(var(--pitch) * -0.02)) translateY(-32px) scale(1) rotate(-120deg); }
  79% { transform: translateX(calc(var(--pitch) * -0.06)) translateY(-26px) scale(1) rotate(-236deg); }
  86% { transform: translateX(calc(var(--pitch) * -0.52)) translateY(-34px) scale(1.06) rotate(-326deg); }
  92% { transform: translateX(calc(var(--pitch) * -0.95)) translateY(-16px) scale(1.04) rotate(-360deg); }
  96% { transform: translateX(calc(var(--pitch) * -1)) translateY(6px) scale(1.01) rotate(-360deg); }
  100% { transform: translateX(calc(var(--pitch) * -1)) translateY(0) scale(1) rotate(-360deg); opacity: 1; }
}

@keyframes dealCcwC {
  0% { transform: translateX(165%) translateY(14px) scale(0.6) rotate(10deg); opacity: 0.12; }
  4% { opacity: 1; }
  15% { transform: translateX(8%) translateY(-34px) scale(1.04) rotate(6deg); }
  24% { transform: translateX(-84%) translateY(-4px) scale(1.1) rotate(-7deg); }
  30% { transform: translateX(-88%) translateY(6px) scale(1.04) rotate(-3deg); }
  38% { transform: translateX(-14%) translateY(-16px) scale(1.02) rotate(2deg); }
  44% { transform: translateX(8%) translateY(-2px) scale(1) rotate(-1deg); }
  48% { transform: translateX(-3%) translateY(0) scale(1) rotate(0deg); }
  51% { transform: translateX(0) translateY(0) scale(1) rotate(0deg); opacity: 1; }
  /* 交换段：3 号位 → 中间压在最上层 → 落在 2 号位 */
  55% { transform: translateX(calc(var(--pitch) * -0.18)) translateY(-10px) scale(0.94) rotate(12deg); }
  66% { transform: translateX(calc(var(--pitch) * -1)) translateY(-22px) scale(1.04) rotate(-20deg); }
  72% { transform: translateX(calc(var(--pitch) * -1)) translateY(-36px) scale(1.12) rotate(-120deg); }
  79% { transform: translateX(calc(var(--pitch) * -1)) translateY(-28px) scale(1.08) rotate(-236deg); }
  86% { transform: translateX(calc(var(--pitch) * -1)) translateY(-14px) scale(1.04) rotate(-326deg); }
  92% { transform: translateX(calc(var(--pitch) * -1)) translateY(-8px) scale(1.02) rotate(-360deg); }
  97% { transform: translateX(calc(var(--pitch) * -1)) translateY(5px) scale(1.01) rotate(-360deg); }
  100% { transform: translateX(calc(var(--pitch) * -1)) translateY(0) scale(1) rotate(-360deg); opacity: 1; }
}

.tray-empty {
  position: absolute;
  left: 50%;
  top: 42%;
  transform: translate(-50%, -50%);
  font-size: 12px;
  letter-spacing: 0.12em;
  color: #a3947f;
}

.spark-tray :deep(.spark-flame-canvas) {
  position: absolute;
  left: 0;
  top: 0;
  width: 100% !important;
  height: 100% !important;
  z-index: 2;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

/* 灯盏换位 / 交换期间先收起火焰粒子，落位后再淡入，避免火焰停在旧位置 */
.spark-tray.is-dealing :deep(.spark-flame-canvas),
.spark-tray.is-shuffling :deep(.spark-flame-canvas) { opacity: 0; }

/* 换位 / 交换期间隐藏星火盏标签，免得靠标签跟踪具体是哪一盏（落位后由数据决定，自动对回） */
.tray-row.is-dealing :deep(.special-tag),
.tray-row.is-shuffling :deep(.special-tag) { opacity: 0; transition: opacity 0.2s ease; }

/* 交换段的中心火团光晕（6.5s 时间轴：前 51% 换位舞时隐藏，三盏聚拢旋转时亮起） */
.spark-tray.is-dealing::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 46%;
  width: 46%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 216, 156, 0.6), rgba(232, 145, 122, 0.26) 46%, transparent 70%);
  filter: blur(12px);
  pointer-events: none;
  z-index: 0;
  animation: exchangeGlow 6.5s ease both;
}
@keyframes exchangeGlow {
  0%, 48% { opacity: 0; transform: translate(-50%, -50%) scale(0.6); }
  56% { opacity: 0.55; transform: translate(-50%, -50%) scale(0.85); }
  70% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
  82% { opacity: 0.85; transform: translate(-50%, -50%) scale(1); }
  96%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(0.9); }
}

/* 焰度展示阶段：整盘灯盏加一层金色柔光提示，焰度数字弹出一下 */
.spark-tray.is-previewing { filter: drop-shadow(0 0 16px rgba(239, 195, 122, 0.4)); }
.spark-tray.is-previewing :deep(.fire-show) {
  animation: previewPop 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.spark-tray.is-previewing :deep(.lantern-info) { filter: drop-shadow(0 0 10px rgba(239, 195, 122, 0.45)); }
@keyframes previewPop {
  0% { transform: scale(0.6); opacity: 0.15; }
  55% { transform: scale(1.22); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}

.lantern-enter-active, .lantern-leave-active { transition: opacity 0.3s ease, transform 0.3s ease; }
.lantern-enter-from, .lantern-leave-to { opacity: 0; transform: translateY(14px) scale(0.82); }

.spark-prompt {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  min-height: 42px;
  padding: 0 8px;
  text-align: center;
}

.prompt-text { font-size: 12.5px; letter-spacing: 0.04em; color: #6b5a40; text-shadow: 0 1px 4px rgba(251, 247, 238, 0.9); }
.prompt-text.is-target { color: #a86a1e; font-weight: 600; }
.prompt-text.is-wait { color: #a3947f; }
.prompt-text.is-preview { color: #a8681e; font-weight: 700; letter-spacing: 0.08em; animation: previewHint 1.9s ease-in-out infinite; }
.prompt-text.is-preview i { margin-right: 4px; color: #C8982E; }
@keyframes previewHint {
  0%, 100% { text-shadow: 0 1px 4px rgba(251, 247, 238, 0.9); }
  50% { text-shadow: 0 0 12px rgba(200, 152, 46, 0.75), 0 1px 4px rgba(251, 247, 238, 0.9); }
}

.prompt-cancel {
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: rgba(255, 255, 255, 0.7);
  color: #8a7a64;
  font: inherit;
  font-size: 11.5px;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s;
}
.prompt-cancel:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.68); }
.prompt-text.is-selected-hint { color: #a86a1e; font-weight: 600; }

/* 「揭晓」按钮：选好灯盏后由玩家手动点开，揭晓前仍可打牌 */
.reveal-cup {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 22px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-indent: 0.16em;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 6px 16px rgba(201, 143, 58, 0.34);
  animation: nextCupPulse 2.2s ease-in-out infinite;
  transition: transform 0.16s ease, filter 0.2s ease;
}
.reveal-cup i { font-size: 12px; }
.reveal-cup:hover { transform: translateY(-1px); filter: brightness(1.06); }
.reveal-cup:active { transform: translateY(0) scale(0.98); }

/* 「下一杯」按钮：选盏/喝完一轮后由玩家手动点击才重新发盏 */
.next-cup {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 28px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-indent: 0.2em;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 8px 20px rgba(201, 143, 58, 0.36);
  animation: nextCupPulse 2.2s ease-in-out infinite;
  transition: transform 0.16s ease, filter 0.2s ease;
}
.next-cup:hover { transform: translateY(-1px); filter: brightness(1.06); }
.next-cup:active { transform: translateY(0) scale(0.98); }
@keyframes nextCupPulse {
  0%, 100% { box-shadow: 0 8px 20px rgba(201, 143, 58, 0.36), 0 0 0 0 rgba(239, 195, 122, 0.45); }
  50% { box-shadow: 0 10px 24px rgba(201, 143, 58, 0.5), 0 0 0 9px rgba(239, 195, 122, 0); }
}

/* 筹码 chip */
.hud-chip.is-chips { border-color: rgba(62, 224, 200, 0.42); background: rgba(62, 224, 200, 0.12); }
.hud-chip.is-chips i { color: #2c9e8c; margin-right: 2px; }
.hud-chip.is-chips b { color: #227c6e; }

/* HUD 常驻「商店」入口：对饮间隙随时可点开 */
.hud-chip.hud-shop {
  cursor: pointer;
  border-color: rgba(62, 224, 200, 0.55);
  background: linear-gradient(145deg, rgba(190, 244, 234, 0.9), rgba(150, 224, 210, 0.82));
  color: #1d6b60;
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  transition: transform 0.16s ease, filter 0.2s ease;
}
.hud-chip.hud-shop i { color: #1d6b60; font-size: 11px; }
.hud-chip.hud-shop:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.05); }
.hud-chip.hud-shop:disabled { cursor: not-allowed; opacity: 0.45; }

/* HUD 右上角常驻「规则」入口（开场遮罩期间也可点） */
.hud-chip.hud-rules {
  cursor: pointer;
  border-color: rgba(176, 138, 74, 0.5);
  background: rgba(255, 253, 247, 0.86);
  color: #8a6a2e;
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  transition: transform 0.16s ease, filter 0.2s ease, border-color 0.2s ease;
}
.hud-chip.hud-rules i { color: #C8982E; font-size: 11px; }
.hud-chip.hud-rules:hover { transform: translateY(-1px); border-color: rgba(176, 138, 74, 0.8); filter: brightness(1.03); }

/* 临时排版位置控件 */
.spark-pos-panel {
  position: absolute;
  right: 22px;
  top: 60px;
  z-index: 40;
  width: 236px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(176, 138, 74, 0.5);
  background: rgba(255, 253, 247, 0.97);
  box-shadow: 0 8px 24px rgba(90, 64, 28, 0.2);
  color: #6b5a40;
}
.spark-pos-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: #8a6a2e;
  margin-bottom: 8px;
}
.spark-pos-close {
  border: none;
  background: transparent;
  color: #a3947f;
  font-size: 13px;
  cursor: pointer;
  padding: 0 2px;
}
.spark-pos-close:hover { color: #6b4f2a; }
.spark-pos-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 7px;
}
.spark-pos-row label { font-size: 11px; color: #6b5a40; white-space: nowrap; }
.spark-pos-row input[type="range"] {
  flex: 1;
  min-width: 0;
  accent-color: #C8982E;
  cursor: pointer;
}
.spark-pos-row span {
  min-width: 42px;
  text-align: right;
  font-size: 11px;
  font-family: "Cascadia Mono", Consolas, monospace;
  color: #8a6a2e;
}
.spark-pos-reset {
  margin-top: 2px;
  width: 100%;
  padding: 4px 0;
  border: 1px solid rgba(176, 138, 74, 0.35);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.7);
  color: #8a6a2e;
  font-size: 11px;
  cursor: pointer;
}
.spark-pos-reset:hover { background: rgba(239, 195, 122, 0.18); }
.rules-fab {
  position: fixed;
  top: calc(var(--safe-top, 0px) + 16px);
  right: 20px;
  z-index: 65;
  backdrop-filter: blur(6px);
  box-shadow: 0 6px 18px rgba(90, 70, 40, 0.16);
}

/* 「萤火商店」按钮 */
.shop-open {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  border-radius: 999px;
  border: 1px solid rgba(62, 224, 200, 0.55);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #1d6b60;
  background: linear-gradient(145deg, rgba(190, 244, 234, 0.9), rgba(150, 224, 210, 0.82));
  box-shadow: 0 6px 16px rgba(62, 224, 200, 0.22);
  transition: transform 0.16s ease, filter 0.2s ease;
}
.shop-open:hover { transform: translateY(-1px); filter: brightness(1.05); }
.shop-open:active { transform: translateY(0) scale(0.98); }

/* ---------- 萤火商店弹层 ---------- */
.shop-mask {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(52, 38, 22, 0.56);
  backdrop-filter: blur(5px);
}
.shop-panel {
  width: min(760px, 100%);
  max-height: 88vh;
  overflow-y: auto;
  padding: 22px 24px 20px;
  border-radius: 18px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  background: linear-gradient(160deg, #fbf6ea, #f5ead6);
  box-shadow: 0 24px 60px rgba(52, 38, 22, 0.34);
  color: #6b5a40;
}
.shop-head { display: flex; align-items: center; gap: 12px; }
.shop-title { font-family: "Noto Serif SC", serif; font-size: 20px; font-weight: 700; color: #B08A4A; letter-spacing: 0.08em; }
.shop-title i { margin-right: 6px; }
.shop-wallet {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(62, 224, 200, 0.42);
  background: rgba(62, 224, 200, 0.12);
  font-size: 12.5px;
  color: #227c6e;
}
.shop-wallet i { color: #2c9e8c; }
.shop-wallet b { font-family: "Cascadia Mono", Consolas, monospace; font-size: 14px; }
.shop-close {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: rgba(255, 255, 255, 0.6);
  color: #8a7a64;
  cursor: pointer;
}
.shop-close:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.7); }
.shop-sub { margin: 8px 0 14px; font-size: 12px; color: #a3947f; }
.shop-msg {
  margin-bottom: 12px;
  padding: 7px 12px;
  border-radius: 8px;
  background: rgba(239, 195, 122, 0.24);
  border: 1px solid rgba(200, 152, 46, 0.4);
  font-size: 12.5px;
  color: #8a6a2e;
}
.shop-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
.shop-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 13px;
  border-radius: 12px;
  border: 1px solid rgba(176, 138, 74, 0.32);
  background: rgba(255, 255, 255, 0.66);
}
.shop-item.is-sold { opacity: 0.55; }
.shop-item__top { display: flex; align-items: center; gap: 7px; font-size: 14px; color: #8a6a2e; }
.shop-item__top i { color: #C8982E; }
.shop-item__desc { margin: 0; font-size: 11.5px; line-height: 1.5; color: #8a7a64; min-height: 34px; }
.shop-pick { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #a3947f; }
.shop-select {
  width: 100%;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: #fffdf7;
  color: #6b5a40;
  font: inherit;
  font-size: 11.5px;
}
.shop-item__foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 4px; }
.shop-price { display: inline-flex; align-items: center; gap: 4px; font-family: "Cascadia Mono", Consolas, monospace; font-size: 13px; font-weight: 700; color: #227c6e; }
.shop-price i { color: #2c9e8c; }
.shop-buy {
  padding: 5px 15px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  transition: transform 0.14s ease, filter 0.2s ease;
}
.shop-buy:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.06); }
.shop-buy:disabled { cursor: not-allowed; opacity: 0.45; }
.shop-foot { margin-top: 16px; display: flex; justify-content: center; }
.shop-go {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 26px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 8px 18px rgba(201, 143, 58, 0.32);
}
.shop-go:hover { filter: brightness(1.06); }

/* ---------- 牌堆 + 手牌区 ---------- */

.spark-deck-footer {
  position: relative;
  z-index: 5;
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: end;
  gap: 16px;
  padding: 2px 0 0;
  border-top: 1px solid rgba(176, 138, 74, 0.18);
}

.deck-pile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 9px 14px 8px;
  border-radius: 14px;
  border: 1px solid rgba(176, 138, 74, 0.34);
  background: rgba(255, 255, 255, 0.55);
}

.deck-pile-head { display: flex; align-items: baseline; gap: 8px; font-size: 12px; letter-spacing: 0.1em; color: #8a7a64; }
.deck-pile-head b { font-family: "Cascadia Mono", Consolas, monospace; color: #B08A4A; }

/* 10 张牌背叠成一摞（不是摊开）：每张只错开 1px，只露出叠层边缘 */
.deck-pile-cards {
  --cw: clamp(68px, 9vh, 94px);
  position: relative;
  width: calc(var(--cw) + 11px);
  height: calc(var(--cw) * 1.5 + 11px);
}

.deck-mini {
  position: absolute;
  left: 0;
  top: 0;
  width: var(--cw);
  height: calc(var(--cw) * 1.5);
  border-radius: 8px;
  overflow: hidden;
  transform: translate(calc(var(--i) * 1.1px), calc(var(--i) * 1.1px));
  z-index: calc(10 - var(--i));
  box-shadow: 0 2px 5px rgba(40, 26, 10, 0.28);
  transition: transform 0.2s ease;
}

/* 悬停时整摞轻轻错开一点，看得出是 10 张叠在一起 */
.deck-pile:hover .deck-mini {
  transform: translate(calc(var(--i) * 1.9px), calc(var(--i) * 1.9px));
}

.deck-back {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7%;
  border-radius: 8px;
  border: 1.5px solid rgba(200, 152, 46, 0.75);
  background:
    radial-gradient(circle at 50% 44%, rgba(200, 152, 46, 0.24), transparent 60%),
    repeating-linear-gradient(45deg, rgba(200, 152, 46, 0.13) 0 2px, transparent 2px 9px),
    repeating-linear-gradient(-45deg, rgba(200, 152, 46, 0.1) 0 2px, transparent 2px 9px),
    linear-gradient(155deg, #3d2c18 0%, #1c140b 58%, #2c1e10 100%);
  box-shadow: inset 0 0 0 3px rgba(18, 12, 6, 0.85), inset 0 0 0 4px rgba(200, 152, 46, 0.42);
}

.deck-back__ico {
  width: 44%;
  height: auto;
  fill: #ecbd6c;
  filter: drop-shadow(0 0 7px rgba(239, 195, 122, 0.5));
}

.deck-back__txt {
  font-family: "Noto Serif SC", "Songti SC", "STSong", serif;
  font-size: clamp(9px, 1.2vh, 12px);
  letter-spacing: 0.32em;
  text-indent: 0.32em;
  color: rgba(242, 216, 162, 0.88);
}

.deck-pile-tip { font-size: 10px; letter-spacing: 0.04em; color: #a3947f; }

.hand-area { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; transition: opacity 0.2s ease; }
.hand-area.is-inactive { opacity: 0.66; }
.hand-area.is-inactive .hand-slot { cursor: pointer; }

.hand-label { display: flex; align-items: baseline; gap: 8px; font-size: 12px; letter-spacing: 0.12em; color: #8a7a64; }
.hand-label b { font-family: "Cascadia Mono", Consolas, monospace; font-weight: 700; color: #B08A4A; letter-spacing: 0.04em; }
.hand-tip { font-style: normal; font-size: 10.5px; letter-spacing: 0.02em; color: #a3947f; }

/* 可出牌 / 不可出牌 时间段标识 */
.hand-phase {
  font-style: normal;
  font-size: 10px;
  letter-spacing: 0.06em;
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid transparent;
  line-height: 1.5;
}
.hand-phase.is-open {
  color: #8a6a2e;
  border-color: rgba(200, 152, 46, 0.5);
  background: rgba(239, 195, 122, 0.24);
}
.hand-phase.is-closed {
  color: #a3947f;
  border-color: rgba(163, 148, 127, 0.42);
  background: rgba(163, 148, 127, 0.14);
}

.hand-row { width: 100%; display: flex; align-items: flex-end; justify-content: center; min-height: clamp(206px, 26vh, 252px); }
.hand-track { display: flex; align-items: flex-end; justify-content: center; gap: 6px; width: 100%; flex-wrap: nowrap; padding: 14px 10px 10px; box-sizing: border-box; }

.hand-slot {
  flex: 0 0 clamp(86px, 12vh, 132px);
  width: clamp(86px, 12vh, 132px);
  position: relative;
  touch-action: none;
  cursor: grab;
  margin-inline: var(--fan-pull, 0px);
}

.hand-slot:hover { z-index: 40 !important; }

/* 扇形：内层按 --fan-rot 旋转，不和外层 transition-group 的 FLIP transform 冲突 */
.hand-fan {
  width: 100%;
  transform-origin: 50% 132%;
  transform: rotate(var(--fan-rot, 0deg));
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.25s ease;
  will-change: transform;
}
.hand-slot:hover .hand-fan {
  transform: rotate(var(--fan-rot, 0deg)) translateY(-16px) scale(1.04);
}

.hand-slot:active { cursor: grabbing; }
.hand-slot.is-dragging { opacity: 0.25; }
.hand-slot.is-pending-out { opacity: 0.16; pointer-events: none; }
.hand-slot.is-pending-out .hand-fan { filter: grayscale(0.6); }
.hand-slot.is-denied .hand-fan { animation: denyShake 0.36s ease; }

@keyframes denyShake {
  0%, 100% { transform: rotate(var(--fan-rot, 0deg)) translateX(0); }
  20% { transform: rotate(var(--fan-rot, 0deg)) translateX(-6px) rotate(-0.8deg); }
  45% { transform: rotate(var(--fan-rot, 0deg)) translateX(5px) rotate(0.6deg); }
  70% { transform: rotate(var(--fan-rot, 0deg)) translateX(-3px); }
  88% { transform: rotate(var(--fan-rot, 0deg)) translateX(2px); }
}

.hand-empty {
  display: grid;
  place-items: center;
  min-height: 160px;
  padding: 0 18px;
  border-radius: 14px;
  border: 1px dashed rgba(176, 138, 74, 0.42);
  background: rgba(255, 255, 255, 0.4);
  font-size: 12px;
  letter-spacing: 0.06em;
  color: #a3947f;
}

.card-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.card-leave-to { opacity: 0; transform: translateY(18px) scale(0.9); }
.card-move { transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1); }

/* 拖拽预览卡 */
.drag-ghost {
  position: fixed;
  z-index: 150;
  width: 108px;
  height: 162px;
  transform: translate(-50%, -50%) rotate(-4deg) scale(1.06);
  border-radius: 10px;
  border: 1.5px solid rgba(239, 195, 122, 0.9);
  box-shadow: 0 16px 34px rgba(60, 40, 12, 0.45), 0 0 20px rgba(239, 195, 122, 0.45);
  overflow: hidden;
  pointer-events: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.drag-ghost.is-back {
  border-color: rgba(91, 201, 160, 0.95);
  box-shadow: 0 16px 34px rgba(40, 60, 48, 0.4), 0 0 24px rgba(91, 201, 160, 0.6);
}

.drag-ghost img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }

.drag-ghost span {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 4px 0;
  font-size: 12px;
  text-align: center;
  letter-spacing: 0.1em;
  color: #fff7e6;
  background: linear-gradient(to top, rgba(20, 14, 6, 0.92), rgba(20, 14, 6, 0));
}

/* ---------- 开场说明 ---------- */

.intro-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: radial-gradient(circle at 50% 42%, rgba(251, 247, 238, 0.9), rgba(236, 228, 212, 0.95) 72%);
  backdrop-filter: blur(6px);
  animation: fadeIn 0.3s ease both;
}

@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

.intro-panel {
  width: min(100%, 600px);
  max-height: calc(100vh - 30px);
  overflow: auto;
  padding: 22px 28px 20px;
  border-radius: 20px;
  border: 1px solid rgba(176, 138, 74, 0.42);
  background: #fbf7ee;
  box-shadow: 0 24px 60px rgba(90, 70, 40, 0.26), 0 2px 8px rgba(176, 138, 74, 0.12);
  text-align: center;
}

.intro-eyebrow { font-size: 10.5px; letter-spacing: 0.32em; color: #2D7A5F; }

.intro-title {
  margin: 6px 0 6px;
  font-family: "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif;
  font-size: clamp(26px, 4.4vh, 36px);
  font-weight: 600;
  letter-spacing: 0.3em;
  text-indent: 0.3em;
  background: linear-gradient(180deg, #e0b662 0%, #c8982e 52%, #8a6a2e 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 6px rgba(176, 138, 74, 0.25));
}

.intro-desc { margin: 0 0 12px; font-size: 12.5px; line-height: 1.7; letter-spacing: 0.03em; color: #8a7a64; }
.intro-rules-hint { margin: 0 0 12px; font-size: 11px; letter-spacing: 0.04em; color: #a08d70; }
.intro-rules-hint i { color: #C8982E; margin-right: 4px; }

.stat-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 14px;
  padding: 7px 10px;
  margin-bottom: 12px;
  border-radius: 10px;
  background: rgba(176, 138, 74, 0.09);
  border: 1px solid rgba(176, 138, 74, 0.18);
  font-size: 11px;
  color: #8a7a64;
}
.stat-strip b { color: #B08A4A; font-family: "Cascadia Mono", Consolas, monospace; }

.intro-reward {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px 12px;
  margin-bottom: 14px;
  font-size: 11.5px;
  letter-spacing: 0.03em;
  color: #8a7a64;
}
.intro-reward b { color: #B08A4A; font-family: "Cascadia Mono", Consolas, monospace; }
.intro-daily { width: 100%; font-size: 10.5px; color: #a3947f; }
.intro-actions { display: flex; align-items: center; justify-content: center; gap: 12px; }

.intro-start {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 34px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 10px 24px rgba(201, 143, 58, 0.38);
  transition: transform 0.16s ease, filter 0.2s ease;
}
.intro-start:hover { transform: translateY(-1px); filter: brightness(1.05); }

.intro-refuse {
  padding: 10px 22px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.4);
  background: rgba(255, 255, 255, 0.55);
  color: #8a7a64;
  font: inherit;
  font-size: 12.5px;
  letter-spacing: 0.14em;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s;
}
.intro-refuse:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.7); }

/* ---------- 开场剧情（文字 + 程序化光效 + 静态图 CSS 动效，零视频 / 零动画素材；配色与项目「纸感棕金」主题一致） ---------- */

.story-mask {
  position: fixed;
  inset: 0;
  z-index: 70;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: #3a3126;
  background: radial-gradient(circle at 50% 34%, #fffaf0 0%, #faf3e3 46%, #eddec4 100%);
  box-shadow: inset 0 0 180px rgba(120, 86, 36, 0.16);
  user-select: none;
}
.story-enter-active, .story-leave-active { transition: opacity 0.42s ease; }
.story-enter-from, .story-leave-to { opacity: 0; }

.story-bg { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.story-glow {
  position: absolute;
  left: 50%;
  top: 34%;
  width: min(112vmin, 860px);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, rgba(239, 195, 122, 0.52) 0%, rgba(200, 152, 46, 0.2) 38%, rgba(251, 247, 238, 0) 68%);
  filter: blur(14px);
  animation: storyGlow 7s ease-in-out infinite;
}
@keyframes storyGlow {
  0%, 100% { opacity: 0.55; transform: translate(-50%, -50%) scale(0.96); }
  50% { opacity: 0.95; transform: translate(-50%, -50%) scale(1.05); }
}

.story-ember {
  position: absolute;
  left: calc(var(--n) * 7.1%);
  bottom: -6vh;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(200, 152, 46, 0.92) 0%, rgba(239, 195, 122, 0.46) 45%, rgba(239, 195, 122, 0) 72%);
  opacity: 0;
  animation: storyEmber calc(8.4s + var(--n) * 0.55s) linear infinite;
  animation-delay: calc(var(--n) * -1.31s);
}
@keyframes storyEmber {
  0% { transform: translate3d(0, 0, 0) scale(0.6); opacity: 0; }
  10% { opacity: 0.8; }
  78% { opacity: 0.4; }
  100% { transform: translate3d(calc((var(--n) - 7.5) * 7px), -110vh, 0) scale(1.1); opacity: 0; }
}

.story-flash {
  position: absolute;
  inset: 0;
  opacity: 0;
  background: radial-gradient(circle at 50% 40%, rgba(255, 246, 222, 0.9), rgba(239, 195, 122, 0) 62%);
  pointer-events: none;
}

/* 三盏灯：始终在场，场景切换时靠缩放 / 明暗让位 */
.story-lamps {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: clamp(10px, 4.5vw, 68px);
  margin-top: -14vh;
  transition: transform 0.85s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.6s ease, filter 0.6s ease;
}
.story-lamp {
  position: relative;
  width: clamp(92px, 17vmin, 176px);
  aspect-ratio: 1;
  opacity: 0;
  animation: storyLampIn 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
  animation-delay: calc(0.35s + var(--i) * 0.4s);
}
@keyframes storyLampIn {
  from { opacity: 0; transform: translateY(26px) scale(0.86); }
  to { opacity: 1; transform: none; }
}
.story-lamp__halo {
  position: absolute;
  left: 50%;
  top: 52%;
  width: 116%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, rgba(239, 195, 122, 0.55) 0%, rgba(200, 152, 46, 0.16) 42%, rgba(251, 247, 238, 0) 68%);
  filter: blur(10px);
  animation: storyHalo 3.8s ease-in-out infinite;
  animation-delay: calc(var(--i) * -1.3s);
}
@keyframes storyHalo {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
}
.story-lamp img {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: brightness(1.02) drop-shadow(0 8px 14px rgba(120, 86, 36, 0.22)) drop-shadow(0 0 20px rgba(239, 195, 122, 0.45));
  animation: storyLampBreath 3.8s ease-in-out infinite;
  animation-delay: calc(var(--i) * -1.3s);
}
@keyframes storyLampBreath {
  0%, 100% { filter: brightness(0.97) drop-shadow(0 6px 12px rgba(120, 86, 36, 0.2)) drop-shadow(0 0 14px rgba(239, 195, 122, 0.32)); }
  50% { filter: brightness(1.08) drop-shadow(0 8px 16px rgba(120, 86, 36, 0.24)) drop-shadow(0 0 28px rgba(239, 195, 122, 0.68)); }
}

/* 分幕：牌面展示 → 灯上移缩小；留言卡 → 灯压暗；点火 → 灯全亮 + 闪白 */
.scene-cards .story-lamps { transform: translateY(-23vh) scale(0.52); opacity: 0.48; filter: saturate(0.82) brightness(0.94); }
.scene-devnote .story-lamps { transform: scale(0.92); opacity: 0.24; filter: blur(1px) saturate(0.7); }
.scene-ignite .story-lamps { transform: translateY(-3vh) scale(1.04); }
.scene-ignite .story-glow { animation-duration: 2.4s; opacity: 1; }
.scene-ignite .story-lamp img {
  animation: none;
  filter: brightness(1.12) drop-shadow(0 8px 16px rgba(120, 86, 36, 0.24)) drop-shadow(0 0 30px rgba(200, 152, 46, 0.8));
}
.scene-ignite .story-lamp__halo {
  animation: none;
  opacity: 1;
  background: radial-gradient(circle, rgba(239, 195, 122, 0.72) 0%, rgba(200, 152, 46, 0.22) 44%, rgba(251, 247, 238, 0) 70%);
}
.scene-ignite .story-ember { animation-duration: 3.4s; }
.scene-ignite .story-flash { animation: storyFlash 1.1s ease-out 0.1s forwards; }
@keyframes storyFlash {
  0% { opacity: 0; }
  22% { opacity: 1; }
  100% { opacity: 0; }
}

/* 萤火牌展示 */
.story-cards {
  position: absolute;
  left: 50%;
  top: 42%;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: clamp(10px, 2vw, 24px);
  transform: translate(-50%, -50%);
  perspective: 900px;
  pointer-events: none;
}
.story-cards-enter-active, .story-cards-leave-active { transition: opacity 0.3s ease; }
.story-cards-enter-from, .story-cards-leave-to { opacity: 0; }
.story-card {
  position: relative;
  width: clamp(98px, 15vmin, 164px);
  aspect-ratio: 2 / 3;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(176, 138, 74, 0.55);
  box-shadow: 0 16px 30px rgba(90, 64, 28, 0.28), 0 0 18px rgba(239, 195, 122, 0.32);
  opacity: 0;
  transform: rotateY(var(--rot, 0deg)) rotateX(3deg);
  animation:
    storyCardIn 0.78s cubic-bezier(0.2, 0.85, 0.25, 1) forwards,
    storyCardGlow 3.8s ease-in-out infinite;
  animation-delay: calc(0.12s + var(--i) * 0.16s), calc(0.95s + var(--i) * 0.3s);
}
@keyframes storyCardIn {
  from { opacity: 0; transform: translateY(46px) rotateY(calc(var(--rot, 0deg) * 3)) rotateX(10deg) scale(0.9); }
  to { opacity: 1; transform: translateY(0) rotateY(var(--rot, 0deg)) rotateX(3deg) scale(1); }
}
@keyframes storyCardGlow {
  0%, 100% { box-shadow: 0 16px 30px rgba(90, 64, 28, 0.28), 0 0 16px rgba(239, 195, 122, 0.3); }
  50% { box-shadow: 0 18px 34px rgba(90, 64, 28, 0.32), 0 0 30px rgba(200, 152, 46, 0.5); }
}
.story-card img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 20%;
  filter: saturate(0.95) brightness(0.96);
}
.story-card__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(40, 28, 12, 0.92) 0%, rgba(40, 28, 12, 0.34) 34%, rgba(40, 28, 12, 0) 56%);
  pointer-events: none;
}
.story-card::after {
  content: "";
  position: absolute;
  top: -40%;
  left: -70%;
  width: 46%;
  height: 180%;
  background: linear-gradient(100deg, rgba(255, 255, 255, 0) 0%, rgba(255, 244, 214, 0.42) 50%, rgba(255, 255, 255, 0) 100%);
  transform: rotate(14deg);
  animation: storyCardShine 4.6s ease-in-out infinite;
  animation-delay: calc(1s + var(--i) * 0.5s);
  pointer-events: none;
}
@keyframes storyCardShine {
  0%, 62% { left: -70%; }
  100% { left: 130%; }
}
.story-card__meta {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  padding: 10px 9px 8px;
}
.story-card__meta b {
  font-family: "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif;
  font-size: 13px;
  letter-spacing: 0.1em;
  color: #fbf3e0;
  text-shadow: 0 1px 6px rgba(40, 28, 12, 0.6);
}
.story-card__meta span { font-size: 9px; letter-spacing: 0.08em; color: rgba(239, 195, 122, 0.85); }

/* 开发者留言卡（纸感便签，与「规则」面板同系） */
.story-note {
  position: absolute;
  left: 50%;
  top: 42%;
  z-index: 4;
  width: min(600px, calc(100% - 40px));
  max-height: 64vh;
  overflow: auto;
  transform: translate(-50%, -50%);
  padding: 22px 26px 18px;
  border-radius: 14px;
  border: 1px solid rgba(176, 138, 74, 0.5);
  background: linear-gradient(160deg, #fbf6ea, #f3e6ce);
  box-shadow: 0 22px 52px rgba(90, 64, 28, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.7);
  text-align: left;
  cursor: pointer;
}
.story-note-enter-active, .story-note-leave-active { transition: opacity 0.32s ease, transform 0.32s ease; }
.story-note-enter-from, .story-note-leave-to { opacity: 0; transform: translate(-50%, -46%) scale(0.97); }
.story-note__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px dashed rgba(176, 138, 74, 0.42);
  font-size: 11px;
  letter-spacing: 0.28em;
  color: #B08A4A;
}
.story-note__head i { color: #C8982E; }
.story-note__line {
  margin: 0 0 10px;
  font-size: clamp(12.5px, 1.65vh, 14px);
  line-height: 1.85;
  letter-spacing: 0.02em;
  color: #5c4a30;
}
.story-note__line:last-of-type { margin-bottom: 4px; }
.story-note__hint {
  display: block;
  margin-top: 8px;
  text-align: right;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: #B08A4A;
  animation: storyNext 1.5s ease-in-out infinite;
}

/* 跳过剧情 */
.story-skip {
  position: absolute;
  top: 16px;
  right: 18px;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.4);
  background: rgba(255, 250, 240, 0.82);
  color: #8a7a64;
  font: inherit;
  font-size: 11px;
  letter-spacing: 0.12em;
  cursor: pointer;
  backdrop-filter: blur(6px);
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}
.story-skip:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.75); background: rgba(255, 250, 240, 0.96); }

/* 底部对话框（流萤 / 旁白；纸感面板） */
.story-dialog {
  position: absolute;
  left: 50%;
  bottom: clamp(16px, 4.2vh, 40px);
  z-index: 5;
  width: min(860px, calc(100% - 32px));
  min-height: clamp(104px, 16vh, 128px);
  transform: translateX(-50%);
  padding: 16px 22px 14px;
  border-radius: 14px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  background: linear-gradient(180deg, rgba(253, 249, 240, 0.96), rgba(246, 237, 221, 0.97));
  backdrop-filter: blur(8px);
  box-shadow: 0 16px 40px rgba(90, 64, 28, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.7);
  cursor: pointer;
}
.story-dialog__who { margin-bottom: 8px; }
.story-dialog__who span {
  display: inline-block;
  padding: 2px 11px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.2em;
  color: #4b3214;
  background: linear-gradient(180deg, #f6d79b, #e2ae62);
  box-shadow: 0 2px 8px rgba(176, 138, 74, 0.28);
}
.story-dialog.is-narration .story-dialog__who span {
  color: #2D7A5F;
  background: rgba(45, 122, 95, 0.12);
  box-shadow: none;
  border: 1px solid rgba(45, 122, 95, 0.28);
}
.story-dialog__text {
  margin: 0;
  min-height: 1.8em;
  font-size: clamp(13px, 1.75vh, 15px);
  line-height: 1.8;
  letter-spacing: 0.03em;
  color: #3a3126;
}
.story-caret {
  display: inline-block;
  width: 7px;
  height: 1.05em;
  margin-left: 3px;
  vertical-align: -0.16em;
  background: rgba(176, 138, 74, 0.9);
  animation: storyCaret 0.8s steps(2, start) infinite;
}
@keyframes storyCaret {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}
.story-dialog__next {
  position: absolute;
  right: 18px;
  bottom: 11px;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: #B08A4A;
  animation: storyNext 1.5s ease-in-out infinite;
}
@keyframes storyNext {
  0%, 100% { opacity: 0.55; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(3px); }
}

/* 第二幕选择 */
.story-choices {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  animation: storyChoicesIn 0.35s ease both;
}
@keyframes storyChoicesIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
.story-choice {
  padding: 10px 16px;
  border-radius: 10px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  background: rgba(255, 252, 244, 0.9);
  color: #5c4a30;
  font: inherit;
  font-size: 13px;
  letter-spacing: 0.06em;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(90, 64, 28, 0.1);
  transition: transform 0.16s ease, border-color 0.2s ease, background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
}
.story-choice:hover {
  transform: translateY(-1px);
  border-color: #C8982E;
  background: #fffaf0;
  color: #8a6a2e;
  box-shadow: 0 8px 20px rgba(200, 152, 46, 0.2);
}

/* 终幕按钮（与开场「好吧，开盏 / 拒绝」同系） */
.story-final {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
  animation: storyChoicesIn 0.35s ease both;
}
.story-start {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 30px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 10px 24px rgba(201, 143, 58, 0.38);
  transition: transform 0.16s ease, filter 0.2s ease;
}
.story-start:hover { transform: translateY(-1px); filter: brightness(1.05); }
.story-rules {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 20px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.4);
  background: rgba(255, 255, 255, 0.55);
  color: #8a7a64;
  font: inherit;
  font-size: 12.5px;
  letter-spacing: 0.14em;
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease, background 0.2s ease;
}
.story-rules:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.7); background: rgba(255, 250, 240, 0.96); }

@media (prefers-reduced-motion: reduce) {
  .story-glow, .story-ember, .story-lamp img, .story-lamp__halo, .story-card, .story-card::after,
  .story-dialog__next, .story-note__hint, .story-caret, .story-choices, .story-final {
    animation: none !important;
  }
  .story-lamp, .story-card { opacity: 1; }
}

/* ---------- 亮牌演出 ---------- */

.reveal {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: pointer;
  background: radial-gradient(circle at 50% 46%, rgba(84, 60, 28, 0.86), rgba(20, 14, 8, 0.95) 64%);
  backdrop-filter: blur(7px);
}
.reveal-enter-active, .reveal-leave-active { transition: opacity 0.28s ease; }
.reveal-enter-from, .reveal-leave-to { opacity: 0; }

.reveal__glow {
  position: absolute;
  left: 50%;
  top: 47%;
  width: 124vmin;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  pointer-events: none;
  background: radial-gradient(circle, rgba(239, 195, 122, 0.4) 0%, rgba(91, 201, 160, 0.14) 34%, transparent 64%);
  filter: blur(8px);
}

.reveal__fx { position: absolute; inset: 0; pointer-events: none; }
.reveal__fx :deep(canvas) { position: absolute; inset: 0; display: block; }
.reveal__stage { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: clamp(8px, 1.6vh, 14px); }
.reveal__cardWrap { position: relative; }

.reveal__ring {
  position: absolute;
  left: 50%;
  top: 50%;
  height: 128%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: none;
  background: conic-gradient(
    from 0deg,
    transparent 0 6%,
    rgba(239, 195, 122, 0.85) 10%,
    transparent 17% 32%,
    rgba(91, 201, 160, 0.75) 40%,
    transparent 49% 64%,
    rgba(255, 233, 194, 0.82) 72%,
    transparent 80% 100%
  );
  -webkit-mask: radial-gradient(closest-side, transparent 77%, #000 78%, #000 80%, transparent 81%);
  mask: radial-gradient(closest-side, transparent 77%, #000 78%, #000 80%, transparent 81%);
  filter: blur(0.6px) drop-shadow(0 0 12px rgba(239, 195, 122, 0.55));
  animation: ringSpin 8s linear infinite;
}
@keyframes ringSpin { to { transform: translate(-50%, -50%) rotate(360deg); } }

.reveal__card {
  position: relative;
  z-index: 2;
  height: min(56vh, 520px);
  aspect-ratio: 9 / 16;
  overflow: hidden;
  border-radius: 3px;
  border: 1px solid rgba(239, 220, 178, 0.6);
  box-shadow:
    0 0 0 1px rgba(200, 152, 46, 0.3),
    0 0 44px rgba(239, 195, 122, 0.35),
    0 0 100px rgba(91, 201, 160, 0.16),
    0 30px 70px rgba(0, 0, 0, 0.6);
  animation: cardReveal 0.48s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.reveal__card img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; pointer-events: none; }
@keyframes cardReveal {
  from { opacity: 0; transform: translateY(22px) scale(0.84); filter: blur(10px); }
  to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
}

.reveal__title { display: flex; flex-direction: column; align-items: center; gap: 4px; animation: titleReveal 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) 0.16s both; }
@keyframes titleReveal { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
.reveal__eyebrow { font-size: 10px; letter-spacing: 0.3em; color: rgba(239, 201, 135, 0.9); }
.reveal__skill {
  font-family: "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif;
  font-weight: 600;
  font-size: clamp(24px, 3.8vh, 38px);
  line-height: 1.15;
  letter-spacing: 0.3em;
  text-indent: 0.3em;
  background: linear-gradient(180deg, #fff6e2 0%, #f1cb8b 55%, #b58c4e 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 0 16px rgba(239, 195, 122, 0.4));
}
.reveal__sub { font-size: 12px; letter-spacing: 0.12em; color: rgba(240, 230, 212, 0.8); text-align: center; padding: 0 12px; }

.reveal__close {
  position: absolute;
  left: 50%;
  bottom: 14px;
  z-index: 3;
  transform: translateX(-50%);
  padding: 6px 14px;
  font: inherit;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: rgba(230, 216, 190, 0.6);
  background: none;
  border: none;
  cursor: pointer;
}

/* ---------- 规则弹层（右上角「规则」按钮打开） ---------- */

.rules-mask {
  position: fixed;
  inset: 0;
  z-index: 130;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(52, 38, 22, 0.56);
  backdrop-filter: blur(5px);
  animation: fadeIn 0.22s ease both;
}

.rules-panel {
  width: min(720px, 100%);
  max-height: 88vh;
  overflow-y: auto;
  padding: 22px 24px 18px;
  border-radius: 18px;
  border: 1px solid rgba(176, 138, 74, 0.45);
  background: linear-gradient(160deg, #fbf6ea, #f5ead6);
  box-shadow: 0 24px 60px rgba(52, 38, 22, 0.34);
  color: #6b5a40;
}

.rules-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.rules-title {
  font-family: "Noto Serif SC", serif;
  font-size: 20px;
  font-weight: 700;
  color: #B08A4A;
  letter-spacing: 0.08em;
}
.rules-title i { margin-right: 6px; color: #C8982E; }
.rules-close {
  margin-left: auto;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(176, 138, 74, 0.35);
  background: rgba(255, 255, 255, 0.6);
  color: #8a7a64;
  cursor: pointer;
}
.rules-close:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.7); }
.rule-doc {
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;
}
.rule-doc > li {
  padding: 10px 13px 11px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(176, 138, 74, 0.22);
}
.rule-doc h4 {
  margin: 0 0 5px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #8a6a2e;
}
.rule-doc p { margin: 0; font-size: 11.5px; line-height: 1.7; color: #5c5142; }
.rule-sub {
  margin: 0;
  padding: 0 0 0 14px;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rule-doc p + .rule-sub { margin-top: 4px; }
.rule-sub li {
  position: relative;
  font-size: 11.5px;
  line-height: 1.7;
  color: #5c5142;
}
.rule-sub li::before {
  content: '';
  position: absolute;
  left: -11px;
  top: 0.72em;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #C8982E;
}
.rule-sub b { color: #8a6a2e; font-weight: 700; }
.rules-foot { display: flex; justify-content: center; }
.rules-ok {
  padding: 9px 28px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 8px 18px rgba(201, 143, 58, 0.32);
}
.rules-ok:hover { filter: brightness(1.06); }

/* ---------- 结算 ---------- */

.result-mask {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(46, 34, 18, 0.42);
  backdrop-filter: blur(6px);
  animation: fadeIn 0.25s ease both;
}

.result-card {
  width: min(100%, 430px);
  max-height: 94vh;
  overflow-y: auto;
  padding: 22px 24px 20px;
  border-radius: 20px;
  text-align: center;
  border: 1px solid rgba(176, 138, 74, 0.42);
  background: #fbf7ee;
  box-shadow: 0 24px 60px rgba(90, 70, 40, 0.3), 0 2px 8px rgba(176, 138, 74, 0.12);
}

.result-mark {
  width: 54px;
  height: 54px;
  margin: 0 auto 8px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 22px;
  color: #fffaf0;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 8px 20px rgba(201, 143, 58, 0.38);
}
.result-card.is-player_lose .result-mark { background: linear-gradient(145deg, #c9c2b0, #8f8672); color: #fffdf8; box-shadow: 0 8px 20px rgba(143, 134, 114, 0.3); }
.result-card.is-draw .result-mark { background: linear-gradient(145deg, #dfd4bd, #b3a488); color: #fffdf8; box-shadow: 0 8px 20px rgba(179, 164, 136, 0.3); }
.result-eyebrow { font-size: 10px; letter-spacing: 0.26em; color: #a08d70; margin-bottom: 4px; }
.result-title { margin: 0 0 4px; font-size: 19px; letter-spacing: 0.14em; color: #6b5a40; }
.result-sub { margin: 0 0 12px; font-size: 12px; line-height: 1.6; color: #8a7a64; }

.result-total {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0 0 12px;
  padding: 10px 14px;
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(240, 189, 98, 0.22), rgba(201, 143, 58, 0.1));
  border: 1px solid rgba(201, 143, 58, 0.3);
}
.result-total__label { font-size: 11.5px; letter-spacing: 0.08em; color: #8a7a64; }
.result-total__num {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 26px;
  line-height: 1;
  font-weight: 700;
  color: #B08A4A;
}
.result-total__now { font-size: 11px; color: #9a8a74; }
.result-total__now i { color: #C8982E; margin-right: 2px; }

.result-list {
  margin: 0 0 12px;
  padding: 10px 14px;
  list-style: none;
  border-radius: 14px;
  background: rgba(176, 138, 74, 0.08);
  border: 1px solid rgba(176, 138, 74, 0.2);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.result-list li { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; color: #6b5a40; }
.result-list li span { text-align: left; }
.result-list b { color: #B08A4A; font-weight: 700; font-family: "Cascadia Mono", Consolas, monospace; letter-spacing: 0.02em; white-space: nowrap; }
.result-list li.is-total {
  margin-top: 3px;
  padding-top: 8px;
  border-top: 1px dashed rgba(176, 138, 74, 0.35);
  font-weight: 700;
}
.result-list li.is-total b { font-size: 14px; }

.result-gains {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 0 0 12px;
}
.result-gain {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 9px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.5);
  border: 1px solid rgba(176, 138, 74, 0.22);
  text-align: left;
}
.result-gain__label { font-size: 11px; letter-spacing: 0.08em; color: #8a7a64; }
.result-gain__num {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 18px;
  line-height: 1.15;
  color: #B08A4A;
}
.result-gain__note { font-style: normal; font-size: 10px; line-height: 1.4; color: #9a8a74; }

.result-stats {
  margin: 0 0 16px;
  padding: 10px 12px 12px;
  border-radius: 14px;
  background: rgba(176, 138, 74, 0.06);
  border: 1px solid rgba(176, 138, 74, 0.18);
}
.result-stats__head { font-size: 11px; letter-spacing: 0.2em; color: #8a7a64; margin-bottom: 8px; text-align: left; }
.result-stats__grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.result-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 2px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.55);
  border: 1px solid rgba(176, 138, 74, 0.14);
}
.result-stat b {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 15px;
  color: #6b5a40;
}
.result-stat span { font-size: 9.5px; letter-spacing: 0.04em; color: #9a8a74; white-space: nowrap; }

.result-actions { display: flex; gap: 10px; justify-content: center; }

.result-btn {
  flex: 1 1 0;
  padding: 10px 14px;
  border-radius: 999px;
  border: 1px solid rgba(176, 138, 74, 0.4);
  background: rgba(255, 255, 255, 0.55);
  color: #6b5a40;
  font: inherit;
  font-size: 12.5px;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, filter 0.2s;
}
.result-btn:hover { color: #8a6a2e; border-color: rgba(176, 138, 74, 0.7); }
.result-btn.is-primary {
  border-color: transparent;
  color: #fffaf0;
  font-weight: 700;
  background: linear-gradient(145deg, #f0bd62, #c98f3a);
  box-shadow: 0 8px 20px rgba(201, 143, 58, 0.36);
}

/* ---------- 响应式 ---------- */

@media (max-width: 1020px) {
  /* 窄屏内容较多，恢复可滚动，避免一屏锁定裁掉手牌/牌堆 */
  .spark-page { height: auto; min-height: 100vh; overflow: visible; }
  .spark-shell, .spark-board { height: auto; }
  .opp-center { max-height: none; overflow: visible; }
  .spark-deck-footer { grid-template-columns: 1fr; gap: 8px; }
  .deck-pile { flex-direction: row; flex-wrap: wrap; justify-content: center; align-items: center; gap: 10px; }
  .hand-tip { display: none; }
}

@media (max-width: 820px) {
  .spark-page { padding: calc(var(--safe-top, 0px) + 10px) 0 calc(var(--tabbar-h, 56px) + 18px); }
  .spark-board { padding: 12px 12px 10px; }
  .spark-title em { display: none; }
  .hud-row { margin-left: 0; width: 100%; justify-content: flex-start; }
  .spark-main {
    min-height: 0;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: auto auto auto auto;
    gap: 8px;
  }
  .burn-card.is-opp { grid-column: 1; grid-row: 1; }
  .burn-card.is-self { grid-column: 2; grid-row: 1; }
  .burn-num b { font-size: clamp(28px, 8vw, 38px); }
  .opp-center { position: relative; left: auto; top: auto; transform: none; grid-column: 1 / span 2; grid-row: 2; width: min(calc(74vw * var(--opp-scale)), 92vw); }
  .spark-center { grid-column: 1 / span 2; grid-row: 3; transform: none; }
  .opp-bubble { top: 0; }
  .spark-log { display: none; }
  .drop-zone { grid-column: 1 / span 2; grid-row: 4; min-height: 174px; }
  .deck-pile-cards { --cw: clamp(56px, 15vw, 74px); }
  .hand-row { min-height: 180px; }
  .hand-slot { flex: 0 0 clamp(74px, 19vw, 106px); width: clamp(74px, 19vw, 106px); }
  .hand-track { padding: 10px 4px 8px; }
  .drag-ghost { width: 88px; height: 132px; }
  .next-cup { padding: 8px 22px; font-size: 12.5px; }
}

@media (prefers-reduced-motion: reduce) {
  .opp-img,
  .tray-row.is-dealing > *,
  .tray-row.is-shuffling > *,
  .spark-tray.is-dealing::after,
  .spark-tray.is-previewing :deep(.fire-show),
  .prompt-text.is-preview,
  .reveal__ring,
  .reveal__card,
  .reveal__title {
    animation: none;
  }
}
</style>
