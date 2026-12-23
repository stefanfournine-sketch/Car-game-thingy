// Overdrive Bay — Procedural Web Audio Engine (100% Offline, Zero Assets)
(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.initialized = false;
      this.muted = false;
      this.masterGain = null;
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineFilter = null;
      this.engineGain = null;
      this.screechFilter = null;
      this.screechGain = null;
      this.nitroFilter = null;
      this.nitroGain = null;
      this.sirenOsc = null;
      this.sirenGain = null;
      this.sirenPhase = 0;
      this.lastImpactAt = 0;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        const master = ctx.createGain();
        master.gain.value = this.enabled && !this.muted ? 0.55 : 0;
        master.connect(ctx.destination);
        this.masterGain = master;

        // Shared looped white noise buffer for tire screech & nitro roar
        const noiseLen = ctx.sampleRate * 2;
        const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < noiseLen; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        // 1. Engine Synth (dual oscillators through resonant lowpass)
        const engFilter = ctx.createBiquadFilter();
        engFilter.type = 'lowpass';
        engFilter.frequency.value = 260;
        engFilter.Q.value = 3.2;

        const engGain = ctx.createGain();
        engGain.gain.value = 0.001;

        const osc1 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.value = 65;

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.value = 130;

        osc1.connect(engFilter);
        osc2.connect(engFilter);
        engFilter.connect(engGain);
        engGain.connect(master);

        osc1.start();
        osc2.start();

        this.engineOsc1 = osc1;
        this.engineOsc2 = osc2;
        this.engineFilter = engFilter;
        this.engineGain = engGain;

        // 2. Tire Screech / Gravel Skid
        const screechSrc = ctx.createBufferSource();
        screechSrc.buffer = noiseBuf;
        screechSrc.loop = true;

        const screechFilter = ctx.createBiquadFilter();
        screechFilter.type = 'bandpass';
        screechFilter.frequency.value = 1450;
        screechFilter.Q.value = 5.5;

        const screechGain = ctx.createGain();
        screechGain.gain.value = 0;

        screechSrc.connect(screechFilter);
        screechFilter.connect(screechGain);
        screechGain.connect(master);
        screechSrc.start();

        this.screechFilter = screechFilter;
        this.screechGain = screechGain;

        // 3. Nitro Afterburner
        const nitroSrc = ctx.createBufferSource();
        nitroSrc.buffer = noiseBuf;
        nitroSrc.loop = true;

        const nitroFilter = ctx.createBiquadFilter();
        nitroFilter.type = 'bandpass';
        nitroFilter.frequency.value = 520;
        nitroFilter.Q.value = 1.6;

        const nitroGain = ctx.createGain();
        nitroGain.gain.value = 0;

        nitroSrc.connect(nitroFilter);
        nitroFilter.connect(nitroGain);
        nitroGain.connect(master);
        nitroSrc.start();

        this.nitroFilter = nitroFilter;
        this.nitroGain = nitroGain;

        // 4. Police Siren
        const sirenOsc = ctx.createOscillator();
        sirenOsc.type = 'triangle';
        sirenOsc.frequency.value = 720;

        const sirenGain = ctx.createGain();
        sirenGain.gain.value = 0;

        sirenOsc.connect(sirenGain);
        sirenGain.connect(master);
        sirenOsc.start();

        this.sirenOsc = sirenOsc;
        this.sirenGain = sirenGain;

        this.initialized = true;
      } catch (e) {
        // Ignore audio init errors on restricted environments
      }
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
      if (this.masterGain && this.ctx) {
        const target = this.enabled && !this.muted ? 0.55 : 0;
        this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
      }
    }

    setPaused(paused) {
      this.muted = !!paused;
      if (this.masterGain && this.ctx) {
        const target = this.enabled && !this.muted ? 0.55 : 0;
        this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
      }
    }

    updateContinuous(dt, params) {
      if (!this.initialized || !this.ctx || !this.enabled || this.muted) return;
      const now = this.ctx.currentTime;
      const {
        speedRatio = 0,
        throttle = 0,
        enginePitch = 1,
        engineType = 'tuner',
        driftIntensity = 0,
        onDirt = false,
        nitroActive = false,
        airborne = false,
        sirenVolume = 0
      } = params;

      // Simulate 5-gear RPM sawtooth curve so acceleration sounds punchy!
      const clampedSpeed = Math.min(1.35, Math.max(0, speedRatio));
      const gearFloat = clampedSpeed * 4.4;
      const gearFrac = gearFloat - Math.floor(gearFloat);
      const rpm = 0.25 + (clampedSpeed < 0.06 ? clampedSpeed * 4 : (0.35 + gearFrac * 0.65) * (0.65 + clampedSpeed * 0.35));

      const baseHz = engineType === 'v8' ? 48 : engineType === 'hyper' ? 88 : 66;
      const f1 = baseHz * enginePitch * (0.85 + rpm * 1.9 + (nitroActive ? 0.35 : 0));
      const harmonic = engineType === 'v8' ? 1.5 : engineType === 'hyper' ? 2.5 : 2.0;

      this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(f1 * harmonic, now, 0.04);
      this.engineFilter.frequency.setTargetAtTime(220 + rpm * 950 + throttle * 450, now, 0.05);
      const engVol = 0.065 + throttle * 0.07 + clampedSpeed * 0.05;
      this.engineGain.gain.setTargetAtTime(engVol, now, 0.05);

      // Tire screech / off-road gravel skid
      const skid = airborne ? 0 : Math.min(1, Math.max(0, driftIntensity));
      this.screechFilter.frequency.setTargetAtTime(onDirt ? 460 : 1480 + skid * 420, now, 0.04);
      this.screechFilter.Q.setTargetAtTime(onDirt ? 1.4 : 6.0, now, 0.04);
      this.screechGain.gain.setTargetAtTime(skid * (onDirt ? 0.14 : 0.11), now, 0.03);

      // Nitro roar
      this.nitroFilter.frequency.setTargetAtTime(nitroActive ? 680 + clampedSpeed * 320 : 380, now, 0.04);
      this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.19 : 0, now, 0.04);

      // Police siren wail
      if (sirenVolume > 0.01) {
        this.sirenPhase += dt * 3.8;
        const wave = 0.5 + 0.5 * Math.sin(this.sirenPhase);
        this.sirenOsc.frequency.setTargetAtTime(640 + wave * 520, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(Math.min(0.11, sirenVolume * 0.11), now, 0.06);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.06);
      }
    }

    playImpact(intensity = 0.6) {
      if (!this.initialized || !this.ctx || !this.enabled || this.muted) return;
      const nowMs = performance.now();
      if (nowMs - this.lastImpactAt < 110) return;
      this.lastImpactAt = nowMs;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const power = Math.min(1, Math.max(0.2, intensity));

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140 * power + 50, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.18);

      gain.gain.setValueAtTime(0.32 * power, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    playToneSequence(notes, type = 'triangle', vol = 0.18) {
      if (!this.initialized || !this.ctx || !this.enabled || this.muted) return;
      const ctx = this.ctx;
      const start = ctx.currentTime;
      notes.forEach(([freq, delay, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start + delay);
        gain.gain.setValueAtTime(vol, start + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, start + delay + dur);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(start + delay);
        osc.stop(start + delay + dur + 0.02);
      });
    }

    playPickup() {
      this.playToneSequence([[523, 0, 0.08], [659, 0.07, 0.09], [880, 0.14, 0.18]], 'triangle', 0.22);
    }

    playCheckpoint() {
      this.playToneSequence([[660, 0, 0.08], [990, 0.07, 0.14]], 'sine', 0.2);
    }

    playRepair() {
      this.playToneSequence([[440, 0, 0.08], [554, 0.07, 0.08], [659, 0.14, 0.09], [880, 0.21, 0.22]], 'sine', 0.22);
    }

    playJump() {
      if (!this.initialized || !this.ctx || !this.enabled || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.28);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.31);
    }

    playHorn() {
      this.playToneSequence([[349, 0, 0.22], [440, 0, 0.22]], 'sawtooth', 0.1);
    }

    playMissionWin() {
      this.playToneSequence([
        [523, 0, 0.1],
        [659, 0.09, 0.1],
        [784, 0.18, 0.1],
        [1046, 0.27, 0.32]
      ], 'triangle', 0.24);
    }

    playBusted() {
      this.playToneSequence([[380, 0, 0.16], [280, 0.15, 0.18], [190, 0.32, 0.32]], 'sawtooth', 0.18);
    }
  }

  window.OverdriveAudio = new SoundEngine();
})();
