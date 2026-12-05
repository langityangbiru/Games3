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

  function drawStageBackground(cx, horizonY, fighterY) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, H);

    // Sorotan lampu disko neo-noir dari atas
    const sway = Math.sin(currentBeat * Math.PI * 0.5) * 32;
    const beamAlpha = 0.04 + bassEnergy * 0.075 + midEnergy * 0.03;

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
    gradR.addColorStop(0, `rgba(230, 57, 70, ${beamAlpha * 0.72})`);
    gradR.addColorStop(1, 'rgba(230, 57, 70, 0)');
    ctx.fillStyle = gradR;
    ctx.beginPath();
    ctx.moveTo(W * 0.72, 0);
    ctx.lineTo(W * 0.92, 0);
    ctx.lineTo(cx + 110 - sway, H);
    ctx.lineTo(cx - 90 - sway, H);
    ctx.closePath();
    ctx.fill();

    // Piringan vinyl latar belakang yang berdenyut mengikuti bass
    const vinylRadius = Math.min(W * 0.28, 118) + bassEnergy * 16 + beatPulse * 5;
    const vinylY = horizonY - 46;
    const halo = ctx.createRadialGradient(cx, vinylY, vinylRadius * 0.2, cx, vinylY, vinylRadius * 1.45);
    halo.addColorStop(0, `rgba(212, 175, 55, ${0.12 + bassEnergy * 0.16})`);
    halo.addColorStop(0.65, `rgba(230, 57, 70, ${0.04 + bassEnergy * 0.06})`);
    halo.addColorStop(1, 'rgba(17, 16, 19, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, vinylY, vinylRadius * 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(212, 175, 55, ${0.14 + bassEnergy * 0.24})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, vinylY, vinylRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(241, 250, 238, ${0.06 + bassEnergy * 0.1})`;
    ctx.beginPath();
    ctx.arc(cx, vinylY, vinylRadius * 0.68, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawPerspectiveFloor(cx, horizonY, fighterY) {
    const floorHeight = H - horizonY;
    const pulseAlpha = 0.12 + bassEnergy * 0.34 + beatPulse * 0.1;

    // Gradasi lantai gelap
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, H);
    floorGrad.addColorStop(0, 'rgba(22, 20, 25, 0.96)');
    floorGrad.addColorStop(1, 'rgba(12, 11, 14, 1)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, W, floorHeight);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, W, floorHeight);
    ctx.clip();

    // Garis radial perspektif emas redup
    const vpY = horizonY - 38;
    const cols = 10;
    ctx.strokeStyle = `rgba(212, 175, 55, ${pulseAlpha})`;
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
    const beatFrac = currentBeat % 1;
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const t = (r + beatFrac) / rows;
      const y = horizonY + t * t * floorHeight;
      ctx.strokeStyle = `rgba(212, 175, 55, ${pulseAlpha * (0.35 + t * 0.65)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Jalur tempur horizontal halus
    ctx.strokeStyle = `rgba(241, 250, 238, ${0.12 + bassEnergy * 0.14})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, fighterY + 4);
    ctx.lineTo(W, fighterY + 4);
    ctx.stroke();

    // Garis cakrawala
    ctx.strokeStyle = `rgba(212, 175, 55, ${0.28 + bassEnergy * 0.35})`;
    ctx.lineWidth = 1.4;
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
    let head = { x: shoulder.x + d * 2, y: shoulder.y - 13 };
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
      head = { x: d * 14, y: -73 };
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
      head = { x: -d * 12, y: -71 };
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
      head = { x: d * 9, y: -80 };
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
      head = { x: -d * 14, y: -79 };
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
      head = { x: -d * 16, y: -66 };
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
      head = { x: -d * 44, y: -22 };
      kneeF = { x: d * 4, y: -10 };
      footF = { x: d * 18, y: 0 };
      kneeB = { x: -d * 2, y: -6 };
      footB = { x: d * 8, y: 0 };
      elbowF = { x: -d * 22, y: -10 };
      handF = { x: -d * 12, y: -2 };
      elbowB = { x: -d * 40, y: -12 };
      handB = { x: -d * 48, y: -3 };
    }

    const strokeLimb = (p1, p2, p3, width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.stroke();
    };

    const bodyFill = '#1e1c22';
    const contour = fighter.stumbleTimer > 0 ? COLORS.crimson : COLORS.ivory;

    // Kaki belakang & tangan belakang
    strokeLimb(hip, kneeB, footB, 7, '#16141a');
    strokeLimb(shoulder, elbowB, handB, 5.5, '#16141a');

    // Torso jaket stylish dengan kerah dan ekor jas
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(shoulder.x - d * 9, shoulder.y);
    ctx.lineTo(shoulder.x + d * 10, shoulder.y + 2);
    ctx.lineTo(hip.x + d * 8, hip.y + 4);
    ctx.lineTo(hip.x - d * 14, hip.y + 10); // Ekor jaket berkibar
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kaki depan & tangan depan
    strokeLimb(hip, kneeF, footF, 7.5, bodyFill);
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y);
    ctx.lineTo(kneeF.x, kneeF.y);
    ctx.lineTo(footF.x, footF.y);
    ctx.stroke();

    strokeLimb(shoulder, elbowF, handF, 6, bodyFill);
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbowF.x, elbowF.y);
    ctx.lineTo(handF.x, handF.y);
    ctx.stroke();

    // Kepala dengan siluet tegas
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Garis rambut/kacamata tajam bergaya disco noir
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(head.x + d * 2, head.y - 2);
    ctx.lineTo(head.x + d * 8, head.y - 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawEnemyEntity(x, y, enemy, rot = 0, alpha = 1) {
    const dir = -enemy.side; // Menghadap ke arah karakter tengah
    const scale = enemy.tier === 'heavy' ? 1.26 : enemy.tier === 'brawler' ? 1.12 : 0.96;
    const bob = rot === 0 ? Math.abs(Math.sin(currentBeat * Math.PI * 2 + enemy.walkPhase)) * 3 : 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y - bob);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    if (enemy.tier === 'heavy') {
      // Aura merah-emas untuk Heavy/Boss
      const aura = ctx.createRadialGradient(0, -38, 6, 0, -38, 42);
      aura.addColorStop(0, `rgba(230, 57, 70, ${0.28 + bassEnergy * 0.25})`);
      aura.addColorStop(0.6, `rgba(212, 175, 55, ${0.14 + bassEnergy * 0.16})`);
      aura.addColorStop(1, 'rgba(230, 57, 70, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -38, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    const fill =
      enemy.hitFlash > 0.2
        ? '#ffffff'
        : enemy.tier === 'grunt'
          ? COLORS.ivory
          : '#1c1920';

    const stroke =
      enemy.tier === 'heavy'
        ? COLORS.crimson
        : enemy.tier === 'brawler'
          ? COLORS.amber
          : '#111013';

    // Bayangan saat masih di darat
    if (rot === 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.ellipse(0, 4 + bob, 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Kaki
    ctx.strokeStyle = enemy.tier === 'grunt' ? COLORS.ivory : stroke;
    ctx.lineWidth = enemy.tier === 'grunt' ? 5 : 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, -24);
    ctx.lineTo(-9, 0);
    ctx.moveTo(5, -24);
    ctx.lineTo(10, 0);
    ctx.stroke();

    // Torso
    const widthTop = enemy.tier === 'heavy' ? 14 : enemy.tier === 'brawler' ? 12 : 8.5;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = enemy.tier === 'grunt' ? 1.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-widthTop, -54);
    ctx.lineTo(widthTop, -54);
    ctx.lineTo(widthTop * 0.72, -23);
    ctx.lineTo(-widthTop * 0.72, -23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lengan siap pukul
    ctx.strokeStyle = enemy.tier === 'grunt' ? COLORS.ivory : stroke;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(dir * (widthTop - 2), -50);
    ctx.lineTo(dir * (widthTop + 10), -42);
    ctx.stroke();

    // Kepala
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = enemy.tier === 'grunt' ? 1.2 : 2;
    ctx.beginPath();
    ctx.arc(0, -64, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mahkota / Tanduk untuk Heavy Boss
    if (enemy.tier === 'heavy') {
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.moveTo(-8, -70);
      ctx.lineTo(-11, -83);
      ctx.lineTo(-2, -74);
      ctx.lineTo(0, -84);
      ctx.lineTo(2, -74);
      ctx.lineTo(11, -83);
      ctx.lineTo(8, -70);
      ctx.closePath();
      ctx.fill();
    }

    // Indikator titik HP (2 titik Brawler, 3 titik Heavy)
    if (enemy.maxHp > 1 && rot === 0) {
      const pipCount = enemy.maxHp;
      const gap = 10;
      const startX = -((pipCount - 1) * gap) * 0.5;
      const pipY = enemy.tier === 'heavy' ? -92 : -82;

      for (let i = 0; i < pipCount; i++) {
        const px = startX + i * gap;
        const active = i < enemy.hp;
        ctx.beginPath();
        ctx.arc(px, pipY, 3.2, 0, Math.PI * 2);
        if (active) {
          ctx.fillStyle = enemy.tier === 'heavy' ? COLORS.crimson : COLORS.amber;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(241, 250, 238, 0.35)';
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
  initChallengeUI();
  syncMuteIcon();
  syncFullscreenIcon();
  audio.initCatalog();

  requestAnimationFrame((t) => {
    lastFrameMs = t;
    requestAnimationFrame(loop);
  });
})();
