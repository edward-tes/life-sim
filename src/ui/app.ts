import type { ActionId, DayReceipt, DayResult, GameEventDef, GameState, GameTables } from '../sim/types';
import { ACTIONS, WEATHER_LABELS, applyEventEffects, resolveDay } from '../sim/day';
import { drawBirth, logEvent, rerollBirth, restartRun, startRun } from '../sim/game';
import { buySmallApartment, upgradeToWholeRent } from '../sim/assets';
import {
  currentCareer,
  currentLevel,
  joinCareer,
  promoteCareer,
  upgradeEducation,
  nextEducationUpgrade,
} from '../sim/careers';
import { concludeRun, evaluateEnding } from '../sim/ending';
import { clamp, formatDelta, formatMoney } from '../sim/num';
import { getDistrict, getHousing } from '../sim/lookups';
import { mulberry32, randomSeed } from '../core/rng';
import { saveGame, writeLegacyV1Save } from '../core/save';
import type { CityScene } from '../scene/city';

const IS_DEV = import.meta.env.DEV;

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class App {
  private state: GameState;
  private tables: GameTables;
  private scene: CityScene;
  private root: HTMLElement;
  private rng: () => number;
  private pendingEvent: GameEventDef | null = null;
  private bootWarning: string | null;
  private toastTimer: number | null = null;

  constructor(
    root: HTMLElement,
    tables: GameTables,
    scene: CityScene,
    state: GameState,
    bootWarning: string | null,
  ) {
    this.root = root;
    this.tables = tables;
    this.scene = scene;
    this.state = state;
    this.rng = mulberry32(state.seed);
    this.bootWarning = bootWarning;
    this.root.addEventListener('click', this.handleClick);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeModal();
    });
  }

  start(): void {
    this.syncScene();
    this.render();
    if (this.bootWarning) {
      window.setTimeout(() => this.toast(this.bootWarning ?? '', 'error'), 400);
    }
  }

  notifyBuilding(name: string, flavor: string): void {
    this.toast(`${name}：${flavor}`);
  }

  private get modalRoot(): HTMLElement | null {
    return this.root.querySelector<HTMLElement>('#modal-root');
  }

  private get toastRoot(): HTMLElement | null {
    return this.root.querySelector<HTMLElement>('#toast-root');
  }

  private persist(): void {
    saveGame(this.state).catch((error: unknown) => {
      this.toast(`存档失败：${errorMessage(error)}`, 'error');
    });
  }

  private syncScene(): void {
    this.scene.setWeather(this.state.weather);
    this.scene.setNight(this.state.phase !== 'birth' && this.state.day % 2 === 0);
    this.scene.setMood(this.state.mood);
  }

  private toast(message: string, tone: 'info' | 'success' | 'error' = 'info'): void {
    const root = this.toastRoot;
    if (!root) return;
    root.innerHTML = `<div class="toast toast-${tone}">${esc(message)}</div>`;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      root.innerHTML = '';
      this.toastTimer = null;
    }, 3400);
  }

  private openModal(content: string): void {
    const root = this.modalRoot;
    if (!root) return;
    root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${content}</div></div>`;
  }

  private closeModal(): void {
    const root = this.modalRoot;
    if (root) root.innerHTML = '';
    const queued = this.pendingEvent;
    this.pendingEvent = null;
    if (queued) this.openEventModal(queued);
  }

  private render(): void {
    const screen =
      this.state.phase === 'birth'
        ? this.birthScreenHtml()
        : this.state.phase === 'ended'
          ? this.settlementScreenHtml()
          : this.mainScreenHtml();
    this.root.innerHTML = `${screen}<div id="toast-root"></div><div id="modal-root"></div>`;
  }

  private ticketText(): string {
    if (this.state.birthTickets > 0) return `重摇券还剩 ${this.state.birthTickets} 张`;
    return '重摇券已用完';
  }

  private birthScreenHtml(): string {
    const birth = this.state.pendingBirth;
    const detail = birth
      ? `
        <div class="birth-fields">
          <div class="birth-row"><span>家庭阶层</span><b>${esc(birth.className)}</b></div>
          <div class="birth-row"><span>出生区域</span><b>${esc(birth.districtName)}</b></div>
          <div class="birth-row"><span>天赋</span><b>${esc(birth.talentName)}</b></div>
          <div class="birth-row"><span>家庭状况</span><b>${esc(birth.familyName)}</b></div>
          <div class="birth-row"><span>初始现金</span><b>${formatMoney(birth.cash)}</b></div>
          <div class="birth-row"><span>初始负债</span><b>${formatMoney(-birth.debt)}</b></div>
          <div class="birth-row"><span>学历起点</span><b>${esc(birth.education)}</b></div>
          <div class="birth-row"><span>初始技能 / 心情</span><b>${birth.skill} / ${birth.mood}</b></div>
          <div class="birth-row"><span>净起点</span><b class="${birth.cash - birth.debt < 0 ? 'negative' : ''}">${formatMoney(birth.cash - birth.debt)}</b></div>
        </div>
        <p class="birth-desc">${esc(this.birthFlavor(birth.classId, birth.districtId, birth.familyId))}</p>
        <div class="ticket-line">${esc(this.ticketText())}</div>
        <div class="birth-actions">
          <button class="btn primary wide" data-action="start-run">就这次，开始人生</button>
          <button class="btn ghost" data-action="reroll" ${this.state.birthTickets <= 0 ? 'disabled' : ''}>重摇（剩 ${this.state.birthTickets} 次）</button>
        </div>`
      : `
        <div class="lottery-empty">
          <p>一张出生彩票，决定你这一世的起点。</p>
          <p class="muted">家庭、区域、天赋、家庭状况，全凭天意。</p>
        </div>
        <button class="btn primary wide big" data-action="roll">投胎</button>`;

    return `
      <div class="screen birth-screen">
        <div class="birth-card">
          <div class="brand">
            <div class="brand-kicker">M1 垂直切片 · 单机人生模拟</div>
            <h1>锦城浮生</h1>
            <p class="brand-sub">投胎在锦城，从出生开始，活成你自己。</p>
          </div>
          ${detail}
          <p class="footnote">保底：连续 3 次低保开局，第 4 次必为工薪以上。人生从老城巷开始，攒钱买下小户型即达成 M1 结局。</p>
        </div>
      </div>`;
  }

  private birthFlavor(classId: string, districtId: string, familyId: string): string {
    const birthClass = this.tables.birth.classes.find((item) => item.id === classId);
    const district = this.tables.birth.districts.find((item) => item.id === districtId);
    const family = this.tables.birth.families.find((item) => item.id === familyId);
    return `${birthClass?.desc ?? ''}${district?.desc ?? ''}${family?.desc ?? ''}`;
  }

  private mainScreenHtml(): string {
    const state = this.state;
    const career = currentCareer(state, this.tables);
    const level = career ? currentLevel(career, state) : null;
    const housing = getHousing(this.tables, state.housingId);
    const inDebt = state.money < 0;
    const selected = state.dayAction;
    const selectedAction = ACTIONS.find((action) => action.id === selected);

    return `
      <div class="screen main-screen">
        <header class="hud card">
          <div class="hud-top">
            <span class="hud-day">第 <b>${state.day}</b> 天 <span class="weather">${WEATHER_LABELS[state.weather]}</span></span>
            <span class="hud-money ${inDebt ? 'negative' : ''}">${formatMoney(state.money)}</span>
            <button class="icon-btn" data-action="open-modal" data-modal="menu" aria-label="菜单">⋯</button>
          </div>
          <div class="bars">
            <div class="bar">
              <span class="bar-label">体力</span>
              <div class="track"><i class="fill-stamina" style="width:${clamp(state.stamina, 0, 100)}%"></i></div>
              <b class="bar-value">${Math.round(state.stamina)}</b>
            </div>
            <div class="bar">
              <span class="bar-label">心情</span>
              <div class="track"><i class="fill-mood" style="width:${clamp(state.mood, 0, 100)}%"></i></div>
              <b class="bar-value">${Math.round(state.mood)}</b>
            </div>
          </div>
          <div class="chips">
            <span class="chip">技能 ${Math.floor(state.skill)}</span>
            <span class="chip">${career && level ? `${esc(career.name)} · ${esc(level.title)}` : '待业'}</span>
            <span class="chip">${esc(housing.name)}</span>
            ${inDebt ? '<span class="chip debt">负债中</span>' : ''}
          </div>
        </header>

        <div class="scene-hint">点一点街上的建筑看看</div>

        <section class="action-panel card">
          <div class="action-grid">
            ${ACTIONS.map(
              (action) => `
                <button class="action-btn ${selected === action.id ? 'selected' : ''} ${action.id === 'work' && !career ? 'locked' : ''}"
                  data-action="select-action" data-action-id="${action.id}">
                  <span class="action-name">${action.name}</span>
                  <span class="action-hint">${action.id === 'work' ? (career ? `+${formatMoney(career.hourlyWage * career.workHours * (level?.wageMult ?? 1))}` : '需先入职') : action.hint}</span>
                </button>`,
            ).join('')}
          </div>
          <div class="action-detail">${selectedAction ? `今天的安排：${selectedAction.name} · ${selectedAction.hint}` : '今天还没安排，先选一个行动。'}</div>
          <button class="btn primary wide" data-action="end-day">结束今天</button>
          <div class="sub-actions">
            <button class="sub-btn" data-action="open-modal" data-modal="career">职业</button>
            <button class="sub-btn" data-action="open-modal" data-modal="housing">住房</button>
            <button class="sub-btn" data-action="open-modal" data-modal="menu">菜单</button>
            ${IS_DEV ? '<button class="sub-btn dev" data-action="open-modal" data-modal="dev">开发者</button>' : ''}
          </div>
        </section>
      </div>`;
  }

  private settlementScreenHtml(): string {
    const state = this.state;
    const ending =
      this.tables.endings.endings.find((item) => item.id === state.endingId) ??
      this.tables.endings.endings[0];
    const career = currentCareer(state, this.tables);
    const level = career ? currentLevel(career, state) : null;
    const housing = getHousing(this.tables, state.housingId);
    const propertyValue = state.ownsSmallApartment ? housing.propertyValue ?? 0 : 0;
    const grade = state.rating ?? 'C';

    return `
      <div class="screen settlement-screen">
        <div class="settle-card">
          <div class="settle-kicker">人生结算</div>
          <h1>${esc(ending.name)}</h1>
          <div class="rating grade-${esc(grade)}">${esc(grade)}</div>
          <p class="ending-desc">${esc(ending.description)}</p>
          <div class="score-rows">
            <div class="score-row"><span>人生长度</span><b>活到第 ${state.day} 天</b></div>
            <div class="score-row"><span>最终职业</span><b>${career && level ? `${esc(career.name)} · ${esc(level.title)}` : '待业'}</b></div>
            <div class="score-row"><span>住房</span><b>${esc(housing.name)}</b></div>
            <div class="score-row"><span>现金余额</span><b class="${state.money < 0 ? 'negative' : ''}">${formatMoney(state.money)}</b></div>
            <div class="score-row"><span>房产价值</span><b>${formatMoney(propertyValue)}</b></div>
            <div class="score-row"><span>技能 / 心情</span><b>${Math.floor(state.skill)} / ${Math.round(state.mood)}</b></div>
            <div class="score-row"><span>综合评分</span><b>${state.finalScore ?? 0}</b></div>
          </div>
          <div class="asset-block">
            <h3>资产明细</h3>
            <p>现金 ${formatMoney(state.money)} · 小户型 ${state.ownsSmallApartment ? formatMoney(propertyValue) : '无'} · 技能 ${Math.floor(state.skill)} · 心情 ${Math.round(state.mood)} · 职业加成 ${career ? formatMoney(state.careerTitleIndex * 1500) : '无'}</p>
          </div>
          <button class="btn primary wide" data-action="restart">重新投胎</button>
          <p class="footnote">本局埋点已记录：${state.log.length} 条（只存本地）。</p>
        </div>
      </div>`;
  }

  private openReceiptModal(receipt: DayReceipt): void {
    const steps = receipt.steps
      .map(
        (step) => `
          <section class="receipt-step">
            <h3>${esc(step.label)}</h3>
            <ul>${step.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
          </section>`,
      )
      .join('');
    this.openModal(`
      <div class="modal-head">
        <h2>第 ${receipt.day} 天 · 日结算</h2>
        <span class="muted">四步结算</span>
      </div>
      <div class="receipt">${steps}</div>
      <button class="btn primary wide" data-action="close-modal">${receipt.event ? '看看发生了什么' : '继续'}</button>
    `);
  }

  private openEventModal(event: GameEventDef): void {
    const parts: string[] = [];
    if (event.effects.money) parts.push(`金钱 ${formatDelta(event.effects.money)}`);
    if (event.effects.stamina) parts.push(`体力 ${signed(event.effects.stamina)}`);
    if (event.effects.mood) parts.push(`心情 ${signed(event.effects.mood)}`);
    if (event.effects.skill) parts.push(`技能 ${signed(event.effects.skill)}`);
    this.openModal(`
      <div class="event-kicker">${esc(event.category)}</div>
      <h2 class="event-title">${esc(event.title)}</h2>
      <p class="event-text">${esc(event.text)}</p>
      <ul class="effect-list">${parts.map((part) => `<li>${esc(part)}</li>`).join('')}</ul>
      <button class="btn primary wide" data-action="close-modal">继续</button>
    `);
  }

  private openCareerModal(): void {
    const state = this.state;
    const career = currentCareer(state, this.tables);
    const level = career ? currentLevel(career, state) : null;
    const upgrade = nextEducationUpgrade(state, this.tables);
    const careerItems = this.tables.careers.careers
      .map((item) => {
        const isCurrent = item.id === state.careerId;
        const nextLevel = item.levels[state.careerTitleIndex + 1];
        const promoteBlock =
          isCurrent && career
            ? nextLevel
              ? `<p class="small muted">下一职级「${esc(nextLevel.title)}」要求：技能 ${nextLevel.requirements.skill ?? 0} · 在岗 ${nextLevel.requirements.daysInCareer ?? 0} 天（当前 ${Math.floor(state.skill)} / ${state.careerDays} 天）</p>
                 <button class="btn small" data-action="promote">晋升</button>`
              : '<p class="small muted">已是最高职级。</p>'
            : '';
        return `
          <div class="career-item ${isCurrent ? 'current' : ''}">
            <div class="career-head">
              <b>${esc(item.name)}</b>
              <span class="muted">${formatMoney(item.hourlyWage)}/时 · ${item.workHours}h</span>
            </div>
            <p class="small muted">${esc(item.desc)}</p>
            <p class="small">门槛：技能 ${item.requirements.skill} · 学历 ${esc(item.requirements.education)}</p>
            <p class="small muted">职级：${item.levels.map((entry) => esc(entry.title)).join(' → ')}</p>
            ${promoteBlock}
            ${isCurrent ? '' : `<button class="btn small ghost" data-action="join-career" data-career="${esc(item.id)}">${career ? '跳槽入职' : '入职'}</button>`}
          </div>`;
      })
      .join('');

    this.openModal(`
      <div class="modal-head">
        <h2>职业</h2>
        <span class="muted">${career && level ? `当前：${esc(career.name)} · ${esc(level.title)}` : '当前：待业'}</span>
      </div>
      <div class="career-list">${careerItems}</div>
      <section class="edu-block">
        <h3>学历进修</h3>
        <p class="small">当前学历：<b>${esc(state.birth?.education ?? '未知')}</b>${
          upgrade ? ` · 进修到「${esc(upgrade.to)}」需要 ${formatMoney(upgrade.cost)}` : ' · 已是最高学历'
        }</p>
        ${upgrade ? '<button class="btn small" data-action="upgrade-edu">进修</button>' : ''}
      </section>
      <button class="btn ghost wide" data-action="close-modal">关闭</button>
    `);
  }

  private openHousingModal(): void {
    const state = this.state;
    const district = state.birth ? getDistrict(this.tables, state.birth.districtId) : null;
    const current = getHousing(this.tables, state.housingId);
    const whole = getHousing(this.tables, 'whole');
    const small = getHousing(this.tables, 'small_apartment');
    const rent = district ? Math.round(current.rentPerDay * district.rentMult) : current.rentPerDay;
    const price = small.price ?? 0;
    const shortfall = price - state.money;

    this.openModal(`
      <div class="modal-head">
        <h2>住房</h2>
        <span class="muted">当前：${esc(current.name)}</span>
      </div>
      <div class="housing-block">
        <p class="small">每日房租 ${formatMoney(rent)}${state.ownsSmallApartment ? '（已购房，房租为 0）' : ''}${
          district ? ` · ${esc(district.name)}系数 ×${district.rentMult}` : ''
        }</p>
        <p class="small muted">路径：合租 → 整租 → 小户型。买下小户型后房租归零，每天还有租金收入；再「结束今天」，就能在第一份业主日结算里看到它。</p>
      </div>
      <section class="housing-item">
        <h3>整租</h3>
        <p class="small">押金 ${formatMoney(whole.deposit ?? 0)} · 每天房租 ${formatMoney(whole.rentPerDay)}</p>
        <button class="btn small ghost" data-action="upgrade-whole">搬到整租</button>
      </section>
      <section class="housing-item highlight">
        <h3>小户型</h3>
        <p class="small">总价 ${formatMoney(price)} · 房租归零 · 每天被动收入 ${formatMoney(small.passiveIncomePerDay ?? 0)}</p>
        <p class="small ${shortfall > 0 ? 'muted' : 'good'}">${
          shortfall > 0 ? `还差 ${formatMoney(shortfall)} 首付` : '钱够了，可以买下'
        }</p>
        <button class="btn small primary" data-action="buy-apartment">购买小户型</button>
      </section>
      <button class="btn ghost wide" data-action="close-modal">关闭</button>
    `);
  }

  private openMenuModal(): void {
    this.openModal(`
      <div class="modal-head">
        <h2>菜单</h2>
        <span class="muted">v0.1.0 M1</span>
      </div>
      <div class="menu-block">
        <p class="small muted">第 ${this.state.day} 天 · 存档 schema v${this.state.schemaVersion} · 本地埋点 ${this.state.log.length} 条</p>
      </div>
      <button class="btn small" data-action="save-now">保存进度</button>
      <button class="btn small ghost" data-action="open-modal" data-modal="dev" ${IS_DEV ? '' : 'hidden'}>开发者面板</button>
      <button class="btn small danger" data-action="confirm-restart">重开这一局</button>
      <button class="btn ghost wide" data-action="close-modal">关闭</button>
    `);
  }

  private openConfirmRestart(): void {
    this.openModal(`
      <h2>重开这一局？</h2>
      <p class="small muted">当前人生（第 ${this.state.day} 天）会被放弃，重新投胎。保底计数会保留。</p>
      <div class="modal-actions">
        <button class="btn primary" data-action="restart">确定重开</button>
        <button class="btn ghost" data-action="close-modal">再想想</button>
      </div>
    `);
  }

  private openDevModal(): void {
    const eventButtons = this.tables.events.events
      .map(
        (event) =>
          `<button class="btn small ghost" data-action="force-event" data-event="${esc(event.id)}">${esc(event.category)} · ${esc(event.title)}</button>`,
      )
      .join('');
    this.openModal(`
      <div class="modal-head">
        <h2>开发者面板</h2>
        <span class="muted">仅开发环境</span>
      </div>
      <p class="small muted">实时 FPS：<b id="dev-fps">测量中…</b> · 埋点 ${this.state.log.length} 条（只写本地）</p>
      <section>
        <h3>强制触发事件</h3>
        <div class="dev-grid">${eventButtons}</div>
      </section>
      <section>
        <h3>存档迁移</h3>
        <p class="small muted">写入一份 v1 旧存档后自动重载，验证迁移不崩溃、不清档。</p>
        <button class="btn small ghost" data-action="legacy-save">写入 v1 旧存档并重载</button>
      </section>
      <section>
        <h3>调试</h3>
        <button class="btn small ghost" data-action="dev-money">+¥2000（测试购房）</button>
      </section>
      <button class="btn ghost wide" data-action="close-modal">关闭</button>
    `);
    this.measureFps();
  }

  private measureFps(): void {
    let frames = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      frames += 1;
      if (now - start < 900) {
        requestAnimationFrame(tick);
        return;
      }
      const fps = Math.round((frames * 1000) / (now - start));
      const target = this.root.querySelector<HTMLElement>('#dev-fps');
      if (target) target.textContent = `${fps} fps`;
    };
    requestAnimationFrame(tick);
  }

  private handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement;
    if (target.classList.contains('modal-backdrop')) {
      this.closeModal();
      return;
    }
    if (target.closest('[data-action="close-modal"]')) {
      this.closeModal();
      return;
    }
    const element = target.closest<HTMLElement>('[data-action]');
    if (!element) return;
    const action = element.dataset.action;
    switch (action) {
      case 'roll': {
        const birth = drawBirth(this.state, this.tables, this.rng);
        logEvent(this.state, 'birth_roll', { classId: birth.classId });
        this.persist();
        this.render();
        break;
      }
      case 'reroll': {
        const result = rerollBirth(this.state, this.tables, this.rng);
        this.toast(result.message, result.ok ? 'info' : 'error');
        if (result.ok) {
          this.persist();
          this.render();
        }
        break;
      }
      case 'start-run': {
        const result = startRun(this.state);
        if (!result.ok) {
          this.toast(result.message, 'error');
          return;
        }
        this.persist();
        this.syncScene();
        this.render();
        this.toast(result.message);
        break;
      }
      case 'select-action': {
        const actionId = element.dataset.actionId as ActionId | undefined;
        if (!actionId) return;
        if (actionId === 'work' && !this.state.careerId) {
          this.toast('还没有工作，先在「职业」里入职。');
          this.openCareerModal();
          return;
        }
        this.state.dayAction = actionId;
        this.persist();
        this.render();
        break;
      }
      case 'end-day': {
        this.endDay();
        break;
      }
      case 'join-career': {
        const careerId = element.dataset.career;
        if (!careerId) return;
        const result = joinCareer(this.state, this.tables, careerId);
        this.toast(result.message, result.ok ? 'success' : 'error');
        if (result.ok) {
          logEvent(this.state, 'career_join', { careerId });
          this.persist();
          this.render();
        }
        break;
      }
      case 'promote': {
        const result = promoteCareer(this.state, this.tables);
        this.toast(result.message, result.ok ? 'success' : 'error');
        if (result.ok) {
          logEvent(this.state, 'promotion', { careerId: this.state.careerId, level: this.state.careerTitleIndex });
          this.persist();
          this.render();
        }
        break;
      }
      case 'upgrade-edu': {
        const result = upgradeEducation(this.state, this.tables);
        this.toast(result.message, result.ok ? 'success' : 'error');
        if (result.ok) {
          logEvent(this.state, 'education', { education: this.state.birth?.education ?? null });
          this.persist();
          this.render();
        }
        break;
      }
      case 'upgrade-whole': {
        const result = upgradeToWholeRent(this.state, this.tables);
        this.toast(result.message, result.ok ? 'success' : 'error');
        if (result.ok) {
          logEvent(this.state, 'housing', { housingId: this.state.housingId });
          this.persist();
          this.render();
        }
        break;
      }
      case 'buy-apartment': {
        this.buyApartment();
        break;
      }
      case 'open-modal': {
        const modal = element.dataset.modal;
        if (modal === 'career') this.openCareerModal();
        else if (modal === 'housing') this.openHousingModal();
        else if (modal === 'menu') this.openMenuModal();
        else if (modal === 'dev' && IS_DEV) this.openDevModal();
        break;
      }
      case 'save-now': {
        this.persist();
        this.toast('已保存到本地存档。', 'success');
        break;
      }
      case 'confirm-restart': {
        this.openConfirmRestart();
        break;
      }
      case 'restart': {
        this.state = restartRun(this.state, randomSeed());
        this.rng = mulberry32(this.state.seed);
        this.pendingEvent = null;
        this.persist();
        this.syncScene();
        this.render();
        this.toast('新的一局，再投一次胎。');
        break;
      }
      case 'force-event': {
        this.forceEvent(element.dataset.event);
        break;
      }
      case 'legacy-save': {
        this.writeLegacySave();
        break;
      }
      case 'dev-money': {
        this.state.money += 2000;
        this.persist();
        this.render();
        this.toast('已加 ¥2000（仅开发环境）。');
        break;
      }
      default:
        break;
    }
  };

  private endDay(): void {
    const action = this.state.dayAction;
    if (!action) {
      this.toast('先选一个今天的行动，再结束今天。');
      return;
    }
    let result: DayResult;
    try {
      result = resolveDay(this.state, this.tables, action, this.rng);
    } catch (error) {
      this.toast(errorMessage(error), 'error');
      return;
    }
    this.state = result.state;
    this.state.dayAction = null;
    logEvent(this.state, 'day_end', {
      action,
      money: this.state.money,
      stamina: Math.round(this.state.stamina),
      mood: Math.round(this.state.mood),
      skill: Math.floor(this.state.skill),
      event: result.receipt.event?.id ?? null,
    });
    if (result.receipt.event) {
      logEvent(this.state, 'event', { id: result.receipt.event.id, category: result.receipt.event.category });
    }
    if (result.receipt.ending) {
      logEvent(this.state, 'ending', {
        id: result.receipt.ending.id,
        rating: this.state.rating,
        score: this.state.finalScore,
      });
    }
    this.persist();
    this.syncScene();
    this.render();
    this.pendingEvent = result.receipt.ending ? null : result.receipt.event;
    this.openReceiptModal(result.receipt);
  }

  private buyApartment(): void {
    const result = buySmallApartment(this.state, this.tables);
    if (!result.ok) {
      this.toast(result.message, 'error');
      return;
    }
    logEvent(this.state, 'purchase', { housingId: this.state.housingId });
    const ending = evaluateEnding(this.state, this.tables);
    if (ending) {
      concludeRun(this.state, this.tables, ending);
      logEvent(this.state, 'ending', {
        id: ending.id,
        rating: this.state.rating,
        score: this.state.finalScore,
      });
    }
    this.persist();
    this.syncScene();
    this.render();
    this.toast(
      ending ? result.message : `${result.message}过完今天，就正式在锦城安顿下来。`,
      'success',
    );
  }

  private forceEvent(eventId: string | undefined): void {
    if (!eventId) return;
    const event = this.tables.events.events.find((item) => item.id === eventId);
    if (!event) return;
    applyEventEffects(this.state, event);
    logEvent(this.state, 'event', { id: event.id, category: event.category, forced: true });
    const ending = evaluateEnding(this.state, this.tables);
    if (ending) {
      concludeRun(this.state, this.tables, ending);
      logEvent(this.state, 'ending', { id: ending.id, rating: this.state.rating, score: this.state.finalScore });
    }
    this.persist();
    this.syncScene();
    this.render();
    if (ending) {
      this.toast(`触发事件「${event.title}」，同时达成结局「${ending.name}」。`, 'success');
      return;
    }
    this.openEventModal(event);
  }

  private writeLegacySave(): void {
    writeLegacyV1Save(this.state)
      .then(() => {
        window.location.reload();
      })
      .catch((error: unknown) => {
        this.toast(`写入旧存档失败：${errorMessage(error)}`, 'error');
      });
  }
}
