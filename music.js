/* ==========================================================================
   Christmas Music Engine — Pure Web Audio API (no external audio files needed)
   Song: 铃儿响叮当 (Jingle Bells) — G Major, 4/4, 136 BPM (loops continuously, no pause)
   Plus: Nox gas hiss SFX & metallic ornament clink SFX.
   ========================================================================== */

(function () {
  "use strict";

  const NOTE_MAP = {
    C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
    "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
  };

  function noteToFreq(note) {
    if (!note || note === "R") return 0;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
    if (!m) return 0;
    const midi = (parseInt(m[2], 10) + 1) * 12 + NOTE_MAP[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function buildTrack(seq) {
    const events = [];
    let t = 0;
    for (let i = 0; i < seq.length; i++) {
      const [n, dur, vel = 0.85] = seq[i];
      if (n && n !== "R") {
        events.push({ time: t, note: n, dur, vel });
      }
      t += dur;
    }
    return { events, totalBeats: t };
  }

  // Jingle Bells (G Major, 4/4) — Verse + Chorus
  const JINGLE_BELLS_MELODY = [
    // Verse part 1: Dashing through the snow...
    ["D4", 1], ["B4", 1], ["A4", 1], ["G4", 1],
    ["D4", 3], ["D4", 0.5], ["D4", 0.5],
    ["D4", 1], ["B4", 1], ["A4", 1], ["G4", 1],
    ["E4", 3], ["R", 1],
    ["E4", 1], ["C5", 1], ["B4", 1], ["A4", 1],
    ["F#4", 3], ["R", 1],
    ["D5", 1], ["D5", 1], ["C5", 1], ["A4", 1],
    ["B4", 3], ["R", 1],
    // Verse part 2: Bells on bobtails ring...
    ["D4", 1], ["B4", 1], ["A4", 1], ["G4", 1],
    ["D4", 3], ["R", 1],
    ["D4", 1], ["B4", 1], ["A4", 1], ["G4", 1],
    ["E4", 3], ["E4", 1],
    ["E4", 1], ["C5", 1], ["B4", 1], ["A4", 1],
    ["D5", 1], ["D5", 1], ["D5", 1], ["D5", 1],
    ["E5", 1], ["D5", 1], ["C5", 1], ["A4", 1],
    ["G4", 2], ["D5", 2],
    // Chorus: Jingle bells!
    ["B4", 1, 1], ["B4", 1, 0.95], ["B4", 2, 1],
    ["B4", 1, 1], ["B4", 1, 0.95], ["B4", 2, 1],
    ["B4", 1, 0.95], ["D5", 1, 1], ["G4", 1.5, 0.95], ["A4", 0.5, 0.8],
    ["B4", 4, 1],
    ["C5", 1, 1], ["C5", 1, 0.95], ["C5", 1.5, 0.95], ["C5", 0.5, 0.85],
    ["C5", 1, 0.95], ["B4", 1, 0.9], ["B4", 1, 0.9], ["B4", 0.5, 0.75], ["B4", 0.5, 0.75],
    ["B4", 1, 0.9], ["A4", 1, 0.9], ["A4", 1, 0.9], ["B4", 1, 0.95],
    ["A4", 2, 0.9], ["D5", 2, 1],
    ["B4", 1, 1], ["B4", 1, 0.95], ["B4", 2, 1],
    ["B4", 1, 1], ["B4", 1, 0.95], ["B4", 2, 1],
    ["B4", 1, 0.95], ["D5", 1, 1], ["G4", 1.5, 0.95], ["A4", 0.5, 0.8],
    ["B4", 4, 1],
    ["C5", 1, 1], ["C5", 1, 0.95], ["C5", 1.5, 0.95], ["C5", 0.5, 0.85],
    ["C5", 1, 0.95], ["B4", 1, 0.9], ["B4", 1, 0.9], ["B4", 0.5, 0.75], ["B4", 0.5, 0.75],
    ["D5", 1, 1], ["D5", 1, 0.95], ["C5", 1, 0.95], ["A4", 1, 0.9],
    ["G4", 4, 1],
  ];

  const JINGLE_BELLS_CHORDS = [
    ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["C3", "E3", "G3"],
    ["C3", "E3", "G3"], ["D3", "F#3", "A3"], ["D3", "F#3", "A3"], ["G3", "B3", "D4"],
    ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["C3", "E3", "G3"],
    ["C3", "E3", "G3"], ["D3", "F#3", "A3"], ["D3", "F#3", "A3"], ["G3", "B3", "D4"],
    // Chorus
    ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["G3", "B3", "D4"],
    ["C3", "E3", "G3"], ["G3", "B3", "D4"], ["A3", "C#4", "E4"], ["D3", "F#3", "A3"],
    ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["G3", "B3", "D4"], ["G3", "B3", "D4"],
    ["C3", "E3", "G3"], ["G3", "B3", "D4"], ["D3", "F#3", "A3"], ["G3", "B3", "D4"],
  ];

  const SONG = {
    id: "jingle-bells",
    title: "铃儿响叮当",
    subtitle: "Jingle Bells",
    bpm: 136,
    beatsPerBar: 4,
    melody: buildTrack(JINGLE_BELLS_MELODY),
    chords: JINGLE_BELLS_CHORDS,
  };

  class JingleBellsEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.reverbNode = null;
      this.reverbGain = null;
      this.noiseBuffer = null;

      this.bgmVolume = 0.72;
      this.gasVolume = 0.90;
      this.muted = false;
      this.paused = false;
      this.bgmEnabled = true;
      this.playing = false;
      this.bgmSuspendedForUlt = false;
      this.ultVoiceActive = false;
      this.timerId = null;
      this.songStartTime = 0;
      this.lastBeatScheduled = -1;
      this.melodyCursor = 0;
      this.barCursor = 0;
      this.energy = 0;
      this.onStateChange = null;

      // Studio-clean stereo pre-rendered chorus track for [Z] Ultimate
      this.chorusAudio = null;
      try {
        const a = new Audio("audio/gas_jingle_chorus.mp3");
        a.preload = "auto";
        a.loop = false;
        a.volume = this._effectiveGasVolume();
        this.chorusAudio = a;
      } catch (_) {}

      // Caustic voice lines (12 tactical place-trap + 4 ultimate)
      this.tacticalVoiceFiles = Array.from(
        { length: 12 },
        (_, i) => `audio/voice/tactical_${String(i + 1).padStart(2, "0")}.mp3`
      );
      this.ultVoiceFiles = Array.from(
        { length: 4 },
        (_, i) => `audio/voice/ult_${String(i + 1).padStart(2, "0")}.mp3`
      );
      this._tacticalDeck = [];
      this._ultDeck = [];
      this._lastTacticalVoice = "";
      this._lastUltVoice = "";
      this.activeTacticalVoice = null;
      this.activeUltVoice = null;
      this._ultVoiceTimer = null;
      this._ultVoiceDone = null;

      // Hero mode SFX (Peacekeeper, Kraber, Shield Break, Headkill, Killshot)
      this.heroSfx = {
        shieldBreak: "audio/hero/shield_break.mp3",
        cheatOn: "audio/hero/cheat_on.mp3",
        cheatOff: "audio/hero/cheat_off.mp3",
        pk: ["audio/hero/pk_01.mp3", "audio/hero/pk_02.mp3"],
        kraber: ["audio/hero/kraber_01.mp3"],
        headkill: [1, 2, 3, 4].map((i) => `audio/hero/headkill_0${i}.mp3`),
        killshot: [1, 2, 3, 4].map((i) => `audio/hero/killshot_0${i}.mp3`),
      };
      this._heroTimers = [];

      // Real Apex Caustic SFX buffers (decoded from window.CAUSTIC_SFX base64 MP3)
      this.sfxBuffers = {};
      this.sfxDecodeStarted = false;
      this.sfxReleaseToggle = 0;
      this.sfxLoopSource = null;
      this.sfxLoopGain = null;
      this.sfxLoopFadeTimer = null;
    }

    _clamp01(v, fallback) {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(0, Math.min(1, n));
    }

    _effectiveGasVolume() {
      return this.muted ? 0 : this.gasVolume;
    }

    setBgmVolume(v) {
      this.bgmVolume = this._clamp01(v, this.bgmVolume);
      if (this.ctx && this.bgmVolGain) {
        const now = this.ctx.currentTime;
        this.bgmVolGain.gain.cancelScheduledValues(now);
        this.bgmVolGain.gain.setTargetAtTime(this.bgmEnabled ? this.bgmVolume : 0, now, 0.015);
      }
      return this.bgmVolume;
    }

    // Independent BGM switch: stops the looping Jingle Bells without muting SFX / ult chorus
    setBgmEnabled(enabled) {
      this.bgmEnabled = Boolean(enabled);
      if (this.ctx && this.bgmVolGain) {
        const now = this.ctx.currentTime;
        this.bgmVolGain.gain.cancelScheduledValues(now);
        this.bgmVolGain.gain.setTargetAtTime(this.bgmEnabled ? this.bgmVolume : 0, now, 0.015);
      }
      this._emit();
      return this.bgmEnabled;
    }

    setGasVolume(v) {
      this.gasVolume = this._clamp01(v, this.gasVolume);
      if (this.ctx && this.sfxVolGain) {
        const now = this.ctx.currentTime;
        this.sfxVolGain.gain.cancelScheduledValues(now);
        this.sfxVolGain.gain.setTargetAtTime(this.gasVolume, now, 0.015);
      }
      if (this.chorusAudio) {
        try { this.chorusAudio.volume = this._effectiveGasVolume(); } catch (_) {}
      }
      if (this.activeTacticalVoice) {
        try { this.activeTacticalVoice.volume = this._effectiveGasVolume(); } catch (_) {}
      }
      if (this.activeUltVoice) {
        try { this.activeUltVoice.volume = this._effectiveGasVolume(); } catch (_) {}
      }
      return this.gasVolume;
    }

    // Wallpaper Engine mute switch: silences the whole Web Audio graph (masterGain)
    // plus every DOM-less HTMLAudioElement used for voices / gunshots / ult chorus.
    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1.0, now, 0.015);
      }
      if (this.chorusAudio) {
        try { this.chorusAudio.volume = this._effectiveGasVolume(); } catch (_) {}
      }
      if (this.activeTacticalVoice) {
        try { this.activeTacticalVoice.volume = this._effectiveGasVolume(); } catch (_) {}
      }
      if (this.activeUltVoice) {
        try { this.activeUltVoice.volume = this._effectiveGasVolume(); } catch (_) {}
      }
      this._emit();
      return this.muted;
    }

    // Wallpaper Engine setPaused(): the engine only auto-pauses DOM media and AudioContext,
    // so DOM-less Audio elements and the synth loop need explicit handling.
    setPaused(isPaused) {
      this.paused = Boolean(isPaused);
      if (this.paused) {
        // Stop the BGM scheduler so a paused wallpaper does no work.
        // Pending hero SFX timers are intentionally kept: WE defers timers while paused and their
        // callbacks (onKnock) must still complete after resume.
        if (this.timerId) {
          clearInterval(this.timerId);
          this.timerId = null;
        }
        if (this.chorusAudio) {
          try { this.chorusAudio.pause(); } catch (_) {}
        }
        if (this.activeTacticalVoice) {
          try { this.activeTacticalVoice.pause(); } catch (_) {}
        }
        if (this.activeUltVoice) {
          try { this.activeUltVoice.pause(); } catch (_) {}
        }
        if (this.ctx && this.ctx.state === "running") {
          try {
            const p = this.ctx.suspend();
            if (p && typeof p.catch === "function") p.catch(() => {});
          } catch (_) {}
        }
        this._emit();
      } else {
        // Resume any DOM-less audio that was mid-play when the wallpaper got paused
        const resumeIfPaused = (a) => {
          if (!a || !a.paused || a.ended) return;
          if (!(a.currentTime > 0)) return;
          try {
            const p = a.play();
            if (p && typeof p.catch === "function") p.catch(() => {});
          } catch (_) {}
        };
        resumeIfPaused(this.chorusAudio);
        resumeIfPaused(this.activeTacticalVoice);
        resumeIfPaused(this.activeUltVoice);
        this.ensurePlaying();
        this._emit();
      }
    }

    _pickShuffled(files, deckProp, lastProp) {
      let deck = this[deckProp];
      if (!Array.isArray(deck) || deck.length === 0) {
        deck = files.slice();
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = deck[i];
          deck[i] = deck[j];
          deck[j] = tmp;
        }
        // Avoid repeating the exact same line back-to-back across deck reshuffles
        if (deck.length > 1 && deck[deck.length - 1] === this[lastProp]) {
          const swapIdx = 0;
          const tmp = deck[swapIdx];
          deck[swapIdx] = deck[deck.length - 1];
          deck[deck.length - 1] = tmp;
        }
        this[deckProp] = deck;
      }
      const picked = deck.pop();
      this[lastProp] = picked;
      return picked;
    }

    stopTacticalVoice() {
      if (this.activeTacticalVoice) {
        try {
          this.activeTacticalVoice.pause();
          this.activeTacticalVoice.currentTime = 0;
        } catch (_) {}
        this.activeTacticalVoice = null;
      }
    }

    playTacticalVoice() {
      this.ensureContext();
      // Do not cut off an active Ultimate voice line
      if (this.ultVoiceActive) return;
      this.stopTacticalVoice();
      const src = this._pickShuffled(
        this.tacticalVoiceFiles,
        "_tacticalDeck",
        "_lastTacticalVoice"
      );
      try {
        const audio = new Audio(src);
        audio.preload = "auto";
        audio.volume = this._effectiveGasVolume();
        audio.addEventListener("ended", () => {
          if (this.activeTacticalVoice === audio) this.activeTacticalVoice = null;
        });
        audio.addEventListener("error", () => {
          if (this.activeTacticalVoice === audio) this.activeTacticalVoice = null;
        });
        this.activeTacticalVoice = audio;
        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            if (this.activeTacticalVoice === audio) this.activeTacticalVoice = null;
          });
        }
      } catch (_) {}
    }

    cancelUltVoice() {
      if (this._ultVoiceTimer) {
        clearTimeout(this._ultVoiceTimer);
        this._ultVoiceTimer = null;
      }
      if (this.activeUltVoice) {
        try {
          this.activeUltVoice.pause();
          this.activeUltVoice.currentTime = 0;
        } catch (_) {}
        this.activeUltVoice = null;
      }
      this._ultVoiceDone = null;
      if (this.ultVoiceActive) {
        this.ultVoiceActive = false;
        this._emit();
      }
    }

    playUltVoice(onDone) {
      this.ensureContext();
      this.stopTacticalVoice();
      this.cancelUltVoice();

      this.ultVoiceActive = true;
      this._emit();

      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (this._ultVoiceTimer) {
          clearTimeout(this._ultVoiceTimer);
          this._ultVoiceTimer = null;
        }
        this.activeUltVoice = null;
        this._ultVoiceDone = null;
        this.ultVoiceActive = false;
        this._emit();
        if (typeof onDone === "function") onDone();
      };
      this._ultVoiceDone = done;

      const src = this._pickShuffled(this.ultVoiceFiles, "_ultDeck", "_lastUltVoice");
      try {
        const audio = new Audio(src);
        audio.preload = "auto";
        audio.volume = this._effectiveGasVolume();
        this.activeUltVoice = audio;

        // Hard fallback if audio metadata never resolves
        this._ultVoiceTimer = setTimeout(done, 5600);

        audio.addEventListener("loadedmetadata", () => {
          if (finished || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
          if (this._ultVoiceTimer) clearTimeout(this._ultVoiceTimer);
          this._ultVoiceTimer = setTimeout(done, Math.ceil(audio.duration * 1000) + 260);
        });
        audio.addEventListener("ended", done);
        audio.addEventListener("error", done);

        const p = audio.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => done());
        }
      } catch (_) {
        done();
      }
    }

    getBgmVolume() {
      return this.bgmVolume;
    }

    getGasVolume() {
      return this.gasVolume;
    }

    _base64ToArrayBuffer(b64) {
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    _preloadSfx() {
      if (this.sfxDecodeStarted || !this.ctx || !window.CAUSTIC_SFX) return;
      this.sfxDecodeStarted = true;
      const map = window.CAUSTIC_SFX;
      Object.keys(map).forEach((key) => {
        try {
          const ab = this._base64ToArrayBuffer(map[key]);
          this.ctx.decodeAudioData(
            ab,
            (buf) => { this.sfxBuffers[key] = buf; },
            () => {}
          );
        } catch (_) {}
      });
    }

    _playSfxBuffer(key, { gain = 0.5, rate = 1.0, delay = 0 } = {}) {
      const ctx = this.ensureContext();
      const buf = ctx && this.sfxBuffers[key];
      if (!ctx || !buf) return false;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      const t0 = ctx.currentTime + Math.max(0, delay);
      g.gain.setValueAtTime(gain, t0);
      src.connect(g);
      g.connect(this.sfxVolGain || this.comp);
      src.start(t0);
      return true;
    }

    _swellGasLoop(holdSec = 5.0, targetGain = 0.44) {
      const ctx = this.ensureContext();
      const buf = ctx && this.sfxBuffers.gasLoop;
      if (!ctx || !buf) return;

      if (!this.sfxLoopSource) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        src.connect(g);
        g.connect(this.sfxVolGain || this.comp);
        src.start(ctx.currentTime, Math.random() * Math.max(0.5, buf.duration - 1));
        this.sfxLoopSource = src;
        this.sfxLoopGain = g;
      }

      const now = ctx.currentTime;
      const g = this.sfxLoopGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(targetGain, now + 0.45);
      g.setValueAtTime(targetGain, now + holdSec);
      g.exponentialRampToValueAtTime(0.0001, now + holdSec + 2.4);
    }

    ensureContext() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0.0 : 1.0;

        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14;
        this.comp.knee.value = 18;
        this.comp.ratio.value = 3.2;
        this.comp.attack.value = 0.008;
        this.comp.release.value = 0.16;

        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this._createReverbImpulse(2.1, 2.7);
        this.reverbGain = this.ctx.createGain();
        this.reverbGain.gain.value = 0.28;

        this.dryGain = this.ctx.createGain();
        this.dryGain.gain.value = 0.88;

        // Dedicated BGM bus (faded during Ult) -> BGM volume gain -> comp
        this.bgmBus = this.ctx.createGain();
        this.bgmBus.gain.value = 1.0;

        this.bgmVolGain = this.ctx.createGain();
        this.bgmVolGain.gain.value = this.bgmEnabled ? this.bgmVolume : 0;

        // Dedicated SFX/Gas volume gain -> comp
        this.sfxVolGain = this.ctx.createGain();
        this.sfxVolGain.gain.value = this.gasVolume;

        this.dryGain.connect(this.bgmBus);
        this.reverbNode.connect(this.reverbGain);
        this.reverbGain.connect(this.bgmBus);
        this.bgmBus.connect(this.bgmVolGain);
        this.bgmVolGain.connect(this.comp);

        this.sfxVolGain.connect(this.comp);
        this.comp.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        const sr = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, sr * 2.0, sr);
        const d = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

        // Reflect actual browser AudioContext running/suspended state
        this.ctx.addEventListener("statechange", () => this._emit());
        this._preloadSfx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _createReverbImpulse(seconds, decay) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * seconds);
      const buf = this.ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, decay);
          data[i] = (Math.random() * 2 - 1) * env * 0.65;
        }
      }
      return buf;
    }

    _connectInstrument(node, wet = 0.55) {
      node.connect(this.dryGain);
      if (wet > 0) {
        const send = this.ctx.createGain();
        send.gain.value = wet;
        node.connect(send);
        send.connect(this.reverbNode);
      }
    }

    _playBell(freq, startTime, durSec, vel) {
      const ctx = this.ctx;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      const env = ctx.createGain();

      osc1.type = "sine";
      osc2.type = "triangle";
      osc3.type = "sine";
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      osc3.frequency.setValueAtTime(freq * 3.005, startTime);

      const g2 = ctx.createGain();
      g2.gain.value = 0.22;
      const g3 = ctx.createGain();
      g3.gain.value = 0.11;

      const peak = 0.28 * vel;
      const tail = Math.max(0.55, durSec * 1.25);
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peak, startTime + 0.008);
      env.gain.exponentialRampToValueAtTime(peak * 0.34, startTime + 0.12);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + tail);

      osc1.connect(env);
      osc2.connect(g2).connect(env);
      osc3.connect(g3).connect(env);
      this._connectInstrument(env, 0.55);

      osc1.start(startTime);
      osc2.start(startTime);
      osc3.start(startTime);
      const stopT = startTime + tail + 0.04;
      osc1.stop(stopT);
      osc2.stop(stopT);
      osc3.stop(stopT);
    }

    _playChord(notes, startTime, durSec) {
      const ctx = this.ctx;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1080, startTime);
      filter.Q.value = 0.7;

      const env = ctx.createGain();
      const peak = 0.085;
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peak, startTime + 0.04);
      env.gain.exponentialRampToValueAtTime(peak * 0.58, startTime + durSec * 0.65);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + durSec + 0.15);

      filter.connect(env);
      this._connectInstrument(env, 0.72);

      notes.forEach((n, idx) => {
        const f = noteToFreq(n);
        if (!f) return;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f * (1 + (idx - 1) * 0.0018), startTime);
        osc.connect(filter);
        osc.start(startTime);
        osc.stop(startTime + durSec + 0.2);
      });
    }

    _playBass(note, startTime, durSec) {
      const f = noteToFreq(note);
      if (!f) return;
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f * 0.5, startTime);
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.22, startTime + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.35, durSec * 0.92));
      osc.connect(env);
      this._connectInstrument(env, 0.18);
      osc.start(startTime);
      osc.stop(startTime + Math.max(0.4, durSec));
    }

    _playSleighBell(startTime, strong = false) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.setValueAtTime(strong ? 6800 : 8200, startTime);
      hp.Q.value = strong ? 1.8 : 2.6;

      const env = ctx.createGain();
      const peak = strong ? 0.085 : 0.045;
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peak, startTime + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + (strong ? 0.16 : 0.095));

      src.connect(hp).connect(env);
      this._connectInstrument(env, 0.35);
      src.start(startTime, Math.random() * 1.1, 0.2);

      if (strong) {
        const ring = ctx.createOscillator();
        const re = ctx.createGain();
        ring.type = "sine";
        ring.frequency.setValueAtTime(4180 + Math.random() * 450, startTime);
        re.gain.setValueAtTime(0.0001, startTime);
        re.gain.linearRampToValueAtTime(0.014, startTime + 0.004);
        re.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.12);
        ring.connect(re);
        this._connectInstrument(re, 0.4);
        ring.start(startTime);
        ring.stop(startTime + 0.14);
      }
    }

    _schedule() {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== "running" || this.bgmSuspendedForUlt) return;
      // BGM switched off: skip all note scheduling (saves CPU; resumes cleanly when switched back on)
      if (!this.bgmEnabled) {
        this.energy *= 0.9;
        return;
      }

      const secPerBeat = 60 / SONG.bpm;
      const lookahead = 0.16;
      const now = ctx.currentTime;

      if (!this.playing) {
        this.playing = true;
        this.songStartTime = now + 0.04;
        this.melodyCursor = 0;
        this.barCursor = 0;
        this.lastBeatScheduled = -1;
        this._emit();
      }

      const elapsedBeats = (now - this.songStartTime) / secPerBeat;
      const totalBeats = SONG.melody.totalBeats;

      if (elapsedBeats > totalBeats + 0.5) {
        // Skip every loop that elapsed while suspended/hibernated so we land inside the current loop
        const loopLen = (totalBeats + 1.0) * secPerBeat;
        const loops = Math.max(1, Math.floor((now - this.songStartTime) / loopLen));
        this.songStartTime += loops * loopLen;
        this.melodyCursor = 0;
        this.barCursor = 0;
        this.lastBeatScheduled = -1;
        return;
      }

      const events = SONG.melody.events;
      while (this.melodyCursor < events.length) {
        const ev = events[this.melodyCursor];
        const evTime = this.songStartTime + ev.time * secPerBeat;
        if (evTime > now + lookahead) break;
        if (evTime >= now - 0.08) {
          this._playBell(noteToFreq(ev.note), Math.max(now, evTime), ev.dur * secPerBeat, ev.vel);
          this.energy = Math.min(1, this.energy + 0.45 * ev.vel);
        }
        this.melodyCursor++;
      }

      while (this.barCursor < SONG.chords.length) {
        const barTime = this.songStartTime + this.barCursor * SONG.beatsPerBar * secPerBeat;
        if (barTime > now + lookahead) break;
        if (barTime >= now - 0.08) {
          const chord = SONG.chords[this.barCursor];
          const barSec = SONG.beatsPerBar * secPerBeat;
          this._playChord(chord, Math.max(now, barTime), barSec * 0.96);
          this._playBass(chord[0], Math.max(now, barTime), barSec * 0.85);
          this._playBass(chord[2], Math.max(now, barTime + 2 * secPerBeat), secPerBeat * 1.4);
          this.energy = Math.min(1, this.energy + 0.35);
        }
        this.barCursor++;
      }

      const maxBeat = Math.floor((now + lookahead - this.songStartTime) / secPerBeat);
      while (this.lastBeatScheduled < maxBeat && this.lastBeatScheduled < totalBeats) {
        this.lastBeatScheduled++;
        if (this.lastBeatScheduled < 0) continue;
        const bt = this.songStartTime + this.lastBeatScheduled * secPerBeat;
        if (bt >= now - 0.05) {
          const strong = this.lastBeatScheduled % SONG.beatsPerBar === 0;
          this._playSleighBell(Math.max(now, bt), strong);
          this._playSleighBell(Math.max(now, bt + secPerBeat * 0.5), false);
        }
      }
    }

    // Start Jingle Bells permanently (no pause / stop supported)
    ensurePlaying() {
      const ctx = this.ensureContext();
      if (!ctx) return false;
      if (!this.timerId) {
        this.timerId = setInterval(() => this._schedule(), 35);
      }
      if (ctx.state === "running") {
        this._schedule();
        this._emit();
        return true;
      }
      return false;
    }

    isActuallyPlaying() {
      return Boolean(this.ctx && this.ctx.state === "running" && this.playing);
    }

    getEnergy() {
      if (!this.isActuallyPlaying()) {
        this.energy *= 0.88;
        return this.energy;
      }
      this.energy *= 0.91;
      return this.energy;
    }

    // Single trap click: real caustic-gas-release-01 / 02 + subtle deploy foley
    playGasSfx(intensity = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const key = (this.sfxReleaseToggle++ % 2 === 0) ? "gasRelease1" : "gasRelease2";
      const rate = 0.94 + Math.random() * 0.12;
      const played = this._playSfxBuffer(key, { gain: 0.42 * intensity, rate });
      // Layer quiet deploy thud (raw file is -34.9 dB so gain 0.9 is crisp & balanced)
      this._playSfxBuffer("trapDeploy1", { gain: 0.85 * intensity, rate: 0.95 + Math.random() * 0.1 });
      if (played) {
        this._swellGasLoop(2.0, 0.22 * intensity);
        return;
      }

      // Fallback synth while buffers finish decoding on first click
      const now = ctx.currentTime;
      const pop = ctx.createOscillator();
      const popG = ctx.createGain();
      pop.type = "triangle";
      pop.frequency.setValueAtTime(165, now);
      pop.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      popG.gain.setValueAtTime(0.0001, now);
      popG.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.012);
      popG.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      pop.connect(popG).connect(this.sfxVolGain || this.comp);
      pop.start(now);
      pop.stop(now + 0.2);

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1450, now);
      bp.frequency.exponentialRampToValueAtTime(680, now + 0.65);
      bp.Q.value = 0.95;

      const hissG = ctx.createGain();
      hissG.gain.setValueAtTime(0.0001, now);
      hissG.gain.linearRampToValueAtTime(0.22 * intensity, now + 0.045);
      hissG.gain.exponentialRampToValueAtTime(0.09 * intensity, now + 0.28);
      hissG.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

      src.connect(bp).connect(hissG);
      hissG.connect(this.sfxVolGain || this.comp);
      src.start(now, Math.random() * 0.4, 0.92);
    }

    playDensityPreview() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const key = (this.sfxReleaseToggle++ % 2 === 0) ? "gasRelease1" : "gasRelease2";
      const rate = 0.96 + Math.random() * 0.08;
      if (!this._playSfxBuffer(key, { gain: 0.46, rate })) {
        this.playGasSfx(0.65);
      }
    }

    // Full "放毒气" button combo: real ult throw -> ult burst -> staggered releases + gas loop
    playUltGasWaveSfx() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const okThrow = this._playSfxBuffer("ultThrow", { gain: 0.62 });
      const okBurst = this._playSfxBuffer("ultBurst", { gain: 0.54, delay: 0.24 });
      this._playSfxBuffer("gasRelease1", { gain: 0.26, rate: 0.96, delay: 0.36 });
      this._playSfxBuffer("gasRelease2", { gain: 0.24, rate: 1.05, delay: 0.68 });
      this._swellGasLoop(5.4, 0.44);
      if (!okThrow && !okBurst) {
        this.playGasSfx(1.1);
      }
    }

    // "猛转" flick spin combo: real trap deploy clack + iconic arming inflate hiss
    playSpinArmSfx() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const ok1 = this._playSfxBuffer("trapDeploy2", { gain: 0.32, rate: 0.98 + Math.random() * 0.06 });
      const ok2 = this._playSfxBuffer("trapArm", { gain: 0.36, delay: 0.05 });
      if (!ok1 && !ok2) {
        this.playClinkSfx();
      }
    }

    // Soft deploy foley for auto-rotate toggle
    playDeployToggleSfx() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (!this._playSfxBuffer("trapDeploy1", { gain: 0.95, rate: 1.04 })) {
        this.playClinkSfx();
      }
    }

    playTrapArmIntroSfx() {
      this._playSfxBuffer("trapArm", { gain: 0.28 });
    }

    _playHeroAudio(src, gainMul = 1.0, delayMs = 0) {
      const fire = () => {
        try {
          const a = new Audio(src);
          a.preload = "auto";
          a.volume = Math.max(0, Math.min(1, this._effectiveGasVolume() * gainMul));
          const p = a.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch (_) {}
      };
      if (delayMs > 0) {
        const id = setTimeout(() => {
          this._heroTimers = this._heroTimers.filter((x) => x !== id);
          fire();
        }, delayMs);
        this._heroTimers.push(id);
      } else {
        fire();
      }
    }

    // Play Hero mode gun shot + shield break / headshot / killshot combo
    playHeroShot({ gun, isSecondShot, onKnock }) {
      this.ensureContext();
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      if (gun === "kraber") {
        // Kraber (lethal): gunshot -> shield break -> killshot (击倒音效) synced with Death Box!
        this._playHeroAudio(pick(this.heroSfx.kraber), 0.78, 0);
        this._playHeroAudio(this.heroSfx.shieldBreak, 0.86, 220);
        const id = setTimeout(() => {
          this._heroTimers = this._heroTimers.filter((x) => x !== id);
          this._playHeroAudio(pick(this.heroSfx.killshot), 1.0, 0);
          if (typeof onKnock === "function") onKnock();
        }, 420);
        this._heroTimers.push(id);
        return { crackedOnly: false, knocked: true, gun: "kraber", kind: "killshot", knockDelayMs: 420 };
      }
      // Peacekeeper
      this._playHeroAudio(pick(this.heroSfx.pk), 0.78, 0);
      if (!isSecondShot) {
        // First shot (not dead): headshot sound (headkillshot) + shield break
        this._playHeroAudio(pick(this.heroSfx.headkill), 1.0, 175);
        this._playHeroAudio(this.heroSfx.shieldBreak, 0.82, 310);
        return { crackedOnly: true, knocked: false, gun: "pk", kind: "headkill", knockDelayMs: 0 };
      }
      // Second shot (lethal): knock sound (killshot) synced with Death Box!
      const id = setTimeout(() => {
        this._heroTimers = this._heroTimers.filter((x) => x !== id);
        this._playHeroAudio(pick(this.heroSfx.killshot), 1.0, 0);
        if (typeof onKnock === "function") onKnock();
      }, 285);
      this._heroTimers.push(id);
      return { crackedOnly: false, knocked: true, gun: "pk", kind: "killshot", knockDelayMs: 285 };
    }

    // Play a single rhythmic Hero-mode Ult note: random Peacekeeper/Kraber shot + crack/killshot
    // layered with a crisp tuned chime note so Jingle Bells is unmistakably audible!
    playHeroChorusNote(noteName, durSec = 0.32, vel = 0.95, { gun, isCrackOnly, isFinale = false } = {}) {
      const ctx = this.ensureContext();
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const chosenGun = gun || (Math.random() < 0.5 ? "pk" : "kraber");
      const vol = this._effectiveGasVolume();

      // 1) Crisp tuned bell/ping note (uses sfxVolGain so Gas volume slider controls it!)
      const freq = noteToFreq(noteName);
      if (ctx && freq) {
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const env = ctx.createGain();
        osc1.type = "triangle";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq * 2, now);
        const g2 = ctx.createGain();
        g2.gain.value = 0.28;
        const peak = (isFinale ? 0.36 : 0.28) * vel;
        const tail = Math.max(0.24, Math.min(durSec * 1.1, 0.95));
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + 0.008);
        env.gain.exponentialRampToValueAtTime(peak * 0.35, now + 0.09);
        env.gain.exponentialRampToValueAtTime(0.0001, now + tail);
        osc1.connect(env);
        osc2.connect(g2).connect(env);
        env.connect(this.sfxVolGain || this.comp);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + tail + 0.03);
        osc2.stop(now + tail + 0.03);
      }

      // 2) Random real Apex gunshot + headkillshot on non-lethal hit / killshot on lethal knock
      if (vol > 0.01) {
        if (chosenGun === "kraber") {
          this._playHeroAudio(pick(this.heroSfx.kraber), isFinale ? 0.62 : 0.50, 0);
          this._playHeroAudio(this.heroSfx.shieldBreak, isFinale ? 0.70 : 0.58, 160);
          this._playHeroAudio(pick(this.heroSfx.killshot), isFinale ? 1.0 : 0.90, isFinale ? 360 : 230);
        } else {
          this._playHeroAudio(pick(this.heroSfx.pk), isFinale ? 0.62 : 0.50, 0);
          if (isCrackOnly) {
            this._playHeroAudio(pick(this.heroSfx.headkill), 0.88, 150);
            this._playHeroAudio(this.heroSfx.shieldBreak, 0.64, 250);
          } else {
            this._playHeroAudio(pick(this.heroSfx.killshot), isFinale ? 1.0 : 0.90, isFinale ? 260 : 195);
          }
        }
      }
      this.energy = Math.min(1, this.energy + 0.62 * vel);
      return chosenGun;
    }

    stopHeroTimers() {
      for (const id of this._heroTimers) clearTimeout(id);
      this._heroTimers = [];
    }

    playCheatOn() {
      this._playHeroAudio(this.heroSfx.cheatOn, 1.0, 0);
    }

    playCheatOff() {
      this._playHeroAudio(this.heroSfx.cheatOff, 1.0, 0);
    }

    // ---------- ULTIMATE: suspend BGM & play studio-clean audio/gas_jingle_chorus.mp3 ----------
    startUltChorus() {
      this.suspendForUlt();
      if (this.chorusAudio) {
        try {
          this.chorusAudio.volume = this._effectiveGasVolume();
          this.chorusAudio.currentTime = 0;
          const p = this.chorusAudio.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch (_) {}
      }
    }

    finishUltChorus() {
      if (this.chorusAudio) {
        try {
          this.chorusAudio.pause();
          this.chorusAudio.currentTime = 0;
        } catch (_) {}
      }
      this.resumeAfterUlt();
    }

    suspendForUlt() {
      const ctx = this.ensureContext();
      this.bgmSuspendedForUlt = true;
      if (ctx && this.bgmBus) {
        const now = ctx.currentTime;
        this.bgmBus.gain.cancelScheduledValues(now);
        this.bgmBus.gain.setValueAtTime(Math.max(0.0001, this.bgmBus.gain.value), now);
        this.bgmBus.gain.linearRampToValueAtTime(0.0001, now + 0.14);
      }
      this._emit();
    }

    resumeAfterUlt() {
      const ctx = this.ensureContext();
      this.bgmSuspendedForUlt = false;
      if (ctx && this.bgmBus) {
        const now = ctx.currentTime;
        this.bgmBus.gain.cancelScheduledValues(now);
        this.bgmBus.gain.setValueAtTime(0.0001, now);
        this.bgmBus.gain.linearRampToValueAtTime(1.0, now + 0.5);
        // Restart BGM smoothly from top of Jingle Bells
        this.songStartTime = now + 0.08;
        this.melodyCursor = 0;
        this.barCursor = 0;
        this.lastBeatScheduled = -1;
      }
      this._emit();
    }

    playUltOpeningSfx() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this._playSfxBuffer("ultThrow", { gain: 0.72 });
      this._playSfxBuffer("ultBurst", { gain: 0.68, delay: 0.22 });
      this._playSfxBuffer("gasRelease1", { gain: 0.34, delay: 0.36 });
      this._playSfxBuffer("gasRelease2", { gain: 0.32, delay: 0.54 });
      this._swellGasLoop(26.0, 0.22);
    }

    playUltFinaleSfx() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this._playSfxBuffer("ultBurst", { gain: 0.58 });
      this._playSfxBuffer("gasRelease1", { gain: 0.4, rate: 1.04, delay: 0.04 });
      this._playSfxBuffer("gasRelease2", { gain: 0.38, rate: 0.96, delay: 0.08 });
      this._swellGasLoop(1.8, 0.35);
    }

    // Play a SINGLE gas-puff note tuned accurately to `noteName` (e.g. "B4", "D5", "G4")!
    // Combines real Caustic gas buffer through resonant formant bandpass filters + subtle
    // hollow canister tone so it unmistakably sounds like gas puffs playing Jingle Bells!
    playGasNote(noteName, durSec = 0.32, vel = 0.95) {
      const freq = noteToFreq(noteName);
      if (!freq) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const key = (this.sfxReleaseToggle++ % 2 === 0) ? "gasRelease1" : "gasRelease2";
      const buf = this.sfxBuffers[key];
      const envDur = Math.max(0.18, Math.min(durSec * 0.96, 1.05));

      // Drive visual energy pulse!
      this.energy = Math.min(1, this.energy + 0.58 * vel);

      // 1) Real Caustic gas hiss burst shaped to the note envelope + resonant singing filters!
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        // Subtle pitch-follow so higher notes hiss tighter & brighter
        const rate = Math.max(0.75, Math.min(1.42, 0.88 * Math.pow(freq / 440, 0.28)));
        src.playbackRate.value = rate;

        // Dry tactile "pffft" gas layer so it stays authentically Caustic!
        const dryG = ctx.createGain();
        dryG.gain.setValueAtTime(0.0001, now);
        dryG.gain.linearRampToValueAtTime(0.24 * vel, now + 0.012);
        dryG.gain.exponentialRampToValueAtTime(0.08 * vel, now + envDur * 0.55);
        dryG.gain.exponentialRampToValueAtTime(0.0001, now + envDur + 0.08);
        src.connect(dryG).connect(this.sfxVolGain || this.comp);

        // Resonant formant bandpass #1 (exact melody pitch!)
        const bp1 = ctx.createBiquadFilter();
        bp1.type = "bandpass";
        bp1.frequency.setValueAtTime(freq, now);
        bp1.Q.value = 26;
        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(0.0001, now);
        g1.gain.linearRampToValueAtTime(1.65 * vel, now + 0.014);
        g1.gain.exponentialRampToValueAtTime(0.65 * vel, now + envDur * 0.65);
        g1.gain.exponentialRampToValueAtTime(0.0001, now + envDur + 0.09);
        src.connect(bp1).connect(g1).connect(this.sfxVolGain || this.comp);

        // Resonant formant bandpass #2 (octave harmonic shimmer for speaker clarity)
        const bp2 = ctx.createBiquadFilter();
        bp2.type = "bandpass";
        bp2.frequency.setValueAtTime(freq * 2, now);
        bp2.Q.value = 18;
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.0001, now);
        g2.gain.linearRampToValueAtTime(0.82 * vel, now + 0.012);
        g2.gain.exponentialRampToValueAtTime(0.0001, now + envDur * 0.85);
        src.connect(bp2).connect(g2).connect(this.sfxVolGain || this.comp);

        // Skip tiny leading silence in the raw WAV clip for razor-sharp rhythmic attack
        const offset = Math.min(0.18, buf.duration * 0.08);
        src.start(now, offset, envDur + 0.14);
      }

      // 2) Subtle tuned hollow-canister pop/hum locked to the exact pitch
      // (makes Jingle Bells instantly recognizable on the very first puff!)
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const toneFilter = ctx.createBiquadFilter();
      const toneEnv = ctx.createGain();

      osc.type = "sawtooth";
      osc2.type = "triangle";
      osc.frequency.setValueAtTime(freq * 0.992, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.028); // tiny puff bend!
      osc2.frequency.setValueAtTime(freq * 2, now);

      toneFilter.type = "bandpass";
      toneFilter.frequency.setValueAtTime(freq * 1.45, now);
      toneFilter.Q.value = 1.6;

      const gOsc2 = ctx.createGain();
      gOsc2.gain.value = 0.25;

      toneEnv.gain.setValueAtTime(0.0001, now);
      toneEnv.gain.linearRampToValueAtTime(0.24 * vel, now + 0.015);
      toneEnv.gain.exponentialRampToValueAtTime(0.11 * vel, now + envDur * 0.55);
      toneEnv.gain.exponentialRampToValueAtTime(0.0001, now + envDur + 0.06);

      osc.connect(toneFilter);
      osc2.connect(gOsc2).connect(toneFilter);
      toneFilter.connect(toneEnv);
      toneEnv.connect(this.sfxVolGain || this.comp);

      // Tiny wet hall tail so the whole tree sounds alive
      const wetSend = ctx.createGain();
      wetSend.gain.value = 0.26;
      toneEnv.connect(wetSend).connect(this.reverbNode);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + envDur + 0.09);
      osc2.stop(now + envDur + 0.09);
    }

    getJingleBellsChorus() {
      // Exact 16-bar chorus starting cleanly at "Jingle bells, jingle bells!"
      return {
        bpm: 158,
        notes: [
          // Bar 1-4: Jingle bells, jingle bells, jingle all the way!
          ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
          ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
          ["B4", 1, 0.95], ["D5", 1, 1.0], ["G4", 1.5, 0.95], ["A4", 0.5, 0.85],
          ["B4", 4, 1.0],
          // Bar 5-8: Oh what fun it is to ride in a one-horse open sleigh!
          ["C5", 1, 1.0], ["C5", 1, 0.95], ["C5", 1.5, 0.95], ["C5", 0.5, 0.85],
          ["C5", 1, 0.95], ["B4", 1, 0.9], ["B4", 1, 0.9], ["B4", 0.5, 0.8], ["B4", 0.5, 0.8],
          ["B4", 1, 0.9], ["A4", 1, 0.9], ["A4", 1, 0.9], ["B4", 1, 0.95],
          ["A4", 2, 0.9], ["D5", 2, 1.0],
          // Bar 9-12: Jingle bells, jingle bells, jingle all the way!
          ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
          ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
          ["B4", 1, 0.95], ["D5", 1, 1.0], ["G4", 1.5, 0.95], ["A4", 0.5, 0.85],
          ["B4", 4, 1.0],
          // Bar 13-16: Oh what fun it is to ride in a one-horse open sleigh!
          ["C5", 1, 1.0], ["C5", 1, 0.95], ["C5", 1.5, 0.95], ["C5", 0.5, 0.85],
          ["C5", 1, 0.95], ["B4", 1, 0.9], ["B4", 1, 0.9], ["B4", 0.5, 0.8], ["B4", 0.5, 0.8],
          ["D5", 1, 1.0], ["D5", 1, 0.95], ["C5", 1, 0.95], ["A4", 1, 0.9],
          ["G4", 4, 1.0],
        ],
      };
    }

    playClinkSfx() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [1320, 2110].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f + (Math.random() - 0.5) * 90, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.08 : 0.04, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(g);
        g.connect(this.sfxVolGain || this.comp);
        osc.start(now);
        osc.stop(now + 0.18);
      });
    }

    _emit() {
      if (typeof this.onStateChange === "function") {
        this.onStateChange({
          playing: this.isActuallyPlaying(),
          bgmSuspended: this.bgmSuspendedForUlt,
          ultVoiceActive: this.ultVoiceActive,
          song: SONG,
        });
      }
    }
  }

  window.ChristmasMusic = new JingleBellsEngine();
})();
