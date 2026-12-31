// Zero-asset Web Audio API SFX & procedural music engine with drop-in custom asset support.
// To override any sound with your own recording later, place the file in public/audio/sfx/<id>.mp3
// (or public/audio/music/<scene>.mp3) and list its path in CUSTOM_SFX_URLS / CUSTOM_MUSIC_URLS.

export type MusicScene = 'lobby' | 'spectrum' | 'cipher' | 'sketch';

const CUSTOM_SFX_URLS: Partial<Record<string, string>> = {};
const CUSTOM_MUSIC_URLS: Partial<Record<MusicScene, string>> = {};

class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxEnabled: boolean = true;
  private musicEnabled: boolean = false;
  private volume: number = 0.55;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private currentScene: MusicScene | null = null;
  private musicStep: number = 0;
  private customMusicEl: HTMLAudioElement | null = null;

  private initContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  public setEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  public isEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusicLoopOnly();
    } else if (this.currentScene) {
      this.startMusic(this.currentScene);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain) this.masterGain.gain.value = this.volume;
    if (this.customMusicEl) this.customMusicEl.volume = this.volume * 0.5;
  }

  public getVolume(): number {
    return this.volume;
  }

  private playCustomSfx(id: string): boolean {
    const url = CUSTOM_SFX_URLS[id];
    if (!url || typeof Audio === 'undefined') return false;
    try {
      const el = new Audio(url);
      el.volume = this.volume;
      el.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  private note(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.2,
    offset = 0
  ) {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime + offset;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(
    dur: number,
    filterFreq = 1200,
    filterType: BiquadFilterType = 'bandpass',
    vol = 0.2,
    offset = 0,
    endFreq?: number
  ) {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime + offset;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(filterFreq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ==================== PROCEDURAL MUSIC LOOPS ====================
  private stopMusicLoopOnly() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.customMusicEl) {
      this.customMusicEl.pause();
      this.customMusicEl = null;
    }
  }

  public stopMusic() {
    this.stopMusicLoopOnly();
    this.currentScene = null;
  }

  public startMusic(scene: MusicScene) {
    // Do NOT restart an already-playing loop for the same scene (prevents stutter on room updates/clicks)
    if (
      this.currentScene === scene &&
      this.musicEnabled &&
      (this.musicTimer !== null || this.customMusicEl !== null)
    ) {
      return;
    }
    this.currentScene = scene;
    if (!this.musicEnabled) return;
    this.stopMusicLoopOnly();

    const customUrl = CUSTOM_MUSIC_URLS[scene];
    if (customUrl && typeof Audio !== 'undefined') {
      try {
        const el = new Audio(customUrl);
        el.loop = true;
        el.volume = this.volume * 0.5;
        el.play().catch(() => {});
        this.customMusicEl = el;
        return;
      } catch {
        // Fall through to procedural loop
      }
    }

    if (!this.initContext()) return;
    this.musicStep = 0;

    const patterns: Record<MusicScene, { ms: number; fn: (s: number) => void }> = {
      lobby: {
        ms: 290,
        fn: (s) => {
          const bass = [196, 0, 196, 0, 247, 0, 220, 0];
          const marimba = [392, 494, 587, 0, 494, 440, 392, 330];
          if (bass[s % 8]) this.note(bass[s % 8], 0.22, 'triangle', 0.11);
          if (marimba[s % 8]) this.note(marimba[s % 8], 0.16, 'sine', 0.09);
          if (s % 2 === 1) this.noise(0.04, 3400, 'highpass', 0.022);
        }
      },
      // Warm 4-bar mid-century lounge groove: Cmaj7 -> Am7 -> Dm7 -> G7
      spectrum: {
        ms: 280,
        fn: (s) => {
          const i = s % 32;
          const bar = Math.floor(i / 8);
          const beat = i % 8;
          const bassRoots = [130.81, 110.0, 146.83, 196.0];
          const bassFifths = [196.0, 164.81, 220.0, 146.83];
          const chords = [
            [261.63, 329.63, 392.0, 493.88], // Cmaj7
            [220.0, 261.63, 329.63, 392.0],  // Am7
            [293.66, 349.23, 440.0, 523.25], // Dm7
            [246.94, 293.66, 349.23, 392.0]  // G7
          ];
          const melodies = [
            [523.25, 0, 659.25, 587.33, 493.88, 0, 392.0, 0],
            [440.0, 0, 523.25, 493.88, 392.0, 0, 329.63, 0],
            [587.33, 0, 659.25, 523.25, 440.0, 0, 349.23, 0],
            [493.88, 0, 587.33, 523.25, 392.0, 0, 440.0, 0]
          ];
          if (beat === 0) this.note(bassRoots[bar], 0.55, 'triangle', 0.14);
          if (beat === 4) this.note(bassFifths[bar], 0.45, 'triangle', 0.11);
          if (beat === 0 || beat === 3) {
            chords[bar].forEach((n) => this.note(n, 0.72, 'sine', 0.032));
          }
          const m = melodies[bar][beat];
          if (m) this.note(m, 0.24, 'triangle', 0.065);
          if (beat % 2 === 1) this.noise(0.035, 3600, 'highpass', 0.02);
        }
      },
      // Jazz Noir: walking upright bass, smoky Dm9/A9 Rhodes voicings, brushed ride swing
      cipher: {
        ms: 340,
        fn: (s) => {
          const walk = [146.83, 0, 174.61, 164.81, 130.81, 0, 110.0, 123.47];
          const f = walk[s % 8];
          if (f) {
            this.note(f, 0.3, 'triangle', 0.16);
            this.note(f * 0.5, 0.28, 'sine', 0.11);
          }
          if (s % 16 === 0) [293.66, 349.23, 440.0, 523.25, 659.25].forEach((n) => this.note(n, 2.2, 'sine', 0.032));
          if (s % 16 === 8) [220.0, 277.18, 329.63, 392.0, 493.88].forEach((n) => this.note(n, 2.2, 'sine', 0.028));
          if (s % 2 === 0) this.noise(0.06, 5200, 'highpass', 0.032);
          if (s % 4 === 3) this.noise(0.04, 6200, 'highpass', 0.024, 0.1);
        }
      },
      sketch: {
        ms: 240,
        fn: (s) => {
          const mel = [523.3, 659.3, 587.3, 784, 659.3, 523.3, 440, 493.9];
          const b = [261.6, 0, 196, 0];
          if (mel[s % 8] && s % 3 !== 2) this.note(mel[s % 8], 0.14, 'triangle', 0.085);
          if (b[s % 4]) this.note(b[s % 4], 0.16, 'sine', 0.095);
          if (s % 2 === 1) this.noise(0.035, 3800, 'bandpass', 0.035);
        }
      }
    };

    const p = patterns[scene];
    p.fn(this.musicStep++);
    this.musicTimer = setInterval(() => p.fn(this.musicStep++), p.ms);
  }

  // ==================== TACTILE SFX ====================

  // Lobby: warm wood chime
  public playPlayerJoin() {
    if (!this.sfxEnabled || this.playCustomSfx('player-join')) return;
    try {
      if (!this.initContext()) return;
      this.note(523.3, 0.12, 'sine', 0.2);
      this.note(659.3, 0.2, 'sine', 0.2, 0.07);
    } catch { /* ignore */ }
  }

  // Abstract pump-action slide-rack CHK-CLACK (used for Ready Up & Sketch Submit)
  public playReadyUp() {
    if (!this.sfxEnabled || this.playCustomSfx('ready-up')) return;
    try {
      if (!this.initContext()) return;
      this.noise(0.045, 2900, 'bandpass', 0.52, 0, 1400);
      this.note(180, 0.055, 'triangle', 0.34, 0);
      this.noise(0.055, 1900, 'bandpass', 0.58, 0.095, 900);
      this.note(115, 0.11, 'sine', 0.45, 0.095);
      this.noise(0.025, 4200, 'highpass', 0.28, 0.105);
    } catch { /* ignore */ }
  }

  public playSketchSubmit() {
    this.playReadyUp();
  }

  // 3-2-1 race start bells + GO chord chime
  public playGameStart() {
    if (!this.sfxEnabled || this.playCustomSfx('game-start')) return;
    try {
      if (!this.initContext()) return;
      [0, 0.42, 0.84].forEach((offset) => {
        this.note(659.25, 0.22, 'triangle', 0.26, offset);
        this.note(1318.5, 0.16, 'sine', 0.12, offset);
      });
      [1046.5, 1318.5, 1567.98].forEach((f) => {
        this.note(f, 0.65, 'triangle', 0.2, 1.28);
      });
    } catch { /* ignore */ }
  }

  // Guess Goblin dice rattle + cheeky boing
  public playGoblinChaos() {
    if (!this.sfxEnabled || this.playCustomSfx('goblin-chaos')) return;
    try {
      if (!this.initContext() || !this.ctx || !this.masterGain) return;
      for (let i = 0; i < 4; i++) this.noise(0.03, 2400 + i * 350, 'bandpass', 0.24, i * 0.045);
      const t = this.ctx.currentTime + 0.18;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(620, t + 0.16);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t);
      o.stop(t + 0.23);
    } catch { /* ignore */ }
  }

  // Mechanical ratchet / spinning clack (no boop!)
  public playTick(pitchMultiplier = 1) {
    if (!this.sfxEnabled || this.playCustomSfx('dial-tick')) return;
    try {
      if (!this.initContext()) return;
      this.noise(0.022, Math.max(1200, Math.min(4800, 2600 * pitchMultiplier)), 'bandpass', 0.36);
    } catch { /* ignore */ }
  }

  // Solid metal latch snap + spring settle (no boop!)
  public playLockIn() {
    if (!this.sfxEnabled || this.playCustomSfx('lock-in')) return;
    try {
      if (!this.initContext()) return;
      this.noise(0.02, 3800, 'highpass', 0.42, 0);
      this.noise(0.04, 900, 'bandpass', 0.45, 0.012);
      this.note(190, 0.045, 'square', 0.12, 0.012);
      this.noise(0.018, 4600, 'highpass', 0.22, 0.062);
    } catch { /* ignore */ }
  }

  // Mechanical shutter whoosh
  public playVisorOpen() {
    if (!this.sfxEnabled || this.playCustomSfx('visor-open')) return;
    try {
      if (!this.initContext()) return;
      this.noise(0.38, 220, 'bandpass', 0.28, 0, 2400);
    } catch { /* ignore */ }
  }

  // Victory / bullseye fanfare (also used for Cipher intercept success!)
  public playFanfare() {
    if (!this.sfxEnabled || this.playCustomSfx('bullseye')) return;
    try {
      if (!this.initContext()) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.note(f, 0.34, 'triangle', 0.24, i * 0.075);
      });
    } catch { /* ignore */ }
  }

  public playInterceptAlert() {
    this.playFanfare();
  }

  // Rapid Morse telegraph for G (--.), D (-..), S (...)
  public playClueTransmit() {
    if (!this.sfxEnabled || this.playCustomSfx('clue-transmit')) return;
    try {
      if (!this.initContext()) return;
      const dit = 0.048;
      const dah = 0.135;
      const symGap = 0.04;
      const charGap = 0.11;
      const seq = [dah, dah, dit, -1, dah, dit, dit, -1, dit, dit, dit];
      let cursor = 0;
      seq.forEach((d) => {
        if (d === -1) {
          cursor += charGap;
          return;
        }
        this.note(740, d, 'sine', 0.22, cursor);
        this.note(1480, d * 0.9, 'sine', 0.04, cursor);
        cursor += d + symGap;
      });
    } catch { /* ignore */ }
  }

  // Classic two-tone game-show buzzer (used for Cipher miscomm & Doodle-Lie fooled!)
  public playMiscomm() {
    if (!this.sfxEnabled || this.playCustomSfx('miscomm')) return;
    try {
      if (!this.initContext()) return;
      const pair: [number, number][] = [[165, 0], [130.8, 0.19]];
      pair.forEach(([freq, off]) => {
        this.note(freq, 0.16, 'sawtooth', 0.18, off);
        this.note(freq * 1.03, 0.16, 'sawtooth', 0.14, off);
      });
    } catch { /* ignore */ }
  }

  public playFooled() {
    this.playMiscomm();
  }

  // Bucket fill soft paint pop
  public playBucketSplat() {
    if (!this.sfxEnabled || this.playCustomSfx('bucket-splat')) return;
    try {
      if (!this.initContext() || !this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(140, t + 0.11);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t);
      o.stop(t + 0.13);
    } catch { /* ignore */ }
  }

  // Quick eraser zip
  public playUndo() {
    if (!this.sfxEnabled || this.playCustomSfx('undo')) return;
    try {
      if (!this.initContext()) return;
      this.noise(0.12, 2400, 'bandpass', 0.22, 0, 700);
    } catch { /* ignore */ }
  }

  // Upbeat ta-da reveal
  public playTruthReveal() {
    if (!this.sfxEnabled || this.playCustomSfx('truth-reveal')) return;
    try {
      if (!this.initContext()) return;
      [440, 554.4, 659.3, 880].forEach((f, i) => this.note(f, 0.3, 'triangle', 0.2, i * 0.06));
    } catch { /* ignore */ }
  }
}

export const audio = new AudioService();
