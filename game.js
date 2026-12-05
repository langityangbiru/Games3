(() => {
  'use strict';

  const audio = window.AlunanAudio;

  // DOM References
  const stageEl = document.getElementById('game-stage');
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const screenTitle = document.getElementById('screen-title');
  const screenEnd = document.getElementById('screen-end');
  const progressFillEl = document.getElementById('progress-fill');

  const targetBannerEl = document.getElementById('target-banner');
  const targetValueEl = document.getElementById('target-value');
  const targetFillEl = document.getElementById('target-fill');
  const titleChallengePill = document.getElementById('title-challenge-pill');
  const titleTargetScoreEl = document.getElementById('title-target-score');

  const trackNameEl = document.getElementById('track-name');
  const bpmReadoutEl = document.getElementById('bpm-readout');
  const audioUploadInput = document.getElementById('audio-upload');
  const btnTapTempo = document.getElementById('btn-tap-tempo');
  const btnAutoBpm = document.getElementById('btn-auto-bpm');
  const btnCycleTrack = document.getElementById('btn-cycle-track');
  const btnCycleStage = document.getElementById('btn-cycle-stage');
  const stageNameReadout = document.getElementById('stage-name-readout');

  const btnMute = document.getElementById('btn-mute');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');

  const btnFullscreen = document.getElementById('btn-fullscreen');
  const iconFsEnter = document.getElementById('icon-fs-enter');
  const iconFsExit = document.getElementById('icon-fs-exit');

  const endKickerEl = document.getElementById('end-kicker');
  const endTitleEl = document.getElementById('end-title');
  const endRankEl = document.getElementById('end-rank');
  const endScoreEl = document.getElementById('end-score');
  const endComboEl = document.getElementById('end-combo');
  const endTargetStatusEl = document.getElementById('end-target-status');
  const btnRetry = document.getElementById('btn-retry');
  const btnShare = document.getElementById('btn-share');
  const btnBackTitle = document.getElementById('btn-back-title');
  const toastEl = document.getElementById('toast');

  // Palette Neo-Noir Vinyl
  const COLORS = {
    bg: '#111013',
    ivory: '#f1faee',
    gold: '#d4af37',
    crimson: '#e63946',
    amber: '#f4a261'
  };

  // Pilihan Latar Arena Berwarna
  const STAGE_THEMES = [
    {
      id: 'vinyl',
      name: 'KLUB VINIL NOIR',
      skyTop: '#100e14',
      skyBottom: '#221722',
      floorTop: '#1a151d',
      floorBottom: '#0c0a0e',
      gridRgb: '212, 175, 55',
      accentA: '#d4af37',
      accentB: '#e63946'
    },
    {
      id: 'rooftop',
      name: 'ROOFTOP SENJA',
      skyTop: '#16132b',
      skyMid: '#582442',
      skyBottom: '#d96b43',
      floorTop: '#241b29',
      floorBottom: '#110d16',
      gridRgb: '244, 162, 97',
      accentA: '#f4a261',
      accentB: '#e76f51'
    },
    {
      id: 'arcade',
      name: 'LORONG RETRO DISKO',
      skyTop: '#0d1a22',
      skyBottom: '#1b3842',
      floorTop: '#1e1624',
      floorBottom: '#0d0c12',
      gridRgb: '233, 196, 106',
      accentA: '#2a9d8f',
      accentB: '#e76f51'
    },
    {
      id: 'jazz',
      name: 'PANGGUNG JAZZ EMAS',
      skyTop: '#1a0912',
      skyBottom: '#421420',
      floorTop: '#281318',
      floorBottom: '#11080b',
      gridRgb: '212, 175, 55',
      accentA: '#d4af37',
      accentB: '#c1121f'
    },
    {
      id: 'station',
      name: 'STASIUN MALAM',
      skyTop: '#0b131b',
      skyBottom: '#1a2f3d',
      floorTop: '#131b22',
      floorBottom: '#090d11',
      gridRgb: '244, 162, 97',
      accentA: '#e9c46a',
      accentB: '#4895ef'
    }
  ];

  const STAGE_STORAGE_KEY = 'alunan_terakhir_stage';
  let stageSelectIndex = 0; // 0..4 = fixed theme, 5 = random per round
  let activeStage = STAGE_THEMES[0];
  let ambientMotes = [];

  // URL Challenge Target (?target=SKOR)
  const urlParams = new URLSearchParams(window.location.search);
  const rawTarget = parseInt(urlParams.get('target') || '0', 10);
  const friendTarget = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 0;

  // Logical Viewport
  let W = 400;
  let H = 720;
  let dpr = 1;

  // Procedural Film Grain Pattern
  let grainCanvas = null;
  let grainPattern = null;

  // Game State
  const STATE = {
    TITLE: 'title',
    PLAYING: 'playing',
    ENDED: 'ended'
  };

  let gameState = STATE.TITLE;
  let endMode = 'defeat'; // 'defeat' | 'victory'
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let totalHits = 0;
  let perfectHits = 0;
  let hasTriedFullscreen = false;

  // Timing & Feedback
  let hitstopTimer = 0;
  let shakeTime = 0;
  let shakeIntensity = 0;
  let redFlashAlpha = 0;
  let goldFlashAlpha = 0;
  let comboPop = 0;
  let lastBeatIndex = -1;
  let beatPulse = 0;
  let songTime = 0;
  let currentBeat = 0;
  let bassEnergy = 0;
  let midEnergy = 0;

  // Ring flash state per side
  const ringFlash = {
    left: { alpha: 0, color: COLORS.gold },
    right: { alpha: 0, color: COLORS.gold }
  };

  // Fighter State
  const POSES = ['jab', 'roundhouse', 'uppercut', 'spinkick'];
  const fighter = {
    dir: 1, // -1 left, 1 right
    pose: 'idle',
    poseIndex: 0,
    poseTimer: 0,
    stumbleTimer: 0,
    lungeX: 0,
    lungeY: 0,
    targetLungeX: 0,
    targetLungeY: 0,
    koTimer: 0
  };

  // Crimson Scarf Verlet/Spring Nodes
  const SCARF_NODES = 9;
  const scarf = [];

  // Entities
  let enemies = [];
  let knockedEnemies = [];
  let particles = [];
  let smears = [];
  let floatingCallouts = [];

  // Beat Spawner State
  let nextSpawnBeat = 3;
  let waveCounter = 0;

  let toastTimer = null;
  let lastFrameMs = performance.now();

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  }

  function createGrainPattern() {
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = 128;
    grainCanvas.height = 128;
    const gctx = grainCanvas.getContext('2d');
    const img = gctx.createImageData(128, 128);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v - 4 > 0 ? v - 4 : v;
      data[i + 3] = 18;
    }
    gctx.putImageData(img, 0, 0);
    grainPattern = ctx.createPattern(grainCanvas, 'repeat');
  }

  function resizeCanvas() {
    const rect = stageEl.getBoundingClientRect();
    W = Math.max(300, Math.floor(rect.width));
    H = Math.max(480, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (scarf.length === 0) {
      resetScarf();
    }
  }

  function getAnchorMetrics() {
    const cx = W * 0.5;
    const horizonY = H * 0.55;
    const fighterY = H * 0.7;
    const strikeDist = Math.min(W * 0.24, 98);
    const travelBeats = audio.bpm >= 145 ? 5 : 4;
    return { cx, horizonY, fighterY, strikeDist, travelBeats };
  }

  function resetScarf() {
    const { cx, fighterY } = getAnchorMetrics();
    scarf.length = 0;
    for (let i = 0; i < SCARF_NODES; i++) {
      scarf.push({
        x: cx - i * 8,
        y: fighterY - 62 + i * 2.5,
        px: cx - i * 8,
        py: fighterY - 62 + i * 2.5
      });
    }
  }

  function initStageSystem() {
    try {
      const saved = localStorage.getItem(STAGE_STORAGE_KEY);
      const parsed = saved !== null ? parseInt(saved, 10) : 0;
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= STAGE_THEMES.length) {
        stageSelectIndex = parsed;
      }
    } catch (_) {}
    applyStageSelection();
    initAmbientMotes();
  }

  function applyStageSelection() {
    if (stageSelectIndex >= STAGE_THEMES.length) {
      stageNameReadout.textContent = 'ACAK TIAP RONDE';
      activeStage = STAGE_THEMES[Math.floor(Math.random() * STAGE_THEMES.length)];
    } else {
      activeStage = STAGE_THEMES[stageSelectIndex];
      stageNameReadout.textContent = activeStage.name;
    }
  }

  function cycleStage() {
    stageSelectIndex = (stageSelectIndex + 1) % (STAGE_THEMES.length + 1);
    try {
      localStorage.setItem(STAGE_STORAGE_KEY, String(stageSelectIndex));
    } catch (_) {}
    applyStageSelection();
    initAmbientMotes();
    showToast(
      stageSelectIndex >= STAGE_THEMES.length
        ? 'LATAR: ACAK TIAP RONDE'
        : `LATAR: ${activeStage.name}`
    );
  }

  function initAmbientMotes() {
    ambientMotes = [];
    const count = activeStage.id === 'station' ? 28 : 22;
    for (let i = 0; i < count; i++) {
      ambientMotes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        size: 1.4 + Math.random() * 2.8,
        speed: 14 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        tone: Math.random()
      });
    }
  }

  function updateAmbientMotes(dt) {
    const isRain = activeStage.id === 'station';
    const isRise = activeStage.id === 'rooftop' || activeStage.id === 'jazz';
    for (const m of ambientMotes) {
      m.phase += dt * 1.8;
      if (isRain) {
        m.x -= (75 + bassEnergy * 30) * dt;
        m.y += (320 + m.speed * 4) * dt;
        if (m.y > H * 0.62 || m.x < -10) {
          m.x = Math.random() * (W + 80);
          m.y = -12;
        }
      } else if (isRise) {
        m.y -= (m.speed * 0.75 + bassEnergy * 18) * dt;
        m.x += Math.sin(m.phase) * 14 * dt;
        if (m.y < -10) {
          m.y = H * 0.72;
          m.x = Math.random() * W;
        }
      } else {
        m.y += Math.sin(m.phase) * 10 * dt;
        m.x += (m.speed * 0.35 + bassEnergy * 16) * dt;
        if (m.x > W + 10) {
          m.x = -10;
          m.y = Math.random() * H * 0.65;
        }
      }
    }
  }

  function initChallengeUI() {
    if (friendTarget > 0) {
      titleChallengePill.classList.remove('is-hidden');
      titleTargetScoreEl.textContent = friendTarget.toLocaleString('id-ID');
      targetValueEl.textContent = `0 / ${friendTarget.toLocaleString('id-ID')}`;
    } else {
      titleChallengePill.classList.add('is-hidden');
    }
    targetBannerEl.classList.add('is-hidden');
  }

  function tryRequestFullscreen() {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (typeof req === 'function') {
      try {
        const res = req.call(el);
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch (_) {
        // Fallback aman jika browser membatasi fullscreen otomatis
      }
    }
  }

  function toggleFullscreen() {
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (!isFs) {
      tryRequestFullscreen();
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exit === 'function') {
        try {
          const res = exit.call(document);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch (_) {}
      }
    }
  }

  function syncFullscreenIcon() {
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    iconFsEnter.classList.toggle('is-hidden', isFs);
    iconFsExit.classList.toggle('is-hidden', !isFs);
  }

  function syncMuteIcon() {
    iconSoundOn.classList.toggle('is-hidden', audio.muted);
    iconSoundOff.classList.toggle('is-hidden', !audio.muted);
  }

  function updateTrackDisplay(info) {
    trackNameEl.textContent = info.title;
    bpmReadoutEl.textContent = `${info.bpm} BPM`;
    btnAutoBpm.textContent = info.autoBpm ? 'AUTO BPM: AKTIF' : 'AUTO BPM: MANUAL';
    btnAutoBpm.classList.toggle('is-armed', info.autoBpm);
  }

  // Mulai / Ulangi Gameplay
  async function startGame() {
    if (!hasTriedFullscreen) {
      hasTriedFullscreen = true;
      tryRequestFullscreen();
    }

    if (stageSelectIndex >= STAGE_THEMES.length) {
      activeStage = STAGE_THEMES[Math.floor(Math.random() * STAGE_THEMES.length)];
      initAmbientMotes();
    }

    score = 0;
    combo = 0;
    maxCombo = 0;
    totalHits = 0;
    perfectHits = 0;
    hitstopTimer = 0;
    shakeTime = 0;
    shakeIntensity = 0;
    redFlashAlpha = 0;
    goldFlashAlpha = 0;
    comboPop = 0;
    lastBeatIndex = -1;
    beatPulse = 1;
    songTime = 0;
    currentBeat = 0;

    fighter.dir = 1;
    fighter.pose = 'idle';
    fighter.poseIndex = 0;
    fighter.poseTimer = 0;
    fighter.stumbleTimer = 0;
    fighter.lungeX = 0;
    fighter.lungeY = 0;
    fighter.targetLungeX = 0;
    fighter.targetLungeY = 0;
    fighter.koTimer = 0;

    enemies = [];
    knockedEnemies = [];
    particles = [];
    smears = [];
    floatingCallouts = [];
    nextSpawnBeat = 3;
    waveCounter = 0;

    resetScarf();
    updateHud();

    gameState = STATE.PLAYING;
    if (friendTarget > 0) {
      targetBannerEl.classList.remove('is-hidden');
    }
    screenTitle.classList.remove('is-active');
    screenEnd.classList.remove('is-active', 'is-victory', 'is-defeat');

    await audio.start();
  }

  function returnToTitle() {
    audio.stop();
    gameState = STATE.TITLE;
    enemies = [];
    knockedEnemies = [];
    smears = [];
    particles = [];
    floatingCallouts = [];
    progressFillEl.style.width = '0%';
    targetBannerEl.classList.add('is-hidden');
    screenEnd.classList.remove('is-active', 'is-victory', 'is-defeat');
    screenTitle.classList.add('is-active');
  }

  function calculateRank(mode) {
    if (mode === 'victory') {
      const accuracy = totalHits > 0 ? perfectHits / totalHits : 1;
      if (accuracy >= 0.72 && maxCombo >= 25) return 'S';
      if (accuracy >= 0.5 || maxCombo >= 15) return 'A';
      return 'B';
    }
    if (score >= 4500 || maxCombo >= 30) return 'A';
    if (score >= 2200 || maxCombo >= 15) return 'B';
    return 'C';
  }

  function finishGame(mode) {
    if (gameState !== STATE.PLAYING) return;
    gameState = STATE.ENDED;
    endMode = mode;
    audio.stop();

    if (mode === 'defeat') {
      audio.playSfx('ko');
      redFlashAlpha = 0.55;
      triggerShake(0.28, 14);
      fighter.pose = 'ko';
      fighter.koTimer = 0.6;
      endKickerEl.textContent = 'SATU PUKULAN MENENTUKAN';
      endTitleEl.textContent = 'TERJATUH';
      screenEnd.classList.add('is-defeat');
      screenEnd.classList.remove('is-victory');
    } else {
      goldFlashAlpha = 0.4;
      endKickerEl.textContent = 'IRAMA DITUNTASKAN';
      endTitleEl.textContent = 'ALUNAN SELESAI';
      screenEnd.classList.add('is-victory');
      screenEnd.classList.remove('is-defeat');
    }

    const rank = calculateRank(mode);
    endRankEl.textContent = rank;
    endScoreEl.textContent = score.toLocaleString('id-ID');
    endComboEl.textContent = maxCombo.toLocaleString('id-ID');

    if (friendTarget > 0) {
      endTargetStatusEl.classList.remove('is-hidden');
      if (score > friendTarget) {
        endTargetStatusEl.textContent = `REKOR TEMAN (${friendTarget.toLocaleString('id-ID')}) BERHASIL DILAMPAUI`;
      } else {
        const diff = friendTarget - score;
        endTargetStatusEl.textContent = `KURANG ${diff.toLocaleString('id-ID')} POIN DARI REKOR TEMAN`;
      }
    } else {
      endTargetStatusEl.classList.add('is-hidden');
    }

    // Beri jeda visual dramatis singkat saat KO agar impact terasa
    window.setTimeout(() => {
      if (gameState === STATE.ENDED) {
        screenEnd.classList.add('is-active');
      }
    }, mode === 'defeat' ? 360 : 220);
  }

  function updateHud() {
    if (friendTarget > 0) {
      const pct = Math.min(100, (score / friendTarget) * 100);
      targetValueEl.textContent = `${score.toLocaleString('id-ID')} / ${friendTarget.toLocaleString('id-ID')}`;
      targetFillEl.style.width = `${pct}%`;
      targetBannerEl.classList.toggle('is-beaten', score > friendTarget);
    }
  }

  // Wave Choreography Director
  function spawnEnemy(side, tier, targetBeat) {
    const hpMap = { grunt: 1, brawler: 2, heavy: 3 };
    enemies.push({
      id: ++waveCounter,
      side, // -1 left, 1 right
      tier, // 'grunt' | 'brawler' | 'heavy'
      variant: waveCounter % 4,
      hp: hpMap[tier],
      maxHp: hpMap[tier],
      targetBeat,
      stunStartBeat: -99,
      stunUntilBeat: -99,
      recoilFromBeats: 0,
      hitFlash: 0,
      walkPhase: Math.random() * Math.PI * 2
    });
  }

  function scheduleWaves(beatNow, beatDur, songDur) {
    const { travelBeats } = getAnchorMetrics();
    const totalSongBeats = songDur / beatDur;
    const stopSpawnBeat = totalSongBeats - 2.0;

    while (nextSpawnBeat <= beatNow + travelBeats && nextSpawnBeat <= stopSpawnBeat) {
      const progressRatio = nextSpawnBeat / Math.max(16, totalSongBeats);
      const roll = Math.random();

      let tier = 'grunt';
      if (nextSpawnBeat >= 44 && roll < (progressRatio > 0.58 ? 0.2 : 0.12)) {
        tier = 'heavy';
      } else if (nextSpawnBeat >= 16 && roll < (progressRatio > 0.4 ? 0.42 : 0.28)) {
        tier = 'brawler';
      }

      const side = Math.random() < 0.5 ? -1 : 1;
      spawnEnemy(side, tier, nextSpawnBeat);

      // Pastikan jeda beat memberi ruang kombo berirama untuk Brawler (2x) & Heavy (3x)
      if (tier === 'heavy') {
        nextSpawnBeat += 4;
      } else if (tier === 'brawler') {
        nextSpawnBeat += 3;
      } else {
        // Pola berirama untuk Grunt: sesekali double-step 0.5 beat di bagian klimaks
        const burst = progressRatio > 0.5 && Math.random() < 0.24;
        nextSpawnBeat += burst ? 0.5 : 1;
      }
    }
  }

  function getEnemyBeatsFromRing(enemy, beatNow) {
    if (beatNow < enemy.stunUntilBeat) {
      const stunSpan = Math.max(0.01, enemy.stunUntilBeat - enemy.stunStartBeat);
      const t = Math.max(0, Math.min(1, (beatNow - enemy.stunStartBeat) / stunSpan));
      // Kurva recoil cepat lalu melambat di ujung dorongan
      const easeOut = 1 - Math.pow(1 - t, 3);
      return enemy.recoilFromBeats + 0.95 * easeOut;
    }
    return enemy.targetBeat - beatNow;
  }

  // Combat Input Handler (-1 = Kiri, 1 = Kanan)
  function handleCombatInput(dir) {
    if (gameState !== STATE.PLAYING) return;
    if (fighter.stumbleTimer > 0) return;

    const beatDur = audio.getBeatDuration();
    const beatNow = audio.getSongTime() / beatDur;
    const { cx, fighterY, strikeDist } = getAnchorMetrics();

    // Cari musuh terdekat di sisi yang ditekan dalam jangkauan pukul
    let candidate = null;
    let bestBeats = Infinity;

    for (const enemy of enemies) {
      if (enemy.side !== dir) continue;
      // Cegah double-hit instan saat musuh baru terpental recoil
      if (beatNow < enemy.stunStartBeat + 0.22) continue;

      const b = getEnemyBeatsFromRing(enemy, beatNow);
      if (b >= -0.42 && b <= 0.65 && b < bestBeats) {
        bestBeats = b;
        candidate = enemy;
      }
    }

    fighter.dir = dir;

    if (candidate) {
      executeHit(candidate, bestBeats, beatNow, dir, cx, fighterY, strikeDist);
    } else {
      executeWhiff(beatNow, dir, cx, fighterY, strikeDist);
    }
  }

  function executeHit(enemy, beatsFromRing, beatNow, dir, cx, fighterY, strikeDist) {
    // Hit berhasil
    fighter.pose = POSES[fighter.poseIndex % POSES.length];
    fighter.poseIndex += 1;
    fighter.poseTimer = 0.24;
    fighter.targetLungeX = dir * 32;
    fighter.targetLungeY = fighter.pose === 'uppercut' || fighter.pose === 'spinkick' ? -12 : 0;

    // Hitstop ~40ms & screen shake tajam
    hitstopTimer = 0.042;
    const isExact = Math.abs(beatsFromRing) <= 0.2;
    const isFinishing = enemy.hp <= 1;

    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    totalHits += 1;
    if (isExact) perfectHits += 1;
    comboPop = 1;

    const multiplier = Math.min(3, 1 + Math.floor(combo / 10) * 0.25);
    const tierBonus = enemy.tier === 'heavy' ? 140 : enemy.tier === 'brawler' ? 75 : 0;
    const basePts = isExact ? 150 : 100;
    score += Math.round((basePts + (isFinishing ? tierBonus : 35)) * multiplier);
    updateHud();

    const ringSide = dir < 0 ? 'left' : 'right';
    ringFlash[ringSide].alpha = 1;
    ringFlash[ringSide].color = isExact ? COLORS.gold : COLORS.ivory;

    const impactX = cx + dir * (strikeDist + beatsFromRing * 32);
    const impactY = fighterY - 34;

    spawnMotionSmear(cx + dir * 18, fighterY - 40, dir, fighter.pose);

    if (isExact) {
      addCallout(impactX, impactY - 42, 'TEPAT', COLORS.gold);
    }

    enemy.hp -= 1;
    enemy.hitFlash = 1;

    if (enemy.hp <= 0) {
      // Enemy KO & terpental keluar layar
      audio.playSfx(enemy.tier === 'heavy' ? 'heavyHit' : 'hit');
      triggerShake(enemy.tier === 'heavy' ? 0.16 : 0.1, enemy.tier === 'heavy' ? 11 : 7);

      const sparkColor =
        enemy.tier === 'heavy'
          ? COLORS.crimson
          : enemy.tier === 'brawler'
            ? COLORS.amber
            : COLORS.ivory;
      spawnImpactBurst(impactX, impactY, dir, sparkColor, enemy.tier === 'heavy' ? 22 : 14);

      const idx = enemies.indexOf(enemy);
      if (idx !== -1) enemies.splice(idx, 1);

      knockedEnemies.push({
        x: impactX,
        y: fighterY,
        vx: dir * (580 + Math.random() * 180),
        vy: -240 - Math.random() * 140,
        rot: 0,
        vrot: dir * (7 + Math.random() * 5),
        tier: enemy.tier,
        variant: enemy.variant,
        hp: 0,
        maxHp: enemy.maxHp,
        side: enemy.side,
        alpha: 1
      });
    } else {
      // Brawler / Heavy guard break & knockback berirama 1 beat
      audio.playSfx('armorBreak');
      triggerShake(0.11, 8);
      spawnImpactBurst(
        impactX,
        impactY,
        dir,
        enemy.tier === 'brawler' ? COLORS.amber : COLORS.gold,
        16
      );

      enemy.stunStartBeat = beatNow;
      enemy.stunUntilBeat = beatNow + 0.36;
      enemy.recoilFromBeats = beatsFromRing;
      // Target ketukan berikutnya dikunci agar pas 1 ketukan penuh setelah pukulan
      const nextBeat = Math.max(Math.ceil(beatNow + 0.25), Math.round(beatNow) + 1);
      enemy.targetBeat = nextBeat;
    }
  }

  function executeWhiff(beatNow, dir, cx, fighterY, strikeDist) {
    // Cek momen kritis: jika ada musuh tepat di depan pemain saat salah pukul, langsung KO!
    for (const enemy of enemies) {
      const b = getEnemyBeatsFromRing(enemy, beatNow);
      if (b <= 0.34) {
        fighter.dir = enemy.side;
        finishGame('defeat');
        return;
      }
    }

    // Stumble singkat (terbuka)
    fighter.pose = 'stumble';
    fighter.poseTimer = 0.28;
    fighter.stumbleTimer = 0.28;
    fighter.targetLungeX = dir * 16;
    fighter.targetLungeY = 4;

    combo = 0;
    audio.playSfx('whiff');
    triggerShake(0.08, 4);

    const ringSide = dir < 0 ? 'left' : 'right';
    ringFlash[ringSide].alpha = 0.9;
    ringFlash[ringSide].color = COLORS.crimson;

    addCallout(cx + dir * strikeDist, fighterY - 68, 'MELESET', COLORS.crimson);
  }

  function triggerShake(duration, intensity) {
    shakeTime = Math.max(shakeTime, duration);
    shakeIntensity = Math.max(shakeIntensity, intensity);
  }

  function spawnImpactBurst(x, y, dir, color, count) {
    particles.push({
      kind: 'ring',
      x,
      y,
      radius: 8,
      maxRadius: 54 + count * 1.4,
      color,
      life: 1
    });

    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.65;
      const speed = 180 + Math.random() * 440;
      const angle = (dir > 0 ? 0 : Math.PI) + spread;
      particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        len: 8 + Math.random() * 14,
        color: i % 3 === 0 ? COLORS.ivory : color,
        life: 1,
        decay: 2.8 + Math.random() * 1.6
      });
    }
  }

  function spawnMotionSmear(x, y, dir, pose) {
    smears.push({
      x,
      y,
      dir,
      pose,
      life: 1
    });
  }

  function addCallout(x, y, text, color) {
    floatingCallouts.push({
      x,
      y,
      text,
      color,
      life: 1
    });
  }

  function updateScarf(dt, cx, fighterY, beatAngle) {
    const neckX = cx + fighter.lungeX + fighter.dir * 4;
    const neckY = fighterY - 60 + fighter.lungeY + Math.sin(beatAngle) * 3;

    scarf[0].x = neckX;
    scarf[0].y = neckY;

    const windX = -fighter.dir * (26 + bassEnergy * 55) - fighter.lungeX * 3.2;
    const flutterY = Math.sin(beatAngle * 2) * 14;

    for (let i = 1; i < scarf.length; i++) {
      const node = scarf[i];
      const vx = (node.x - node.px) * 0.84;
      const vy = (node.y - node.py) * 0.84;
      node.px = node.x;
      node.py = node.y;

      node.x += vx + windX * dt * 1.9;
      node.y += vy + (48 + flutterY * (i / SCARF_NODES)) * dt * 1.8;
    }

    // Constraint jarak antar simpul syal
    const segLen = 9.5;
    for (let iter = 0; iter < 4; iter++) {
      scarf[0].x = neckX;
      scarf[0].y = neckY;
      for (let i = 1; i < scarf.length; i++) {
        const a = scarf[i - 1];
        const b = scarf[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const diff = (dist - segLen) / dist;
        if (i === 1) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.35;
          a.y += dy * diff * 0.35;
          b.x -= dx * diff * 0.65;
          b.y -= dy * diff * 0.65;
        }
      }
    }
  }

  function updateSimulation(dt) {
    const audioData = audio.getAudioData();
    bassEnergy = audioData.bass;
    midEnergy = audioData.mid;
    songTime = audioData.currentTime;

    const beatDur = audio.getBeatDuration();
    currentBeat = gameState === STATE.PLAYING
      ? songTime / beatDur
      : (performance.now() * 0.001) / beatDur;

    const beatIdx = Math.floor(currentBeat);
    if (beatIdx !== lastBeatIndex) {
      lastBeatIndex = beatIdx;
      beatPulse = 1;
    }
    beatPulse = Math.max(0, beatPulse - dt * 4.5);

    if (gameState === STATE.PLAYING) {
      progressFillEl.style.width = `${(audioData.progress * 100).toFixed(2)}%`;

      if (audioData.ended) {
        finishGame('victory');
        return;
      }
    }

    // Hitstop membekukan gerak tempur sesaat (~40ms) sambil tetap memudarkan shake
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (redFlashAlpha > 0) redFlashAlpha = Math.max(0, redFlashAlpha - dt * 1.8);
    if (goldFlashAlpha > 0) goldFlashAlpha = Math.max(0, goldFlashAlpha - dt * 1.5);
    if (comboPop > 0) comboPop = Math.max(0, comboPop - dt * 4.5);

    for (const sideKey of ['left', 'right']) {
      if (ringFlash[sideKey].alpha > 0) {
        ringFlash[sideKey].alpha = Math.max(0, ringFlash[sideKey].alpha - dt * 3.8);
      }
    }

    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      return;
    }

    // Update fighter springs
    if (fighter.stumbleTimer > 0) {
      fighter.stumbleTimer = Math.max(0, fighter.stumbleTimer - dt);
    }
    if (fighter.poseTimer > 0) {
      fighter.poseTimer = Math.max(0, fighter.poseTimer - dt);
      if (fighter.poseTimer <= 0 && gameState === STATE.PLAYING) {
        fighter.pose = 'idle';
        fighter.targetLungeX = 0;
        fighter.targetLungeY = 0;
      }
    }

    fighter.lungeX += (fighter.targetLungeX - fighter.lungeX) * Math.min(1, dt * 18);
    fighter.lungeY += (fighter.targetLungeY - fighter.lungeY) * Math.min(1, dt * 18);

    const { cx, fighterY } = getAnchorMetrics();
    const idleBeatAngle =
      gameState === STATE.PLAYING
        ? currentBeat * Math.PI * 2
        : (performance.now() * 0.001) * ((audio.bpm / 60) * Math.PI * 2);

    updateScarf(dt, cx, fighterY, idleBeatAngle);
    updateAmbientMotes(dt);

    if (gameState === STATE.PLAYING) {
      scheduleWaves(currentBeat, beatDur, audioData.duration);

      // Cek musuh yang menembus zona pukul -> One-Hit KO
      for (const enemy of enemies) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 6);
        const beatsFromRing = getEnemyBeatsFromRing(enemy, currentBeat);
        if (beatsFromRing <= -0.44) {
          fighter.dir = enemy.side;
          finishGame('defeat');
          break;
        }
      }
    }

    // Update knocked enemies
    for (let i = knockedEnemies.length - 1; i >= 0; i--) {
      const k = knockedEnemies[i];
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vy += 880 * dt;
      k.rot += k.vrot * dt;
      k.alpha -= dt * 1.35;
      if (k.alpha <= 0 || k.x < -120 || k.x > W + 120) {
        knockedEnemies.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.kind === 'ring') {
        p.radius += (p.maxRadius - p.radius) * Math.min(1, dt * 14);
        p.life -= dt * 3.8;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
        p.life -= dt * p.decay;
      }
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update smears
    for (let i = smears.length - 1; i >= 0; i--) {
      smears[i].life -= dt * 7.2;
      if (smears[i].life <= 0) smears.splice(i, 1);
    }

    // Update callouts
    for (let i = floatingCallouts.length - 1; i >= 0; i--) {
      const c = floatingCallouts[i];
      c.y -= 32 * dt;
      c.life -= dt * 2.2;
      if (c.life <= 0) floatingCallouts.splice(i, 1);
    }
  }

  // ==================== RENDERING ====================

  function drawAmbientMotes(horizonY) {
    const id = activeStage.id;
    ctx.save();
    for (const m of ambientMotes) {
      if (id === 'station') {
        ctx.strokeStyle = `rgba(220, 238, 250, ${0.14 + m.tone * 0.16})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - 5, m.y + 15);
        ctx.stroke();
      } else if (id === 'jazz') {
        ctx.fillStyle = m.tone > 0.4
          ? `rgba(212, 175, 55, ${0.12 + bassEnergy * 0.18})`
          : `rgba(230, 57, 70, ${0.1 + bassEnergy * 0.14})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (id === 'rooftop') {
        ctx.fillStyle = `rgba(244, 162, 97, ${0.22 + m.tone * 0.3})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (id === 'arcade') {
        ctx.fillStyle = m.tone > 0.5
          ? `rgba(42, 157, 143, ${0.22 + bassEnergy * 0.2})`
          : `rgba(233, 196, 106, ${0.2 + bassEnergy * 0.2})`;
        ctx.fillRect(m.x, m.y, m.size * 1.4, m.size * 1.4);
      } else {
        ctx.fillStyle = `rgba(212, 175, 55, ${0.18 + m.tone * 0.22})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawStageBackground(cx, horizonY, fighterY) {
    const stage = activeStage;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, stage.skyTop);
    if (stage.skyMid) skyGrad.addColorStop(0.56, stage.skyMid);
    skyGrad.addColorStop(1, stage.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizonY + 4);

    const sway = Math.sin(currentBeat * Math.PI * 0.5) * 32;
    const beamAlpha = 0.05 + bassEnergy * 0.09 + midEnergy * 0.035;

    if (stage.id === 'vinyl') {
      // Sorotan disko klasik emas & crimson
      const gradL = ctx.createLinearGradient(W * 0.15, 0, cx + sway, fighterY);
      gradL.addColorStop(0, `rgba(212, 175, 55, ${beamAlpha})`);
      gradL.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = gradL;
      ctx.beginPath();
      ctx.moveTo(W * 0.08, 0);
      ctx.lineTo(W * 0.28, 0);
      ctx.lineTo(cx + 90 + sway, H);
      ctx.lineTo(cx - 110 + sway, H);
      ctx.closePath();
      ctx.fill();

      const gradR = ctx.createLinearGradient(W * 0.85, 0, cx - sway, fighterY);
      gradR.addColorStop(0, `rgba(230, 57, 70, ${beamAlpha * 0.8})`);
      gradR.addColorStop(1, 'rgba(230, 57, 70, 0)');
      ctx.fillStyle = gradR;
      ctx.beginPath();
      ctx.moveTo(W * 0.72, 0);
      ctx.lineTo(W * 0.92, 0);
      ctx.lineTo(cx + 110 - sway, H);
      ctx.lineTo(cx - 90 - sway, H);
      ctx.closePath();
      ctx.fill();

      // Piringan vinyl berputar + equalizer cakrawala
      const vinylRadius = Math.min(W * 0.28, 118) + bassEnergy * 15 + beatPulse * 5;
      const vinylY = horizonY - 52;
      const halo = ctx.createRadialGradient(cx, vinylY, vinylRadius * 0.2, cx, vinylY, vinylRadius * 1.5);
      halo.addColorStop(0, `rgba(212, 175, 55, ${0.18 + bassEnergy * 0.18})`);
      halo.addColorStop(0.65, `rgba(230, 57, 70, ${0.06 + bassEnergy * 0.08})`);
      halo.addColorStop(1, 'rgba(17, 16, 19, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, vinylY, vinylRadius * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, vinylY);
      ctx.rotate(currentBeat * 0.35);
      ctx.fillStyle = 'rgba(14, 12, 18, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, vinylRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(212, 175, 55, ${0.22 + bassEnergy * 0.28})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = `rgba(241, 250, 238, ${0.09 + bassEnergy * 0.12})`;
      ctx.beginPath();
      ctx.arc(0, 0, vinylRadius * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(230, 57, 70, ${0.35 + bassEnergy * 0.25})`;
      ctx.beginPath();
      ctx.arc(0, 0, vinylRadius * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bar equalizer lembut di cakrawala
      const bars = 24;
      const bw = W / bars;
      for (let i = 0; i < bars; i++) {
        const dist = Math.abs(i - bars * 0.5) / (bars * 0.5);
        const h = (12 + bassEnergy * 44 + Math.sin(currentBeat * 3 + i * 0.7) * 8) * (1 - dist * 0.65);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(212, 175, 55, 0.14)' : 'rgba(230, 57, 70, 0.12)';
        ctx.fillRect(i * bw + 2, horizonY - h, bw - 4, h);
      }
    } else if (stage.id === 'rooftop') {
      // Matahari senja besar + awan hangat + siluet gedung kota
      const sunY = horizonY - 38;
      const sunR = Math.min(W * 0.25, 102) + bassEnergy * 10;
      const sunGrad = ctx.createRadialGradient(cx, sunY, 8, cx, sunY, sunR * 1.4);
      sunGrad.addColorStop(0, 'rgba(255, 224, 130, 0.85)');
      sunGrad.addColorStop(0.55, 'rgba(244, 162, 97, 0.45)');
      sunGrad.addColorStop(1, 'rgba(231, 111, 81, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(cx, sunY, sunR * 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(244, 162, 97, 0.52)';
      ctx.beginPath();
      ctx.arc(cx, sunY, sunR * 0.65, 0, Math.PI * 2);
      ctx.fill();

      // Siluet gedung + jendela menyala
      const buildings = [
        { x: 0.0, w: 0.14, h: 120 },
        { x: 0.13, w: 0.12, h: 165 },
        { x: 0.24, w: 0.15, h: 96 },
        { x: 0.38, w: 0.1, h: 135 },
        { x: 0.53, w: 0.13, h: 148 },
        { x: 0.65, w: 0.14, h: 105 },
        { x: 0.78, w: 0.12, h: 175 },
        { x: 0.89, w: 0.12, h: 118 }
      ];
      for (let idx = 0; idx < buildings.length; idx++) {
        const b = buildings[idx];
        const bx = b.x * W;
        const bw = b.w * W;
        const by = horizonY - b.h;
        ctx.fillStyle = '#181326';
        ctx.fillRect(bx, by, bw + 1, b.h);

        // Jendela emas hangat berkedip mengikuti ketukan
        for (let wy = by + 12; wy < horizonY - 14; wy += 14) {
          for (let wx = bx + 6; wx < bx + bw - 8; wx += 10) {
            if (((wx + wy + idx) % 3) === 0) continue;
            const flicker = ((wx + wy + Math.floor(currentBeat)) % 5 === 0) ? 0.8 : 0.35 + bassEnergy * 0.35;
            ctx.fillStyle = `rgba(255, 214, 112, ${flicker})`;
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }

      // Pagar rooftop di garis horizon
      ctx.strokeStyle = 'rgba(244, 162, 97, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY - 16);
      ctx.lineTo(W, horizonY - 16);
      ctx.stroke();
      for (let rx = 18; rx < W; rx += 38) {
        ctx.beginPath();
        ctx.moveTo(rx, horizonY - 16);
        ctx.lineTo(rx, horizonY);
        ctx.stroke();
      }
    } else if (stage.id === 'arcade') {
      // Pilar marquee disko retro dengan lampu tungsten berpendar
      const pillars = [W * 0.14, W * 0.86];
      for (let p = 0; p < pillars.length; p++) {
        const px = pillars[p];
        ctx.fillStyle = 'rgba(13, 21, 28, 0.85)';
        ctx.fillRect(px - 14, 0, 28, horizonY);
        ctx.strokeStyle = 'rgba(42, 157, 143, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 14, 0, 28, horizonY);

        for (let ly = 24; ly < horizonY - 12; ly += 22) {
          const active = Math.floor(currentBeat * 2 + ly * 0.05) % 3 === 0;
          ctx.fillStyle = active
            ? `rgba(233, 196, 106, ${0.55 + bassEnergy * 0.4})`
            : 'rgba(231, 111, 81, 0.25)';
          ctx.beginPath();
          ctx.arc(px, ly, active ? 4 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Bingkai berlian retro di tengah
      const pulse = 1 + bassEnergy * 0.16;
      ctx.save();
      ctx.translate(cx, horizonY * 0.52);
      ctx.scale(pulse, pulse);
      for (let ring = 1; ring <= 3; ring++) {
        const r = ring * 34;
        ctx.strokeStyle = ring % 2 === 1
          ? `rgba(42, 157, 143, ${0.28 + bassEnergy * 0.3})`
          : `rgba(231, 111, 81, ${0.24 + bassEnergy * 0.25})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    } else if (stage.id === 'jazz') {
      // Art-deco sunburst emas + tirai beludru merah di kiri dan kanan
      ctx.save();
      ctx.translate(cx, horizonY - 10);
      const rays = 14;
      for (let i = 0; i < rays; i++) {
        const angle = -Math.PI + (i / (rays - 1)) * Math.PI;
        ctx.strokeStyle = `rgba(212, 175, 55, ${0.08 + bassEnergy * 0.14})`;
        ctx.lineWidth = i % 2 === 0 ? 4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * W * 0.78, Math.sin(angle) * H * 0.65);
        ctx.stroke();
      }
      ctx.restore();

      // Tirai beludru kiri & kanan
      const curtainW = Math.min(W * 0.16, 62);
      for (const side of [-1, 1]) {
        const startX = side < 0 ? 0 : W - curtainW;
        const cGrad = ctx.createLinearGradient(startX, 0, startX + curtainW, 0);
        cGrad.addColorStop(0, side < 0 ? '#5c0e1c' : '#2a060d');
        cGrad.addColorStop(0.5, '#8c172b');
        cGrad.addColorStop(1, side < 0 ? '#2a060d' : '#5c0e1c');
        ctx.fillStyle = cGrad;
        ctx.fillRect(startX, 0, curtainW, horizonY + 8);
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(side < 0 ? curtainW : W - curtainW, 0);
        ctx.lineTo(side < 0 ? curtainW : W - curtainW, horizonY + 8);
        ctx.stroke();
      }

      // Sorotan lampu emas panggung
      const cone = ctx.createLinearGradient(cx, 0, cx + sway * 0.5, fighterY);
      cone.addColorStop(0, `rgba(255, 224, 130, ${0.14 + bassEnergy * 0.14})`);
      cone.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(cx - 26, 0);
      ctx.lineTo(cx + 26, 0);
      ctx.lineTo(cx + 135 + sway * 0.4, H);
      ctx.lineTo(cx - 135 + sway * 0.4, H);
      ctx.closePath();
      ctx.fill();
    } else if (stage.id === 'station') {
      // Atap stasiun & lampu natrium amber hangat
      ctx.fillStyle = '#090e13';
      ctx.fillRect(0, 0, W, 38);
      for (const lx of [W * 0.22, W * 0.5, W * 0.78]) {
        const lampGlow = ctx.createRadialGradient(lx, 44, 4, lx, 44, 78);
        lampGlow.addColorStop(0, `rgba(244, 162, 97, ${0.42 + bassEnergy * 0.22})`);
        lampGlow.addColorStop(1, 'rgba(244, 162, 97, 0)');
        ctx.fillStyle = lampGlow;
        ctx.beginPath();
        ctx.arc(lx, 44, 78, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffd166';
        ctx.fillRect(lx - 14, 36, 28, 4);
      }

      // Kereta metro melintas halus di latar belakang cakrawala
      const trainCycle = (currentBeat * 0.14) % 1;
      const trainW = W * 1.4;
      const trainX = -trainW + trainCycle * (W + trainW * 1.2);
      const trainY = horizonY - 56;
      ctx.fillStyle = '#141d26';
      ctx.fillRect(trainX, trainY, trainW, 52);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(trainX, trainY + 38, trainW, 4);

      for (let wx = trainX + 18; wx < trainX + trainW - 28; wx += 44) {
        if (wx + 28 < 0 || wx > W) continue;
        ctx.fillStyle = `rgba(255, 224, 150, ${0.45 + bassEnergy * 0.25})`;
        ctx.fillRect(wx, trainY + 11, 26, 18);
      }

      // Tiang baja stasiun
      ctx.fillStyle = '#0e161d';
      ctx.fillRect(W * 0.14, 38, 10, horizonY - 38);
      ctx.fillRect(W * 0.86 - 10, 38, 10, horizonY - 38);
    }

    drawAmbientMotes(horizonY);
  }

  function drawPerspectiveFloor(cx, horizonY, fighterY) {
    const stage = activeStage;
    const floorHeight = H - horizonY;
    const pulseAlpha = 0.14 + bassEnergy * 0.34 + beatPulse * 0.1;

    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, H);
    floorGrad.addColorStop(0, stage.floorTop);
    floorGrad.addColorStop(1, stage.floorBottom);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, W, floorHeight);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, W, floorHeight);
    ctx.clip();

    const beatFrac = currentBeat % 1;
    const rows = 9;
    const cols = 10;

    // Lantai papan catur retro khusus tema arcade
    if (stage.id === 'arcade') {
      for (let r = 0; r < rows; r++) {
        const t0 = Math.max(0, (r + beatFrac - 1) / rows);
        const t1 = Math.min(1, (r + beatFrac) / rows);
        const y0 = horizonY + t0 * t0 * floorHeight;
        const y1 = horizonY + t1 * t1 * floorHeight;
        for (let c = -cols; c < cols; c++) {
          if ((r + c) % 2 !== 0) continue;
          const topX0 = cx + c * 18;
          const topX1 = cx + (c + 1) * 18;
          const botX0 = cx + c * (W * 0.14);
          const botX1 = cx + (c + 1) * (W * 0.14);
          const lx0 = topX0 + (botX0 - topX0) * t0;
          const rx0 = topX1 + (botX1 - topX1) * t0;
          const lx1 = topX0 + (botX0 - topX0) * t1;
          const rx1 = topX1 + (botX1 - topX1) * t1;
          ctx.fillStyle = `rgba(42, 157, 143, ${0.08 + bassEnergy * 0.14})`;
          ctx.beginPath();
          ctx.moveTo(lx0, y0);
          ctx.lineTo(rx0, y0);
          ctx.lineTo(rx1, y1);
          ctx.lineTo(lx1, y1);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Refleksi basah di lantai Stasiun Malam
    if (stage.id === 'station') {
      const refl = ctx.createRadialGradient(cx, fighterY + 28, 12, cx, fighterY + 28, W * 0.45);
      refl.addColorStop(0, `rgba(244, 162, 97, ${0.18 + bassEnergy * 0.16})`);
      refl.addColorStop(0.5, `rgba(72, 149, 239, ${0.08 + bassEnergy * 0.1})`);
      refl.addColorStop(1, 'rgba(9, 13, 17, 0)');
      ctx.fillStyle = refl;
      ctx.fillRect(0, horizonY, W, floorHeight);
    }

    // Garis radial perspektif
    ctx.strokeStyle = `rgba(${stage.gridRgb}, ${pulseAlpha})`;
    ctx.lineWidth = 1;

    for (let i = -cols; i <= cols; i++) {
      const bottomX = cx + i * (W * 0.14);
      const topX = cx + i * 16;
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(bottomX, H);
      ctx.stroke();
    }

    // Garis horizontal perspektif yang mengalir mengikuti beat
    for (let r = 0; r < rows; r++) {
      const t = (r + beatFrac) / rows;
      const y = horizonY + t * t * floorHeight;
      ctx.strokeStyle = `rgba(${stage.gridRgb}, ${pulseAlpha * (0.35 + t * 0.65)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Jalur tempur horizontal
    ctx.strokeStyle = `rgba(241, 250, 238, ${0.16 + bassEnergy * 0.16})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, fighterY + 4);
    ctx.lineTo(W, fighterY + 4);
    ctx.stroke();

    // Garis cakrawala
    ctx.strokeStyle = `rgba(${stage.gridRgb}, ${0.34 + bassEnergy * 0.35})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(W, horizonY);
    ctx.stroke();

    ctx.restore();
  }

  function drawBackgroundCombo(cx) {
    if (gameState !== STATE.PLAYING || combo <= 0) return;

    const scale = 1 + comboPop * 0.16;
    const alpha = 0.085 + comboPop * 0.12 + bassEnergy * 0.03;
    const fontSize = Math.min(W * 0.38, 168);

    ctx.save();
    ctx.translate(cx, H * 0.32);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${fontSize}px 'Bebas Neue', sans-serif`;
    ctx.fillStyle = `rgba(241, 250, 238, ${alpha})`;
    ctx.fillText(String(combo), 0, 0);

    if (combo >= 2) {
      ctx.font = `500 11px 'Space Grotesk', sans-serif`;
      ctx.fillStyle = `rgba(212, 175, 55, ${alpha * 1.4})`;
      ctx.fillText('KOMBO', 0, fontSize * 0.42);
    }
    ctx.restore();
  }

  function drawBeatRings(cx, fighterY, strikeDist) {
    if (gameState !== STATE.PLAYING) return;

    const beatFrac = currentBeat % 1;
    const ringY = fighterY - 30;
    const baseRadius = 21 + bassEnergy * 3.5;

    for (const dir of [-1, 1]) {
      const rx = cx + dir * strikeDist;
      const sideKey = dir < 0 ? 'left' : 'right';
      const flash = ringFlash[sideKey];

      // Cek apakah ada musuh di dalam jangkauan pukul sisi ini
      let enemyInRange = false;
      let rangeColor = COLORS.gold;
      for (const e of enemies) {
        if (e.side !== dir) continue;
        const b = getEnemyBeatsFromRing(e, currentBeat);
        if (b >= -0.42 && b <= 0.65) {
          enemyInRange = true;
          rangeColor = e.tier === 'heavy' ? COLORS.crimson : e.tier === 'brawler' ? COLORS.amber : COLORS.ivory;
          break;
        }
      }

      // Lingkaran luar zona pukul
      ctx.save();
      ctx.strokeStyle = enemyInRange
        ? rangeColor
        : `rgba(212, 175, 55, ${0.32 + bassEnergy * 0.35})`;
      ctx.lineWidth = enemyInRange ? 2.2 : 1.3;
      ctx.beginPath();
      ctx.arc(rx, ringY, baseRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Cincin ketukan menyusut sinkron ke beat
      const approachRadius = baseRadius + (1 - beatFrac) * 18;
      ctx.strokeStyle = `rgba(241, 250, 238, ${0.12 + beatFrac * 0.28})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rx, ringY, approachRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Titik tengah beat ring
      ctx.fillStyle = enemyInRange ? rangeColor : `rgba(212, 175, 55, ${0.45 + beatPulse * 0.4})`;
      ctx.beginPath();
      ctx.arc(rx, ringY, 3, 0, Math.PI * 2);
      ctx.fill();

      // Kilatan impact saat dipukul
      if (flash.alpha > 0) {
        ctx.globalAlpha = flash.alpha * 0.65;
        ctx.strokeStyle = flash.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(rx, ringY, baseRadius + (1 - flash.alpha) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawCrimsonScarf() {
    if (scarf.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Gambar pita syal meruncing di bagian ujung
    for (let i = 0; i < scarf.length - 1; i++) {
      const a = scarf[i];
      const b = scarf[i + 1];
      const t = i / (scarf.length - 1);
      ctx.strokeStyle = COLORS.crimson;
      ctx.lineWidth = Math.max(2, 9.5 * (1 - t * 0.68));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCapsuleLimb(p1, p2, w1, w2, fill, outline) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const r1 = w1 * 0.5;
    const r2 = w2 * 0.5;

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(p1.x + nx * r1, p1.y + ny * r1);
    ctx.lineTo(p2.x + nx * r2, p2.y + ny * r2);
    ctx.arc(p2.x, p2.y, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
    ctx.lineTo(p1.x - nx * r1, p1.y - ny * r1);
    ctx.arc(p1.x, p1.y, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
    ctx.closePath();
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
  }

  function drawStyledHead(cx, cy, r, d, opts) {
    const {
      skin,
      hairColor,
      hairHighlight,
      hairStyle,
      mood, // 'focus' | 'fierce' | 'shocked' | 'ko' | 'boss'
      shades,
      beard,
      crown,
      outline
    } = opts;

    // Leher
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 3.2, cy + r * 0.6, 6.4, 5.5);

    // Kepala
    ctx.fillStyle = skin;
    ctx.strokeStyle = outline || '#111013';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Telinga di sisi belakang kepala
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(cx - d * (r * 0.78), cy + 1.2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Rambut
    ctx.fillStyle = hairColor;
    if (hairStyle === 'pomp') {
      ctx.beginPath();
      ctx.moveTo(cx - d * r * 0.95, cy - 1);
      ctx.quadraticCurveTo(cx - d * r * 1.05, cy - r * 1.45, cx + d * r * 0.35, cy - r * 1.42);
      ctx.quadraticCurveTo(cx + d * r * 1.15, cy - r * 1.1, cx + d * r * 0.72, cy - r * 0.48);
      ctx.quadraticCurveTo(cx, cy - r * 0.7, cx - d * r * 0.55, cy - 0.5);
      ctx.closePath();
      ctx.fill();
      if (hairHighlight) {
        ctx.strokeStyle = hairHighlight;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - d * r * 0.45, cy - r * 1.08);
        ctx.quadraticCurveTo(cx + d * r * 0.2, cy - r * 1.24, cx + d * r * 0.65, cy - r * 0.92);
        ctx.stroke();
      }
    } else if (hairStyle === 'spiky') {
      ctx.beginPath();
      ctx.moveTo(cx - d * r * 0.95, cy);
      ctx.lineTo(cx - d * r * 1.1, cy - r * 0.9);
      ctx.lineTo(cx - d * r * 0.45, cy - r * 0.75);
      ctx.lineTo(cx - d * r * 0.3, cy - r * 1.45);
      ctx.lineTo(cx + d * r * 0.15, cy - r * 0.85);
      ctx.lineTo(cx + d * r * 0.6, cy - r * 1.35);
      ctx.lineTo(cx + d * r * 0.78, cy - r * 0.55);
      ctx.quadraticCurveTo(cx, cy - r * 0.65, cx - d * r * 0.55, cy);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === 'mohawk') {
      ctx.beginPath();
      ctx.moveTo(cx - d * r * 0.45, cy - r * 0.55);
      ctx.lineTo(cx - d * r * 0.6, cy - r * 1.65);
      ctx.lineTo(cx + d * r * 0.15, cy - r * 1.55);
      ctx.lineTo(cx + d * r * 0.5, cy - r * 0.55);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === 'bob') {
      ctx.beginPath();
      ctx.arc(cx - d * 1.2, cy - 1.5, r * 1.06, Math.PI * 0.85, Math.PI * 2.05);
      ctx.lineTo(cx - d * r * 0.95, cy + r * 0.45);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === 'mane') {
      ctx.beginPath();
      ctx.moveTo(cx - d * r * 1.1, cy + r * 0.5);
      ctx.quadraticCurveTo(cx - d * r * 1.3, cy - r * 1.3, cx + d * r * 0.3, cy - r * 1.25);
      ctx.quadraticCurveTo(cx + d * r * 0.95, cy - r * 0.9, cx + d * r * 0.75, cy - r * 0.45);
      ctx.quadraticCurveTo(cx - d * r * 0.25, cy - r * 0.55, cx - d * r * 0.65, cy + r * 0.45);
      ctx.closePath();
      ctx.fill();
    }

    // Wajah menghadap arah d
    const eyeX1 = cx + d * (r * 0.16);
    const eyeX2 = cx + d * (r * 0.62);
    const eyeY = cy - 1.0;

    if (shades) {
      ctx.fillStyle = '#121016';
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect
        ? ctx.roundRect(Math.min(eyeX1, eyeX2) - 2.6, eyeY - 2.8, Math.abs(eyeX2 - eyeX1) + 5.2, 5.2, 1.4)
        : ctx.rect(Math.min(eyeX1, eyeX2) - 2.6, eyeY - 2.8, Math.abs(eyeX2 - eyeX1) + 5.2, 5.2);
      ctx.fill();
      ctx.stroke();
      // Kilau lensa
      ctx.strokeStyle = 'rgba(241, 250, 238, 0.55)';
      ctx.beginPath();
      ctx.moveTo(eyeX1 - 1, eyeY - 1.5);
      ctx.lineTo(eyeX1 + 1.5, eyeY + 1.2);
      ctx.stroke();
    } else if (mood === 'ko') {
      ctx.strokeStyle = '#18141c';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(eyeX1 - 1.5, eyeY - 1.5);
      ctx.lineTo(eyeX1 + 1.5, eyeY + 1.5);
      ctx.moveTo(eyeX1 + 1.5, eyeY - 1.5);
      ctx.lineTo(eyeX1 - 1.5, eyeY + 1.5);
      ctx.moveTo(eyeX2 - 1.5, eyeY - 1.5);
      ctx.lineTo(eyeX2 + 1.5, eyeY + 1.5);
      ctx.moveTo(eyeX2 + 1.5, eyeY - 1.5);
      ctx.lineTo(eyeX2 - 1.5, eyeY + 1.5);
      ctx.stroke();
    } else {
      const eyeR = mood === 'shocked' ? 2.3 : 1.85;
      ctx.fillStyle = mood === 'boss' ? '#ffd166' : '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeX1, eyeY, eyeR, 0, Math.PI * 2);
      ctx.arc(eyeX2, eyeY, eyeR * 0.88, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = mood === 'boss' ? '#b51d2b' : '#14121a';
      ctx.beginPath();
      ctx.arc(eyeX1 + d * 0.45, eyeY, eyeR * 0.52, 0, Math.PI * 2);
      ctx.arc(eyeX2 + d * 0.45, eyeY, eyeR * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Alis ekspresif
      ctx.strokeStyle = '#141218';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (mood === 'fierce' || mood === 'boss') {
        ctx.moveTo(eyeX1 - d * 2, eyeY - 3.6);
        ctx.lineTo(eyeX1 + d * 2.2, eyeY - 2.3);
        ctx.moveTo(eyeX2 - d * 1.5, eyeY - 2.3);
        ctx.lineTo(eyeX2 + d * 2, eyeY - 3.4);
      } else if (mood === 'shocked') {
        ctx.moveTo(eyeX1 - 2, eyeY - 4);
        ctx.lineTo(eyeX1 + 2, eyeY - 4.6);
        ctx.moveTo(eyeX2 - 1.8, eyeY - 4.6);
        ctx.lineTo(eyeX2 + 1.8, eyeY - 4);
      } else {
        ctx.moveTo(eyeX1 - d * 1.8, eyeY - 3.2);
        ctx.lineTo(eyeX1 + d * 2, eyeY - 2.7);
        ctx.moveTo(eyeX2 - d * 1.5, eyeY - 2.7);
        ctx.lineTo(eyeX2 + d * 1.6, eyeY - 3.2);
      }
      ctx.stroke();
    }

    // Jenggot / kumis untuk Boss
    if (beard) {
      ctx.fillStyle = hairColor;
      ctx.beginPath();
      ctx.moveTo(cx + d * 1.5, cy + r * 0.42);
      ctx.lineTo(cx + d * (r * 0.85), cy + r * 0.45);
      ctx.lineTo(cx + d * (r * 0.45), cy + r * 1.05);
      ctx.closePath();
      ctx.fill();
    }

    // Mulut ekspresif
    const mouthX = cx + d * (r * 0.42);
    const mouthY = cy + r * 0.42;
    ctx.strokeStyle = '#3b1d1e';
    ctx.lineWidth = 1.3;
    if (mood === 'shocked') {
      ctx.fillStyle = '#3b1d1e';
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY, 2.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === 'fierce' || mood === 'boss') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(mouthX - d * 2.5, mouthY - 0.5);
      ctx.lineTo(mouthX + d * 2.6, mouthY + 0.5);
      ctx.lineTo(mouthX - d * 1.8, mouthY + 1.6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(mouthX - d * 2.2, mouthY + 0.4);
      ctx.quadraticCurveTo(mouthX, mouthY + 1.2, mouthX + d * 2.4, mouthY - 0.6);
      ctx.stroke();
    }

    // Mahkota emas untuk Heavy Boss
    if (crown) {
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#2c1708';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - r + 1.5);
      ctx.lineTo(cx - 11, cy - r - 11.5);
      ctx.lineTo(cx - 2.5, cy - r - 3.5);
      ctx.lineTo(cx, cy - r - 13);
      ctx.lineTo(cx + 2.5, cy - r - 3.5);
      ctx.lineTo(cx + 11, cy - r - 11.5);
      ctx.lineTo(cx + 8, cy - r + 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawFighter(cx, fighterY) {
    const x = cx + fighter.lungeX;
    const y = fighterY + fighter.lungeY;
    const d = fighter.dir;
    const beatAngle =
      gameState === STATE.PLAYING
        ? currentBeat * Math.PI * 2
        : (performance.now() * 0.001) * ((audio.bpm / 60) * Math.PI * 2);

    const bob = fighter.pose === 'idle' ? Math.sin(beatAngle) * 3.5 : 0;
    const lean = fighter.pose === 'idle' ? Math.cos(beatAngle * 0.5) * 3 : d * 9;

    // Bayangan lantai
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(x, fighterY + 4, 24, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Syal merah crimson berkibar di belakang/sekitar leher
    drawCrimsonScarf();

    ctx.save();
    ctx.translate(x, y);

    // Definisi pose sendi artikulasi
    let hip = { x: 0, y: -32 + bob };
    let shoulder = { x: lean, y: -62 + bob };
    let head = { x: shoulder.x + d * 2, y: shoulder.y - 14 };
    let footF = { x: d * 13, y: 0 };
    let footB = { x: -d * 13, y: 0 };
    let kneeF = { x: d * 9, y: -16 + bob * 0.5 };
    let kneeB = { x: -d * 9, y: -16 + bob * 0.5 };
    let handF = { x: shoulder.x + d * 16, y: shoulder.y + 8 };
    let elbowF = { x: shoulder.x + d * 8, y: shoulder.y + 12 };
    let handB = { x: shoulder.x - d * 12, y: shoulder.y + 10 };
    let elbowB = { x: shoulder.x - d * 9, y: shoulder.y + 8 };

    if (fighter.pose === 'jab') {
      shoulder = { x: d * 12, y: -60 };
      head = { x: d * 14, y: -74 };
      hip = { x: d * 2, y: -31 };
      footF = { x: d * 20, y: 0 };
      footB = { x: -d * 18, y: 0 };
      kneeF = { x: d * 14, y: -15 };
      kneeB = { x: -d * 11, y: -15 };
      elbowF = { x: d * 26, y: -58 };
      handF = { x: d * 46, y: -58 };
      elbowB = { x: -d * 4, y: -50 };
      handB = { x: d * 8, y: -47 };
    } else if (fighter.pose === 'roundhouse') {
      shoulder = { x: -d * 10, y: -58 };
      head = { x: -d * 12, y: -72 };
      hip = { x: 0, y: -34 };
      footB = { x: -d * 6, y: 0 };
      kneeB = { x: -d * 5, y: -17 };
      kneeF = { x: d * 22, y: -42 };
      footF = { x: d * 47, y: -48 };
      elbowF = { x: -d * 18, y: -48 };
      handF = { x: -d * 10, y: -38 };
      elbowB = { x: d * 4, y: -52 };
      handB = { x: d * 12, y: -44 };
    } else if (fighter.pose === 'uppercut') {
      shoulder = { x: d * 8, y: -67 };
      head = { x: d * 9, y: -81 };
      hip = { x: d * 2, y: -36 };
      footF = { x: d * 14, y: -4 };
      footB = { x: -d * 14, y: 0 };
      kneeF = { x: d * 10, y: -21 };
      kneeB = { x: -d * 9, y: -17 };
      elbowF = { x: d * 22, y: -64 };
      handF = { x: d * 28, y: -90 };
      elbowB = { x: -d * 8, y: -52 };
      handB = { x: -d * 14, y: -42 };
    } else if (fighter.pose === 'spinkick') {
      shoulder = { x: -d * 12, y: -66 };
      head = { x: -d * 14, y: -80 };
      hip = { x: 0, y: -42 };
      kneeB = { x: -d * 14, y: -24 };
      footB = { x: -d * 18, y: -10 };
      kneeF = { x: d * 20, y: -48 };
      footF = { x: d * 49, y: -56 };
      elbowF = { x: d * 12, y: -66 };
      handF = { x: d * 24, y: -58 };
      elbowB = { x: -d * 22, y: -54 };
      handB = { x: -d * 28, y: -44 };
    } else if (fighter.pose === 'stumble') {
      shoulder = { x: -d * 12, y: -54 };
      head = { x: -d * 16, y: -67 };
      hip = { x: -d * 4, y: -29 };
      footF = { x: d * 16, y: 0 };
      footB = { x: -d * 18, y: 0 };
      elbowF = { x: d * 8, y: -48 };
      handF = { x: d * 19, y: -39 };
      elbowB = { x: -d * 22, y: -49 };
      handB = { x: -d * 28, y: -38 };
    } else if (fighter.pose === 'ko') {
      hip = { x: -d * 10, y: -12 };
      shoulder = { x: -d * 34, y: -18 };
      head = { x: -d * 45, y: -23 };
      kneeF = { x: d * 4, y: -10 };
      footF = { x: d * 18, y: 0 };
      kneeB = { x: -d * 2, y: -6 };
      footB = { x: d * 8, y: 0 };
      elbowF = { x: -d * 22, y: -10 };
      handF = { x: -d * 12, y: -2 };
      elbowB = { x: -d * 40, y: -12 };
      handB = { x: -d * 48, y: -3 };
    }

    const pantsBack = '#191d2b';
    const pantsFront = '#252b3d';
    const jacketFill = '#2c2335';
    const jacketBack = '#201927';
    const skin = '#eab897';
    const outline = fighter.stumbleTimer > 0 ? COLORS.crimson : 'rgba(241, 250, 238, 0.85)';

    const drawShoe = (foot) => {
      ctx.fillStyle = '#121016';
      ctx.strokeStyle = COLORS.ivory;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(foot.x + d * 2.5, foot.y - 1.5, 5.8, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    // Kaki & lengan belakang
    drawCapsuleLimb(hip, kneeB, 9, 7.2, pantsBack, null);
    drawCapsuleLimb(kneeB, footB, 7, 5.2, pantsBack, null);
    drawShoe(footB);

    drawCapsuleLimb(shoulder, elbowB, 7.5, 6.2, jacketBack, null);
    drawCapsuleLimb(elbowB, handB, 6, 4.8, jacketBack, null);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(handB.x, handB.y, 3.3, 0, Math.PI * 2);
    ctx.fill();

    // Torso jaket dengan kemeja gading & kerah emas
    ctx.fillStyle = jacketFill;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulder.x - d * 9.5, shoulder.y - 1);
    ctx.lineTo(shoulder.x + d * 10.5, shoulder.y + 2);
    ctx.lineTo(hip.x + d * 8.5, hip.y + 4);
    ctx.lineTo(hip.x - d * 15, hip.y + 11); // Ekor jaket berkibar
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kemeja putih di bagian dada & trim emas di lapel
    ctx.fillStyle = COLORS.ivory;
    ctx.beginPath();
    ctx.moveTo(shoulder.x + d * 2, shoulder.y + 1);
    ctx.lineTo(shoulder.x + d * 9.5, shoulder.y + 2);
    ctx.lineTo(hip.x + d * 6.5, hip.y + 1);
    ctx.lineTo(hip.x + d * 2, hip.y + 1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shoulder.x + d * 2, shoulder.y + 1);
    ctx.lineTo(hip.x + d * 2, hip.y + 2);
    ctx.stroke();

    // Kaki depan
    drawCapsuleLimb(hip, kneeF, 9.5, 7.6, pantsFront, outline);
    drawCapsuleLimb(kneeF, footF, 7.5, 5.5, pantsFront, outline);
    drawShoe(footF);

    // Lengan depan dengan manset putih & kepalan tangan kulit hangat
    drawCapsuleLimb(shoulder, elbowF, 7.8, 6.5, jacketFill, outline);
    drawCapsuleLimb(elbowF, handF, 6.4, 5, jacketFill, outline);
    ctx.fillStyle = skin;
    ctx.strokeStyle = '#111013';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(handF.x, handF.y, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Kepala lengkap dengan wajah, rambut, dan ekspresi
    const heroMood =
      fighter.pose === 'ko'
        ? 'ko'
        : fighter.stumbleTimer > 0
          ? 'shocked'
          : fighter.pose !== 'idle'
            ? 'fierce'
            : 'focus';

    drawStyledHead(head.x, head.y, 9.8, d, {
      skin,
      hairColor: '#14121b',
      hairHighlight: COLORS.gold,
      hairStyle: 'pomp',
      mood: heroMood,
      shades: false,
      beard: false,
      crown: false,
      outline
    });

    ctx.restore();
  }

  const GRUNT_VARIANTS = [
    { jacket: '#f1faee', shirt: '#2a9d8f', pants: '#264653', hair: '#1b1922', hairStyle: 'spiky', skin: '#eab996' },
    { jacket: '#e9f5ee', shirt: '#e76f51', pants: '#2b2d42', hair: '#8d3b20', hairStyle: 'pomp', skin: '#d9a480' },
    { jacket: '#f8f9fa', shirt: '#457b9d', pants: '#b08968', hair: '#b88635', hairStyle: 'bob', skin: '#f1caa8' },
    { jacket: '#edf2f4', shirt: '#e9c46a', pants: '#1f2430', hair: '#2b2d42', hairStyle: 'spiky', skin: '#c68c6a' }
  ];

  const BRAWLER_VARIANTS = [
    { vest: '#f4a261', tee: '#2b1e24', pants: '#222430', hair: '#1d1a21', hairStyle: 'mohawk', skin: '#dfa883' },
    { vest: '#e76f51', tee: '#1f232c', pants: '#2c2530', hair: '#7c2d12', hairStyle: 'pomp', skin: '#c98e68' }
  ];

  function drawEnemyEntity(x, y, enemy, rot = 0, alpha = 1) {
    const dir = -enemy.side; // Menghadap ke arah karakter tengah
    const scale = enemy.tier === 'heavy' ? 1.24 : enemy.tier === 'brawler' ? 1.12 : 0.98;
    const walkSin = rot === 0 ? Math.sin(currentBeat * Math.PI * 2 + enemy.walkPhase) : 0;
    const bob = Math.abs(walkSin) * 3.2;
    const isHit = enemy.hitFlash > 0.2;
    const isFlying = rot !== 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y - bob);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    if (enemy.tier === 'heavy') {
      const aura = ctx.createRadialGradient(0, -40, 8, 0, -40, 44);
      aura.addColorStop(0, `rgba(230, 57, 70, ${0.32 + bassEnergy * 0.25})`);
      aura.addColorStop(0.6, `rgba(212, 175, 55, ${0.18 + bassEnergy * 0.16})`);
      aura.addColorStop(1, 'rgba(230, 57, 70, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -40, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bayangan lantai
    if (!isFlying) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 4 + bob, 17, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const vIdx = enemy.variant || 0;
    let outfit;
    let headCfg;

    if (enemy.tier === 'heavy') {
      outfit = {
        coat: isHit ? '#ffffff' : '#b81d2d',
        inner: isHit ? '#ffffff' : '#231620',
        trim: COLORS.gold,
        pants: '#1a151e',
        skin: '#d8a07c'
      };
      headCfg = {
        skin: isHit ? '#ffffff' : outfit.skin,
        hairColor: vIdx % 2 === 0 ? '#e5e5ea' : '#241822',
        hairHighlight: COLORS.gold,
        hairStyle: 'mane',
        mood: isFlying ? 'shocked' : 'boss',
        shades: false,
        beard: true,
        crown: true,
        outline: COLORS.gold
      };
    } else if (enemy.tier === 'brawler') {
      const bv = BRAWLER_VARIANTS[vIdx % BRAWLER_VARIANTS.length];
      outfit = {
        coat: isHit ? '#ffffff' : bv.vest,
        inner: isHit ? '#ffffff' : bv.tee,
        trim: COLORS.gold,
        pants: bv.pants,
        skin: bv.skin
      };
      headCfg = {
        skin: isHit ? '#ffffff' : bv.skin,
        hairColor: bv.hair,
        hairHighlight: COLORS.amber,
        hairStyle: bv.hairStyle,
        mood: isFlying ? 'shocked' : 'fierce',
        shades: enemy.hp >= 2 && !isFlying,
        beard: false,
        crown: false,
        outline: COLORS.amber
      };
    } else {
      const gv = GRUNT_VARIANTS[vIdx % GRUNT_VARIANTS.length];
      outfit = {
        coat: isHit ? '#ffffff' : gv.jacket,
        inner: isHit ? '#ffffff' : gv.shirt,
        trim: gv.shirt,
        pants: gv.pants,
        skin: gv.skin
      };
      headCfg = {
        skin: isHit ? '#ffffff' : gv.skin,
        hairColor: gv.hair,
        hairHighlight: null,
        hairStyle: gv.hairStyle,
        mood: isFlying ? 'shocked' : 'fierce',
        shades: false,
        beard: false,
        crown: false,
        outline: '#16141b'
      };
    }

    const stride = isFlying ? 7 : walkSin * 8;
    const armSwing = isFlying ? -10 : -walkSin * 6;
    const hip = { x: 0, y: -26 };
    const shoulder = { x: dir * 3, y: -53 };

    // Kaki beranimasi lari/jalan
    const footB = { x: -stride - 3, y: 0 };
    const kneeB = { x: (-stride - 2) * 0.5 + dir * 2, y: -13 };
    const footF = { x: stride + 4, y: 0 };
    const kneeF = { x: (stride + 3) * 0.5 + dir * 3, y: -13 };

    drawCapsuleLimb(hip, kneeB, 7.8, 6.2, outfit.pants, '#111013');
    drawCapsuleLimb(kneeB, footB, 6.2, 4.8, outfit.pants, '#111013');
    ctx.fillStyle = '#141218';
    ctx.beginPath();
    ctx.ellipse(footB.x + dir * 2, footB.y - 1, 4.8, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lengan belakang
    const elbowB = { x: shoulder.x - dir * 8, y: shoulder.y + 9 + armSwing * 0.4 };
    const handB = { x: shoulder.x - dir * 13, y: shoulder.y + 16 + armSwing * 0.7 };
    drawCapsuleLimb(shoulder, elbowB, 6.6, 5.4, outfit.coat, '#111013');
    drawCapsuleLimb(elbowB, handB, 5.4, 4.4, outfit.coat, '#111013');

    // Torso & pakaian
    const widthTop = enemy.tier === 'heavy' ? 14.5 : enemy.tier === 'brawler' ? 12.2 : 9.5;
    if (enemy.tier === 'heavy') {
      // Ekor mantel panjang Heavy Boss berkibar
      ctx.fillStyle = '#8b1220';
      ctx.beginPath();
      ctx.moveTo(-widthTop * 0.78, -24);
      ctx.lineTo(widthTop * 0.78, -24);
      ctx.lineTo(widthTop * 0.9 - dir * 10, -8);
      ctx.lineTo(-widthTop * 0.9 - dir * 10, -8);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = outfit.coat;
    ctx.strokeStyle = enemy.tier === 'grunt' ? '#16141b' : outfit.trim;
    ctx.lineWidth = enemy.tier === 'grunt' ? 1.2 : 1.7;
    ctx.beginPath();
    ctx.moveTo(shoulder.x - widthTop, shoulder.y - 2);
    ctx.lineTo(shoulder.x + widthTop, shoulder.y - 2);
    ctx.lineTo(widthTop * 0.76, -24);
    ctx.lineTo(-widthTop * 0.76, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kaus / rompi bagian dalam baju
    ctx.fillStyle = outfit.inner;
    ctx.beginPath();
    ctx.moveTo(shoulder.x + dir * 1, shoulder.y - 1);
    ctx.lineTo(shoulder.x + dir * 7.5, shoulder.y - 1);
    ctx.lineTo(dir * 5.5, -26);
    ctx.lineTo(dir * 0.5, -26);
    ctx.closePath();
    ctx.fill();

    // Epaulette emas di bahu Heavy Boss
    if (enemy.tier === 'heavy') {
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.ellipse(shoulder.x - widthTop + 2, shoulder.y - 1, 5.5, 3, -0.2, 0, Math.PI * 2);
      ctx.ellipse(shoulder.x + widthTop - 2, shoulder.y - 1, 5.5, 3, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Kaki depan
    drawCapsuleLimb(hip, kneeF, 8.2, 6.4, outfit.pants, '#111013');
    drawCapsuleLimb(kneeF, footF, 6.4, 5, outfit.pants, '#111013');
    ctx.fillStyle = '#141218';
    ctx.beginPath();
    ctx.ellipse(footF.x + dir * 2, footF.y - 1, 5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lengan depan siap pukul
    const elbowF = { x: shoulder.x + dir * (widthTop - 1), y: shoulder.y + 8 - armSwing * 0.3 };
    const handF = { x: shoulder.x + dir * (widthTop + 9), y: shoulder.y + 4 - armSwing * 0.5 };
    drawCapsuleLimb(shoulder, elbowF, 7, 5.6, outfit.coat, '#111013');
    drawCapsuleLimb(elbowF, handF, 5.8, 4.6, outfit.coat, '#111013');

    ctx.fillStyle = enemy.tier === 'brawler' ? COLORS.ivory : outfit.skin;
    ctx.strokeStyle = '#111013';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(handF.x, handF.y, enemy.tier === 'brawler' ? 4.2 : 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Kepala lengkap (wajah, rambut, ekspresi, kacamata/mahkota)
    drawStyledHead(shoulder.x + dir * 1.5, shoulder.y - 12, 8.8, dir, headCfg);

    // Indikator titik HP (2 titik Brawler, 3 titik Heavy)
    if (enemy.maxHp > 1 && !isFlying) {
      const pipCount = enemy.maxHp;
      const gap = 10;
      const startX = -((pipCount - 1) * gap) * 0.5;
      const pipY = enemy.tier === 'heavy' ? -95 : -84;

      for (let i = 0; i < pipCount; i++) {
        const px = startX + i * gap;
        const active = i < enemy.hp;
        ctx.beginPath();
        ctx.arc(px, pipY, 3.3, 0, Math.PI * 2);
        if (active) {
          ctx.fillStyle = enemy.tier === 'heavy' ? COLORS.crimson : COLORS.amber;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(241, 250, 238, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function drawSmears() {
    for (const s of smears) {
      ctx.save();
      ctx.globalAlpha = s.life * 0.92;
      ctx.translate(s.x, s.y);
      ctx.scale(s.dir, 1);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      if (s.pose === 'uppercut') {
        ctx.moveTo(-4, 24);
        ctx.quadraticCurveTo(38, 4, 34, -44);
        ctx.quadraticCurveTo(22, -4, -4, 16);
      } else if (s.pose === 'roundhouse' || s.pose === 'spinkick') {
        ctx.moveTo(-8, -22);
        ctx.quadraticCurveTo(54, -20, 62, 10);
        ctx.quadraticCurveTo(36, -6, -8, -12);
      } else {
        ctx.moveTo(-6, -10);
        ctx.quadraticCurveTo(38, -14, 58, 0);
        ctx.quadraticCurveTo(34, 8, -6, 2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticlesAndCallouts() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const angle = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(angle) * p.len, p.y - Math.sin(angle) * p.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const c of floatingCallouts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.life);
      ctx.font = `700 12px 'Space Grotesk', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }

  function drawFilmGrain() {
    if (!grainPattern) return;
    ctx.save();
    ctx.translate((Math.random() * 64) | 0, (Math.random() * 64) | 0);
    ctx.fillStyle = grainPattern;
    ctx.fillRect(-64, -64, W + 128, H + 128);
    ctx.restore();
  }

  function render() {
    const { cx, horizonY, fighterY, strikeDist, travelBeats } = getAnchorMetrics();
    const edgeDist = (W * 0.5 + 42) - strikeDist;

    ctx.save();
    if (shakeTime > 0) {
      const sx = (Math.random() - 0.5) * 2 * shakeIntensity;
      const sy = (Math.random() - 0.5) * 2 * shakeIntensity;
      ctx.translate(sx, sy);
    }

    drawStageBackground(cx, horizonY, fighterY);
    drawPerspectiveFloor(cx, horizonY, fighterY);
    drawBackgroundCombo(cx);
    drawBeatRings(cx, fighterY, strikeDist);

    // Gambar musuh aktif berdasarkan posisi sinkron audio
    for (const enemy of enemies) {
      const b = getEnemyBeatsFromRing(enemy, currentBeat);
      const ex = cx + enemy.side * (strikeDist + (b / travelBeats) * edgeDist);
      drawEnemyEntity(ex, fighterY, enemy, 0, 1);
    }

    // Musuh yang terpental keluar
    for (const k of knockedEnemies) {
      drawEnemyEntity(k.x, k.y, k, k.rot, Math.max(0, k.alpha));
    }

    drawFighter(cx, fighterY);
    drawSmears();
    drawParticlesAndCallouts();

    if (redFlashAlpha > 0) {
      ctx.fillStyle = `rgba(230, 57, 70, ${redFlashAlpha * 0.42})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (goldFlashAlpha > 0) {
      ctx.fillStyle = `rgba(212, 175, 55, ${goldFlashAlpha * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }

    drawFilmGrain();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
    lastFrameMs = now;

    updateSimulation(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ==================== EVENT LISTENERS ====================

  // Kontrol sentuh/pointer zona kiri & kanan tanpa tombol virtual
  stageEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, label, input, [data-stop-start="true"]')) {
      return;
    }

    if (gameState === STATE.TITLE) {
      startGame();
      return;
    }

    if (gameState === STATE.PLAYING) {
      const rect = stageEl.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const dir = relX < rect.width * 0.5 ? -1 : 1;
      handleCombatInput(dir);
    }
  });

  // Kontrol keyboard Desktop/Laptop (ArrowLeft / A, ArrowRight / D)
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;

    if (gameState === STATE.TITLE && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      startGame();
      return;
    }

    if (gameState === STATE.ENDED && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      startGame();
      return;
    }

    if (gameState !== STATE.PLAYING) return;

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      handleCombatInput(-1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      handleCombatInput(1);
    }
  });

  // Audio Controls di Title Screen
  audioUploadInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      audio.loadUserFile(file);
    }
  });

  btnTapTempo.addEventListener('click', (e) => {
    e.stopPropagation();
    const res = audio.registerTapTempo();
    btnTapTempo.classList.remove('is-pulsing');
    void btnTapTempo.offsetWidth;
    btnTapTempo.classList.add('is-pulsing');
    window.setTimeout(() => btnTapTempo.classList.remove('is-pulsing'), 140);
    btnTapTempo.textContent = res.taps >= 4 ? `TAP: ${res.bpm}` : `TAP (${res.taps}/4)`;
  });

  btnAutoBpm.addEventListener('click', (e) => {
    e.stopPropagation();
    const enabled = audio.toggleAutoBpm();
    btnTapTempo.textContent = 'TAP TEMPO';
    showToast(enabled ? 'AUTO BPM DIAKTIFKAN' : 'MODE BPM MANUAL');
  });

  btnCycleTrack.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.cycleTrack();
  });

  btnCycleStage.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleStage();
  });

  // HUD Buttons
  btnMute.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.ensureContext();
    audio.toggleMute();
    syncMuteIcon();
  });

  btnFullscreen.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFullscreen();
  });

  document.addEventListener('fullscreenchange', syncFullscreenIcon);
  document.addEventListener('webkitfullscreenchange', syncFullscreenIcon);

  // End Screen Actions
  btnRetry.addEventListener('click', (e) => {
    e.stopPropagation();
    startGame();
  });

  btnBackTitle.addEventListener('click', (e) => {
    e.stopPropagation();
    returnToTitle();
  });

  btnShare.addEventListener('click', async (e) => {
    e.stopPropagation();
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const shareUrl = `${baseUrl}?target=${score}`;
    const shareText = `Sanggup ngalahin skor ${score} di Alunan Terakhir?`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Alunan Terakhir',
          text: shareText,
          url: shareUrl
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      showToast('LINK TANTANGAN DISALIN');
    } catch (_) {
      const tmp = document.createElement('textarea');
      tmp.value = `${shareText} ${shareUrl}`;
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      try {
        document.execCommand('copy');
        showToast('LINK TANTANGAN DISALIN');
      } catch (__) {
        showToast(shareUrl);
      }
      document.body.removeChild(tmp);
    }
  });

  // Cegah menu konteks / zoom klik ganda di perangkat seluler
  stageEl.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', resizeCanvas);

  // Boot
  audio.onTrackChange = updateTrackDisplay;
  audio.onNotice = showToast;

  createGrainPattern();
  resizeCanvas();
  initStageSystem();
  initChallengeUI();
  syncMuteIcon();
  syncFullscreenIcon();
  audio.initCatalog();

  requestAnimationFrame((t) => {
    lastFrameMs = t;
    requestAnimationFrame(loop);
  });
})();
