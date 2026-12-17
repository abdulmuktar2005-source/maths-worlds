// Synthesised sound and the spoken prompts for Tally Park (Web Audio + speech, no files).
//
// LESSON (hear the count): when the game counts objects out loud, each one gets a pop that
// climbs in pitch, so a child can count along with their ears as well as their eyes. The
// spinner ticks as it passes each part.
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('tp-muted') === '1';
    this.voice = null;
    if ('speechSynthesis' in window) {
      const choose = () => {
        const vs = speechSynthesis.getVoices();
        this.voice = vs.find((v) => /en-GB/i.test(v.lang) && /female|libby|sonia|hazel|serena/i.test(v.name))
          ?? vs.find((v) => /en-GB/i.test(v.lang)) ?? vs.find((v) => /^en/i.test(v.lang)) ?? null;
      };
      choose();
      speechSynthesis.addEventListener?.('voiceschanged', choose);
    }
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = 0.18;
    this.music.connect(this.master);
    this.step = 0;
    this.next = ctx.currentTime + 0.1;
    setInterval(() => this.#schedule(), 25);
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('tp-muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
    if (this.muted && 'speechSynthesis' in window) speechSynthesis.cancel();
    return this.muted;
  }

  /** Read a prompt aloud: friendly, a little slow. */
  say(text) {
    if (this.muted || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang ?? 'en-GB';
    u.rate = 0.92;
    u.pitch = 1.1;
    speechSynthesis.speak(u);
  }

  // A bouncy music-box loop in C major, 100 bpm.
  #schedule() {
    const ctx = this.ctx, stepLen = 60 / 100 / 2;
    const tune = [67, 71, 74, 0, 72, 71, 69, 0, 71, 74, 79, 0, 78, 76, 74, 0];
    const bass = [43, 50, 47, 50, 48, 52, 50, 54];
    while (this.next < ctx.currentTime + 0.12) {
      const t = this.next, s = this.step % 16;
      if (tune[s] && this.step % 64 < 48) this.#tone(t, midi(tune[s]), 0.35, 'sine', 0.22, this.music);
      if (s % 2 === 0) this.#tone(t, midi(bass[(s / 2 + Math.floor(this.step / 16) * 2) % 8] - 12), 0.25, 'triangle', 0.3, this.music);
      this.next += stepLen;
      this.step++;
    }
  }

  #tone(t, f, dur, type, vol, out = this.master, f1 = 0) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  click() { if (this.ctx) this.#tone(this.now(), 660, 0.07, 'square', 0.05, this.master, 880); }
  /** One chime per quarter passed: rising 1st, 2nd, 3rd, 4th. */
  quarter(n) { if (this.ctx) this.#tone(this.now(), midi([76, 79, 83, 88][(n - 1) % 4]), 0.5, 'triangle', 0.25); }
  step_() { if (this.ctx) this.#tone(this.now(), 180, 0.08, 'sine', 0.15, this.master, 90); }
  bump() { if (!this.ctx) return; const t = this.now(); this.#tone(t, 160, 0.25, 'square', 0.12, this.master, 70); }
  right() { if (!this.ctx) return; const t = this.now(); [72, 76, 79, 84].forEach((n, k) => this.#tone(t + k * 0.08, midi(n), 0.35, 'triangle', 0.22)); }
  wrong() { if (!this.ctx) return; const t = this.now(); this.#tone(t, midi(64), 0.18, 'sine', 0.2); this.#tone(t + 0.16, midi(60), 0.3, 'sine', 0.2); }
  whoosh() { if (this.ctx) this.#tone(this.now(), 300, 0.4, 'sine', 0.08, this.master, 900); }
  /** Counting pop: rises a little with every number. */
  pop(n) { if (this.ctx) this.#tone(this.now(), midi(67 + Math.min(n, 20)), 0.18, 'triangle', 0.22); }
  tick() { if (this.ctx) this.#tone(this.now(), 1300, 0.03, 'square', 0.05); }
  win() { if (!this.ctx) return; const t = this.now(); [60, 64, 67, 72, 76, 79, 84].forEach((n, k) => this.#tone(t + k * 0.09, midi(n), 0.5, 'triangle', 0.2)); }
}
