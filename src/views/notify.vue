<template>
  <div class="notify-page">
    <div class="notify-body">
      <header class="notify-topbar">
        <button class="back-btn" title="返回主页" @click="goBack">
          <i class="fa-solid fa-arrow-left"></i>
          <span>返回</span>
        </button>
        <div class="notify-heading">
          <div class="notify-title">日常</div>
          <div class="notify-subtitle">签到 · 任务 · 奖励</div>
        </div>
        <div class="notify-quick-stats">
          <span class="quick-stat">签到 <b>{{ totalSignDays }}</b> 天</span>
          <span class="quick-stat">任务 <b>{{ tasksStore.completedCount }}/{{ tasksStore.totalCount }}</b></span>
          <span class="quick-stat">待领 <b class="claim-num">{{ tasksStore.claimableCount }}</b></span>
        </div>
      </header>

      <div class="layout">
        <aside class="sidebar">
          <!-- 角色信息 -->
          <div class="char-card">
            <div class="char-avatar">
              <img v-if="avatarUrl" :src="avatarUrl" alt="头像" />
              <i v-else class="fa-solid fa-user"></i>
            </div>
            <div class="char-info">
              <div class="char-name">{{ username }}</div>
              <div class="char-level">
                <span class="lv-badge">Lv.{{ level }}</span>
                <div class="exp-bar">
                  <div class="exp-fill" :style="{ width: expPercent + '%' }"></div>
                  <span class="exp-text">{{ exp }} / {{ expMax }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 换装卡片 -->
          <div class="outfit-card">
            <div class="outfit-card-header">
              <i class="fa-solid fa-shirt"></i>
              <span class="outfit-card-title">服装</span>
            </div>
            <div class="outfit-card-body">
              <div class="outfit-current">
                <img :src="equippedClothing?.gameImg || fireflyYuan" :alt="equippedClothing?.name || '默认形象'" class="outfit-current-img" />
                <span class="outfit-current-name">{{ equippedClothing ? equippedClothing.name : '默认形象' }}</span>
              </div>
              <button class="outfit-change-btn" @click="openOutfitPicker" title="更换服装">
                <i class="fa-solid fa-arrows-rotate"></i>
                <span>更换服装</span>
              </button>
            </div>
          </div>

          <!-- 金币和签到天数 -->
          <div class="stat-row">
            <div class="stat-mini">
              <i class="fa-solid fa-coins"></i>
              <span>{{ goldStore.currentGold }}</span>
            </div>
            <div class="stat-mini">
              <i class="fa-solid fa-fire"></i>
              <span>{{ consecutiveDays }} 天连签</span>
            </div>
          </div>

          <!-- 开箱 -->
          <div class="chest-section">
            <div class="section-label">开箱</div>
            <button class="chest-entry-btn" @click="openChestPanel" title="查看并开启箱子">
              <i class="fa-solid fa-box-open chest-entry-icon"></i>
              <div class="chest-entry-info">
                <span class="chest-entry-name">宝箱</span>
                <span class="chest-entry-count">拥有 x{{ chestTotal }}</span>
              </div>
              <i class="fa-solid fa-chevron-right chest-entry-arrow"></i>
            </button>
          </div>

          <!-- 萤宝日记（含流萤的记事本） -->
          <div class="memory-entry">
            <button class="memory-entry-btn" @click="showMemory = true" title="查看萤宝日记与流萤记住的事">
              <!-- <i class="fa-solid fa-brain"></i> -->
              <span>萤宝日记</span>
            </button>
          </div>

          <!-- 兑换码入口 -->
          <div class="redeem-entry">
            <button class="redeem-entry-btn" @click="openRedeemPanel" title="打开兑换码">
              <i class="fa-solid fa-ticket"></i>
              <span>兑换码</span>
            </button>
          </div>

          <!-- 永久加成位 -->
          <div class="buff-section">
            <div class="section-label">永久加成</div>
            <div class="buff-slots">
              <div
                v-for="(slot, idx) in permanentBuffs"
                :key="idx"
                class="buff-slot"
                :class="{ empty: !slot }"
                :title="slot ? slot.decoName : '点击添加装饰品'"
              >
                <template v-if="slot">
                  <!-- 装饰品小图标 -->
                  <div class="slot-deco-wrap">
                    <img v-if="isBuffImg(slot.decoIcon)" :src="slot.decoIcon" :alt="slot.decoName" class="slot-deco slot-deco-img" />
                    <i v-else :class="slot.decoIcon || 'fa-solid fa-gem'" class="slot-deco"></i>
                  </div>
                  <!-- 加成类型图标 + 数值 + 名称 -->
                  <div class="slot-detail">
                    <div class="slot-buff-row">
                      <i :class="slot.buffIcon" class="slot-buff-icon"></i>
                      <span class="slot-buff-name">{{ slot.buffName }}</span>
                      <span class="slot-buff-value">+{{ slot.value }}{{ slot.suffix }}</span>
                    </div>
                    <div class="slot-deco-from">来自：{{ slot.decoName }}</div>
                  </div>
                  <!-- 独立移除按钮：点击才移除，不点即取消，不会误删 -->
                  <button type="button" class="slot-remove-btn" @click.stop="handleRemoveBuff(slot.uid)" title="移除该加成">
                    <i class="fa-solid fa-xmark"></i>
                  </button>
                </template>
                <template v-else>
                  <button type="button" class="slot-empty-btn" @click="openBuffPicker()">
                    <i class="fa-regular fa-square-plus slot-empty-icon"></i>
                    <span class="slot-empty-text">空槽位</span>
                  </button>
                </template>
              </div>
            </div>
          </div>

        </aside>

        <main class="main-content">
          <!-- 签到日历 -->
          <section class="signin-section">
            <div class="section-header">
              <h2><i class="fa-solid fa-calendar-check"></i> 签到日历</h2>
              <div class="signin-actions">
                <button class="btn-secondary" @click="handleMakeupSign" :disabled="!canMakeupSign" title="消耗金币补签昨天">
                  <i class="fa-solid fa-arrow-rotate-left"></i>
                  补签(500金)
                </button>
                <button class="btn-gold" @click="handleSign" :disabled="!canSign">
                  <i class="fa-solid fa-check"></i>
                  {{ signedToday ? '今日已签到' : '今日签到' }}
                </button>
              </div>
            </div>

            <!-- 月份切换 -->
            <div class="calendar-nav">
              <button class="cal-nav-btn" @click="prevMonth" title="上个月">
                <i class="fa-solid fa-chevron-left"></i>
              </button>
              <div class="cal-title">
                <select class="year-select" v-model="viewYear" @change="onYearChange">
                  <option v-for="y in yearOptions" :key="y" :value="y">{{ y }} 年</option>
                </select>
                <select class="month-select" v-model.number="viewMonth" @change="onMonthChange">
                  <option v-for="m in 12" :key="m" :value="m">{{ m }} 月</option>
                </select>
              </div>
              <button class="cal-nav-btn" @click="nextMonth" title="下个月">
                <i class="fa-solid fa-chevron-right"></i>
              </button>
            </div>

            <!-- 星期表头 -->
            <div class="week-header">
              <div v-for="w in weekNames" :key="w" class="week-cell" :class="{ weekend: w === '日' || w === '六' }">{{ w }}</div>
            </div>

            <!-- 日期网格 -->
            <div class="signin-grid calendar-grid">
              <div
                v-for="(cell, idx) in calendarCells"
                :key="idx"
                class="signin-cell cal-cell"
                :class="{
                  empty: !cell.date,
                  signed: cell.signed,
                  today: cell.isToday,
                  weekend: cell.isWeekend,
                  future: cell.isFuture,
                  'has-story': !!dailyStoryMap[cell.key],
                  'story-clickable': !!cell.date && cell.signed && !cell.isFuture,
                }"
                :title="cell.isFuture ? '' : (cell.signed ? '查看这天的萤宝图片与小故事' : '签到后可解锁这天的每日故事')"
                @click="cell.date && !cell.isFuture && openDailyStory(cell)"
              >
                <template v-if="cell.date">
                  <div class="cell-day">{{ cell.date }}</div>
                  <div v-if="cell.festival" class="cell-festival">{{ cell.festival }}</div>
                  <div v-if="cell.signed" class="cell-check">
                    <i class="fa-solid fa-check"></i>
                  </div>
                  <div v-if="cell.isToday && !cell.signed" class="cell-today-tag">今日</div>
                  <div v-if="cell.isToday && cell.signed" class="cell-today-tag signed-tag">已签</div>
                  <i v-if="dailyStoryMap[cell.key]" class="fa-solid fa-book-open cell-story-badge"></i>
                </template>
              </div>
            </div>
          </section>

          <!-- 每日任务：每天从 100 个池子里随机抽 3 个，0 点换批 -->
          <section class="task-section daily-task-section">
            <div class="section-header">
              <h2><i class="fa-solid fa-calendar-day"></i> 每日任务</h2>
              <div class="signin-actions">
                <span class="task-overview">
                  今日待领 <b class="claim-num">{{ dailyTasksStore.claimableCount }}</b> / 3
                </span>
              </div>
            </div>

            <div class="task-list adv-task-list">
              <div
                v-for="task in dailyTasksStore.todayTasks"
                :key="task.id"
                class="task-item adv-task-item"
                :class="{ claimed: task.isClaimed }"
              >
                <div class="task-icon" :class="task.category">
                  <i :class="task.icon"></i>
                </div>
                <div class="task-info">
                  <div class="task-name-row">
                    <span class="task-name">{{ task.name }}</span>
                    <span v-if="!task.isClaimed && task.isCompleted" class="done-badge"><i class="fa-solid fa-circle-check"></i> 可领取</span>
                  </div>
                  <div class="task-desc">{{ task.desc }}</div>
                  <div class="task-progress-bar">
                    <div class="task-progress-fill" :style="{ width: task.percent + '%' }"></div>
                    <span class="task-progress-text">
                      {{ task.current }} / {{ task.target }} {{ task.unit || '次' }}
                      · {{ task.percent }}%
                    </span>
                  </div>
                </div>
                <div class="task-right">
                  <div class="task-reward">
                    <div class="reward-line">
                      <i class="fa-solid fa-coins"></i>
                      <span>+{{ task.reward }}</span>
                    </div>
                  </div>
                  <button
                    class="btn-claim-small"
                    :class="{ ready: task.canClaim }"
                    :disabled="!task.canClaim"
                    @click="handleClaimDailyTask(task.id)"
                  >
                    <i v-if="task.isClaimed" class="fa-solid fa-check-double"></i>
                    <i v-else-if="task.canClaim" class="fa-solid fa-gift"></i>
                    <i v-else class="fa-solid fa-lock"></i>
                    <span>{{ task.isClaimed ? '已领取' : (task.canClaim ? '领取' : '未完成') }}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- 任务 -->
          <section class="task-section">
            <div class="section-header">
              <h2><i class="fa-solid fa-trophy"></i> 任务</h2>
              <div class="signin-actions">
                <span class="task-overview">
                  已完成 <b>{{ tasksStore.completedCount }}</b> / {{ tasksStore.totalCount }}
                  &nbsp;·&nbsp;
                  待领取 <b class="claim-num">{{ tasksStore.claimableCount }}</b>
                </span>
                <button class="btn-gold" @click="handleClaimAll" :disabled="tasksStore.claimableCount === 0">
                  <i class="fa-solid fa-gift"></i>
                  一键领取
                </button>
              </div>
            </div>

            <!-- 分类标签 -->
            <div class="cat-tabs">
              <button
                v-for="cat in tasksStore.categoryMeta"
                :key="cat.key"
                class="cat-tab"
                :class="{ active: activeCategory === cat.key }"
                @click="activeCategory = cat.key"
              >
                <i :class="cat.icon"></i>
                <span>{{ cat.name }}</span>
              </button>
            </div>

            <!-- 任务列表 -->
            <div class="task-list adv-task-list">
              <div v-for="task in displayedTasks" :key="task.id" class="task-item adv-task-item" :class="{ claimed: task.isClaimed }">
                <div class="task-icon" :class="task.category">
                  <i :class="task.icon"></i>
                </div>
                <div class="task-info">
                  <div class="task-name-row">
                    <span class="task-name">{{ task.name }}</span>
                    <span v-if="!task.isClaimed && task.isCompleted" class="done-badge"><i class="fa-solid fa-circle-check"></i> 可领取</span>
                  </div>
                  <div class="task-desc">{{ task.desc }}</div>
                  <div class="task-progress-bar">
                    <div class="task-progress-fill" :style="{ width: task.percent + '%' }"></div>
                    <span class="task-progress-text">
                      {{ task.current }} / {{ task.target }} {{ taskUnit(task) }}
                      <span v-if="taskUnitHint(task)" class="task-progress-hint">（{{ taskUnitHint(task) }}）</span>
                      · {{ task.percent }}%
                    </span>
                  </div>
                </div>
                <div class="task-right">
                  <div class="task-reward">
                    <div class="reward-line">
                      <i class="fa-solid fa-coins"></i>
                      <span>+{{ task.reward }}</span>
                    </div>
                    <div v-if="task.rewardExp" class="reward-line exp-line">
                      <i class="fa-solid fa-star"></i>
                      <span>+{{ task.rewardExp }} 经验</span>
                    </div>
                    <div v-if="task.rewardChest" class="reward-line chest-line">
                      <i class="fa-solid fa-box-open"></i>
                      <span>+{{ task.rewardChest }} 宝箱</span>
                    </div>
                  </div>
                  <button
                    class="btn-claim-small"
                    :class="{ ready: task.canClaim }"
                    :disabled="!task.canClaim"
                    @click="handleClaimTask(task.id)"
                  >
                    <i v-if="task.isClaimed" class="fa-solid fa-check-double"></i>
                    <i v-else-if="task.canClaim" class="fa-solid fa-gift"></i>
                    <i v-else class="fa-solid fa-lock"></i>
                    <span>{{ task.isClaimed ? '已领取' : (task.canClaim ? '领取' : '未完成') }}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- 底部公告：常驻可折叠 —— 有新版本时默认展开起提醒作用，
               收起后仍留在页面上，随时点标题能翻回来看（见 script 里的说明） -->
          <section class="announcement" :class="{ 'is-collapsed': !announceExpanded }">
            <div class="announce-icon">
              <i class="fa-solid fa-bullhorn"></i>
            </div>
            <div class="announce-content">
              <div class="announce-title is-clickable" title="展开 / 收起" @click="toggleAnnouncement">
                {{ announcement.title }}
                <span class="announce-ver">v{{ ANNOUNCE_VERSION }}</span>
                <i
                  class="fa-solid announce-chevron"
                  :class="announceExpanded ? 'fa-chevron-up' : 'fa-chevron-down'"
                ></i>
              </div>
              <div v-show="announceExpanded" class="announce-text">{{ announcement.text }}</div>
            </div>
          </section>
        </main>
      </div>

      <!-- 以下弹层放在 .layout 之外（.notify-body 直接子级）：
           它们的 .buff-picker-mask 是 position:fixed + z-index:10000，
           但 .sidebar 带 position:sticky 会形成层叠上下文，把 mask 的 z-index 锁在侧栏内部，
           全屏/大窗口下就会被主内容区的日历格盖住（2026-12-24 修）。 -->
      <!-- 装饰品选择弹窗 -->
      <div v-if="showBuffPicker" class="buff-picker-mask" @click="showBuffPicker = false">
        <div class="buff-picker" @click.stop>
          <div class="buff-picker-header">
            <span>选择装饰品</span>
            <button class="buff-picker-close" @click="showBuffPicker = false">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div v-if="availableDecorations.length" class="buff-picker-list">
            <div
              v-for="item in availableDecorations"
              :key="item.id"
              class="buff-picker-item"
              @click="handlePickDecoration(item)"
            >
              <div class="picker-item-icon">
                <img v-if="isBuffImg(item.icon)" :src="item.icon" :alt="item.name" class="picker-item-img" />
                <i v-else :class="item.icon || 'fa-solid fa-gem'"></i>
              </div>
              <div class="picker-item-info">
                <div class="picker-item-name">{{ item.name }}</div>
                <div class="picker-item-desc">
                  <span>可选：{{ getAllowedTypesText(item) }}</span>
                  <span class="picker-item-count">剩余 x{{ item.remaining }}</span>
                </div>
              </div>
              <i class="fa-solid fa-plus picker-item-add"></i>
            </div>
          </div>
          <div v-else class="buff-picker-empty">
            <i class="fa-regular fa-folder-open"></i>
            <p>暂无可选装饰品</p>
            <p class="buff-picker-hint">前往商店购买或仓库查看拥有的装饰品</p>
          </div>
        </div>
      </div>

      <!-- 开箱面板 -->
      <div v-if="showChestPanel" class="buff-picker-mask" @click="closeChestPanel">
        <div class="buff-picker chest-panel" @click.stop>
          <div class="buff-picker-header">
            <div class="chest-panel-title">
              <span>{{ activeChest ? activeChest.name : '宝箱' }}</span>
              <em class="chest-panel-have">拥有 x{{ activeChestCount }}</em>
            </div>
            <button class="buff-picker-close" @click="closeChestPanel">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <!-- 箱子展示（点击箱子也可以开） -->
          <div ref="chestBodyRef" class="chest-panel-body">
            <div
              class="chest-visual"
              :class="{ 'is-opening': chestAnimating, 'is-opened': chestOpened, 'is-empty': activeChestCount <= 0 }"
              @click="handleOpenChest"
              :title="activeChestCount > 0 ? '点击开启' : '没有箱子'"
            >
              <div class="chest-glow" :class="`glow-${chestTopRarity}`"></div>
              <img
                :src="chestOpened ? giftOpenImg : giftImg"
                alt="宝箱"
                class="chest-img"
                :class="{ 'chest-img-shake': chestAnimating }"
                draggable="false"
              />
            </div>

            <!-- 概率一览（随运气值实时变化） -->
            <div class="chest-rates">
              <div class="chest-rate-row">
                <span class="chest-rate-label"><i class="fa-solid fa-shirt"></i> 服装</span>
                <span class="chest-rate-val rarity-legend">{{ formatRate(chestRates.clothing) }}%</span>
              </div>
              <div class="chest-rate-row">
                <span class="chest-rate-label"><i class="fa-solid fa-gem"></i> 装饰品</span>
                <span class="chest-rate-val rarity-rare">{{ formatRate(chestRates.decoration) }}%</span>
              </div>
              <div class="chest-rate-row">
                <span class="chest-rate-label"><i class="fa-solid fa-box"></i> 一般物品</span>
                <span class="chest-rate-val">{{ formatRate(chestRates.item) }}%</span>
              </div>
              <div class="chest-rate-row">
                <span class="chest-rate-label"><i class="fa-solid fa-coins"></i> 金币</span>
                <span class="chest-rate-val">{{ formatRate(chestRates.gold) }}%</span>
              </div>
              <div class="chest-rate-note">
                <i class="fa-solid fa-clover"></i>
                运气值 +{{ luckPercent }}% ｜ 每次有 {{ extraRate }}% 概率额外开出一个
              </div>
            </div>

            <!-- 数量输入 -->
            <div class="chest-count-row">
              <span class="chest-count-label">开启数量</span>
              <div class="chest-count-ctrl">
                <button class="chest-step-btn" :disabled="chestCount <= 1" @click="stepChestCount(-1)">−</button>
                <input
                  v-model.number="chestCount"
                  type="number"
                  class="chest-count-input"
                  :min="1"
                  :max="Math.max(1, activeChestCount)"
                />
                <button class="chest-step-btn" :disabled="chestCount >= activeChestCount" @click="stepChestCount(1)">＋</button>
                <button class="chest-max-btn" :disabled="activeChestCount <= 0" @click="chestCount = activeChestCount">MAX</button>
              </div>
            </div>

            <!-- 结果（一次性列出物资） -->
            <div v-if="chestResult" ref="chestResultRef" class="chest-result">
              <div class="chest-result-head">
                <span class="chest-result-title">
                  本次开启 {{ chestResult.totalDraws }} 个
                  <em v-if="chestResult.extraCount > 0" class="chest-result-extra">（额外 +{{ chestResult.extraCount }}）</em>
                </span>
                <button class="chest-result-close" title="收起结果" @click="chestResult = null">
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>
              <!-- ★ 重复服装折算提示：放在结果面板里，而不是只弹一个角落的 toast ——
                   开箱时玩家的注意力全在结果上，角落提示基本等于没有（2026-10-09） -->
              <div v-if="chestResult.refunded?.length" class="chest-result-refund">
                <i class="fa-solid fa-coins"></i>
                <span>
                  {{ chestResult.refunded.map((x) => x.name).join('、') }} 已拥有，已折算为金币
                  <b>+{{ chestResult.refunded.reduce((s, x) => s + x.gold, 0) }}</b>
                </span>
              </div>
              <div class="chest-result-list">
                <div
                  v-for="r in chestResult.list"
                  :key="r.kind + ':' + r.id"
                  class="chest-result-item"
                  :class="'is-' + r.rarity"
                >
                  <div class="chest-result-icon">
                    <img v-if="isBuffImg(r.icon)" :src="r.icon" :alt="r.label" class="chest-result-img" />
                    <i v-else :class="r.icon || 'fa-solid fa-box'"></i>
                  </div>
                  <div class="chest-result-info">
                    <div class="chest-result-name">{{ r.label }}</div>
                    <div class="chest-result-sub">
                      <template v-if="r.kind === 'gold'">共 {{ r.gold }} 金币</template>
                      <template v-else>{{ r.count }} 件</template>
                    </div>
                  </div>
                  <span class="chest-result-badge">x{{ r.count }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 底部按钮 -->
          <div class="chest-panel-footer">
            <div class="chest-buy-row">
              <span class="chest-buy-label">购买箱子</span>
              <div class="chest-buy-ctrl">
                <button class="chest-step-btn" :disabled="buyCount <= 1" @click="stepBuyCount(-1)">−</button>
                <input
                  v-model.number="buyCount"
                  type="number"
                  class="chest-count-input"
                  :min="1"
                />
                <button class="chest-step-btn" @click="stepBuyCount(1)">＋</button>
              </div>
              <span class="chest-buy-cost">
                <i class="fa-solid fa-coins"></i> {{ buyCost }}
              </span>
              <button
                class="btn-secondary chest-buy-btn"
                :disabled="!activeChest || goldStore.currentGold < buyCost"
                @click="handleBuyChest"
              >
                购买
              </button>
            </div>
            <button
              class="btn-gold chest-open-btn"
              :disabled="activeChestCount <= 0 || chestOpening"
              @click="handleOpenChest"
            >
              <i class="fa-solid fa-box-open"></i>
              {{ activeChestCount <= 0 ? '没有箱子' : `开启箱子（${Math.min(chestCount, activeChestCount)}）` }}
            </button>
          </div>
        </div>
      </div>

      <!-- 加成类型选择弹窗（随机四选一） -->
      <div v-if="showBuffTypePicker" class="buff-picker-mask" @click="closeBuffTypePicker">
        <div class="buff-picker buff-type-picker" @click.stop>
          <div class="buff-picker-header">
            <div class="type-picker-title">
              <span>激活「{{ pendingDecoration?.name }}」</span>
              <div class="type-picker-subtitle">{{ pendingDecoration?.allowedBuffTypes ? '限定类型 · 数值 40%~55%，稀有可出 75%/100%' : '从以下加成中选一种（数值 10%~50%）' }}</div>
            </div>
            <button class="buff-picker-close" @click="closeBuffTypePicker">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div class="type-picker-candidates">
            <div
              v-for="cand in buffCandidates"
              :key="cand.key"
              class="type-card"
              @click="handleSelectBuffType(cand)"
            >
              <div class="type-card-icon">
                <i :class="cand.icon"></i>
              </div>
              <div class="type-card-info">
                <div class="type-card-name">{{ cand.name }}</div>
                <div class="type-card-desc">{{ cand.desc }}</div>
              </div>
              <div class="type-card-value">
                <span class="type-card-num">+{{ cand.value }}{{ cand.suffix }}</span>
              </div>
            </div>
          </div>
          <div class="type-picker-footer">
            <button class="btn-secondary" @click="rerollCandidates">
              <i class="fa-solid fa-dice"></i>
              重新抽取
              <span v-if="remainingFreeRerolls > 0" class="reroll-cost free">剩 {{ remainingFreeRerolls }} 次免费</span>
              <span v-else class="reroll-cost">{{ nextRerollCost }} 金币</span>
            </button>
            <span class="type-picker-tip">再次点击装饰品可重新进入本界面</span>
          </div>
        </div>
      </div>

      <!-- 换装弹窗 -->
      <div v-if="showOutfitPicker" class="buff-picker-mask" @click="showOutfitPicker = false">
        <div class="buff-picker outfit-picker" @click.stop>
          <div class="buff-picker-header">
            <span>更换服装</span>
            <button class="buff-picker-close" @click="showOutfitPicker = false">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div class="outfit-picker-list">
            <div
              v-for="item in outfitOptions"
              :key="item.isDefault ? '__default__' : item.id"
              class="outfit-picker-item"
              :class="{ active: item.isDefault ? equippedClothingId == null : equippedClothingId === item.id }"
              @click="handleEquipClothing(item)"
            >
              <img :src="item.gameImg" :alt="item.name" class="outfit-picker-img" />
              <div class="outfit-picker-info">
                <div class="outfit-picker-name">{{ item.name }}</div>
                <div class="outfit-picker-desc">{{ item.desc }}</div>
              </div>
              <i v-if="(item.isDefault ? equippedClothingId == null : equippedClothingId === item.id)" class="fa-solid fa-circle-check outfit-picker-check"></i>
            </div>
          </div>
          <div class="outfit-picker-footer">
            <button class="btn-secondary" @click="handleUnequipClothing" :disabled="!equippedClothingId">
              <i class="fa-solid fa-eraser"></i>
              脱下服装
            </button>
            <span class="type-picker-tip">穿戴后将在主页展示人物立绘</span>
          </div>
        </div>
      </div>

      <!-- 每日图片小故事：签到后从日历天数进入，日记本样式，先图片页再向右抽屉抽出文字页 -->
      <div v-if="showDailyStory" class="diary-mask" @click="closeDailyStory">
        <div class="diary-book" :class="{ 'story-open': storyPageOpen }" @click.stop>
          <button class="diary-close" title="合上日记" @click="closeDailyStory">
            <i class="fa-solid fa-xmark"></i>
          </button>

          <!-- 左页：这一天的图片 + 识别结果 -->
          <div class="diary-page diary-photo-page">
            <div class="diary-memo-head">
              <span class="diary-memo-icons"><i class="fa-regular fa-image"></i><i class="fa-regular fa-calendar"></i><i class="fa-solid fa-pen"></i></span>
              <span class="diary-memo-fields">Memo To <b>流萤</b> &nbsp;/&nbsp; Date <b>{{ dailyStoryDateLabel }}</b></span>
            </div>
            <div class="diary-photo-frame">
              <img v-if="dailyStoryPreview" :src="dailyStoryPreview" alt="这天的萤宝图片" />
              <div v-else class="diary-photo-placeholder" :class="{ 'is-empty': dailyStoryEmpty }">
                <i :class="dailyStoryEmpty ? 'fa-solid fa-cloud-moon' : 'fa-regular fa-image'"></i>
                <span>{{ dailyStoryEmpty ? '今日无事发生' : '贴上这天的萤宝图片' }}</span>
              </div>
            </div>
            <!-- 图片这个 div 的下方（不遮挡图片）：展开/收起故事页 + 复制故事 -->
            <div class="diary-photo-under">
              <button
                class="diary-float-btn"
                :disabled="storyGenerating || !dailyStoryPreview"
                @click="toggleStoryPage"
              >
                <i :class="storyGenerating ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-book-open'"></i>
                {{ storyGenerating ? '流萤正在写…' : (storyPageOpen ? '收起故事页' : '展开') }}
              </button>
              <Transition name="diary-copy">
                <button
                  v-if="storyPageOpen && dailyStoryEntry && dailyStoryEntry.story"
                  class="diary-float-btn subtle"
                  @click="copyStoryText"
                >
                  <i class="fa-solid fa-copy"></i> 复制故事
                </button>
              </Transition>
            </div>
            <div class="diary-page-actions">
              <button v-if="dailyStoryEntry" class="diary-btn danger" :disabled="storyGenerating" @click="deleteDailyStory">
                <i class="fa-solid fa-trash"></i> 删去此故事
              </button>
            </div>
          </div>

          <!-- 右页：抽屉式向右抽出，AI 生成的故事写在这里 -->
          <div class="diary-page diary-text-page" :class="{ open: storyPageOpen }">
            <div class="diary-memo-head">
              <span class="diary-memo-fields">今日小故事 &nbsp;/&nbsp; {{ dailyStoryDateLabel }}</span>
            </div>
            <div class="diary-lines">
              <div v-if="dailyStoryEntry" class="diary-story-text">{{ dailyStoryEntry.story }}</div>
              <div v-else class="diary-story-placeholder">
                <i class="fa-solid fa-feather-pointed"></i>
                <span>{{ dailyStoryEmpty ? '今日无事发生。' : '按下「展开」，流萤会在这页写下属于这一天的故事……' }}</span>
              </div>
              <div v-if="dailyStoryEntry && dailyStoryEntry.story" class="diary-ai-note">
                <i class="fa-solid fa-circle-info"></i>
                <span>本故事由 AI 根据图片识别结果生成，仅供陪伴娱乐参考；若故事内容与图片不一样，请以图片为准。</span>
              </div>
              <div v-if="storyGenerating" class="diary-generating">
                <i class="fa-solid fa-spinner fa-spin"></i>
                <span>{{ storyProgress || '正在准备…' }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Toast -->
      <div v-if="toast.show" class="toast" :class="toast.type">
        <i :class="toast.icon"></i>
        <span>{{ toast.text }}</span>
      </div>

      <!-- 兑换码弹窗 -->
      <div v-if="showRedeemPanel" class="buff-picker-mask" @click="showRedeemPanel = false">
        <div class="redeem-panel" @click.stop>
          <div class="buff-picker-header">
            <div class="redeem-panel-title">
              <i class="fa-solid fa-ticket"></i>
              <span>兑换码</span>
            </div>
            <button class="buff-picker-close" @click="showRedeemPanel = false">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="redeem-panel-body">
            <p class="redeem-panel-desc">
              复制下方身份码到官网贺卡页生成兑换码，再粘贴到下方兑换。
            </p>

            <!-- 身份码：给玩家复制到网页生成码 -->
            <label class="redeem-panel-label">我的身份码</label>
            <div class="redeem-identity-row">
              <input
                class="redeem-panel-input redeem-identity-input allow-copy"
                :value="redeemIdentity"
                readonly
                title="当前存档身份码"
              />
              <button class="redeem-copy-btn" type="button" @click="copyIdentity" title="复制身份码">
                <i class="fa-regular fa-copy"></i>
              </button>
            </div>

            <!-- 两张贺卡各自的兑换状态 -->
            <div class="redeem-status-list">
              <div
                v-for="s in redeemStatus"
                :key="s.batch"
                class="redeem-status-item"
                :class="{ done: s.redeemed }"
              >
                <i :class="s.redeemed ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'"></i>
                <span>{{ s.label }}</span>
                <em>{{ s.redeemed ? '已兑换' : '待兑换' }}</em>
              </div>
            </div>

            <label class="redeem-panel-label" for="redeemCodeInput">兑换码</label>
            <input
              id="redeemCodeInput"
              v-model="redeemCode"
              class="redeem-panel-input"
              type="text"
              maxlength="64"
              placeholder="请输入兑换码"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
            />

            <button
              class="redeem-panel-submit"
              type="button"
              @click="handleRedeem"
            >
              <i class="fa-solid fa-gift"></i>
              <span>兑换</span>
            </button>

            <p class="redeem-panel-note">
              <i class="fa-solid fa-circle-info"></i>
              每张贺卡的兑换码各可兑换一次，互不冲突。
            </p>
          </div>
        </div>
      </div>

      <!-- 兑换成功明细弹框 -->
      <div v-if="showRedeemResult" class="buff-picker-mask" @click="showRedeemResult = false">
        <div class="redeem-result-panel" @click.stop>
          <button class="buff-picker-close redeem-result-close" @click="showRedeemResult = false">
            <i class="fa-solid fa-xmark"></i>
          </button>
          <div class="redeem-result-head">
            <div class="redeem-result-icon"><i class="fa-solid fa-gift"></i></div>
            <h3>兑换成功</h3>
            <p>{{ redeemResult && redeemResult.label }} · 奖励已放入存档</p>
          </div>

          <div v-if="redeemResult && redeemResult.detail" class="redeem-result-body">
            <!-- 金币 / 好感度 -->
            <div class="redeem-result-currency">
              <div v-if="redeemResult.detail.gold" class="redeem-currency-item">
                <i class="fa-solid fa-coins"></i>
                <span>金币</span>
                <b>+{{ redeemResult.detail.gold }}</b>
              </div>
              <div v-if="redeemResult.detail.affection" class="redeem-currency-item affection">
                <i class="fa-solid fa-heart"></i>
                <span>好感度</span>
                <b>+{{ redeemResult.detail.affection }}</b>
              </div>
            </div>

            <!-- 物品列表 -->
            <div v-if="redeemResult.detail.items.length" class="redeem-result-items">
              <div
                v-for="it in redeemResult.detail.items"
                :key="it.id"
                class="redeem-result-item"
              >
                <img v-if="it.icon" :src="it.icon" :alt="it.name" class="redeem-item-icon" />
                <span class="redeem-item-name">{{ it.name }}</span>
                <span class="redeem-item-qty">×{{ it.qty }}</span>
              </div>
            </div>

            <p v-if="!redeemResult.detail.gold && !redeemResult.detail.affection && !redeemResult.detail.items.length" class="redeem-result-empty">
              本次兑换没有附带物品奖励
            </p>
          </div>

          <button class="redeem-result-ok" type="button" @click="showRedeemResult = false">
            收下
          </button>
        </div>
      </div>

      <!-- 流萤的记忆弹窗 -->
      <MemoryViewer v-model="showMemory" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useRouter } from 'vue-router'
import { useInventoryStore, changeAffection, ALL_ITEMS } from '@/config/inventory'
// ★ 版本号的单一来源：直接读 package.json，不再手抄一份。
//   以前 ANNOUNCE_VERSION 是独立常量，和 package.json 各写各的 ——
//   发版时漏改任意一个，就会出现「公告不弹」或「版本号对不上」（2026-10-09 收敛）
import pkg from '../../package.json'
import { playSfx } from '@/utils/sfx'
import { useGoldStore } from '@/config/gold'
import { useUserStore } from '@/config/user'
import { useTasksStore } from '@/config/tasks'
import { useToastStore } from '@/config/toast'
import { getSignGreeting } from '@/config/greetings'
import { getFestival } from '@/config/festivals'
import { goBackOrHome } from '@/utils/nav'
import { getIdentity, getRedeemStatus, redeem } from '@/config/redeem'
import { useDailyTasksStore } from '@/config/dailyTasks'
import MemoryViewer from '@/components/MemoryViewer.vue'
import {
  loadDailyStories,
  getDailyStory,
  saveDailyStory,
  removeDailyStory,
  persistStoryImage,
  readStoryImage,
  clearStoryImageCache,
  getUsedStoryImagePaths,
  hasStoryImageConflict,
} from '@/services/dailyStory'
import { formatDiaryDate } from '@/services/diary'
import fireflyYuan from '@/images/game/firefly_yuan.png'
// 开箱素材：gift.png=未开箱 / gift_open.png=已开箱（均为透明 PNG）
import giftImg from '@/images/gift/gift.png'
import giftOpenImg from '@/images/gift/gift_open.png'
import {
  getAllChests,
  computeRates,
  getLuckPercent,
  loadChestInventory,
  saveChestInventory,
  openChests,
  summarizeDraws,
  EXTRA_CHEST_RATE,
} from '@/config/gacha'

const router = useRouter()
const store = useInventoryStore()
const goldStore = useGoldStore()
const userStore = useUserStore()
const tasksStore = useTasksStore()
const toastStore = useToastStore()
const dailyTasksStore = useDailyTasksStore()

onMounted(() => {
  store.loadData()
  goldStore.loadData()
  userStore.loadData()
  tasksStore.loadData()
  dailyTasksStore.loadData()
  loadSigninData()
  loadSelectedBuffs()
  syncBuffStats()
  // 同步服装/物品数量到任务统计
  syncInventoryStats()
  // 每日首次上线 +10 好感度
  checkDailyLogin()
})

const goBack = () => goBackOrHome(router)

// 流萤的记忆
const showMemory = ref(false)

// 兑换码弹窗
const showRedeemPanel = ref(false)
const redeemCode = ref('')
const redeemIdentity = ref('')
const redeemStatus = ref([])

// 兑换成功明细弹框
const showRedeemResult = ref(false)
const redeemResult = ref(null)

// 打开弹窗时刷新身份码与两张贺卡的兑换状态
const openRedeemPanel = () => {
  redeemIdentity.value = getIdentity()
  redeemStatus.value = getRedeemStatus()
  redeemCode.value = ''
  showRedeemPanel.value = true
}

// 复制身份码
const copyIdentity = async () => {
  try {
    await navigator.clipboard.writeText(redeemIdentity.value)
    showToast('身份码已复制', 'success', 'fa-regular fa-copy')
  } catch (e) {
    showToast('复制失败，请长按手动复制', 'error', 'fa-solid fa-circle-xmark')
  }
}

// 执行兑换
const handleRedeem = () => {
  const result = redeem(redeemCode.value)
  if (result.ok) {
    redeemStatus.value = getRedeemStatus()
    redeemCode.value = ''
    // 关掉兑换码弹窗，弹出奖励明细
    showRedeemPanel.value = false
    redeemResult.value = result
    showRedeemResult.value = true
    playSfx('open')
  } else {
    showToast(result.msg, 'error', 'fa-solid fa-circle-xmark')
  }
}

//玩家信息
const username = computed(() => userStore.currentUser || '玩家')
const avatarUrl = computed(() => {
  const saved = localStorage.getItem('avatarData')
  return saved || ''
})
const LEVEL_KEY = 'player_level_data'

const loadLevelData = () => {
  const saved = localStorage.getItem(LEVEL_KEY)
  if (saved) {
    try {
      const p = JSON.parse(saved)
      level.value = p.level ?? 0
      exp.value = p.exp ?? 0
    } catch (e) {
      console.warn('读取等级数据失败')
    }
  }
}
const saveLevelData = () => {
  localStorage.setItem(LEVEL_KEY, JSON.stringify({
    level: level.value,
    exp: exp.value,
  }))
}

const level = ref(0)
const exp = ref(0)
// 升级所需经验每级递增
const expMax = computed(() => (level.value + 1) * 100)
const expPercent = computed(() => expMax.value > 0 ? Math.floor((exp.value / expMax.value) * 100) : 0)

const addExp = (gain) => {
  if (gain <= 0) return
  exp.value += gain
  while (exp.value >= expMax.value) {
    exp.value -= expMax.value
    level.value += 1
    playSfx('levelup') // 四音上行琶音，一耳朵就知道"升级了"
    showToast(`升级了！当前等级 Lv.${level.value}`, 'success', 'fa-solid fa-arrow-trend-up')
  }
  saveLevelData()
}

//签到
const SIGNIN_KEY = 'signin_calendar_data'
const consecutiveDays = ref(0)
const totalSignDays = ref(0)
const signedToday = ref(false)
const lastSignDate = ref('')
const signedDates = ref(new Set())

const dateToKey = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const loadSigninData = () => {
  loadLevelData()
  const saved = localStorage.getItem(SIGNIN_KEY)
  if (saved) {
    try {
      const parsed = JSON.parse(saved)
      consecutiveDays.value = parsed.consecutiveDays || 0
      totalSignDays.value = parsed.totalSignDays || 0
      lastSignDate.value = parsed.lastSignDate || ''
      signedDates.value = new Set(parsed.signedDates || [])
    } catch (e) {
      console.warn('读取签到数据失败')
    }
  }
  // 跨天检查：把 signedToday 重置
  const todayKey = dateToKey(new Date())
  signedToday.value = signedDates.value.has(todayKey)

  // 同步到任务 store
  tasksStore.setStat('totalSignDays', totalSignDays.value)
}

const saveSigninData = () => {
  localStorage.setItem(SIGNIN_KEY, JSON.stringify({
    consecutiveDays: consecutiveDays.value,
    totalSignDays: totalSignDays.value,
    signedToday: signedToday.value,
    lastSignDate: lastSignDate.value,
    signedDates: Array.from(signedDates.value),
  }))
}

// 判断 lastDate 的下一天是不是今天（未断签）
const isYesterday = (lastDateStr, today) => {
  if (!lastDateStr) return false
  const last = new Date(lastDateStr)
  last.setHours(0, 0, 0, 0)
  const y = new Date(today)
  y.setHours(0, 0, 0, 0)
  const diff = Math.floor((y - last) / (1000 * 60 * 60 * 24))
  return diff === 1
}

// 每日首次上线 +10 好感度（记录最后上线日期，跨天则触发一次）
const LOGIN_KEY = 'last_login_date'
const checkDailyLogin = () => {
  const today = dateToKey(new Date())
  const last = localStorage.getItem(LOGIN_KEY)
  if (last !== today) {
    changeAffection(10)
    localStorage.setItem(LOGIN_KEY, today)
    showToast('每日上线 +10 好感度', 'success', 'fa-solid fa-heart')
  }
}

const canSign = computed(() => !signedToday.value)
const canMakeupSign = computed(() => {
  //500金补签
  if (signedToday.value) return false
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const yKey = dateToKey(yesterday)
  if (signedDates.value.has(yKey)) return false
  return goldStore.currentGold >= 500
})

//日历
const now = new Date()
const viewYear = ref(now.getFullYear())
const viewMonth = ref(now.getMonth() + 1) // 1-12
const weekNames = ['日', '一', '二', '三', '四', '五', '六']

const yearOptions = computed(() => {
  const y = now.getFullYear()
  return [y - 2, y - 1, y, y + 1, y + 2]
})

const onYearChange = () => { /* v-model 自动生效 */ }
const onMonthChange = () => { /* v-model 自动生效 */ }

const prevMonth = () => {
  if (viewMonth.value === 1) {
    viewMonth.value = 12
    viewYear.value -= 1
  } else {
    viewMonth.value -= 1
  }
}
const nextMonth = () => {
  if (viewMonth.value === 12) {
    viewMonth.value = 1
    viewYear.value += 1
  } else {
    viewMonth.value += 1
  }
}

const todayKey = computed(() => dateToKey(new Date()))

const calendarCells = computed(() => {
  const y = viewYear.value
  const m = viewMonth.value
  const firstDay = new Date(y, m - 1, 1)
  const firstWeekday = firstDay.getDay()
  const daysInMonth = new Date(y, m, 0).getDate()

  const cells = []
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ date: null })
  }
  //日期
  const today = new Date()
  for (let d = 1; d <= daysInMonth; d++) {
    const cellDate = new Date(y, m - 1, d)
    const key = dateToKey(cellDate)
    const weekday = cellDate.getDay()
    const isWeekend = weekday === 0 || weekday === 6
    const isToday = (y === today.getFullYear() && m === today.getMonth() + 1 && d === today.getDate())
    const isFuture = cellDate > new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59)
    cells.push({
      date: d,
      key,
      signed: signedDates.value.has(key),
      isToday,
      isWeekend,
      isFuture,
      festival: getFestival(y, m, d),
    })
  }
  return cells
})

//签到，补签
const SIGN_REWARDS = [100, 150, 200, 150, 200, 300, 500]
const getSignReward = (consecutive) => {
  // 每 7 天一轮回，超过 7 天按 7 天奖励 + 每月满签奖励加成
  const idx = Math.min(consecutive - 1, 6)
  return SIGN_REWARDS[idx] || 100
}

const handleSign = () => {
  if (!canSign.value) return
  const today = new Date()
  const tKey = dateToKey(today)
  if (isYesterday(lastSignDate.value, today)) {
    consecutiveDays.value += 1
  } else {
    consecutiveDays.value = 1
  }
  totalSignDays.value += 1
  signedToday.value = true
  lastSignDate.value = tKey
  signedDates.value.add(tKey)

  const goldReward = getSignReward(consecutiveDays.value)
  goldStore.addGold(goldReward, '签到奖励')

  // 同步到任务+经验
  tasksStore.addStat('totalSignDays', 1)
  addExp(10)
  // 签到好感：基础 +15，连续登录再 +5/天（封顶 +30）。
  // 连签是「每天都来」的正反馈，同时也是这套系统里唯一的"惩罚"——
  // 断签后 consecutiveDays 归零，加成自然消失，不需要额外写扣分逻辑
  const streakBonus = Math.min(30, Math.max(0, consecutiveDays.value - 1) * 5)
  const signAff = 15 + streakBonus
  changeAffection(signAff)

  saveSigninData()
  saveLevelData()
  // notify 无人物图，用右上角 Toast 显示签到反馈台词
  toastStore.showToast(getSignGreeting())
  showToast(
    `签到成功！获得 ${goldReward} 金币 + 10 经验 + ${signAff} 好感度（连签 ${consecutiveDays.value} 天${streakBonus ? ` · 连签加成 +${streakBonus}` : ''}）`,
    'success',
    'fa-solid fa-circle-check'
  )
  // 签到后才弹出当天的每日故事面板
  openDailyStory({ key: tKey, signed: true })
}

const handleMakeupSign = () => {
  if (!canMakeupSign.value) return
  //扣500金币补签
  if (goldStore.currentGold < 500) {
    showToast('金币不足，补签需要 500 金币', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  if (!goldStore.spendGold(500, '补签昨天')) {
    showToast('金币不足，补签需要 500 金币', 'error', 'fa-solid fa-circle-xmark')
    return
  }

  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const yKey = dateToKey(yesterday)

  // 补签昨天
  signedDates.value.add(yKey)
  consecutiveDays.value += 1
  totalSignDays.value += 1
  signedToday.value = false
  lastSignDate.value = yKey

  const goldReward = getSignReward(consecutiveDays.value)
  goldStore.addGold(goldReward, '补签奖励')

  tasksStore.addStat('totalSignDays', 1)
  addExp(8)

  saveSigninData()
  saveLevelData()
  showToast(`补签成功！获得 ${goldReward} 金币 + 8 经验（连签 ${consecutiveDays.value} 天）`, 'success', 'fa-solid fa-arrow-rotate-left')
}

// 永久加成位（最多10个）
const MAX_BUFFS = 10
const BUFF_KEY = 'player_selected_buffs'
// 判断 icon 是否为图片（非字体图标）
const isBuffImg = (icon) => icon && typeof icon === 'string' && !icon.startsWith('fa')

// 四种加成类型定义
const BUFF_TYPES = [
  { key: 'affection', name: '好感度增长', icon: 'fa-solid fa-heart',  desc: '好感度获取速度提升', suffix: '%' },
  { key: 'ap',        name: '行动点恢复', icon: 'fa-solid fa-bolt',   desc: '每日行动点恢复量增加', suffix: '%' },
  { key: 'gold',      name: '金币获取',   icon: 'fa-solid fa-coins',  desc: '所有金币收益提升', suffix: '%' },
  { key: 'luck',      name: '运气值增加', icon: 'fa-solid fa-clover', desc: '运气加成提升抽奖、掉落等概率', suffix: '%' },
]

// 一般装饰品（钟表小子，全类型可选）：10~50 随机
const randBuffValue = () => Math.floor(Math.random() * 41) + 10
// 限定类型装饰品：常规 40~55 随机；稀有极值 75（0.1%）/ 100（0.08%）
const randLimitedValue = () => {
  const r = Math.random() * 100
  if (r < 0.08) return 100
  if (r < 0.18) return 75
  return Math.floor(Math.random() * 16) + 40
}

// 为指定装饰品生成候选加成：按 allowedBuffTypes 限定可选类型，数值按档位
const buffCandidates = ref([])
const generateCandidates = (deco) => {
  const allowed = deco?.allowedBuffTypes
  const types = (allowed && allowed.length)
    ? BUFF_TYPES.filter(t => allowed.includes(t.key))
    : BUFF_TYPES
  const rand = allowed ? randLimitedValue : randBuffValue
  return types.map(b => ({ ...b, value: rand() }))
}
// 装饰品可选类型的展示文案
const getAllowedTypesText = (deco) => {
  const allowed = deco?.allowedBuffTypes
  if (!allowed || !allowed.length) return '好感度 / 行动点 / 金币 / 运气（全类型）'
  return BUFF_TYPES.filter(t => allowed.includes(t.key)).map(t => t.name).join(' / ')
}

// 玩家已配置的加成槽位：[{ uid, decorationId, typeKey, value }]
const selectedBuffs = ref([])

const loadSelectedBuffs = () => {
  const saved = localStorage.getItem(BUFF_KEY)
  let list = []
  if (saved) {
    try {
      list = JSON.parse(saved) || []
    } catch (e) {
      list = []
    }
  }
  // 加载后清理无效条目：对应装饰品不存在或数量不足的加成
  const usedCountMap = {}
  const cleaned = []
  list.forEach(sb => {
    const deco = getDecorationById(sb.decorationId)
    if (!deco) return // 装饰品不存在，丢弃
    const ownedQty = deco.count || 0
    const used = usedCountMap[sb.decorationId] || 0
    if (used >= ownedQty) return // 该装饰品的可用数量已被占满，丢弃多余的
    usedCountMap[sb.decorationId] = used + 1
    cleaned.push(sb)
  })
  if (cleaned.length !== list.length) {
    // 有清理，写回本地存储
    selectedBuffs.value = cleaned
    saveSelectedBuffs()
  } else {
    selectedBuffs.value = list
  }
}
const saveSelectedBuffs = () => {
  localStorage.setItem(BUFF_KEY, JSON.stringify(selectedBuffs.value))
}

// 获取装饰品详情（通过 id）
const getDecorationById = (id) => store.ownedDecorations.find(item => item.id === id) || null

// 已配置的加成列表（附带装饰品详情 + 加成类型信息）
const buffList = computed(() => {
  return selectedBuffs.value
    .map(sb => {
      const deco = getDecorationById(sb.decorationId)
      if (!deco) return null
      const typeInfo = BUFF_TYPES.find(t => t.key === sb.typeKey) || BUFF_TYPES[0]
      return {
        uid: sb.uid,
        decorationId: sb.decorationId,
        typeKey: sb.typeKey,
        value: sb.value,
        decoName: deco.name,
        decoIcon: deco.icon,
        buffName: typeInfo.name,
        buffIcon: typeInfo.icon,
        buffDesc: typeInfo.desc,
        suffix: typeInfo.suffix,
      }
    })
    .filter(Boolean)
})

// 仓库中的装饰品可使用次数（含数量 - 已占用）
const availableDecorations = computed(() => {
  return store.ownedDecorations
    .map(item => {
      const used = selectedBuffs.value.filter(sb => sb.decorationId === item.id).length
      return { ...item, used, remaining: (item.count || 0) - used }
    })
    .filter(item => item.remaining > 0)
})

// 已配置的加成 + 1个空槽位（未满10个时）
const permanentBuffs = computed(() => {
  const filled = buffList.value
  if (filled.length >= MAX_BUFFS) return filled
  return [...filled, null]
})

//  装饰品选择弹窗 
const showBuffPicker = ref(false)
const openBuffPicker = () => {
  if (selectedBuffs.value.length >= MAX_BUFFS) {
    showToast('加成槽位已满', 'info', 'fa-solid fa-circle-info')
    return
  }
  showBuffPicker.value = true
}
// 选择了装饰品 → 进入加成选择
const pendingDecoration = ref(null)
const handlePickDecoration = (item) => {
  if (selectedBuffs.value.length >= MAX_BUFFS) return
  pendingDecoration.value = item
  buffCandidates.value = generateCandidates(item)
  showBuffPicker.value = false
  showBuffTypePicker.value = true
}

//  加成类型选择弹窗 
const showBuffTypePicker = ref(false)
// 重新抽取：每日前 5 次免费，超出后首次 100 金币，之后每次 +20% 递增
const REROLL_KEY = 'player_buff_reroll'
const FREE_REROLLS = 5
const REROLL_BASE_COST = 100
const REROLL_GROWTH = 1.2
// ★ 用**本地日期**，不能用 toISOString()（那是 UTC）。
//   UTC+8 的本地 00:00–08:00 时 UTC 还停在前一天，会被判成"昨天"，
//   于是每日 5 次免费重抽要拖到早上 8 点才重置。
//   直接复用本文件签到用的 dateToKey（:711）—— 全站统一成同一个日期口径（2026-10-09 修）
const todayStr = () => dateToKey(new Date())
const loadRerollState = () => {
  let st = { date: todayStr(), count: 0 }
  try {
    const raw = localStorage.getItem(REROLL_KEY)
    if (raw) st = JSON.parse(raw) || st
  } catch (e) {}
  if (st.date !== todayStr()) st = { date: todayStr(), count: 0 }
  return st
}
const rerollState = ref(loadRerollState())
const saveRerollState = () => localStorage.setItem(REROLL_KEY, JSON.stringify(rerollState.value))
// 第 count 次（0 起）的费用：<5 免费；否则 100 × 1.2^(count-5)
const rerollCostAt = (count) => count < FREE_REROLLS ? 0 : Math.round(REROLL_BASE_COST * Math.pow(REROLL_GROWTH, count - FREE_REROLLS))
const nextRerollCost = computed(() => rerollCostAt(rerollState.value.count))
const remainingFreeRerolls = computed(() => Math.max(0, FREE_REROLLS - rerollState.value.count))
const rerollCandidates = () => {
  const cost = nextRerollCost.value
  if (cost > 0 && !goldStore.spendGold(cost, '重新抽取加成')) {
    showToast('金币不足，无法重新抽取', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  rerollState.value.count += 1
  saveRerollState()
  buffCandidates.value = generateCandidates(pendingDecoration.value)
}
// 确定选择某个加成 → 写入槽位
const handleSelectBuffType = (cand) => {
  if (!pendingDecoration.value) return
  if (selectedBuffs.value.length >= MAX_BUFFS) return
  const newBuff = {
    uid: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    decorationId: pendingDecoration.value.id,
    typeKey: cand.key,
    value: cand.value,
  }
  selectedBuffs.value.push(newBuff)
  saveSelectedBuffs()
  syncBuffStats()
  showBuffTypePicker.value = false
  showToast(
    `已激活「${pendingDecoration.value.name}」：${cand.name} +${cand.value}${cand.suffix}`,
    'success',
    'fa-solid fa-circle-check'
  )
  pendingDecoration.value = null
}
const closeBuffTypePicker = () => {
  showBuffTypePicker.value = false
  pendingDecoration.value = null
}

// 同步当前装备加成数到任务统计（使用过滤后的有效加成数量）
const syncBuffStats = () => {
  tasksStore.setStat('totalBuffsEquipped', buffList.value.length)
}

// 移除加成（按 uid）—— 先弹确认框，确认后才移除
const handleRemoveBuff = async (uid) => {
  const target = buffList.value.find(sb => sb.uid === uid)
  const label = target
    ? `${target.decoName}（${target.buffName} +${target.value}${target.suffix}）`
    : '该加成'
  try {
    await ElMessageBox.confirm(
      `确认移除「${label}」吗？移除后需要重新抽取加成数值。`,
      '移除加成',
      {
        confirmButtonText: '确认移除',
        cancelButtonText: '取消',
        type: 'warning',
      }
    )
  } catch {
    return // 取消移除
  }
  selectedBuffs.value = selectedBuffs.value.filter(sb => sb.uid !== uid)
  saveSelectedBuffs()
  syncBuffStats()
  showToast('已移除加成', 'info', 'fa-solid fa-circle-info')
}

//  换装 
const equippedClothing = computed(() => store.equippedClothing)
const equippedClothingId = computed(() => store.equippedClothingId)
const equippableClothings = computed(() => store.equippableClothings)
// 默认形象配置（未穿戴任何皮肤时使用 firefly_yuan）
const DEFAULT_OUTFIT = {
  id: null,
  name: '默认形象',
  desc: '没有购入任何皮肤时的原始形象',
  gameImg: fireflyYuan,
  isDefault: true,
}
// 选择器列表 = 默认形象 + 已拥有可穿戴服装
const outfitOptions = computed(() => [DEFAULT_OUTFIT, ...equippableClothings.value])
const showOutfitPicker = ref(false)

const openOutfitPicker = () => {
  showOutfitPicker.value = true
}

const handleEquipClothing = (item) => {
  let res
  if (item.isDefault) {
    res = store.unequipClothing()
  } else {
    res = store.equipClothing(item.id)
  }
  if (!res.success) {
    showToast(res.msg || '穿戴失败', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  showOutfitPicker.value = false
  showToast(res.msg, 'success', 'fa-solid fa-shirt')
}

const handleUnequipClothing = () => {
  const res = store.unequipClothing()
  showOutfitPicker.value = false
  showToast(res.msg, 'info', 'fa-solid fa-eraser')
}

//  开箱 
const chestList = ref(getAllChests())
const activeChest = computed(() => chestList.value[0] || null)
const activeChestId = computed(() => activeChest.value?.id || 'wood')
// 箱子库存（{ [chestId]: count }）
const chestInv = ref(loadChestInventory())
const activeChestCount = computed(() => chestInv.value[activeChestId.value] || 0)
const chestTotal = computed(() =>
  Object.values(chestInv.value).reduce((s, n) => s + (Number(n) || 0), 0)
)

const showChestPanel = ref(false)
const chestCount = ref(1)
const chestOpening = ref(false)
// 开箱动画状态：chestAnimating=抖动中 / chestOpened=已切换成开箱图 / chestTopRarity=最高稀有度（决定辉光颜色）
const chestAnimating = ref(false)
const chestOpened = ref(false)
const chestTopRarity = ref('normal')
// 购买箱子数量 / 花费
const buyCount = ref(1)
const buyCost = computed(() => {
  const price = activeChest.value?.price || 0
  const n = Math.max(1, Math.floor(Number(buyCount.value) || 1))
  return price * n
})
// 上次开箱结果（一次性列出物资）
const chestResult = ref(null)
// 结果卡片 / 面板内容区 DOM 引用：开完箱自动滚到结果处，避免结果被压在可视区外
const chestResultRef = ref(null)
const chestBodyRef = ref(null)

// 运气值：实时读取（永久加成变动后需重进页面，或开箱前重新拉一次）
const luckPercent = ref(getLuckPercent())
// 概率表随运气值变化
const chestRates = computed(() => computeRates(luckPercent.value))
const extraRate = EXTRA_CHEST_RATE
const formatRate = (v) => Math.round((Number(v) || 0) * 100) / 100

const openChestPanel = () => {
  chestInv.value = loadChestInventory()
  luckPercent.value = getLuckPercent()
  chestResult.value = null
  chestCount.value = 1
  // 每次打开面板都回到「未开箱」状态
  chestAnimating.value = false
  chestOpened.value = false
  chestTopRarity.value = 'normal'
  showChestPanel.value = true
  // 面板是新挂载的，等 DOM 出来再把内容区滚回顶部
  nextTick(() => {
    if (chestBodyRef.value) chestBodyRef.value.scrollTop = 0
  })
}
const closeChestPanel = () => {
  showChestPanel.value = false
  chestAnimating.value = false
  chestOpened.value = false
}

const stepChestCount = (delta) => {
  const max = Math.max(1, activeChestCount.value)
  const next = (Number(chestCount.value) || 1) + delta
  chestCount.value = Math.min(max, Math.max(1, next))
}

const stepBuyCount = (delta) => {
  const next = (Number(buyCount.value) || 1) + delta
  buyCount.value = Math.max(1, Math.min(999, next))
}

// 购买箱子（金币扣费，箱子入库）
const handleBuyChest = () => {
  if (!activeChest.value) return
  const n = Math.max(1, Math.floor(Number(buyCount.value) || 1))
  const cost = activeChest.value.price * n
  if (!goldStore.spendGold(cost, `购买${activeChest.value.name}`)) {
    showToast('金币不足', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  const inv = loadChestInventory()
  inv[activeChestId.value] = (inv[activeChestId.value] || 0) + n
  saveChestInventory(inv)
  chestInv.value = inv
  buyCount.value = 1
  showToast(`购买了 ${n} 个${activeChest.value.name}`, 'success', 'fa-solid fa-box-open')
}

// 开箱池：取商店里的服装 / 装饰品 / 一般物品
// 注意：一般物品池剔除「负面效果」件（affection 为负），避免开出倒扣好感度的东西
const buildPools = () => {
  const all = ALL_ITEMS
  // ★ 服装池只保留「还没有的」。
  //   服装总共就 4 款，很容易全收集；而服装是最高稀有度（rarity: 'legend'），
  //   如果全收集后还照常抽，每次抽到都只能折算 6000 金币 —— 比旁边新开的装饰品（原价 8000+）还亏，
  //   等于把"传说"变成了安慰奖。
  //   加这个过滤后：全收集完 → 池子自然变空 → rollOnce 里那句
  //   「池子为空则退化为金币」（gacha.js:182）自动接手，概率落到金币上，合理。
  //   下面的折算逻辑仍然保留，作为兜底（比如存档被改过导致还抽得到重复）。
  const clothings = all.filter((i) => i.category === 'clothing' && (store.inventory[i.id] || 0) <= 0)
  const decorations = all.filter((i) => i.tag === 'decorations')
  const items = all.filter(
    (i) => i.category === 'item' && i.tag !== 'decorations' && !(typeof i.affection === 'number' && i.affection < 0)
  )
  return { clothings, decorations, items }
}

// 抖动 → 开箱 的动画时长（与 CSS keyframes 对齐）
const CHEST_SHAKE_MS = 520

// 开箱开出「已拥有的服装」时的折算率：0.5 = 按售价半价返还金币。
// 特意与仓库出售（inventory.js 的 sellItem 也是 0.5）保持一致 ——
// 同一件衣服"卖掉"和"被系统折算"应该拿到一样多的钱，否则玩家会觉得被坑（2026-10-09）
const CLOTHING_REFUND_RATE = 0.5

const handleOpenChest = () => {
  if (chestOpening.value) return
  const n = Math.min(Math.max(1, Math.floor(Number(chestCount.value) || 1)), activeChestCount.value)
  if (n <= 0 || activeChestCount.value < n) {
    showToast('箱子数量不足', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  chestOpening.value = true
  try {
    // 1. 扣箱子
    const res = consumeChestLocal(activeChestId.value, n)
    if (!res.ok) {
      showToast('箱子数量不足', 'error', 'fa-solid fa-circle-xmark')
      return
    }
    // 2. 结算（含 5% 额外开箱）
    const { draws, extraCount } = openChests(n, luckPercent.value, buildPools())
    // 3. 发放奖励
    const summary = summarizeDraws(draws)
    // 重复服装的折算记录：汇总成一条提示，避免十连里开出 3 件重复就弹 3 次
    const refunded = [] // [{ name, count, gold }] —— 要带金币数，结果面板里要显示"折算成多少"
    for (const r of summary.list) {
      if (r.kind === 'gold') {
        goldStore.addGold(r.gold, '开箱奖励')
        continue
      }
      // ★ 服装每人只该有一件（商店 buyItem 也禁止重复购买），所以开出「已拥有」的服装时
      //   不再塞进仓库 —— 那只会变成一件毫无用处的库存（装备只看 >0，2 件和 1 件完全等价）。
      //   改为按售价折算金币返还，并且明确告诉玩家发生了什么（2026-10-09）。
      if (r.kind === 'clothing' && (store.inventory[r.id] || 0) > 0) {
        const unit = store.getItemById(r.id)?.price || 0
        const refund = Math.floor(unit * CLOTHING_REFUND_RATE) * (r.count || 1)
        if (refund > 0) goldStore.addGold(refund, '重复服装折算')
        refunded.push({ name: r.label, count: r.count || 1, gold: refund })
        continue
      }
      store.grantItem(r.id, r.count)
    }
    if (refunded.length) {
      showToast(`已拥有的服装折算为金币：${refunded.join('、')}`, 'info', 'fa-solid fa-coins')
    }
    // 3.5 宝箱任务统计
    //   累计开箱数按「实际开出」算（含 5% 额外开出的箱子）
    tasksStore.addStat('totalChestOpened', draws.length)
    //   十连判定用「本次主动开启的数量」n，避免 9 个 + 1 个额外误判成十连
    tasksStore.recordMax('maxChestSingle', n)
    const clothingGot = summary.list
      .filter((r) => r.kind === 'clothing')
      .reduce((s, r) => s + r.count, 0)
    if (clothingGot > 0) tasksStore.addStat('totalChestClothing', clothingGot)

    // 4. 取本次最高稀有度，决定辉光颜色
    // 初始值必须是 rank 里**存在**的档位。
    // 原来写的是 'gold'，而 rank 只有 legend/rare/normal —— 于是 rank[acc] 恒为 undefined，
    // `数字 < undefined` 恒 false，reduce 从不更新，top 永远是 'gold'。
    // 后果：glow-${chestTopRarity} 恒为 glow-gold（CSS 里没这个类），辉光和实际稀有度完全无关（2026-10-09 修）
    const rank = { legend: 0, rare: 1, normal: 2 }
    const top = summary.list.reduce(
      (acc, r) => (rank[r.rarity] < rank[acc] ? r.rarity : acc),
      'normal'
    )
    // 5. 播动画：抖动 → 换成开箱图 → 揭晓结果
    playSfx('open') // 开箱音：三音上行，跟抖动动画一起起
    chestAnimating.value = true
    chestOpened.value = false
    chestTopRarity.value = top
    chestResult.value = null
    // 回到顶部，保证开箱动画（箱子）在可视区内
    if (chestBodyRef.value) chestBodyRef.value.scrollTop = 0
    window.setTimeout(() => {
      chestAnimating.value = false
      chestOpened.value = true
      chestResult.value = { ...summary, extraCount, refunded }
      chestCount.value = 1
      showToast(
        `开启了 ${n} 个箱子${extraCount > 0 ? `（额外 +${extraCount}）` : ''}`,
        'success',
        'fa-solid fa-box-open'
      )
      // 结果渲染完再滚到结果卡片顶部，让整份清单尽量落在可视区里。
      // 只动面板自己的 scrollTop，不用 scrollIntoView —— 后者会连带滚动弹窗背后的页面。
      nextTick(() => {
        const bodyEl = chestBodyRef.value
        const cardEl = chestResultRef.value
        if (!bodyEl || !cardEl) return
        const target = Math.max(0, cardEl.offsetTop - 12)
        const max = Math.max(0, bodyEl.scrollHeight - bodyEl.clientHeight)
        bodyEl.scrollTop = Math.min(target, max)
      })
    }, CHEST_SHAKE_MS)
  } finally {
    chestOpening.value = false
  }
}

// 扣箱子（本地 + 持久化，并同步响应式）
function consumeChestLocal(chestId, qty) {
  const inv = loadChestInventory()
  const have = inv[chestId] || 0
  if (have < qty) return { ok: false }
  const left = have - qty
  if (left > 0) inv[chestId] = left
  else delete inv[chestId]
  saveChestInventory(inv)
  chestInv.value = inv
  return { ok: true }
}

//进阶任务
const activeCategory = ref('sign')

const displayedTasks = computed(() => tasksStore.tasksByCategory(activeCategory.value))

// 每个任务卡的进度单位（显示在「current / target」右边，让用户一眼看懂是什么）
const TASK_UNIT_MAP = {
  // 签到
  sign_1:   { unit: '次', hint: '' },
  sign_2:   { unit: '件', hint: '装备加成' },
  sign_3:   { unit: '件', hint: '装备加成' },
  sign_4:   { unit: '件', hint: '装备加成' },
  sign_7:   { unit: '天', hint: '累计签到' },
  sign_30:  { unit: '天', hint: '累计签到' },
  sign_100: { unit: '天', hint: '累计签到' },
  // 商店
  shop_1:          { unit: '件', hint: '累计购买' },
  shop_10:         { unit: '件', hint: '累计购买' },
  shop_gold_5000:  { unit: '金币', hint: '累计消费' },
  // 服装/物品
  cloth_1:   { unit: '件', hint: '拥有服装' },
  cloth_5:   { unit: '件', hint: '拥有服装' },
  item_20:   { unit: '件', hint: '拥有物品' },
  // 宝箱
  chest_1:      { unit: '个', hint: '累计开箱' },
  chest_10:     { unit: '个', hint: '单次开启' },
  chest_legend: { unit: '件', hint: '开出服装' },
  // 音乐
  music_1: { unit: '次', hint: '导入音乐' },
  music_2: { unit: '分钟', hint: '累计听歌' },
  music_3: { unit: '分钟', hint: '累计听歌' },
}
const taskUnit = (task) => {
  const meta = TASK_UNIT_MAP[task.id]
  return meta?.unit || ''
}
const taskUnitHint = (task) => {
  const meta = TASK_UNIT_MAP[task.id]
  return meta?.hint || ''
}

// 任务奖励可能发宝箱，领完要把侧栏「拥有 x N」刷新掉
const refreshChestInv = () => {
  chestInv.value = loadChestInventory()
}

const handleClaimTask = (taskId) => {
  const res = tasksStore.claimTask(taskId, store)
  if (!res.success) {
    showToast(res.msg || '领取失败', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  if (res.rewardExp) addExp(res.rewardExp)
  if (res.rewardChest) refreshChestInv()
  showToast(res.msg, 'success', 'fa-solid fa-gift')
}

// 领取每日任务奖励（固定金币，不走倍率）
const handleClaimDailyTask = (taskId) => {
  const res = dailyTasksStore.claimTask(taskId)
  if (!res.success) {
    showToast(res.msg || '领取失败', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  showToast(res.msg, 'success', 'fa-solid fa-gift')
}

const handleClaimAll = () => {
  const res = tasksStore.claimAll(store)
  if (res.totalExp) addExp(res.totalExp)
  if (res.totalChest) refreshChestInv()
  showToast(res.msg, res.success ? 'success' : 'info', res.success ? 'fa-solid fa-gift' : 'fa-solid fa-circle-info')
}

// 同步仓库数据到任务统计
const syncInventoryStats = () => {
  //计算服装数量，物品总数量
  let clothCount = 0
  let itemCount = 0
  const inv = store.inventory || {}
  Object.entries(inv).forEach(([id, qty]) => {
    const idNum = Number(id)
    if (idNum >= 100 && idNum < 200) {
      clothCount += qty > 0 ? 1 : 0
    } else if (idNum >= 1 && idNum < 100) {
      itemCount += qty || 0
    }
  })
  tasksStore.setStat('totalClothCount', clothCount)
  tasksStore.setStat('totalItemCount', itemCount)
}

//公告
const announcement = ref({
  title: '系统公告',
  text: `【v1.5.0 更新】
· 新增「萤火火花」小游戏与开场剧情；移除「萤火夜话」
· 新增本地离线对话、每日图片小故事与「萤宝图片识别配置」，支持预写今日故事
· 设置页「本地模型」改为弹窗，「关于」图标更新；清理冗余代码与重复图片
· 修复行动点上限异常与开箱弹层遮挡，优化启动加载与界面排版
———
【v1.4.1 更新】
· 更名「萤养日记 / Firefly Care Diary」，旧数据首次启动自动迁移（旧目录保留）；建议装好后卸载旧版，避免混用
· 自动保存改为每 30 分钟备份且不覆盖旧备份；设置页可开关退出时自动保存，并隐藏本机路径
· AI 聊天优化：聊天中保持表情、不再回默认，修复开心等表情不显示；角色固定看向正前方，关闭聊天后恢复
· 修复「小不点」服装显示成「仲夏之约」的问题，老存档自动修正
· 界面改版：主页与导航改为纸感风格；新增背包（商店 + 仓库合并）和游乐场（五子棋 / 猜字谜 / 萤火夜话 / 挂机）；日常、设置、任务、音乐页布局调整
· 移除「背手」待机动作与重复音乐入口，清理无用依赖、图片与冗余代码
· 联机、萤火夜话入口暂时关闭维护，功能与存档保留`,
})

// 公告版本号 = 应用版本号（来源见顶部 import 的 pkg）
// 递增版本只需改 package.json 一处；但如果**只改公告文案不改版本号**，玩家不会重新看到展开态 ——
// 那种情况需要同时递增版本（发版本来就会做）
const ANNOUNCE_VERSION = pkg.version

//  公告的展开 / 收起 
// ★ 以前是「版本更新后显示一次，看完即标记已看，之后永不再出现」——
//   玩家只要刷新一次就再也找不到了，反馈公告改了什么时很尴尬。
//   现在改成**常驻在签到页、可折叠**：遇到新版本默认展开（起提醒作用），
//   收起后仍留在页面上，随时点标题能翻回去看（2026-10-09）
const announceExpanded = ref(localStorage.getItem('announcement_seen_version') !== ANNOUNCE_VERSION)
// 首次打开新版本就把「已看过」记上 —— 它现在只用来决定"要不要默认展开"，不再控制显示与否
if (announceExpanded.value) {
  localStorage.setItem('announcement_seen_version', ANNOUNCE_VERSION)
}
const toggleAnnouncement = () => {
  announceExpanded.value = !announceExpanded.value
}

// Toast
const toast = reactive({
  show: false,
  text: '',
  type: 'info',
  icon: 'fa-solid fa-circle-info',
})

let toastTimer = null
const showToast = (text, type = 'info', icon = 'fa-solid fa-circle-info') => {
  toast.text = text
  toast.type = type
  toast.icon = icon
  toast.show = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.show = false
  }, 2500)
}

// ===== 每日图片小故事（日历按天入口）=====
const dailyStoryMap = reactive(loadDailyStories())
const refreshDailyStories = () => {
  const map = loadDailyStories()
  for (const k of Object.keys(dailyStoryMap)) delete dailyStoryMap[k]
  Object.assign(dailyStoryMap, map)
}
const showDailyStory = ref(false)
const dailyStoryDate = ref('')
const dailyStoryEntry = ref(null)
const dailyStoryPreview = ref('')
const storyGenerating = ref(false)
const storyProgress = ref('')
const storyPageOpen = ref(false) // 右页（故事页）：必须玩家按「展开」且写好故事后才抽出
const dailyStoryEmpty = ref(false) // 已确认图片都被其它日期用完（或没有图片）：显示「今日无事发生」
let openSeq = 0
// 日记弹层打开时锁住背后页面滚动（避免滚轮穿透带动日常页一起滚）
let savedBodyOverflow = null
let savedHtmlOverflow = null
const lockPageScroll = () => {
  if (savedBodyOverflow !== null) return
  savedBodyOverflow = document.body.style.overflow || ''
  savedHtmlOverflow = document.documentElement.style.overflow || ''
  document.body.style.overflow = 'hidden'
  document.documentElement.style.overflow = 'hidden'
}
const unlockPageScroll = () => {
  if (savedBodyOverflow === null) return
  document.body.style.overflow = savedBodyOverflow
  document.documentElement.style.overflow = savedHtmlOverflow ?? ''
  savedBodyOverflow = null
  savedHtmlOverflow = null
}
const dailyStoryDateLabel = computed(() => {
  const f = formatDiaryDate(dailyStoryDate.value)
  return f.year ? `${f.year}年${f.month}${f.day}日 · ${f.weekday}` : ''
})

// 打开某一天的日记：先只展示图片页。图片按日期从「已确认图片路径」文件稳定挑一张，
// 挑好后立刻锁定进当天记录，所以同一天第二次点开不会换图；
// 不同日期之间图片互不复用（排除其它日期已占用的来源路径），没有剩余图片时显示「今日无事发生」。
const openDailyStory = async (cell) => {
  // 只有签到后才弹出每日故事面板
  if (!cell.signed) {
    showToast('这天还没签到，签到后才能打开每日故事', 'info', 'fa-solid fa-circle-info')
    return
  }
  const seq = ++openSeq
  const dateKey = cell.key || ''
  dailyStoryDate.value = dateKey
  storyPageOpen.value = false
  dailyStoryEmpty.value = false

  let entry = getDailyStory(dateKey)
  // 旧数据兼容：若这张图已被更早的日期占用，本日期重挑一张未用过的图（旧故事随之作废）
  const needRepick = !!entry && hasStoryImageConflict(dateKey)
  if (!entry || needRepick) {
    const api = typeof window !== 'undefined' ? window.electronAPI : null
    if (!api?.pickDailyStoryImage) {
      showToast('每日图片小故事仅在桌面版可用', 'error', 'fa-solid fa-circle-xmark')
      return
    }
    let picked
    try {
      const usedPaths = getUsedStoryImagePaths(dateKey)
      picked = await api.pickDailyStoryImage(dateKey, usedPaths)
    } catch (err) {
      showToast(err?.message || '挑选图片失败', 'error', 'fa-solid fa-circle-xmark')
      return
    }
    if (seq !== openSeq) return
    if (!picked?.success) {
      showToast(picked?.error || '挑选图片失败', 'error', 'fa-solid fa-circle-xmark')
      return
    }
    if (picked.empty) {
      // 已确认图片已全部被其它日期用过（或还没有图片）：直接显示「今日无事发生」，不生成故事
      if (needRepick) {
        removeDailyStory(dateKey)
        clearStoryImageCache()
        refreshDailyStories()
      }
      dailyStoryEntry.value = null
      dailyStoryPreview.value = ''
      dailyStoryEmpty.value = true
      showDailyStory.value = true
      lockPageScroll()
      return
    }
    const imageId = `daily_story_${dateKey}`
    const ok = await persistStoryImage(imageId, picked.imageExt, picked.imageData)
    if (seq !== openSeq) return
    if (!ok) {
      showToast('图片保存失败，请重试', 'error', 'fa-solid fa-circle-xmark')
      return
    }
    // 写入一条「只有图片、还没有故事」的当天记录，锁住图片与来源路径
    entry = saveDailyStory(dateKey, {
      story: '',
      sourcePath: picked.path,
      imageId,
      imageExt: picked.imageExt,
      match: true,
      pathRecorded: true,
    })
    clearStoryImageCache()
    refreshDailyStories()
  }
  if (seq !== openSeq) return
  dailyStoryEntry.value = entry
  dailyStoryPreview.value = entry.imageDataUrl || await readStoryImage(entry.imageId, entry.imageExt)
  if (seq !== openSeq) return
  showDailyStory.value = true
  lockPageScroll()
}

// 玩家按下「展开」：已有故事直接向右抽出；还没有则先写小故事，写好后再抽出
const expandStoryPage = async () => {
  if (storyGenerating.value) return
  if (dailyStoryEmpty.value) {
    showToast('今日无事发生，没有可用的图片故事', 'info', 'fa-solid fa-circle-info')
    return
  }
  const entry = dailyStoryEntry.value
  if (!entry) return
  if (entry.story) {
    storyPageOpen.value = true
    return
  }
  const api = typeof window !== 'undefined' ? window.electronAPI : null
  if (!api?.dailyStory) {
    showToast('每日图片小故事仅在桌面版可用', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  const dateKey = dailyStoryDate.value
  const imagePath = entry.sourcePath
  if (!imagePath) {
    showToast('这张图片的路径已失效，请删除这一页后重试', 'error', 'fa-solid fa-circle-xmark')
    return
  }
  storyGenerating.value = true
  storyProgress.value = '正在写今天的小故事…'
  let offProgress = null
  try {
    if (api.onDailyStoryProgress) {
      offProgress = api.onDailyStoryProgress((text) => { storyProgress.value = text })
    }
    const res = await api.dailyStory(imagePath)
    if (!res?.success) {
      showToast(res?.error || '小故事生成失败，请重试', 'error', 'fa-solid fa-circle-xmark')
      return
    }
    const saved = saveDailyStory(dateKey, {
      ...res,
      imageId: entry.imageId,
      imageExt: entry.imageExt,
      sourcePath: entry.sourcePath,
    })
    dailyStoryEntry.value = saved
    refreshDailyStories()
    storyPageOpen.value = true
    showToast('流萤写好了今天的小故事', 'success', 'fa-solid fa-book-open')
  } catch (err) {
    showToast(err?.message || '生成小故事时出错', 'error', 'fa-solid fa-circle-xmark')
  } finally {
    if (offProgress) offProgress()
    storyGenerating.value = false
    storyProgress.value = ''
  }
}
// 左页按钮：展开走生成流程，已展开时再点则收起（修复只能展开不能收起的问题）
const toggleStoryPage = async () => {
  if (storyGenerating.value) return
  if (storyPageOpen.value) {
    storyPageOpen.value = false
    return
  }
  await expandStoryPage()
}
// 复制 AI 生成的故事正文到剪贴板
const copyStoryText = async () => {
  const text = String(dailyStoryEntry.value?.story || '').trim()
  if (!text) return
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    showToast('已复制故事正文', 'success', 'fa-solid fa-copy')
  } catch (err) {
    showToast('复制失败，请重试', 'error', 'fa-solid fa-circle-xmark')
  }
}
const closeDailyStory = () => {
  if (storyGenerating.value) return
  showDailyStory.value = false
  unlockPageScroll()
}
const deleteDailyStory = () => {
  if (storyGenerating.value) return
  removeDailyStory(dailyStoryDate.value)
  clearStoryImageCache()
  dailyStoryEntry.value = null
  dailyStoryPreview.value = ''
  dailyStoryEmpty.value = false
  storyPageOpen.value = false
  refreshDailyStories()
  showToast('已删除这一页', 'info', 'fa-solid fa-trash')
}

onBeforeUnmount(() => {
  unlockPageScroll()
})
</script>

<style scoped src="@/assets/styles/notify.css"></style>

<style scoped>
.announcement { position: relative; }
.announce-close {
  cursor: pointer;
  color: #9fc4b3;
  font-size: 15px;
  padding: 4px 8px;
  align-self: flex-start;
  transition: color .2s, transform .2s;
}
.announce-close:hover { color: #DAA520; transform: scale(1.15); }
</style>
