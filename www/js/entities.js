// Overdrive Bay — Progressive Steering Physics, Brake-to-Drift, Rally Dirt Speed & AI
(function () {
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function circleVsRect(cx, cy, r, rx, ry, rw, rh) {
    const closestX = clamp(cx, rx, rx + rw);
    const closestY = clamp(cy, ry, ry + rh);
    const dx = cx - closestX;
    const dy = cy - closestY;
    const distSq = dx * dx + dy * dy;
    if (distSq >= r * r) return null;

    if (distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      return {
        nx: dx / dist,
        ny: dy / dist,
        penetration: r - dist
      };
    }
    const left = cx - rx;
    const right = rx + rw - cx;
    const top = cy - ry;
    const bottom = ry + rh - cy;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { nx: -1, ny: 0, penetration: left + r };
    if (m === right) return { nx: 1, ny: 0, penetration: right + r };
    if (m === top) return { nx: 0, ny: -1, penetration: top + r };
    return { nx: 0, ny: 1, penetration: bottom + r };
  }

  class EffectsManager {
    constructor() {
      this.particles = [];
      this.skids = [];
      this.popups = [];
      this.maxParticles = 320;
      this.maxSkids = 560;
    }

    addParticle(p) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: p.vx || 0,
        vy: p.vy || 0,
        size: p.size || 6,
        grow: p.grow || 0,
        life: p.life || 0.5,
        maxLife: p.life || 0.5,
        color: p.color || '#ffffff',
        alpha: p.alpha !== undefined ? p.alpha : 0.8,
        glow: !!p.glow
      });
    }

    addSkid(x1, y1, x2, y2, color, width = 4.5, alpha = 0.42) {
      if (this.skids.length >= this.maxSkids) {
        this.skids.shift();
      }
      this.skids.push({ x1, y1, x2, y2, color, width, alpha, life: 16 });
    }

    addPopup(x, y, text, color = '#00f5ff', scale = 1) {
      this.popups.push({
        x,
        y,
        text,
        color,
        scale,
        life: 1.35,
        maxLife: 1.35
      });
    }

    spawnSparks(x, y, count = 10, color = '#ffd166') {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 220;
        this.addParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2.5 + Math.random() * 2.5,
          grow: -4,
          life: 0.25 + Math.random() * 0.22,
          color,
          alpha: 1,
          glow: true
        });
      }
    }

    spawnBurst(x, y, color = '#ffbe0b', count = 20) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.2;
        const spd = 70 + Math.random() * 200;
        this.addParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 4 + Math.random() * 4,
          grow: -5,
          life: 0.45 + Math.random() * 0.3,
          color,
          alpha: 1,
          glow: true
        });
      }
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.size = Math.max(0.5, p.size + p.grow * dt);
      }

      for (let i = this.skids.length - 1; i >= 0; i--) {
        this.skids[i].life -= dt;
        if (this.skids[i].life <= 0) {
          this.skids.splice(i, 1);
        }
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt;
        pop.y -= 42 * dt;
        if (pop.life <= 0) {
          this.popups.splice(i, 1);
        }
      }
    }
  }

  class PlayerCar {
    constructor(stats, x, y, angle) {
      this.applyStats(stats);
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.angle = angle;
      this.steerRamp = 0;     // Progressive steering smoothly builds over ~1 second
      this.steerVisual = 0;
      this.z = 0;
      this.vz = 0;
      this.nitro = this.stats.nitroCapacity;
      this.hp = this.stats.hp;
      this.maxHp = this.stats.hp;
      this.nitroActive = false;
      this.braking = false;
      this.drifting = false;
      this.driftIntensity = 0;
      this.surface = 'asphalt';
      this.speed = 0;
      this.speedKmh = 0;
      this.radius = 18;
      this.prevRearL = null;
      this.prevRearR = null;
      this.sirenOn = false;

      // Drift combo state
      this.driftPoints = 0;
      this.driftTimer = 0;
      this.driftMultiplier = 1;

      // Jump tracking
      this.jumpStartX = 0;
      this.jumpStartY = 0;
      this.jumpRampId = null;
      this.jumpRampName = '';
      this.rampCooldown = 0;

      // Water / Respawn safety
      this.lastSafeX = x;
      this.lastSafeY = y;
      this.lastSafeAngle = angle;
      this.wreckTimer = 0;
      this.invulnTimer = 0;
    }

    applyStats(stats) {
      const hpRatio = this.maxHp ? this.hp / this.maxHp : 1;
      this.stats = stats;
      this.maxHp = stats.hp;
      this.hp = Math.max(1, Math.round(stats.hp * clamp(hpRatio, 0.2, 1)));
      this.nitro = Math.min(stats.nitroCapacity, this.nitro !== undefined ? this.nitro : stats.nitroCapacity);
    }

    teleport(x, y, angle) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.z = 0;
      this.vz = 0;
      this.angle = angle;
      this.steerRamp = 0;
      this.steerVisual = 0;
      this.prevRearL = null;
      this.prevRearR = null;
      this.lastSafeX = x;
      this.lastSafeY = y;
      this.lastSafeAngle = angle;
    }

    repairFull() {
      this.hp = this.maxHp;
      this.nitro = this.stats.nitroCapacity;
      this.wreckTimer = 0;
    }

    update(dt, input, world, fx, callbacks) {
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.rampCooldown > 0) this.rampCooldown -= dt;

      if (this.wreckTimer > 0) {
        this.wreckTimer -= dt;
        this.vx *= 0.9;
        this.vy *= 0.9;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.wreckTimer <= 0) {
          this.repairFull();
          this.teleport(this.lastSafeX, this.lastSafeY, this.lastSafeAngle);
          this.invulnTimer = 2.0;
          fx.spawnBurst(this.x, this.y, '#00f5ff', 18);
          callbacks.onRespawn();
        }
        return;
      }

      const s = this.stats;
      const surface = world.getSurface(this.x, this.y);
      this.surface = surface;

      if (this.z <= 0.1 && surface !== 'water') {
        this.lastSafeX = this.x;
        this.lastSafeY = this.y;
        this.lastSafeAngle = this.angle;
      }

      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);

      let forwardSpeed = this.vx * cos + this.vy * sin;
      let lateralSpeed = -this.vx * sin + this.vy * cos;

      const throttle = clamp(input.gas, 0, 1);
      const brakeInput = clamp(input.brake, 0, 1);
      const steerInput = clamp(input.steer, -1, 1);
      const wantNitro = !!input.nitro && this.nitro > 2 && this.z <= 60;

      // Progressive Steering Ramp (~0.3s from 0 to full lock, crisp self-centering on release!)
      if (Math.abs(steerInput) > 0.04) {
        const diff = steerInput - this.steerRamp;
        const crossingZero = (this.steerRamp !== 0 && Math.sign(steerInput) !== Math.sign(this.steerRamp));
        const rate = crossingZero ? 6.5 : 3.33; // ~0.3s to reach full steering lock
        const step = rate * dt;
        if (Math.abs(diff) <= step) {
          this.steerRamp = steerInput;
        } else {
          this.steerRamp += Math.sign(diff) * step;
        }
      } else {
        const centerStep = 6.0 * dt;
        if (Math.abs(this.steerRamp) <= centerStep) {
          this.steerRamp = 0;
        } else {
          this.steerRamp -= Math.sign(this.steerRamp) * centerStep;
        }
      }

      // Smooth curve: quick taps = gentle lane tweaks, 0.3s hold = full lock!
      const absRamp = Math.abs(this.steerRamp);
      const curvedSteer = Math.sign(this.steerRamp) * (0.35 * absRamp + 0.65 * absRamp * absRamp);
      this.steerVisual = this.steerRamp;

      // Brake-to-Drift: pressing Brake at speed while turning initiates a smooth controllable drift!
      const isTurning = Math.abs(steerInput) > 0.1 || absRamp > 0.14;
      const brakeDrift = brakeInput > 0.1 && isTurning && (forwardSpeed > 135 || (Math.abs(lateralSpeed) > 55 && forwardSpeed > 95));
      const handbrake = brakeDrift || !!input.drift;

      this.braking = brakeInput > 0.1 && forwardSpeed > 25;
      this.nitroActive = wantNitro;

      // Surface performance modifiers (Rally car actually gets FASTER & grippier on dirt!)
      let surfaceSpeedMult = 1.0;
      let surfaceAccelMult = 1.0;
      let surfaceGripMult = 1.0;
      if (surface === 'dirt' || surface === 'sand') {
        surfaceSpeedMult = s.offroadFactor;
        surfaceAccelMult = s.offroadFactor >= 1.0 ? 1.12 : Math.max(0.68, s.offroadFactor + 0.12);
        surfaceGripMult = s.offroadGrip !== undefined ? s.offroadGrip : (0.62 + (s.offroadFactor - 0.6) * 0.5);
      } else if (surface === 'grass') {
        surfaceSpeedMult = s.offroadFactor >= 1.0 ? 1.0 : Math.min(0.86, s.offroadFactor + 0.14);
        surfaceAccelMult = s.offroadFactor >= 1.0 ? 1.04 : 0.82;
        surfaceGripMult = s.offroadFactor >= 1.0 ? 0.95 : 0.72;
      }

      const airborne = this.z > 2;
      if (!airborne) {
        const maxSpd = s.maxSpeed * surfaceSpeedMult * (wantNitro ? 1.34 : 1.0);
        if (throttle > 0) {
          forwardSpeed += s.accel * surfaceAccelMult * throttle * dt;
        }
        if (wantNitro) {
          forwardSpeed += s.nitroPower * dt;
          this.nitro = Math.max(0, this.nitro - 26 * dt);
        } else {
          this.nitro = Math.min(s.nitroCapacity, this.nitro + 4.0 * dt);
        }

        if (brakeInput > 0) {
          if (brakeDrift) {
            // Gentle drift-entry speed scrub so you hold momentum through corners instead of stopping!
            forwardSpeed -= 95 * brakeInput * dt;
          } else if (forwardSpeed > 25) {
            forwardSpeed -= s.brake * brakeInput * dt;
            if (forwardSpeed < 0) forwardSpeed = 0;
          } else {
            forwardSpeed -= s.accel * 0.55 * brakeInput * dt;
          }
        }

        if (input.drift && !brakeDrift && forwardSpeed > 110) {
          forwardSpeed -= 110 * dt;
        }

        // Aerodynamic drag & rolling resistance
        const drag = throttle > 0 || wantNitro ? 0.5 : brakeDrift ? 0.45 : 1.12;
        forwardSpeed -= forwardSpeed * drag * dt;
        forwardSpeed = clamp(forwardSpeed, -s.maxSpeed * 0.36, maxSpd);

        // Steering using progressive curvedSteer
        const absF = Math.abs(forwardSpeed);
        if (absF > 8) {
          const speedFactor = clamp(absF / 155, 0.28, 1.0);
          const highSpeedStabilizer = 1 - clamp((absF - 460) / 1450, 0, 0.26);
          const dir = forwardSpeed >= -5 ? 1 : -1;
          const driftTurnBoost = handbrake ? 1.32 : 1.0;
          this.angle += curvedSteer * s.turnRate * speedFactor * highSpeedStabilizer * driftTurnBoost * dir * dt;
        }

        // Lateral grip & drift slide
        const isSlidingHard = handbrake || Math.abs(lateralSpeed) > 95;
        const baseGrip = handbrake ? s.driftGrip : isSlidingHard ? (s.grip + s.driftGrip) * 0.52 : s.grip;
        const effGrip = baseGrip * surfaceGripMult;
        lateralSpeed *= Math.exp(-effGrip * dt);

        // Responsive rear tail kick when brake-drifting into a turn!
        const driftDir = Math.sign(steerInput || this.steerRamp);
        if (handbrake && driftDir !== 0 && forwardSpeed > 110) {
          lateralSpeed -= driftDir * (190 + Math.abs(curvedSteer) * 90) * dt;
        }
      } else {
        this.angle += curvedSteer * 0.7 * dt;
      }

      // Reconstruct world velocity
      const ncos = Math.cos(this.angle);
      const nsin = Math.sin(this.angle);
      this.vx = ncos * forwardSpeed - nsin * lateralSpeed;
      this.vy = nsin * forwardSpeed + ncos * lateralSpeed;

      const prevX = this.x;
      const prevY = this.y;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Jump / vertical physics
      if (this.z > 0 || this.vz > 0) {
        this.vz -= 980 * dt;
        this.z += this.vz * dt;
        if (this.z <= 0) {
          this.z = 0;
          this.vz = 0;
          const distPx = Math.hypot(this.x - this.jumpStartX, this.y - this.jumpStartY);
          const meters = Math.round(distPx / 9.5);
          if (meters >= 12) {
            callbacks.onJumpLand(meters, this.jumpRampId, this.jumpRampName);
          }
          for (let i = 0; i < 10; i++) {
            const a = (Math.PI * 2 * i) / 10;
            fx.addParticle({
              x: this.x + Math.cos(a) * 14,
              y: this.y + Math.sin(a) * 14,
              vx: Math.cos(a) * 75,
              vy: Math.sin(a) * 75,
              size: 7,
              grow: 10,
              life: 0.35,
              color: '#cbd5e1',
              alpha: 0.55
            });
          }
        }
      }

      // Check Stunt Ramps
      if (this.z <= 2 && this.rampCooldown <= 0 && forwardSpeed > 165) {
        for (let i = 0; i < world.ramps.length; i++) {
          const r = world.ramps[i];
          const dx = this.x - r.x;
          const dy = this.y - r.y;
          if (Math.abs(dx) > 130 || Math.abs(dy) > 130) continue;
          const rc = Math.cos(-r.angle);
          const rs = Math.sin(-r.angle);
          const lx = dx * rc - dy * rs;
          const ly = dx * rs + dy * rc;
          if (Math.abs(lx) < r.w * 0.45 && Math.abs(ly) < r.h * 0.48) {
            const align = Math.cos(normalizeAngle(this.angle - r.angle));
            if (align > 0.38) {
              this.vz = r.power * clamp(forwardSpeed / 430, 0.58, 1.38);
              this.z = 3;
              this.jumpStartX = this.x;
              this.jumpStartY = this.y;
              this.jumpRampId = r.id;
              this.jumpRampName = r.name;
              this.rampCooldown = 0.8;
              callbacks.onJumpLaunch(r);
              break;
            }
          }
        }
      }

      // World boundary & water check
      const afterSurface = world.getSurface(this.x, this.y);
      if (afterSurface === 'water' && this.z < 12) {
        for (let i = 0; i < 8; i++) {
          fx.addParticle({
            x: this.x,
            y: this.y,
            vx: (Math.random() - 0.5) * 160,
            vy: (Math.random() - 0.5) * 160,
            size: 7,
            grow: 14,
            life: 0.4,
            color: '#7dd3fc',
            alpha: 0.8
          });
        }
        this.x = this.lastSafeX;
        this.y = this.lastSafeY;
        this.vx *= -0.25;
        this.vy *= -0.25;
        callbacks.onSplash();
      }

      this.x = clamp(this.x, 400, world.WORLD_SIZE - 400);
      this.y = clamp(this.y, 400, world.WORLD_SIZE - 400);

      // Building collisions
      if (this.z < 46) {
        const nearby = world.queryBuildings(this.x, this.y, 52);
        for (let i = 0; i < nearby.length; i++) {
          const b = nearby[i];
          const hit = circleVsRect(this.x, this.y, this.radius, b.x, b.y, b.w, b.h);
          if (hit) {
            this.x += hit.nx * hit.penetration;
            this.y += hit.ny * hit.penetration;
            const vn = this.vx * hit.nx + this.vy * hit.ny;
            if (vn < 0) {
              const impactSpeed = -vn;
              this.vx -= 1.32 * vn * hit.nx;
              this.vy -= 1.32 * vn * hit.ny;
              this.vx *= 0.84;
              this.vy *= 0.84;
              if (impactSpeed > 75) {
                const dmg = Math.round(clamp((impactSpeed - 70) * 0.085, 2, 26));
                this.takeDamage(dmg, callbacks);
                fx.spawnSparks(this.x - hit.nx * this.radius, this.y - hit.ny * this.radius, Math.min(14, Math.round(impactSpeed / 30)));
                callbacks.onImpact(clamp(impactSpeed / 420, 0.25, 1), true);
                if (impactSpeed > 180 && this.driftPoints > 120) {
                  this.driftPoints = 0;
                  this.driftTimer = 0;
                  this.driftMultiplier = 1;
                }
              }
            }
          }
        }
      }

      // Central Plaza Fountain collision
      const f = world.fountain;
      const fdx = this.x - f.x;
      const fdy = this.y - f.y;
      const fdist = Math.hypot(fdx, fdy);
      if (fdist < f.radius + this.radius && this.z < 30) {
        const nx = fdx / (fdist || 1);
        const ny = fdy / (fdist || 1);
        this.x = f.x + nx * (f.radius + this.radius);
        this.y = f.y + ny * (f.radius + this.radius);
        const vn = this.vx * nx + this.vy * ny;
        if (vn < 0) {
          this.vx -= 1.3 * vn * nx;
          this.vy -= 1.3 * vn * ny;
          callbacks.onImpact(0.45, false);
        }
      }

      this.speed = Math.hypot(this.vx, this.vy);
      this.speedKmh = Math.round(this.speed * 0.36);
      const stepDist = Math.hypot(this.x - prevX, this.y - prevY);
      callbacks.onDistance(stepDist);

      // Drift detection, scoring, smoke & skidmarks
      const absLat = Math.abs(lateralSpeed);
      const isDrifting = !airborne && absLat > 75 && forwardSpeed > 125;
      this.drifting = isDrifting;
      this.driftIntensity = airborne ? 0 : clamp((absLat - 55) / 210, 0, 1);

      if (isDrifting) {
        const rate = (absLat * 0.44 + forwardSpeed * 0.14) * this.driftMultiplier;
        this.driftPoints += rate * dt;
        this.driftTimer = 1.5;
        this.driftMultiplier = Math.min(5, 1 + Math.floor(this.driftPoints / 900));
        this.nitro = Math.min(s.nitroCapacity, this.nitro + 14 * dt);
      } else if (this.driftTimer > 0) {
        this.driftTimer -= dt;
        if (this.driftTimer <= 0 && this.driftPoints >= 140) {
          const banked = Math.round(this.driftPoints);
          callbacks.onDriftBanked(banked, this.driftMultiplier);
          this.driftPoints = 0;
          this.driftMultiplier = 1;
        } else if (this.driftTimer <= 0) {
          this.driftPoints = 0;
          this.driftMultiplier = 1;
        }
      }

      // Tire skidmarks & dust/smoke particles
      const rearDist = -s.length * 0.34;
      const halfTrack = s.width * 0.4;
      const rlX = this.x + ncos * rearDist - nsin * (-halfTrack);
      const rlY = this.y + nsin * rearDist + ncos * (-halfTrack);
      const rrX = this.x + ncos * rearDist - nsin * halfTrack;
      const rrY = this.y + nsin * rearDist + ncos * halfTrack;

      const emitSkid = !airborne && (this.driftIntensity > 0.18 || (this.braking && this.speed > 180) || surface === 'dirt' || surface === 'sand');
      if (emitSkid && this.prevRearL && Math.hypot(rlX - this.prevRearL.x, rlY - this.prevRearL.y) < 95) {
        const skidCol = surface === 'sand' ? '#b48a56' : surface === 'dirt' ? '#7c3f1d' : '#0b0f17';
        const skidAlpha = surface === 'dirt' || surface === 'sand' ? 0.32 : clamp(0.18 + this.driftIntensity * 0.4, 0.18, 0.55);
        fx.addSkid(this.prevRearL.x, this.prevRearL.y, rlX, rlY, skidCol, 4.5, skidAlpha);
        fx.addSkid(this.prevRearR.x, this.prevRearR.y, rrX, rrY, skidCol, 4.5, skidAlpha);
      }
      this.prevRearL = airborne ? null : { x: rlX, y: rlY };
      this.prevRearR = airborne ? null : { x: rrX, y: rrY };

      if (!airborne && (this.driftIntensity > 0.2 || ((surface === 'dirt' || surface === 'sand') && this.speed > 150))) {
        const smokeCol = surface === 'sand' ? '#f3d5a5' : surface === 'dirt' ? '#c97b4b' : '#e2e8f0';
        const side = Math.random() < 0.5 ? { x: rlX, y: rlY } : { x: rrX, y: rrY };
        fx.addParticle({
          x: side.x + (Math.random() - 0.5) * 6,
          y: side.y + (Math.random() - 0.5) * 6,
          vx: -this.vx * 0.14 + (Math.random() - 0.5) * 32,
          vy: -this.vy * 0.14 + (Math.random() - 0.5) * 32,
          size: 5 + Math.random() * 5,
          grow: 18,
          life: 0.42 + Math.random() * 0.25,
          color: smokeCol,
          alpha: 0.5
        });
      }

      // Nitro exhaust flames
      if (wantNitro) {
        const exX = this.x - ncos * (s.length * 0.52);
        const exY = this.y - nsin * (s.length * 0.52);
        const flameCol = s.style === 'hyper' ? '#a855f7' : Math.random() < 0.5 ? '#00f5ff' : '#38bdf8';
        fx.addParticle({
          x: exX + (Math.random() - 0.5) * 6,
          y: exY + (Math.random() - 0.5) * 6,
          vx: -ncos * (180 + Math.random() * 90) + this.vx * 0.25,
          vy: -nsin * (180 + Math.random() * 90) + this.vy * 0.25,
          size: 6 + Math.random() * 4,
          grow: -12,
          life: 0.18 + Math.random() * 0.1,
          color: flameCol,
          alpha: 0.95,
          glow: true
        });
      }

      if (this.hp < this.maxHp * 0.35 && Math.random() < 0.35) {
        const hoodX = this.x + ncos * (s.length * 0.34);
        const hoodY = this.y + nsin * (s.length * 0.34);
        fx.addParticle({
          x: hoodX,
          y: hoodY,
          vx: (Math.random() - 0.5) * 28,
          vy: (Math.random() - 0.5) * 28,
          size: 6,
          grow: 14,
          life: 0.5,
          color: this.hp < this.maxHp * 0.18 ? '#334155' : '#94a3b8',
          alpha: 0.65
        });
      }
    }

    takeDamage(amount, callbacks) {
      if (this.invulnTimer > 0 || this.wreckTimer > 0) return;
      this.hp = Math.max(0, this.hp - amount);
      if (this.hp <= 0) {
        this.wreckTimer = 2.0;
        callbacks.onWreck();
      }
    }
  }

  const TRAFFIC_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#eab308', '#ec4899', '#e2e8f0', '#6366f1', '#14b8a6'];

  class TrafficManager {
    constructor(world) {
      this.world = world;
      this.cars = [];
      this.cops = [];
      this.maxTraffic = 28;
      this.sirenBlink = 0;
    }

    spawnTrafficCarNear(px, py) {
      const lanes = this.world.trafficLanes;
      for (let attempt = 0; attempt < 24; attempt++) {
        const lane = lanes[Math.floor(Math.random() * lanes.length)];
        // Quick bounding reject so we find nearby lanes fast on the huge 18000x18000 map!
        const minLX = Math.min(lane.x1, lane.x2) - 1800;
        const maxLX = Math.max(lane.x1, lane.x2) + 1800;
        const minLY = Math.min(lane.y1, lane.y2) - 1800;
        const maxLY = Math.max(lane.y1, lane.y2) + 1800;
        if (px < minLX || px > maxLX || py < minLY || py > maxLY) continue;

        // Project player onto lane segment to pick a nearby point along long boulevards
        const ldx = lane.x2 - lane.x1;
        const ldy = lane.y2 - lane.y1;
        const lenSq = ldx * ldx + ldy * ldy || 1;
        const projT = clamp(((px - lane.x1) * ldx + (py - lane.y1) * ldy) / lenSq, 0.05, 0.95);
        const offsetT = ((Math.random() < 0.5 ? -1 : 1) * (700 + Math.random() * 900)) / Math.sqrt(lenSq);
        const t = clamp(projT + offsetT, 0.04, 0.94);

        const x = lane.x1 + ldx * t;
        const y = lane.y1 + ldy * t;
        const dist = Math.hypot(x - px, y - py);
        if (dist < 620 || dist > 1900) continue;
        if (this.cars.some((c) => Math.hypot(c.x - x, c.y - y) < 120)) continue;

        const angle = Math.atan2(ldy, ldx);
        const isTaxi = Math.random() < 0.2;
        const isVan = !isTaxi && Math.random() < 0.22;
        this.cars.push({
          x,
          y,
          vx: Math.cos(angle) * 160,
          vy: Math.sin(angle) * 160,
          angle,
          lane,
          baseSpeed: isVan ? 148 : 170 + Math.random() * 60,
          width: isVan ? 25 : 22,
          length: isVan ? 50 : 44,
          color: isTaxi ? '#facc15' : TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)],
          isTaxi,
          isVan,
          stunTimer: 0,
          nearMissed: false,
          nearMissPending: false,
          collidedWithPlayer: false,
          radius: 17
        });
        return;
      }
    }

    spawnPoliceNear(px, py, heat) {
      for (let attempt = 0; attempt < 18; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const dist = 800 + Math.random() * 520;
        const x = clamp(px + Math.cos(a) * dist, 1500, this.world.WORLD_SIZE - 1000);
        const y = clamp(py + Math.sin(a) * dist, 1200, this.world.WORLD_SIZE - 1000);
        if (this.world.isOcean(x, y) || this.world.isInLake(x, y) || this.world.pointHitsBuilding(x, y, 28)) continue;
        this.cops.push({
          x,
          y,
          vx: 0,
          vy: 0,
          angle: Math.atan2(py - y, px - x),
          maxSpeed: 425 + heat * 46,
          accel: 465 + heat * 40,
          width: 25,
          length: 51,
          radius: 18,
          hp: 90 + heat * 20,
          stunTimer: 0
        });
        return;
      }
    }

    clearPolice() {
      this.cops.length = 0;
    }

    update(dt, player, heat, chillMode, fx, callbacks) {
      this.sirenBlink += dt * 11;

      while (this.cars.length < this.maxTraffic) {
        const before = this.cars.length;
        this.spawnTrafficCarNear(player.x, player.y);
        if (this.cars.length === before) break;
      }

      for (let i = this.cars.length - 1; i >= 0; i--) {
        const c = this.cars[i];
        const distToPlayer = Math.hypot(c.x - player.x, c.y - player.y);
        if (distToPlayer > 2200) {
          this.cars.splice(i, 1);
          continue;
        }

        if (c.stunTimer > 0) {
          c.stunTimer -= dt;
          c.vx *= Math.exp(-2.8 * dt);
          c.vy *= Math.exp(-2.8 * dt);
          c.x += c.vx * dt;
          c.y += c.vy * dt;
        } else {
          const dx = c.lane.x2 - c.x;
          const dy = c.lane.y2 - c.y;
          const rem = Math.hypot(dx, dy);
          if (rem < 55) {
            this.cars.splice(i, 1);
            continue;
          }
          c.angle = Math.atan2(dy, dx);

          let desiredSpeed = c.baseSpeed;
          const fxDir = Math.cos(c.angle);
          const fyDir = Math.sin(c.angle);
          for (let j = 0; j < this.cars.length; j++) {
            if (i === j) continue;
            const o = this.cars[j];
            const ox = o.x - c.x;
            const oy = o.y - c.y;
            const d = Math.hypot(ox, oy);
            if (d < 115 && ox * fxDir + oy * fyDir > 40) {
              desiredSpeed = 0;
              break;
            }
          }
          if (distToPlayer < 125 && (player.x - c.x) * fxDir + (player.y - c.y) * fyDir > 30) {
            desiredSpeed = Math.min(desiredSpeed, 30);
          }

          const curSpd = Math.hypot(c.vx, c.vy);
          const nextSpd = curSpd + (desiredSpeed - curSpd) * Math.min(1, dt * 4.5);
          c.vx = fxDir * nextSpd;
          c.vy = fyDir * nextSpd;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
        }

        // Verified Near-Miss: arm when passing closely at speed, cancel on any collision/graze, award ONLY after safely clearing!
        const touchDist = c.radius + player.radius + 3;
        if (player.z < 12 && distToPlayer <= touchDist) {
          c.collidedWithPlayer = true;
          c.nearMissPending = false;
        } else if (!c.collidedWithPlayer && !c.nearMissed && player.z < 12) {
          if (player.speed > 260 && distToPlayer < 68 && distToPlayer > touchDist + 4) {
            c.nearMissPending = true;
          } else if (c.nearMissPending && distToPlayer > 78 && player.speed > 180) {
            c.nearMissed = true;
            c.nearMissPending = false;
            callbacks.onNearMiss(c.x, c.y);
          }
        }
        if (distToPlayer > 190) {
          c.nearMissed = false;
          c.nearMissPending = false;
          c.collidedWithPlayer = false;
        }

        if (player.z < 24 && distToPlayer < c.radius + player.radius) {
          c.collidedWithPlayer = true;
          c.nearMissPending = false;
          const nx = (player.x - c.x) / (distToPlayer || 1);
          const ny = (player.y - c.y) / (distToPlayer || 1);
          const overlap = c.radius + player.radius - distToPlayer;
          player.x += nx * overlap * 0.55;
          player.y += ny * overlap * 0.55;
          c.x -= nx * overlap * 0.45;
          c.y -= ny * overlap * 0.45;

          const rvx = player.vx - c.vx;
          const rvy = player.vy - c.vy;
          const relNormal = rvx * nx + rvy * ny;
          if (relNormal < 0) {
            const impulse = -relNormal * 0.85;
            player.vx += nx * impulse * 0.52;
            player.vy += ny * impulse * 0.52;
            c.vx -= nx * impulse * 1.15;
            c.vy -= ny * impulse * 1.15;
            c.stunTimer = 1.6;
            const hitSpd = -relNormal;
            if (hitSpd > 90) {
              fx.spawnSparks((player.x + c.x) * 0.5, (player.y + c.y) * 0.5, 9);
              player.takeDamage(Math.round(clamp(hitSpd * 0.045, 2, 16)), callbacks);
              callbacks.onImpact(clamp(hitSpd / 400, 0.25, 0.9), false);
              if (hitSpd > 160 && !chillMode) {
                callbacks.onTrafficHit(hitSpd);
              }
            }
          }
        }
      }

      // Police AI Pursuit
      const desiredCops = chillMode || heat <= 0 ? 0 : Math.min(5, heat + (heat >= 3 ? 1 : 0));
      if (desiredCops === 0 && this.cops.length > 0) {
        this.cops.length = 0;
      }
      if (this.cops.length < desiredCops && Math.random() < dt * 0.9) {
        this.spawnPoliceNear(player.x, player.y, heat);
      }

      let nearestCopDist = Infinity;
      for (let i = this.cops.length - 1; i >= 0; i--) {
        const cop = this.cops[i];
        const dx = player.x - cop.x;
        const dy = player.y - cop.y;
        const dist = Math.hypot(dx, dy);
        if (dist < nearestCopDist) nearestCopDist = dist;

        if (dist > 2400) {
          this.cops.splice(i, 1);
          continue;
        }

        if (cop.stunTimer > 0) {
          cop.stunTimer -= dt;
          cop.vx *= Math.exp(-3.2 * dt);
          cop.vy *= Math.exp(-3.2 * dt);
          cop.x += cop.vx * dt;
          cop.y += cop.vy * dt;
        } else {
          const leadT = clamp(dist / 900, 0, 0.65);
          const tx = player.x + player.vx * leadT;
          const ty = player.y + player.vy * leadT;
          let desiredAngle = Math.atan2(ty - cop.y, tx - cop.x);

          const aheadX = cop.x + Math.cos(cop.angle) * 65;
          const aheadY = cop.y + Math.sin(cop.angle) * 65;
          if (this.world.pointHitsBuilding(aheadX, aheadY, 16) || this.world.isOcean(aheadX, aheadY)) {
            desiredAngle += 1.25;
          }

          const diff = normalizeAngle(desiredAngle - cop.angle);
          cop.angle += clamp(diff, -3.4 * dt, 3.4 * dt);

          const cos = Math.cos(cop.angle);
          const sin = Math.sin(cop.angle);
          let fwd = cop.vx * cos + cop.vy * sin;
          let lat = -cop.vx * sin + cop.vy * cos;

          fwd = Math.min(cop.maxSpeed, fwd + cop.accel * dt);
          lat *= Math.exp(-5.5 * dt);

          cop.vx = cos * fwd - sin * lat;
          cop.vy = sin * fwd + cos * lat;
          cop.x += cop.vx * dt;
          cop.y += cop.vy * dt;
        }

        const bList = this.world.queryBuildings(cop.x, cop.y, 40);
        for (let bIdx = 0; bIdx < bList.length; bIdx++) {
          const b = bList[bIdx];
          const hit = circleVsRect(cop.x, cop.y, cop.radius, b.x, b.y, b.w, b.h);
          if (hit) {
            cop.x += hit.nx * hit.penetration;
            cop.y += hit.ny * hit.penetration;
            cop.vx *= 0.65;
            cop.vy *= 0.65;
          }
        }

        if (player.z < 24 && dist < cop.radius + player.radius) {
          const nx = (player.x - cop.x) / (dist || 1);
          const ny = (player.y - cop.y) / (dist || 1);
          const overlap = cop.radius + player.radius - dist;
          player.x += nx * overlap * 0.55;
          player.y += ny * overlap * 0.55;
          cop.x -= nx * overlap * 0.45;
          cop.y -= ny * overlap * 0.45;

          const rvx = player.vx - cop.vx;
          const rvy = player.vy - cop.vy;
          const relN = rvx * nx + rvy * ny;
          if (relN < 0) {
            const imp = -relN * 0.9;
            player.vx += nx * imp * 0.55;
            player.vy += ny * imp * 0.55;
            cop.vx -= nx * imp * 0.95;
            cop.vy -= ny * imp * 0.95;
            if (-relN > 100) {
              fx.spawnSparks((player.x + cop.x) * 0.5, (player.y + cop.y) * 0.5, 10);
              player.takeDamage(Math.round(clamp(-relN * 0.055, 3, 20)), callbacks);
              callbacks.onImpact(clamp(-relN / 420, 0.3, 1), false);
              if (player.speed > 340 && player.nitroActive) {
                cop.hp -= 65;
                cop.stunTimer = 1.4;
                if (cop.hp <= 0) {
                  fx.spawnBurst(cop.x, cop.y, '#ff4d6d', 22);
                  this.cops.splice(i, 1);
                  callbacks.onCopTakedown(cop.x, cop.y);
                  continue;
                }
              }
            }
          }
        }
      }

      return nearestCopDist;
    }
  }

  window.OverdriveEntities = {
    EffectsManager,
    PlayerCar,
    TrafficManager,
    clamp,
    normalizeAngle
  };
})();
