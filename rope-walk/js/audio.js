// Every sound is made here with Web Audio: no outside recordings.
export class Sound {
  on = true;
  start() {
    if (this.c) { this.c.resume(); return; } let C; try { C = this.c = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    this.out = C.createGain(); this.out.gain.value = this.on ? .8 : 0; const comp = C.createDynamicsCompressor(); this.out.connect(comp).connect(C.destination);
    const n = C.createBuffer(1, C.sampleRate * 4, C.sampleRate), d = n.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .97 + (Math.random() * 2 - 1) * .13; d[i] = l + (Math.random() * 2 - 1) * .12; } for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[d.length - 4000 + i] * (1 - i / 4000); this.noise = n;
    const loop = (type, f, q, g, rate = 1) => { const s = C.createBufferSource(), F = C.createBiquadFilter(), G = C.createGain(); s.buffer = n; s.loop = true; s.playbackRate.value = rate; F.type = type; F.frequency.value = f; F.Q.value = q; G.gain.value = g; s.connect(F).connect(G).connect(this.out); s.start(0, Math.random() * 3); return { F, G }; };
    this.wind = loop('bandpass', 380, .8, .12); this.city = loop('lowpass', 170, .4, .3, .6); this.hiss = loop('highpass', 2500, .3, .006);
  }
  toggle(v) { this.on = v; if (this.c) this.out.gain.setTargetAtTime(v ? .8 : 0, this.c.currentTime, .05); }
  gust(v) { if (!this.c) return; const t = this.c.currentTime; this.wind.G.gain.setTargetAtTime(.1 + v * .5, t, .25); this.wind.F.frequency.setTargetAtTime(330 + v * 520, t, .3); }
  burst(f, q, g, len, type = 'bandpass', f2) { if (!this.c) return; const C = this.c, t = C.currentTime, s = C.createBufferSource(), F = C.createBiquadFilter(), G = C.createGain(); s.buffer = this.noise; F.type = type; F.frequency.setValueAtTime(f, t); if (f2) F.frequency.exponentialRampToValueAtTime(f2, t + len); F.Q.value = q; G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(g, t + Math.min(.02, len / 4)); G.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(F).connect(G).connect(this.out); s.start(t, Math.random() * 3); s.stop(t + len); }
  tone(f, g, len, type = 'sine', f2, delay = 0) { if (!this.c) return; const C = this.c, t = C.currentTime + delay, o = C.createOscillator(), G = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(g, t + .012); G.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(G).connect(this.out); o.start(t); o.stop(t + len); }
  step() { this.burst(700 + Math.random() * 300, 2, .16, .09); if (Math.random() < .5) this.tone(150 + Math.random() * 60, .035, .28, 'sawtooth', 100 + Math.random() * 50); }
  flap() { this.burst(900, 1, .3, .07); } heart() { this.tone(58, .5, .16, 'sine', 40); this.tone(52, .38, .18, 'sine', 36, .19); }
  coo() { this.tone(420, .06, .22, 'sine', 480); this.tone(470, .07, .4, 'sine', 380, .24); }
  slip() { this.burst(500, 1.5, .8, .5, 'bandpass', 1800); } fall() { this.burst(300, .7, .9, 2.2, 'bandpass', 1500); } grab() { this.burst(1400, 1, .4, .08); }
  win() { [392, 494, 587, 784].forEach((f, i) => { this.tone(f, .12, 1.1, 'triangle', null, i * .11); this.tone(f * 2, .03, .8, 'sine', null, i * .11); }); }
}
