/**
 * Hybrid Web Audio API Procedural Cycling Score + Velocity-Reactive SFX
 * + AI-Generated Chinese Captain Voice Clips (gemini-3.8-flash-tts).
 */

export class SkywayAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private musicTimer: number | null = null;
  private stepIdx = 0;
  private initialized = false;

  muted = false;
  voiceEnabled = true;
  musicVolume = 0.42;
  sfxVolume = 0.72;

  private readonly voiceClips: Record<string, HTMLAudioElement> = {};
  private lastVoiceTime = 0;

  // Lydian joyful Studio-Ghibli-inspired chord progression (MIDI notes)
  private readonly chords = [
    [60, 64, 67, 71, 74], // Cmaj9
    [62, 66, 69, 74, 76], // Dadd9
    [59, 62, 67, 71, 74], // G/B
    [57, 60, 64, 67, 72], // Am7
  ];

  private readonly melody = [
    72, 76, 79, 83, 81, 79, 76, 74,
    78, 76, 74, 69, 74, 76, 79, 74,
    79, 83, 86, 84, 83, 79, 74, 71,
    72, 76, 79, 76, 74, 72, 67, 71,
  ];

  unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.85;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    this.voiceGain = this.ctx.createGain();
    this.voiceGain.gain.value = 0.92;
    this.voiceGain.connect(this.masterGain);

    // Preload AI-generated TTS voice lines (relative paths work cleanly on GitHub Pages!)
    const clipMap: Record<string, string> = {
      start: './audio/captain-start.wav',
      fish: './audio/captain-fish.wav',
      boost: './audio/captain-boost.wav',
    };
    for (const [k, url] of Object.entries(clipMap)) {
      const a = new Audio(url);
      a.preload = 'auto';
      a.volume = 0.9;
      this.voiceClips[k] = a;
    }

    this.setupWindBed();
    this.startMusicSequencer();
    this.initialized = true;
  }

  private setupWindBed(): void {
    if (!this.ctx || !this.sfxGain) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.9;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 380;
    this.windFilter.Q.value = 1.2;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.05;

    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    src.start();
  }

  private midiToFreq(m: number): number {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  private startMusicSequencer(): void {
    if (this.musicTimer !== null) return;
    const beatMs = 255; // ~118 BPM eighth notes
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const chordIdx = Math.floor(this.stepIdx / 8) % this.chords.length;
      const chord = this.chords[chordIdx];

      // Warm plucked acoustic-guitar arpeggio
      const arpNote = chord[this.stepIdx % chord.length];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.midiToFreq(arpNote - 12), now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.45);

      // Soft soaring glockenspiel / flute melody
      const melNote = this.melody[this.stepIdx % this.melody.length];
      if (this.stepIdx % 2 === 0 || this.stepIdx % 8 === 7) {
        const mOsc = this.ctx.createOscillator();
        const mGain = this.ctx.createGain();
        mOsc.type = 'sine';
        mOsc.frequency.setValueAtTime(this.midiToFreq(melNote), now);
        mGain.gain.setValueAtTime(0.001, now);
        mGain.gain.exponentialRampToValueAtTime(0.065, now + 0.015);
        mGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.56);
        mOsc.connect(mGain);
        mGain.connect(this.musicGain);
        mOsc.start(now);
        mOsc.stop(now + 0.58);
      }

      // Soft warm pad swell on bar downbeat
      if (this.stepIdx % 8 === 0) {
        for (const n of chord.slice(0, 3)) {
          const pOsc = this.ctx.createOscillator();
          const pGain = this.ctx.createGain();
          pOsc.type = 'sine';
          pOsc.frequency.setValueAtTime(this.midiToFreq(n - 12), now);
          pGain.gain.setValueAtTime(0.0005, now);
          pGain.gain.linearRampToValueAtTime(0.032, now + 0.35);
          pGain.gain.exponentialRampToValueAtTime(0.0006, now + 2.0);
          pOsc.connect(pGain);
          pGain.connect(this.musicGain);
          pOsc.start(now);
          pOsc.stop(now + 2.05);
        }
      }

      this.stepIdx++;
    }, beatMs);
  }

  updateWind(speedMs: number, altitudeM: number): void {
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    const normSpeed = Math.min(1, speedMs / 24);
    const freq = 280 + normSpeed * 820 + Math.max(0, altitudeM - 15) * 14;
    const vol = 0.035 + normSpeed * 0.16;
    this.windFilter.frequency.setTargetAtTime(freq, now, 0.12);
    this.windGain.gain.setTargetAtTime(vol, now, 0.12);
  }

  playBell(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [1568, 3136, 4704];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      const peak = 0.24 / (idx + 1);
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.25 / (idx * 0.6 + 1));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.3);
    });
  }

  playSquawk(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(490, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.36);

    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(860, now);
    filt.Q.value = 3.2;

    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playFishCatch(combo = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 72 + Math.min(combo, 6) * 2;
    [0, 4, 7, 12].forEach((semi, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(this.midiToFreq(base + semi), now + idx * 0.055);
      g.gain.setValueAtTime(0.001, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.055 + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.38);
    });
  }

  playBoost(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.45);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  playJump(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.16);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playVoice(key: 'start' | 'fish' | 'boost', minGapMs = 7000): void {
    if (this.muted || !this.voiceEnabled) return;
    const now = performance.now();
    if (key !== 'start' && now - this.lastVoiceTime < minGapMs) return;
    const clip = this.voiceClips[key];
    if (!clip) return;
    this.lastVoiceTime = now;
    try {
      clip.currentTime = 0;
      void clip.play().catch(() => {
        // Ignore autoplay rejection gracefully
      });
    } catch {
      // Ignore audio errors
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.06);
    }
  }

  setMusicVolume(v: number): void {
    this.musicVolume = v;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.06);
    }
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = v;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.06);
    }
  }
}
