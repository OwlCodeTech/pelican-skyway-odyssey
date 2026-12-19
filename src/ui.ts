import { MOOD_PRESETS, type CameraId, type HudSnapshot, type MoodId, type WeatherId } from './types';

export interface UiCallbacks {
  onStart: () => void;
  onCamera: (cam: CameraId) => void;
  onMood: (mood: MoodId) => void;
  onWeather: (w: WeatherId) => void;
  onSpeed: (kmh: number) => void;
  onToggleAuto: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onMusicVol: (v: number) => void;
  onSfxVol: (v: number) => void;
  onBell: () => void;
  onSquawk: () => void;
  onJump: () => void;
  onBoost: (active: boolean) => void;
  onSteerInput: (dir: number) => void;
  onPhoto: () => void;
  onReset: () => void;
}

const CAMERA_ITEMS: { id: CameraId; label: string; key: string }[] = [
  { id: 'director', label: '导播', key: '1' },
  { id: 'chase', label: '追随', key: '2' },
  { id: 'side', label: '侧写', key: '3' },
  { id: 'wingtip', label: '特写', key: '4' },
  { id: 'cockpit', label: '第一视角', key: '5' },
  { id: 'orbit', label: '自由环绕', key: '6' },
];

const WEATHER_ITEMS: { id: WeatherId; label: string }[] = [
  { id: 'blossom', label: '樱瓣微风' },
  { id: 'clear', label: '暖阳尘光' },
  { id: 'rain', label: '金雨细雾' },
];

export interface UiHandle {
  update: (snap: HudSnapshot) => void;
  showToast: (msg: string, priority?: boolean) => void;
  hideSplash: () => void;
  setPhotoMode: (enabled: boolean) => void;
}

export function mountUi(cb: UiCallbacks): UiHandle {
  const root = document.getElementById('ui-root')!;
  root.innerHTML = /* html */ `
    <div id="splash" class="splash">
      <div class="splash-backdrop" style="background-image: radial-gradient(circle at center, rgba(16, 28, 40, 0.36) 0%, rgba(10, 18, 28, 0.72) 100%), url('./assets/poster.jpg');"></div>
      <div class="splash-card">
        <img class="splash-emblem" src="./assets/emblem.jpg" alt="Pelican Skyway Emblem" />
        <div class="splash-eyebrow">SKYWAY ODYSSEY · 3D INTERACTIVE SHOWCASE</div>
        <h1 class="splash-title">鹈鹕天际骑行记</h1>
        <p class="splash-desc">
          WebGL 自定义大气与云海着色器 · 解析二骨逆运动学蹬踏 · Verlet 围巾与软体喉囊物理 · 程序化音乐与 AI 机长语音
        </p>
        <button id="btn-launch" class="btn-launch" type="button">
          <span>起飞骑行 · Launch Tour</span>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M5 12h14M13 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <div class="splash-hints">
          <span>W/S 加速减速</span>
          <span>A/D 切换车道</span>
          <span>Space 跳跃</span>
          <span>Shift 顺风冲刺</span>
          <span>B 鸣铃</span>
          <span>Q 嘎叫</span>
        </div>
      </div>
    </div>

    <div id="hud-layer" class="hud-layer hidden">
      <!-- Top-Left Telemetry Badge -->
      <div class="telemetry-card glass">
        <img class="badge-img" src="./assets/emblem.jpg" alt="Emblem" />
        <div class="telemetry-body">
          <div class="brand-row">
            <span class="brand-title">鹈鹕天际骑行记</span>
            <span id="director-pill" class="director-pill">导播视角</span>
          </div>
          <div class="stats-row">
            <div class="stat">
              <strong id="val-speed">28</strong>
              <span>km/h</span>
            </div>
            <div class="stat-sep"></div>
            <div class="stat">
              <strong id="val-alt">21</strong>
              <span>m 高</span>
            </div>
            <div class="stat-sep"></div>
            <div class="stat accent">
              <strong id="val-fish">0</strong>
              <span>飞鱼</span>
            </div>
            <div id="combo-badge" class="combo-badge hidden">x1</div>
          </div>
          <div class="boost-track" title="顺风冲刺能量 (Shift)">
            <div id="boost-fill" class="boost-fill"></div>
          </div>
        </div>
      </div>

      <!-- Top-Right Quick Action Pills -->
      <div class="top-actions">
        <button id="btn-auto" class="pill glass active" type="button" title="切换自动巡航 / 手动骑行">
          <span class="dot"></span><span id="auto-label">巡航中</span>
        </button>
        <button id="btn-photo" class="pill glass" type="button" title="隐藏 UI 并保存高清截图 (P)">
          摄影
        </button>
        <button id="btn-mute" class="pill glass" type="button" title="静音切换 (M)">
          <span id="mute-label">声音开</span>
        </button>
        <button id="btn-drawer" class="pill glass icon-pill" type="button" aria-label="打开控制面板" title="场景设置">
          设置
        </button>
      </div>

      <!-- Collapsible Right Drawer -->
      <aside id="drawer" class="drawer glass closed">
        <div class="drawer-head">
          <span>天际控制舱 · Studio</span>
          <button id="btn-drawer-close" class="close-btn" type="button" aria-label="关闭">×</button>
        </div>

        <div class="drawer-sec">
          <div class="sec-label">天色时刻 · Atmosphere</div>
          <div class="grid-2">
            ${(Object.keys(MOOD_PRESETS) as MoodId[])
              .map(
                (id) =>
                  `<button class="chip" data-mood="${id}" type="button">${MOOD_PRESETS[id].label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="drawer-sec">
          <div class="sec-label">天空天气 · Weather</div>
          <div class="grid-3">
            ${WEATHER_ITEMS.map(
              (w) => `<button class="chip" data-weather="${w.id}" type="button">${w.label}</button>`
            ).join('')}
          </div>
        </div>

        <div class="drawer-sec">
          <div class="sec-label">
            <span>巡航速度</span>
            <strong id="slider-speed-val">28 km/h</strong>
          </div>
          <input id="slider-speed" type="range" min="10" max="46" value="28" step="1" />
        </div>

        <div class="drawer-sec">
          <div class="sec-label">混音台 · Audio</div>
          <label class="slider-row">
            <span>配乐</span>
            <input id="slider-music" type="range" min="0" max="1" value="0.42" step="0.02" />
          </label>
          <label class="slider-row">
            <span>音效</span>
            <input id="slider-sfx" type="range" min="0" max="1" value="0.72" step="0.02" />
          </label>
          <button id="btn-voice" class="chip full" type="button">AI 机长语音：开</button>
        </div>

        <div class="drawer-sec stats-meta">
          <div>圈数：<strong id="meta-laps">1</strong></div>
          <div>里程：<strong id="meta-dist">0 m</strong></div>
        </div>

        <button id="btn-reset" class="chip full danger" type="button">重置骑行位置</button>

        <div class="kbd-guide">
          <span><kbd>A</kbd><kbd>D</kbd> 转向</span>
          <span><kbd>W</kbd><kbd>S</kbd> 变速</span>
          <span><kbd>Space</kbd> 跃起</span>
          <span><kbd>Shift</kbd> 冲刺</span>
          <span><kbd>B</kbd> 铃铛</span>
          <span><kbd>Q</kbd> 嘎叫</span>
          <span><kbd>1</kbd>-<kbd>6</kbd> 机位</span>
          <span><kbd>P</kbd> 拍照</span>
        </div>
      </aside>

      <!-- Toast Notification -->
      <div id="toast" class="toast hidden"></div>

      <!-- Bottom Camera & Trick Bar -->
      <div class="bottom-dock">
        <div class="cam-strip glass">
          ${CAMERA_ITEMS.map(
            (c) =>
              `<button class="cam-btn" data-cam="${c.id}" type="button" title="快捷键 ${c.key}">${c.label}</button>`
          ).join('')}
        </div>
        <div class="trick-strip glass">
          <button id="btn-bell" class="trick-btn" type="button">铃铛 <em>B</em></button>
          <button id="btn-squawk" class="trick-btn" type="button">嘎叫 <em>Q</em></button>
          <button id="btn-jump" class="trick-btn" type="button">跳跃 <em>␣</em></button>
          <button id="btn-boost" class="trick-btn boost" type="button">冲刺 <em>⇧</em></button>
        </div>
      </div>

      <!-- Mobile Touch Steering -->
      <div class="touch-steer">
        <button id="touch-left" class="touch-btn glass" type="button" aria-label="向左转向">◀</button>
        <button id="touch-right" class="touch-btn glass" type="button" aria-label="向右转向">▶</button>
      </div>
    </div>

    <button id="btn-exit-photo" class="pill glass exit-photo hidden" type="button">退出摄影模式 (Esc)</button>
  `;

  const splash = document.getElementById('splash')!;
  const hud = document.getElementById('hud-layer')!;
  const drawer = document.getElementById('drawer')!;
  const toast = document.getElementById('toast')!;
  const exitPhoto = document.getElementById('btn-exit-photo')!;

  const elSpeed = document.getElementById('val-speed')!;
  const elAlt = document.getElementById('val-alt')!;
  const elFish = document.getElementById('val-fish')!;
  const elCombo = document.getElementById('combo-badge')!;
  const elBoostFill = document.getElementById('boost-fill')!;
  const elDirectorPill = document.getElementById('director-pill')!;
  const elAutoBtn = document.getElementById('btn-auto')!;
  const elAutoLabel = document.getElementById('auto-label')!;
  const elMuteLabel = document.getElementById('mute-label')!;
  const elVoiceBtn = document.getElementById('btn-voice')!;
  const elLaps = document.getElementById('meta-laps')!;
  const elDist = document.getElementById('meta-dist')!;
  const sliderSpeed = document.getElementById('slider-speed') as HTMLInputElement;
  const sliderSpeedVal = document.getElementById('slider-speed-val')!;

  document.getElementById('btn-launch')!.addEventListener('click', cb.onStart);
  document.getElementById('btn-auto')!.addEventListener('click', cb.onToggleAuto);
  document.getElementById('btn-mute')!.addEventListener('click', cb.onToggleMute);
  document.getElementById('btn-voice')!.addEventListener('click', cb.onToggleVoice);
  document.getElementById('btn-photo')!.addEventListener('click', cb.onPhoto);
  document.getElementById('btn-exit-photo')!.addEventListener('click', () => setPhotoMode(false));
  document.getElementById('btn-drawer')!.addEventListener('click', () => drawer.classList.toggle('closed'));
  document.getElementById('btn-drawer-close')!.addEventListener('click', () => drawer.classList.add('closed'));
  document.getElementById('btn-bell')!.addEventListener('click', cb.onBell);
  document.getElementById('btn-squawk')!.addEventListener('click', cb.onSquawk);
  document.getElementById('btn-jump')!.addEventListener('click', cb.onJump);
  document.getElementById('btn-reset')!.addEventListener('click', cb.onReset);

  const btnBoost = document.getElementById('btn-boost')!;
  btnBoost.addEventListener('pointerdown', () => cb.onBoost(true));
  btnBoost.addEventListener('pointerup', () => cb.onBoost(false));
  btnBoost.addEventListener('pointerleave', () => cb.onBoost(false));

  const bindTouchSteer = (id: string, dir: number) => {
    const el = document.getElementById(id)!;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      cb.onSteerInput(dir);
    });
    el.addEventListener('pointerup', () => cb.onSteerInput(0));
    el.addEventListener('pointerleave', () => cb.onSteerInput(0));
    el.addEventListener('pointercancel', () => cb.onSteerInput(0));
  };
  bindTouchSteer('touch-left', -1);
  bindTouchSteer('touch-right', 1);

  sliderSpeed.addEventListener('input', () => {
    const v = Number(sliderSpeed.value);
    sliderSpeedVal.textContent = `${v} km/h`;
    cb.onSpeed(v);
  });
  document.getElementById('slider-music')!.addEventListener('input', (e) => {
    cb.onMusicVol(Number((e.target as HTMLInputElement).value));
  });
  document.getElementById('slider-sfx')!.addEventListener('input', (e) => {
    cb.onSfxVol(Number((e.target as HTMLInputElement).value));
  });

  root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onCamera(btn.dataset.cam as CameraId));
  });
  root.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onMood(btn.dataset.mood as MoodId));
  });
  root.querySelectorAll<HTMLButtonElement>('[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => cb.onWeather(btn.dataset.weather as WeatherId));
  });

  let toastTimer: number | null = null;
  let toastLockedUntil = 0;
  function showToast(msg: string, priority = false): void {
    const now = performance.now();
    if (!priority && now < toastLockedUntil) return;
    toast.textContent = msg;
    toast.classList.remove('hidden');
    if (priority) toastLockedUntil = now + 1800;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.add('hidden'), 2400);
  }

  function hideSplash(): void {
    splash.classList.add('fade-out');
    hud.classList.remove('hidden');
    window.setTimeout(() => {
      splash.style.display = 'none';
    }, 520);
  }

  function setPhotoMode(enabled: boolean): void {
    hud.classList.toggle('photo-hidden', enabled);
    exitPhoto.classList.toggle('hidden', !enabled);
    if (enabled) drawer.classList.add('closed');
  }

  function update(snap: HudSnapshot): void {
    elSpeed.textContent = String(Math.round(snap.speedKmh));
    elAlt.textContent = String(Math.round(snap.altitudeM));
    elFish.textContent = String(snap.fishCount);
    elBoostFill.style.width = `${Math.round(snap.boostCharge * 100)}%`;
    elBoostFill.classList.toggle('boosting', snap.isBoosting);
    elDirectorPill.textContent = snap.camera === 'director' ? snap.directorLabel : CAMERA_ITEMS.find((c) => c.id === snap.camera)?.label ?? '';

    if (snap.combo > 1) {
      elCombo.textContent = `x${snap.combo}`;
      elCombo.classList.remove('hidden');
    } else {
      elCombo.classList.add('hidden');
    }

    elAutoBtn.classList.toggle('active', snap.autoPilot);
    elAutoLabel.textContent = snap.autoPilot ? '巡航中' : '手动骑行';
    elMuteLabel.textContent = snap.muted ? '已静音' : '声音开';
    elVoiceBtn.textContent = `AI 机长语音：${snap.voiceEnabled ? '开' : '关'}`;
    elLaps.textContent = String(snap.laps);
    elDist.textContent = `${Math.round(snap.distanceM)} m`;

    root.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === snap.camera);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mood === snap.mood);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-weather]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === snap.weather);
    });
  }

  return { update, showToast, hideSplash, setPhotoMode };
}
