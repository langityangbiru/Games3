(() => {
  'use strict';

  /**
   * Daftar lagu bawaan. Letakkan file audio di folder ./music/
   * Jika file tidak ditemukan atau gagal dimuat, game otomatis memakai Synth Disko Prosedural.
   */
  const BUILTIN_TRACKS = [
    { title: 'NOCTURNE VINYL', src: './music/lagu1.mp3', bpm: 120 },
    { title: 'SUDUT GELAP', src: './music/lagu2.mp3', bpm: 128 }
  ];

  const SYNTH_TRACK = {
    title: 'SYNTH DISKO NOIR',
    src: null,
    bpm: 120,
    totalBeats: 160 // ~80 detik pada 120 BPM
  };

  class AlunanAudioEngine {
    constructor() {
      this.ctx = null;
      this.analyser = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.masterGain = null;
      this.freqData = null;

      this.audioEl = new Audio();
      this.audioEl.preload = 'auto';
      this.audioEl.crossOrigin = 'anonymous';
      this.mediaSource = null;

      this.mode = 'synth'; // 'file' | 'synth'
      this.builtinIndex = 0;
      this.currentTrackTitle = SYNTH_TRACK.title;
      this.bpm = SYNTH_TRACK.bpm;
      this.autoBpm = true;
      this.muted = false;
      this.musicVolume = this._loadNumber('alunan_terakhir_music_vol', 0.85);
      this.sfxVolume = this._loadNumber('alunan_terakhir_sfx_vol', 0.95);
      this.isPlaying = false;
      this.isPaused = false;
      this.hasEnded = false;

      this.userObjectUrl = null;
      this.hasUserTrack = false;
      this.availableBuiltins = [];

      // Tap tempo state
      this.tapTimes = [];
      this.lastTapMs = 0;

      // Procedural Disco Synth scheduler state
      this.synthStartTime = 0;
      this.synthPausedElapsed = 0;
      this.nextStepTime = 0;
      this.currentStep = 0; // 16th-note step index (4 steps per beat)
      this.schedulerId = null;
      this.noiseBuffer = null;
      this.punchShaper = null;

      // Real-time smoothed energy
      this.smoothedBass = 0;
      this.smoothedMid = 0;

      this.onTrackChange = null;
      this.onNotice = null;

      this._bindAudioElementEvents();
    }

    _loadNumber(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        const val = raw !== null ? parseFloat(raw) : NaN;
        return Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : fallback;
      } catch (_) {
        return fallback;
      }
    }

    _saveNumber(key, val) {
      try {
        localStorage.setItem(key, String(val));
      } catch (_) {}
    }

    _bindAudioElementEvents() {
      this.audioEl.addEventListener('ended', () => {
        if (this.mode === 'file' && this.isPlaying) {
          this.isPlaying = false;
          this.hasEnded = true;
        }
      });

      this.audioEl.addEventListener('error', () => {
        if (this.mode === 'file') {
          this._fallbackToSynth('File audio tidak terbaca, beralih ke Synth Disko.');
        }
      });
    }

    async initCatalog() {
      const checks = await Promise.all(
        BUILTIN_TRACKS.map(async (track) => {
          try {
            const res = await fetch(track.src, { method: 'HEAD' });
            return res.ok ? track : null;
          } catch (_) {
            return null;
          }
        })
      );

      this.availableBuiltins = checks.filter(Boolean);
      if (this.availableBuiltins.length > 0) {
        this.builtinIndex = 0;
        this._selectBuiltin(this.availableBuiltins[0]);
      } else {
        this._selectSynth();
      }
    }

    _selectBuiltin(track) {
      this.mode = 'file';
      this.hasUserTrack = false;
      this.currentTrackTitle = track.title;
      this.bpm = track.bpm || 120;
      this.audioEl.src = track.src;
      this.audioEl.load();
      this._emitTrackChange();
    }

    _selectSynth() {
      this.mode = 'synth';
      this.hasUserTrack = false;
      this.currentTrackTitle = SYNTH_TRACK.title;
      this.bpm = Math.max(75, Math.min(185, this.bpm || SYNTH_TRACK.bpm));
      this._emitTrackChange();
    }

    _fallbackToSynth(message) {
      const wasPlaying = this.isPlaying;
      this.audioEl.pause();
      this._selectSynth();
      if (message && this.onNotice) {
        this.onNotice(message);
      }
      if (wasPlaying) {
        this.start();
      }
    }

    cycleTrack() {
      const pool = [...this.availableBuiltins, SYNTH_TRACK];
      if (pool.length <= 1) {
        this._selectSynth();
        if (this.onNotice) {
          this.onNotice('Memakai Synth Disko bawaan.');
        }
        return;
      }

      this.builtinIndex = (this.builtinIndex + 1) % pool.length;
      const chosen = pool[this.builtinIndex];
      if (chosen.src) {
        this._selectBuiltin(chosen);
      } else {
        this._selectSynth();
      }
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.78;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.masterGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicVolume;
        this.sfxGain.gain.value = this.sfxVolume;
        this.masterGain.gain.value = this.muted ? 0 : 0.92;

        this.musicGain.connect(this.analyser);
        this.analyser.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this._createNoiseBuffer(0.6);
        this.punchShaper = this._createPunchShaper(2.6);
        this.punchShaper.connect(this.sfxGain);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      if (!this.mediaSource) {
        try {
          this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
          this.mediaSource.connect(this.musicGain);
        } catch (_) {
          // Abaikan jika browser membatasi source node ganda
        }
      }
    }

    _createPunchShaper(drive) {
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        curve[i] = Math.tanh(x * drive);
      }
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = curve;
      shaper.oversample = '2x';
      return shaper;
    }

    _createNoiseBuffer(seconds) {
      const length = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    async loadUserFile(file) {
      if (!file) return;
      this.ensureContext();

      if (this.userObjectUrl) {
        URL.revokeObjectURL(this.userObjectUrl);
      }
      this.userObjectUrl = URL.createObjectURL(file);

      this.mode = 'file';
      this.hasUserTrack = true;
      const cleanName = file.name.replace(/\.[^/.]+$/, '').toUpperCase();
      this.currentTrackTitle = cleanName.slice(0, 26) || 'LAGU PERANGKAT';

      this.audioEl.src = this.userObjectUrl;
      this.audioEl.load();
      this._emitTrackChange();

      if (this.autoBpm) {
        if (this.onNotice) this.onNotice('Menganalisis BPM lagu...');
        try {
          const detected = await this._detectBpmFromFile(file);
          if (detected) {
            this.bpm = detected;
            this._emitTrackChange();
            if (this.onNotice) this.onNotice(`BPM terdeteksi: ${this.bpm}`);
          }
        } catch (_) {
          if (this.onNotice) this.onNotice('Auto BPM gagal, gunakan Tap Tempo.');
        }
      }
    }

    async _detectBpmFromFile(file) {
      this.ensureContext();
      const arrayBuf = await file.arrayBuffer();
      const audioBuf = await this.ctx.decodeAudioData(arrayBuf.slice(0));

      const sampleRate = audioBuf.sampleRate;
      const channel = audioBuf.getChannelData(0);
      const maxSeconds = Math.min(36, audioBuf.duration);
      const startOffset = audioBuf.duration > 45 ? Math.floor(sampleRate * 8) : 0;
      const totalSamples = Math.min(channel.length - startOffset, Math.floor(maxSeconds * sampleRate));
      if (totalSamples < sampleRate * 4) return null;

      // Downsample ke frame energi 10ms (100 Hz) dengan fokus low-mid kick
      const hop = Math.floor(sampleRate / 100);
      const numFrames = Math.floor(totalSamples / hop);
      const energy = new Float32Array(numFrames);

      let lpState = 0;
      const lpAlpha = 0.12;
      for (let f = 0; f < numFrames; f++) {
        let sum = 0;
        const base = startOffset + f * hop;
        for (let i = 0; i < hop; i++) {
          lpState += lpAlpha * (channel[base + i] - lpState);
          sum += lpState * lpState;
        }
        energy[f] = Math.sqrt(sum / hop);
      }

      // Hitung onset flux positif
      const onset = new Float32Array(numFrames);
      for (let f = 1; f < numFrames; f++) {
        const diff = energy[f] - energy[f - 1];
        onset[f] = diff > 0 ? diff : 0;
      }

      // Autokorelasi di rentang 84..172 BPM (100 fps -> lag = 6000 / bpm)
      let bestBpm = 120;
      let bestScore = -1;
      for (let candidate = 84; candidate <= 172; candidate++) {
        const lag = Math.round(6000 / candidate);
        const halfLag = Math.round(lag / 2);
        let score = 0;
        for (let i = lag; i < numFrames; i++) {
          score += onset[i] * onset[i - lag];
          if (i >= halfLag) {
            score += 0.35 * onset[i] * onset[i - halfLag];
          }
        }
        // Preferensi halus ke rentang dance 105..142 BPM
        const danceBias = candidate >= 105 && candidate <= 142 ? 1.08 : 1.0;
        score *= danceBias;
        if (score > bestScore) {
          bestScore = score;
          bestBpm = candidate;
        }
      }

      while (bestBpm < 95) bestBpm *= 2;
      while (bestBpm > 165) bestBpm = Math.round(bestBpm / 2);
      return Math.round(bestBpm);
    }

    registerTapTempo() {
      const now = performance.now();
      if (now - this.lastTapMs > 2000) {
        this.tapTimes = [];
      }
      this.lastTapMs = now;
      this.tapTimes.push(now);
      if (this.tapTimes.length > 5) {
        this.tapTimes.shift();
      }

      this.autoBpm = false;

      if (this.tapTimes.length >= 2) {
        let total = 0;
        for (let i = 1; i < this.tapTimes.length; i++) {
          total += this.tapTimes[i] - this.tapTimes[i - 1];
        }
        const avgMs = total / (this.tapTimes.length - 1);
        const rawBpm = Math.round(60000 / Math.max(280, Math.min(900, avgMs)));
        this.bpm = Math.max(75, Math.min(185, rawBpm));
        this._emitTrackChange();
      }

      return {
        bpm: this.bpm,
        taps: this.tapTimes.length
      };
    }

    toggleAutoBpm() {
      this.autoBpm = !this.autoBpm;
      this._emitTrackChange();
      return this.autoBpm;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.015);
      }
      return this.muted;
    }

    setMusicVolume(val) {
      this.musicVolume = Math.max(0, Math.min(1, val));
      this._saveNumber('alunan_terakhir_music_vol', this.musicVolume);
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.02);
      }
    }

    setSfxVolume(val) {
      this.sfxVolume = Math.max(0, Math.min(1, val));
      this._saveNumber('alunan_terakhir_sfx_vol', this.sfxVolume);
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.02);
      }
    }

    getBeatDuration() {
      return 60 / this.bpm;
    }

    getDuration() {
      if (this.mode === 'file') {
        const d = this.audioEl.duration;
        return Number.isFinite(d) && d > 0 ? d : 90;
      }
      return SYNTH_TRACK.totalBeats * this.getBeatDuration();
    }

    getSongTime() {
      if (!this.isPlaying && !this.hasEnded && !this.isPaused) return 0;
      if (this.mode === 'file') {
        return this.audioEl.currentTime || 0;
      }
      if (this.isPaused) {
        return Math.min(this.synthPausedElapsed, this.getDuration());
      }
      if (!this.ctx) return 0;
      const elapsed = Math.max(0, this.ctx.currentTime - this.synthStartTime);
      return Math.min(elapsed, this.getDuration());
    }

    async start() {
      this.ensureContext();
      this.stop();
      this.hasEnded = false;
      this.isPaused = false;
      this.synthPausedElapsed = 0;

      if (this.mode === 'file') {
        try {
          this.audioEl.currentTime = 0;
          await this.audioEl.play();
          this.isPlaying = true;
          return;
        } catch (_) {
          this._fallbackToSynth('Memakai Synth Disko prosedural.');
          return;
        }
      }

      this._startSynth();
    }

    pause() {
      if (!this.isPlaying || this.isPaused) return;
      this.isPaused = true;
      this.isPlaying = false;
      if (this.mode === 'file') {
        if (!this.audioEl.paused) {
          this.audioEl.pause();
        }
      } else if (this.ctx) {
        this.synthPausedElapsed = Math.max(0, this.ctx.currentTime - this.synthStartTime);
        this._clearScheduler();
      }
    }

    async resume() {
      if (!this.isPaused) return;
      this.ensureContext();
      this.isPaused = false;
      this.isPlaying = true;

      if (this.mode === 'file') {
        try {
          await this.audioEl.play();
        } catch (_) {}
      } else if (this.ctx) {
        const stepDur = this.getBeatDuration() / 4;
        this.synthStartTime = this.ctx.currentTime - this.synthPausedElapsed;
        this.currentStep = Math.max(0, Math.ceil(this.synthPausedElapsed / stepDur));
        this.nextStepTime = this.synthStartTime + this.currentStep * stepDur;
        this._clearScheduler();
        this.schedulerId = window.setInterval(() => {
          this._scheduleSynthSteps();
        }, 25);
      }
    }

    _startSynth() {
      this.mode = 'synth';
      this.isPlaying = true;
      this.hasEnded = false;
      this.currentStep = 0;
      this.synthStartTime = this.ctx.currentTime + 0.04;
      this.nextStepTime = this.synthStartTime;

      this.schedulerId = window.setInterval(() => {
        this._scheduleSynthSteps();
      }, 25);
    }

    _scheduleSynthSteps() {
      if (!this.isPlaying || this.mode !== 'synth' || !this.ctx) return;

      const stepDur = this.getBeatDuration() / 4; // 16th note
      const totalSteps = SYNTH_TRACK.totalBeats * 4;
      const lookahead = 0.14;

      while (this.nextStepTime < this.ctx.currentTime + lookahead) {
        if (this.currentStep >= totalSteps) {
          if (this.ctx.currentTime >= this.synthStartTime + this.getDuration()) {
            this.isPlaying = false;
            this.hasEnded = true;
            this._clearScheduler();
          }
          break;
        }
        this._triggerSynthStep(this.currentStep, this.nextStepTime, stepDur);
        this.nextStepTime += stepDur;
        this.currentStep += 1;
      }

      if (this.currentStep >= totalSteps && this.ctx.currentTime >= this.synthStartTime + this.getDuration()) {
        this.isPlaying = false;
        this.hasEnded = true;
        this._clearScheduler();
      }
    }

    _triggerSynthStep(step, time, stepDur) {
      const beat = Math.floor(step / 4);
      const sub = step % 4;
      const bar = Math.floor(beat / 4);
      const inBreakdown = beat >= 80 && beat < 96;
      const inClimax = beat >= 96 && beat < 144;
      const inIntro = beat < 16;
      const inOutro = beat >= 144;

      // Kick 4-on-the-floor (diatur intensitas per bagian lagu)
      if (sub === 0 && (!inBreakdown || beat % 2 === 0)) {
        this._playKick(time, inClimax ? 1.0 : 0.85);
      }

      // Snare / Clap pada ketukan 2 dan 4
      if (!inIntro && !inBreakdown && (beat % 2 === 1) && sub === 0) {
        this._playSnare(time, inClimax ? 0.48 : 0.36);
      }

      // Off-beat disco hi-hat
      if (!inBreakdown && (sub === 2 || (inClimax && sub % 2 === 1))) {
        this._playHat(time, sub === 2 ? 0.16 : 0.08);
      }

      // Bassline disko oktaf di D minor / Dorian
      if (!inOutro || beat < 156) {
        const chordRoots = [73.42, 73.42, 65.41, 87.31]; // D2, D2, C2, F2
        const root = chordRoots[bar % 4];
        if (!inBreakdown && (sub === 0 || sub === 2 || sub === 3)) {
          const freq = sub === 2 ? root * 2 : root;
          const gain = sub === 2 ? 0.34 : 0.42;
          this._playBass(time, freq, stepDur * 0.85, gain);
        } else if (inBreakdown && sub === 0 && beat % 2 === 0) {
          this._playBass(time, root, stepDur * 2.2, 0.36);
        }
      }

      // Stab minor-7th bergaya retro vinyl pada ketukan tertentu
      if (!inIntro && !inOutro && ((beat % 4 === 0 && sub === 0) || (beat % 4 === 1 && sub === 3) || (beat % 4 === 3 && sub === 2))) {
        const chords = [
          [293.66, 349.23, 440.0, 523.25], // Dm7
          [293.66, 349.23, 440.0, 523.25], // Dm7
          [261.63, 311.13, 392.0, 466.16], // Cm7
          [349.23, 440.0, 523.25, 659.25]  // Fmaj7
        ];
        this._playChordStab(time, chords[bar % 4], stepDur * 1.4, inClimax ? 0.14 : 0.1);
      }

      // Arpeggio klimaks
      if (inClimax && sub % 2 === 0) {
        const arpNotes = [587.33, 698.46, 880.0, 1046.5, 880.0, 698.46, 659.25, 523.25];
        const note = arpNotes[(beat * 2 + sub / 2) % arpNotes.length];
        this._playLeadPluck(time, note, stepDur * 0.9, 0.08);
      }
    }

    _playKick(time, level) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.24);
    }

    _playSnare(time, level) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, time);
      filter.Q.value = 0.9;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.15);
    }

    _playHat(time, level) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(6800, time);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.06);
    }

    _playBass(time, freq, dur, level) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(860, time);
      filter.frequency.exponentialRampToValueAtTime(210, time + dur);
      filter.Q.value = 3.5;
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    _playChordStab(time, freqs, dur, level) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, time);
      filter.frequency.exponentialRampToValueAtTime(750, time + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      filter.connect(gain);
      gain.connect(this.musicGain);

      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      }
    }

    _playLeadPluck(time, freq, dur, level) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, time);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, time);
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    // Efek suara combat (tidak melewati analyser agar bass visual tetap murni musik)
    playSfx(type) {
      if (!this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime;

      if (type === 'hit' || type === 'heavyHit') {
        const isHeavy = type === 'heavyHit';

        // 1. Sub-body thump ("BUK" berat dan padat)
        const subOsc = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(isHeavy ? 185 : 165, now);
        subOsc.frequency.exponentialRampToValueAtTime(isHeavy ? 34 : 42, now + (isHeavy ? 0.115 : 0.09));
        subGain.gain.setValueAtTime(isHeavy ? 0.78 : 0.62, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.13 : 0.1));
        subOsc.connect(subGain);
        if (this.punchShaper) {
          subGain.connect(this.punchShaper);
        } else {
          subGain.connect(this.sfxGain);
        }
        subOsc.start(now);
        subOsc.stop(now + 0.14);

        // 2. Woody mid-punch body ("k" renyah di awal)
        const midOsc = this.ctx.createOscillator();
        const midGain = this.ctx.createGain();
        midOsc.type = 'triangle';
        midOsc.frequency.setValueAtTime(isHeavy ? 290 : 340, now);
        midOsc.frequency.exponentialRampToValueAtTime(68, now + 0.055);
        midGain.gain.setValueAtTime(isHeavy ? 0.44 : 0.36, now);
        midGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        midOsc.connect(midGain);
        midGain.connect(this.sfxGain);
        midOsc.start(now);
        midOsc.stop(now + 0.07);

        // 3. Tight transient crack (noise bandpass agar terasa renyah)
        if (this.noiseBuffer) {
          const snap = this.ctx.createBufferSource();
          snap.buffer = this.noiseBuffer;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(isHeavy ? 1100 : 1350, now);
          bp.Q.value = 1.05;
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(3200, now);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(isHeavy ? 0.48 : 0.4, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
          snap.connect(bp);
          bp.connect(lp);
          lp.connect(g);
          g.connect(this.sfxGain);
          snap.start(now);
          snap.stop(now + 0.055);
        }
      } else if (type === 'armorBreak') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
        gain.gain.setValueAtTime(0.26, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.16);

        // Tambah suara pukul renyah tipis saat guard pecah
        this.playSfx('hit');
      } else if (type === 'whiff') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.12);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.14);
      } else if (type === 'ko') {
        // Pukulan musuh + dentuman KO berat
        this.playSfx('heavyHit');
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.44);
        gain.gain.setValueAtTime(0.42, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.48);
      } else if (type === 'coin') {
        const notes = [987.77, 1318.51];
        notes.forEach((freq, idx) => {
          const t = now + idx * 0.055;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.18, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(t);
          osc.stop(t + 0.15);
        });
      } else if (type === 'unlock') {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const t = now + idx * 0.06;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.2, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          osc.connect(g);
          g.connect(this.sfxGain);
          osc.start(t);
          osc.stop(t + 0.2);
        });
      }
    }

    stop() {
      this.isPlaying = false;
      this.isPaused = false;
      this.synthPausedElapsed = 0;
      this._clearScheduler();
      if (!this.audioEl.paused) {
        this.audioEl.pause();
      }
    }

    _clearScheduler() {
      if (this.schedulerId !== null) {
        clearInterval(this.schedulerId);
        this.schedulerId = null;
      }
    }

    getAudioData() {
      let rawBass = 0;
      let rawMid = 0;

      if (this.analyser && this.freqData && this.isPlaying) {
        this.analyser.getByteFrequencyData(this.freqData);
        // Bin 0..5 = sub/kick/bass pada fftSize 256
        let bassSum = 0;
        for (let i = 0; i < 6; i++) {
          bassSum += this.freqData[i];
        }
        rawBass = bassSum / (6 * 255);

        let midSum = 0;
        for (let i = 6; i < 24; i++) {
          midSum += this.freqData[i];
        }
        rawMid = midSum / (18 * 255);
      } else if (this.isPlaying) {
        // Fallback halus jika analyser belum aktif
        const beatPhase = (this.getSongTime() % this.getBeatDuration()) / this.getBeatDuration();
        rawBass = Math.max(0, 1 - beatPhase * 2.8) * 0.7;
        rawMid = 0.25;
      }

      this.smoothedBass += (rawBass - this.smoothedBass) * 0.35;
      this.smoothedMid += (rawMid - this.smoothedMid) * 0.28;

      const currentTime = this.getSongTime();
      const duration = this.getDuration();
      const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

      if (this.isPlaying && this.mode === 'file' && duration > 0 && currentTime >= duration - 0.05 && this.audioEl.ended) {
        this.isPlaying = false;
        this.hasEnded = true;
      }

      return {
        bass: this.smoothedBass,
        mid: this.smoothedMid,
        currentTime,
        duration,
        progress,
        ended: this.hasEnded
      };
    }

    _emitTrackChange() {
      if (this.onTrackChange) {
        this.onTrackChange({
          title: this.currentTrackTitle,
          bpm: this.bpm,
          mode: this.mode,
          autoBpm: this.autoBpm
        });
      }
    }
  }

  window.AlunanAudio = new AlunanAudioEngine();
})();
