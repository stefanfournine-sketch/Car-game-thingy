// Overdrive Bay v1.2 — Infinite Highway Mode (7 Biomes incl. Snowy Spruce, Traffic & 2000 km/h Top Speed Sliders)
(function () {
  const Ent = window.OverdriveEntities;

  const HIGHWAY_HALF_W = 190;   // 4 lanes x 95px = 380px road
  const SHOULDER_HALF_W = 232;  // Guardrails at x = -232 and +232
  const LANES = [-142.5, -47.5, 47.5, 142.5];
  const CHUNK_LEN = 320;
  const BIOME_CYCLE_METERS = 1500; // Auto-switch biome every 1.5 km

  const BIOMES = [
    { id: 'city',     name: 'Metro City',          sub: 'Neon Skyscrapers & Boulevard Lights', ground: '#273041', road: '#1f2937', grip: 1.0,  snow: false },
    { id: 'rural',    name: 'Cloverdale Rural',    sub: 'Golden Fields, Red Barns & Pastures', ground: '#4c773a', road: '#262f3b', grip: 1.0,  snow: false },
    { id: 'beach',    name: 'Sunset Coast',        sub: 'Ocean Surf, Palms & Golden Sand',     ground: '#eab676', road: '#222c3a', grip: 1.0,  snow: false },
    { id: 'pinewood', name: 'Pinewood Forest',     sub: 'Alpine Pines & Mountain Highway',     ground: '#2d5a3e', road: '#1e2530', grip: 1.0,  snow: false },
    { id: 'snow',     name: 'Snowy Spruce Forest', sub: 'Icy Highway & Falling Snow',          ground: '#dce9f5', road: '#30445a', grip: 0.72, snow: true  },
    { id: 'canyon',   name: 'Redrock Canyon',      sub: 'Desert Sandstone Mesas & Dust',       ground: '#b45a30', road: '#2b2827', grip: 0.96, snow: false },
    { id: 'harbor',   name: 'Harbor Docks',        sub: 'Shipping Containers & Industrial Port', ground: '#475569', road: '#1f2937', grip: 1.0,  snow: false }
  ];

  const TRAFFIC_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#eab308', '#ec4899', '#e2e8f0', '#6366f1', '#14b8a6'];

  function getBiomeDef(id) {
    return BIOMES.find((b) => b.id === id) || BIOMES[0];
  }

  class InfiniteHighway {
    constructor(renderer) {
      this.renderer = renderer;
      this.chunks = [];
      this.nextChunkIndex = 0;
      this.traffic = [];
      this.snowflakes = [];
      this.speedLines = [];
      this.fx = new Ent.EffectsManager();

      this.biomeSetting = 'auto';   // 'auto' or specific biome id
      this.trafficDensity = 70;     // 0..200 (%)
      this.topSpeedKmh = 450;       // 200..2000 km/h

      this.currentBiomeId = 'city';
      this.autoBiomeIdx = 0;
      this.nextBiomeSwitchMeters = BIOME_CYCLE_METERS;
      this.snowAlpha = 0;

      // Player state in Highway coords (driving North along -Y!)
      this.player = {
        x: 47.5,
        y: 0,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2, // Straight North (-Y)
        steerRamp: 0,
        steerVisual: 0,
        speed: 0,
        speedKmh: 0,
        z: 0,
        nitro: 100,
        hp: 100,
        maxHp: 100,
        nitroActive: false,
        braking: false,
        drifting: false,
        driftIntensity: 0,
        sirenOn: false,
        invulnTimer: 0,
        radius: 17,
        stats: null,
        prevRearL: null,
        prevRearR: null
      };

      this.distanceMeters = 0;
      this.distanceCashAccum = 0;
      this.nearMissCombo = 0;
      this.nearMissComboTimer = 0;
      this.sessionTopSpeed = 0;
      this.sirenBlink = 0;
      this.spawnCooldown = 0;
      this.camX = 0;
      this.camY = 0;
      this.zoom = 0.92;
      this.shake = 0;

      // Pre-create snow particles & speed lines (viewport-space)
      for (let i = 0; i < 130; i++) {
        this.snowflakes.push({
          x: Math.random(),
          y: Math.random(),
          r: 1.2 + Math.random() * 2.8,
          vy: 0.22 + Math.random() * 0.45,
          vx: -0.08 - Math.random() * 0.14,
          phase: Math.random() * Math.PI * 2
        });
      }
      for (let i = 0; i < 28; i++) {
        this.speedLines.push({
          x: Math.random(),
          y: Math.random(),
          len: 0.08 + Math.random() * 0.16,
          speed: 1.4 + Math.random() * 1.4
        });
      }
    }

    configure(opts) {
      if (opts.biomeSetting !== undefined) {
        const changed = this.biomeSetting !== opts.biomeSetting;
        this.biomeSetting = opts.biomeSetting;
        if (changed && this.biomeSetting !== 'auto') {
          this.currentBiomeId = this.biomeSetting;
          // Refresh upcoming chunks immediately so choosing a biome feels instant!
          for (let i = 0; i < this.chunks.length; i++) {
            if (this.chunks[i].yEnd < this.player.y + 400) {
              this.chunks[i] = this.buildChunk(this.chunks[i].index, this.biomeSetting);
            }
          }
        }
      }
      if (opts.trafficDensity !== undefined) {
        this.trafficDensity = Ent.clamp(opts.trafficDensity, 0, 200);
        if (this.trafficDensity === 0) this.traffic.length = 0;
      }
      if (opts.topSpeedKmh !== undefined) {
        this.topSpeedKmh = Ent.clamp(opts.topSpeedKmh, 50, 2000);
      }
    }

    syncCarStats(stats) {
      const p = this.player;
      p.stats = stats;
      p.maxHp = stats.hp;
      p.hp = stats.hp;
      p.nitro = stats.nitroCapacity;
    }

    reset(stats, opts) {
      this.syncCarStats(stats);
      if (opts) this.configure(opts);

      const p = this.player;
      p.x = 47.5;
      p.y = 0;
      p.vx = 0;
      const startSpd = Math.min(120, this.topSpeedKmh / 0.36);
      p.vy = -startSpd;
      p.angle = -Math.PI / 2;
      p.steerRamp = 0;
      p.steerVisual = 0;
      p.speed = startSpd;
      p.speedKmh = Math.round(startSpd * 0.36);
      p.invulnTimer = 1.0;
      p.prevRearL = null;
      p.prevRearR = null;

      this.distanceMeters = 0;
      this.distanceCashAccum = 0;
      this.nearMissCombo = 0;
      this.nearMissComboTimer = 0;
      this.sessionTopSpeed = 0;
      this.traffic.length = 0;
      this.fx = new Ent.EffectsManager();

      this.autoBiomeIdx = 0;
      this.nextBiomeSwitchMeters = BIOME_CYCLE_METERS;
      this.currentBiomeId = this.biomeSetting === 'auto' ? BIOMES[0].id : this.biomeSetting;
      this.snowAlpha = this.currentBiomeId === 'snow' ? 1 : 0;

      // Build initial highway chunks spanning behind and far ahead
      this.chunks = [];
      this.nextChunkIndex = -3;
      this.ensureChunks();

      this.camX = p.x * 0.35;
      this.camY = p.y - 110;
      this.shake = 0;
    }

    getSpawnBiomeId() {
      if (this.biomeSetting !== 'auto') return this.biomeSetting;
      return BIOMES[this.autoBiomeIdx % BIOMES.length].id;
    }

    buildChunk(index, forcedBiomeId) {
      // Chunk covers world y from yStart (south) to yEnd (north)
      const yStart = -index * CHUNK_LEN;
      const yEnd = yStart - CHUNK_LEN;
      const biomeId = forcedBiomeId || this.getSpawnBiomeId();

      // Deterministic pseudo-random per chunk index
      let s = ((index * 73856093) ^ 0x5f3759df) >>> 0;
      const rand = () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };

      const buildings = [];
      const trees = [];
      const fields = [];
      const umbrellas = [];
      const icePatches = [];

      // Populate biome-specific roadside scenery on left (x < -270) and right (x > 270)!
      if (biomeId === 'city') {
        const dtPalettes = [
          { wall: '#1e293b', roof: '#334155', winStyle: 'glass', accent: '#38bdf8' },
          { wall: '#283044', roof: '#3b465e', winStyle: 'office', accent: '#f472b6' },
          { wall: '#2a2638', roof: '#3e3852', winStyle: 'apartment', accent: '#fbbf24' },
          { wall: '#1f333a', roof: '#2d4952', winStyle: 'glass', accent: '#34d399' }
        ];
        for (const side of [-1, 1]) {
          const w = 135 + rand() * 80;
          const h = 210 + rand() * 75;
          const x = side < 0 ? -270 - w - rand() * 45 : 270 + rand() * 45;
          const y = yEnd + 20 + rand() * 25;
          const pal = dtPalettes[Math.floor(rand() * dtPalettes.length)];
          const height = 85 + rand() * 115;
          buildings.push({
            x, y, w, h, height,
            wallColor: pal.wall,
            roofColor: pal.roof,
            winStyle: pal.winStyle,
            floors: Math.max(3, Math.min(8, Math.round(height / 24))),
            winSeed: Math.floor(rand() * 9999),
            neon: rand() < 0.5 ? pal.accent : null,
            style: 'city'
          });
        }
      } else if (biomeId === 'rural') {
        const fieldCols = [
          { color: '#a3b844', stripe: '#8ea335' },
          { color: '#d4a74a', stripe: '#c09338' },
          { color: '#6b8e3d', stripe: '#5b7a32' }
        ];
        for (const side of [-1, 1]) {
          const fc = fieldCols[Math.floor(rand() * fieldCols.length)];
          const fx = side < 0 ? -920 : 275;
          fields.push({ x: fx, y: yEnd + 14, w: 630, h: CHUNK_LEN - 28, color: fc.color, stripe: fc.stripe });
          if (rand() < 0.42) {
            const isBarn = rand() < 0.55;
            const bw = isBarn ? 130 : 100;
            const bh = isBarn ? 95 : 82;
            buildings.push({
              x: side < 0 ? -310 - bw - rand() * 90 : 310 + rand() * 90,
              y: yEnd + 60 + rand() * 110,
              w: bw, h: bh,
              height: isBarn ? 44 : 34,
              wallColor: isBarn ? '#991b1b' : '#d6cfc2',
              roofColor: isBarn ? '#b91c1c' : '#78350f',
              winStyle: isBarn ? 'barn' : 'cottage',
              floors: 2,
              winSeed: Math.floor(rand() * 9999),
              neon: null,
              style: isBarn ? 'barn' : 'cottage'
            });
          }
          for (let k = 0; k < 3; k++) {
            trees.push({
              x: side < 0 ? -275 - rand() * 340 : 275 + rand() * 340,
              y: yEnd + rand() * CHUNK_LEN,
              kind: 'oak',
              radius: 26 + rand() * 14,
              rot: rand() * Math.PI * 2,
              height: 36
            });
          }
        }
      } else if (biomeId === 'beach') {
        // Left side: golden sand -> turquoise ocean; Right side: palms & resorts!
        for (let k = 0; k < 3; k++) {
          trees.push({
            x: -265 - rand() * 110,
            y: yEnd + rand() * CHUNK_LEN,
            kind: 'palm',
            radius: 26 + rand() * 12,
            rot: rand() * Math.PI * 2,
            height: 44
          });
          trees.push({
            x: 265 + rand() * 140,
            y: yEnd + rand() * CHUNK_LEN,
            kind: 'palm',
            radius: 26 + rand() * 12,
            rot: rand() * Math.PI * 2,
            height: 44
          });
        }
        const uCols = ['#ff4d6d', '#00d4ff', '#ffd166', '#a855f7'];
        umbrellas.push({
          x: -340 - rand() * 90,
          y: yEnd + 70 + rand() * 180,
          color: uCols[Math.floor(rand() * uCols.length)]
        });
        if (rand() < 0.55) {
          buildings.push({
            x: 360 + rand() * 70,
            y: yEnd + 35 + rand() * 45,
            w: 150 + rand() * 60,
            h: 140 + rand() * 70,
            height: 62 + rand() * 44,
            wallColor: '#cbd5e1',
            roofColor: rand() < 0.5 ? '#fb7185' : '#38bdf8',
            winStyle: 'apartment',
            floors: 4,
            winSeed: Math.floor(rand() * 9999),
            neon: null,
            style: 'resort'
          });
        }
      } else if (biomeId === 'pinewood') {
        for (const side of [-1, 1]) {
          for (let k = 0; k < 6; k++) {
            trees.push({
              x: side < 0 ? -275 - rand() * 440 : 275 + rand() * 440,
              y: yEnd + rand() * CHUNK_LEN,
              kind: 'pine',
              radius: 28 + rand() * 18,
              rot: rand() * Math.PI * 2,
              height: 48
            });
          }
        }
      } else if (biomeId === 'snow') {
        // Snowy Spruce Forest + Frost Ice Patches + Cozy Ski Cabins!
        for (const side of [-1, 1]) {
          for (let k = 0; k < 6; k++) {
            trees.push({
              x: side < 0 ? -275 - rand() * 460 : 275 + rand() * 460,
              y: yEnd + rand() * CHUNK_LEN,
              kind: 'spruce_snow',
              radius: 26 + rand() * 18,
              rot: rand() * Math.PI * 2,
              height: 50
            });
          }
          if (rand() < 0.34) {
            const bw = 115;
            const bh = 90;
            buildings.push({
              x: side < 0 ? -320 - bw - rand() * 110 : 320 + rand() * 110,
              y: yEnd + 70 + rand() * 110,
              w: bw, h: bh,
              height: 36,
              wallColor: '#6b4423',
              roofColor: '#f1f5f9',
              winStyle: 'cottage',
              floors: 2,
              winSeed: Math.floor(rand() * 9999),
              neon: null,
              style: 'cabin'
            });
          }
        }
        // Subtle shimmering ice patches on highway lanes
        if (rand() < 0.7) {
          icePatches.push({
            x: -145 + rand() * 290,
            y: yEnd + 60 + rand() * 200,
            rx: 46 + rand() * 44,
            ry: 70 + rand() * 65
          });
        }
      } else if (biomeId === 'canyon') {
        for (const side of [-1, 1]) {
          if (rand() < 0.72) {
            const mw = 140 + rand() * 140;
            const mh = 150 + rand() * 110;
            buildings.push({
              x: side < 0 ? -295 - mw - rand() * 80 : 295 + rand() * 80,
              y: yEnd + 25 + rand() * 65,
              w: mw, h: mh,
              height: 60 + rand() * 95,
              wallColor: '#9a3412',
              roofColor: '#c2410c',
              winStyle: 'none',
              floors: 0,
              winSeed: 0,
              neon: null,
              style: 'mesa'
            });
          }
          for (let k = 0; k < 3; k++) {
            trees.push({
              x: side < 0 ? -265 - rand() * 260 : 265 + rand() * 260,
              y: yEnd + rand() * CHUNK_LEN,
              kind: 'cactus',
              radius: 14,
              rot: 0,
              height: 22
            });
          }
        }
      } else if (biomeId === 'harbor') {
        const cCols = [
          { wall: '#b91c1c', roof: '#ef4444' },
          { wall: '#1d4ed8', roof: '#3b82f6' },
          { wall: '#c2410c', roof: '#f97316' },
          { wall: '#047857', roof: '#10b981' },
          { wall: '#a16207', roof: '#eab308' }
        ];
        for (const side of [-1, 1]) {
          for (let row = 0; row < 2; row++) {
            const colSet = cCols[Math.floor(rand() * cCols.length)];
            const cw = 74;
            const ch = 128;
            buildings.push({
              x: side < 0 ? -290 - cw - row * 95 : 290 + row * 95,
              y: yEnd + 28 + rand() * 120,
              w: cw, h: ch,
              height: 38 + (rand() < 0.5 ? 24 : 0),
              wallColor: colSet.wall,
              roofColor: colSet.roof,
              winStyle: 'none',
              floors: 0,
              winSeed: 0,
              neon: null,
              style: 'container'
            });
          }
        }
      }

      return {
        index,
        yStart,
        yEnd,
        biomeId,
        hasLamps: biomeId === 'city' || biomeId === 'harbor' || biomeId === 'beach' || (index % 2 === 0),
        buildings,
        trees,
        fields,
        umbrellas,
        icePatches
      };
    }

    ensureChunks() {
      const p = this.player;
      // Look far ahead when driving at 1000-2000 km/h!
      const lookAheadDist = 2600 + Math.min(2800, p.speedKmh * 1.4);
      const targetNorthY = p.y - lookAheadDist;
      const cullSouthY = p.y + 1100;

      while (this.chunks.length > 0 && this.chunks[0].yEnd > cullSouthY) {
        this.chunks.shift();
      }

      while (this.chunks.length === 0 || this.chunks[this.chunks.length - 1].yEnd > targetNorthY) {
        const chunk = this.buildChunk(this.nextChunkIndex++);
        this.chunks.push(chunk);
      }
    }

    getBiomeAtY(y) {
      for (let i = 0; i < this.chunks.length; i++) {
        const ch = this.chunks[i];
        if (y <= ch.yStart && y >= ch.yEnd) return ch.biomeId;
      }
      return this.currentBiomeId;
    }

    spawnHighwayTraffic() {
      if (this.trafficDensity <= 0) return;
      const p = this.player;
      const maxCars = Math.round((this.trafficDensity / 100) * 16); // Up to 32 cars at 200%!
      if (this.traffic.length >= maxCars) return;

      const spawnAhead = 1200 + Math.min(2200, p.speedKmh * 1.1) + Math.random() * 900;
      const y = p.y - spawnAhead;

      // Guarantee at least 1 open lane at this Y band so 4 cars NEVER form an impossible wall!
      const blockedLanes = new Set();
      for (let i = 0; i < this.traffic.length; i++) {
        if (Math.abs(this.traffic[i].y - y) < 280) {
          blockedLanes.add(this.traffic[i].laneIdx);
        }
      }
      if (blockedLanes.size >= 3) return;

      const openLanes = [0, 1, 2, 3].filter((l) => !blockedLanes.has(l));
      const laneIdx = openLanes[Math.floor(Math.random() * openLanes.length)];
      const laneX = LANES[laneIdx];

      // Avoid spawning right on top of another car in the same lane
      for (let i = 0; i < this.traffic.length; i++) {
        if (this.traffic[i].laneIdx === laneIdx && Math.abs(this.traffic[i].y - y) < 220) return;
      }

      // Stagger lane speeds (outer lanes slower, inner/left lanes faster!)
      const laneSpeeds = [340, 290, 240, 200]; // px/s (~72 to ~122 km/h)
      const isTaxi = Math.random() < 0.16;
      const isVan = !isTaxi && Math.random() < 0.22;
      const baseSpeed = laneSpeeds[laneIdx] + Math.random() * 65;

      this.traffic.push({
        x: laneX,
        y,
        vx: 0,
        vy: -baseSpeed,
        angle: -Math.PI / 2,
        laneIdx,
        baseSpeed,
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
    }

    update(dt, input, callbacks) {
      const p = this.player;
      const s = p.stats;
      this.sirenBlink += dt * 11;
      if (p.invulnTimer > 0) p.invulnTimer -= dt;

      // Determine active biome right under the player
      const underBiomeId = this.getBiomeAtY(p.y);
      if (underBiomeId !== this.currentBiomeId) {
        this.currentBiomeId = underBiomeId;
        const bDef = getBiomeDef(underBiomeId);
        callbacks.onBiomeChange(bDef);
      }
      const biomeDef = getBiomeDef(this.currentBiomeId);

      // Smooth falling snow fade in/out when entering/exiting Snowy Spruce Forest!
      const targetSnow = biomeDef.snow ? 1 : 0;
      this.snowAlpha += (targetSnow - this.snowAlpha) * Math.min(1, dt * 2.4);

      // Auto-cycle biome trigger every BIOME_CYCLE_METERS
      if (this.biomeSetting === 'auto' && this.distanceMeters >= this.nextBiomeSwitchMeters) {
        this.autoBiomeIdx = (this.autoBiomeIdx + 1) % BIOMES.length;
        this.nextBiomeSwitchMeters += BIOME_CYCLE_METERS;
      }

      // ---- Physics with Top Speed Slider (up to 2000 km/h) & Speed-Scaled Steering! ----
      const throttle = Ent.clamp(input.gas, 0, 1);
      const brakeInput = Ent.clamp(input.brake, 0, 1);
      const steerInput = Ent.clamp(input.steer, -1, 1);
      const wantNitro = !!input.nitro && p.nitro > 2;

      const curKmh = p.speedKmh;

      // Speed-scaled steering ramp:
      // The faster you go, the slower steering ramps up & the gentler max steering sensitivity becomes!
      // At 0-200 km/h: ~0.30s to full lock; at 1000 km/h: ~0.85s; at 2000 km/h: ~1.40s!
      const rampDuration = 0.30 + Ent.clamp(curKmh / 1800, 0, 1.15);
      const rampRate = 1.0 / rampDuration;
      if (Math.abs(steerInput) > 0.04) {
        const diff = steerInput - p.steerRamp;
        const crossingZero = (p.steerRamp !== 0 && Math.sign(steerInput) !== Math.sign(p.steerRamp));
        const step = (crossingZero ? rampRate * 2.2 : rampRate) * dt;
        if (Math.abs(diff) <= step) p.steerRamp = steerInput;
        else p.steerRamp += Math.sign(diff) * step;
      } else {
        const centerRate = 5.6 / (1 + curKmh / 1400);
        const step = centerRate * dt;
        if (Math.abs(p.steerRamp) <= step) p.steerRamp = 0;
        else p.steerRamp -= Math.sign(p.steerRamp) * step;
      }

      const absRamp = Math.abs(p.steerRamp);
      const curvedSteer = Math.sign(p.steerRamp) * (0.28 * absRamp + 0.72 * absRamp * absRamp);
      p.steerVisual = p.steerRamp;

      const cos = Math.cos(p.angle);
      const sin = Math.sin(p.angle);
      let forwardSpeed = p.vx * cos + p.vy * sin;
      let lateralSpeed = -p.vx * sin + p.vy * cos;

      // Scale top speed & acceleration smoothly to match the Top Speed Slider (200..2000 km/h!)
      const sliderMaxPx = this.topSpeedKmh / 0.36;
      const effectiveMaxSpd = sliderMaxPx * (wantNitro ? 1.18 : 1.0);
      const speedRatioToStock = Math.max(1.0, sliderMaxPx / s.maxSpeed);
      const scaledAccel = s.accel * Math.pow(speedRatioToStock, 0.82);
      const scaledBrake = s.brake * Math.pow(speedRatioToStock, 0.65);

      const isTurning = Math.abs(steerInput) > 0.1 || absRamp > 0.16;
      const brakeDrift = brakeInput > 0.1 && isTurning && forwardSpeed > 150;
      const handbrake = brakeDrift || !!input.drift;

      p.braking = brakeInput > 0.1 && forwardSpeed > 25;
      p.nitroActive = wantNitro;

      if (throttle > 0) {
        forwardSpeed += scaledAccel * throttle * dt;
      }
      if (wantNitro) {
        forwardSpeed += (s.nitroPower * Math.pow(speedRatioToStock, 0.75)) * dt;
        p.nitro = Math.max(0, p.nitro - 24 * dt);
      } else {
        p.nitro = Math.min(s.nitroCapacity, p.nitro + 5.5 * dt);
      }

      if (brakeInput > 0) {
        if (brakeDrift) {
          forwardSpeed -= (115 * Math.pow(speedRatioToStock, 0.45)) * brakeInput * dt;
        } else if (forwardSpeed > 25) {
          forwardSpeed -= scaledBrake * brakeInput * dt;
          if (forwardSpeed < 0) forwardSpeed = 0;
        } else {
          forwardSpeed -= s.accel * 0.45 * brakeInput * dt;
        }
      }

      // Gentle highway drag (proportional so you smoothly cruise up to 2000 km/h!)
      const drag = throttle > 0 || wantNitro ? 0.24 : 0.72;
      forwardSpeed -= forwardSpeed * drag * dt;
      forwardSpeed = Ent.clamp(forwardSpeed, -220, effectiveMaxSpd);

      // Speed-scaled heading turn rate: slower, smoother lane changes at 500..2000 km/h!
      const absF = Math.abs(forwardSpeed);
      if (absF > 8) {
        const speedFactor = Ent.clamp(absF / 150, 0.25, 1.0);
        // Stronger high-speed damping so steering feels rock-solid even at 2000 km/h!
        const highSpeedDamp = 1.0 / (1.0 + curKmh / 340);
        const dir = forwardSpeed >= -5 ? 1 : -1;
        const driftBoost = handbrake ? 1.25 : 1.0;
        p.angle += curvedSteer * s.turnRate * speedFactor * highSpeedDamp * driftBoost * dir * dt;
      }

      // Gentle self-alignment toward North (-PI/2) at high speed when not steering, plus safe max highway angle clamp!
      const north = -Math.PI / 2;
      let relAngle = Ent.normalizeAngle(p.angle - north);
      const maxRelAngle = Math.max(0.16, 0.85 / (1.0 + curKmh / 420));
      if (Math.abs(steerInput) < 0.05 && forwardSpeed > 180) {
        relAngle *= Math.exp(-(2.4 + curKmh / 500) * dt);
      }
      relAngle = Ent.clamp(relAngle, -maxRelAngle, maxRelAngle);
      p.angle = north + relAngle;

      // Lateral grip (Snowy Spruce Forest is slightly icy!)
      const baseGrip = handbrake ? s.driftGrip : s.grip;
      const effGrip = baseGrip * biomeDef.grip;
      lateralSpeed *= Math.exp(-effGrip * dt);

      const driftDir = Math.sign(steerInput || p.steerRamp);
      if (handbrake && driftDir !== 0 && forwardSpeed > 130) {
        lateralSpeed -= driftDir * (160 / (1 + curKmh / 700)) * dt;
      }

      const ncos = Math.cos(p.angle);
      const nsin = Math.sin(p.angle);
      p.vx = ncos * forwardSpeed - nsin * lateralSpeed;
      p.vy = nsin * forwardSpeed + ncos * lateralSpeed;

      const prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Guardrail collision on Left & Right shoulders (slides cleanly with sparks!)
      const railLimit = SHOULDER_HALF_W - p.radius;
      if (p.x < -railLimit) {
        p.x = -railLimit;
        if (p.vx < -45) {
          this.fx.spawnSparks(-SHOULDER_HALF_W, p.y, 8, '#ffd166');
          callbacks.onImpact(Ent.clamp(Math.abs(p.vx) / 300, 0.2, 0.7));
          this.shake = Math.min(10, Math.abs(p.vx) * 0.025);
        }
        p.vx = Math.abs(p.vx) * 0.25;
        p.angle = north + Math.max(0, Ent.normalizeAngle(p.angle - north));
      } else if (p.x > railLimit) {
        p.x = railLimit;
        if (p.vx > 45) {
          this.fx.spawnSparks(SHOULDER_HALF_W, p.y, 8, '#ffd166');
          callbacks.onImpact(Ent.clamp(Math.abs(p.vx) / 300, 0.2, 0.7));
          this.shake = Math.min(10, Math.abs(p.vx) * 0.025);
        }
        p.vx = -Math.abs(p.vx) * 0.25;
        p.angle = north + Math.min(0, Ent.normalizeAngle(p.angle - north));
      }

      p.speed = Math.hypot(p.vx, p.vy);
      p.speedKmh = Math.round(p.speed * 0.36);
      if (p.speedKmh > this.sessionTopSpeed) this.sessionTopSpeed = p.speedKmh;

      const movedNorthPx = Math.max(0, prevY - p.y);
      const movedMeters = movedNorthPx / 9.5;
      this.distanceMeters += movedMeters;
      callbacks.onDistance(movedNorthPx, p.speedKmh);

      // Earn steady cash for high-speed distance!
      if (p.speedKmh >= 160) {
        this.distanceCashAccum += movedMeters * (0.04 + Math.min(0.2, p.speedKmh / 4000));
        if (this.distanceCashAccum >= 25) {
          const payout = Math.floor(this.distanceCashAccum);
          this.distanceCashAccum -= payout;
          callbacks.onCash(payout);
        }
      }

      // Drift intensity & skidmarks / tire snow spray
      const absLat = Math.abs(lateralSpeed);
      p.driftIntensity = Ent.clamp((absLat - 55) / 210, 0, 1);
      p.drifting = absLat > 75 && forwardSpeed > 130;

      const rearDist = -s.length * 0.34;
      const halfTrack = s.width * 0.4;
      const rlX = p.x + ncos * rearDist - nsin * (-halfTrack);
      const rlY = p.y + nsin * rearDist + ncos * (-halfTrack);
      const rrX = p.x + ncos * rearDist - nsin * halfTrack;
      const rrY = p.y + nsin * rearDist + ncos * halfTrack;

      const emitSkid = p.driftIntensity > 0.16 || (p.braking && p.speed > 180) || (biomeDef.snow && p.speed > 140);
      if (emitSkid && p.prevRearL && Math.hypot(rlX - p.prevRearL.x, rlY - p.prevRearL.y) < 180) {
        const col = biomeDef.snow ? '#cbd5e1' : '#0b0f17';
        const alpha = biomeDef.snow ? 0.32 : Ent.clamp(0.2 + p.driftIntensity * 0.38, 0.2, 0.52);
        this.fx.addSkid(p.prevRearL.x, p.prevRearL.y, rlX, rlY, col, 4.5, alpha);
        this.fx.addSkid(p.prevRearR.x, p.prevRearR.y, rrX, rrY, col, 4.5, alpha);
      }
      p.prevRearL = { x: rlX, y: rlY };
      p.prevRearR = { x: rrX, y: rrY };

      if (p.driftIntensity > 0.2 || (biomeDef.snow && p.speed > 180 && Math.random() < 0.55)) {
        const side = Math.random() < 0.5 ? { x: rlX, y: rlY } : { x: rrX, y: rrY };
        this.fx.addParticle({
          x: side.x,
          y: side.y,
          vx: (Math.random() - 0.5) * 45,
          vy: 40 + Math.random() * 60,
          size: 5 + Math.random() * 5,
          grow: 16,
          life: 0.32,
          color: biomeDef.snow ? '#f1f5f9' : '#cbd5e1',
          alpha: 0.48
        });
      }

      if (wantNitro) {
        const exX = p.x - ncos * (s.length * 0.52);
        const exY = p.y - nsin * (s.length * 0.52);
        this.fx.addParticle({
          x: exX,
          y: exY,
          vx: (Math.random() - 0.5) * 35,
          vy: 160 + Math.random() * 110,
          size: 6 + Math.random() * 4,
          grow: -12,
          life: 0.16,
          color: s.style === 'hyper' ? '#a855f7' : '#38bdf8',
          alpha: 0.95
        });
      }

      // Near-miss combo timer
      if (this.nearMissComboTimer > 0) {
        this.nearMissComboTimer -= dt;
        if (this.nearMissComboTimer <= 0) this.nearMissCombo = 0;
      }

      // ---- Stream Highway Chunks & Traffic ----
      this.ensureChunks();
      this.spawnCooldown -= dt;
      if (this.spawnCooldown <= 0 && this.trafficDensity > 0) {
        this.spawnHighwayTraffic();
        // Faster spawning when going very fast or traffic slider is high!
        const rate = 0.35 / Math.max(0.25, (this.trafficDensity / 100) * (1 + curKmh / 650));
        this.spawnCooldown = Ent.clamp(rate, 0.04, 0.5);
      }

      for (let i = this.traffic.length - 1; i >= 0; i--) {
        const c = this.traffic[i];
        if (c.y > p.y + 850 || c.y < p.y - 4600) {
          this.traffic.splice(i, 1);
          continue;
        }

        if (c.stunTimer > 0) {
          c.stunTimer -= dt;
          c.vx *= Math.exp(-3.0 * dt);
          c.vy *= Math.exp(-1.5 * dt);
          c.x = Ent.clamp(c.x + c.vx * dt, -SHOULDER_HALF_W + c.radius, SHOULDER_HALF_W - c.radius);
          c.y += c.vy * dt;
        } else {
          // Match slower car ahead in same lane so traffic flows naturally without clipping!
          let targetSpd = c.baseSpeed;
          for (let j = 0; j < this.traffic.length; j++) {
            if (i === j) continue;
            const o = this.traffic[j];
            if (o.laneIdx === c.laneIdx && o.y < c.y && c.y - o.y < 140) {
              targetSpd = Math.min(targetSpd, Math.abs(o.vy) * 0.95);
            }
          }
          const curV = Math.abs(c.vy);
          const nextV = curV + (targetSpd - curV) * Math.min(1, dt * 4);
          c.vy = -nextV;
          c.y += c.vy * dt;
        }

        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const dist = Math.hypot(dx, dy);
        const touchDist = c.radius + p.radius + 3;

        // Verified Near-Miss (NEVER fires on collision!)
        if (dist <= touchDist) {
          c.collidedWithPlayer = true;
          c.nearMissPending = false;
        } else if (!c.collidedWithPlayer && !c.nearMissed) {
          if (p.speedKmh > 110 && dist < 76 && dist > touchDist + 4) {
            c.nearMissPending = true;
          } else if (c.nearMissPending && (p.y < c.y - 52 || dist > 86)) {
            c.nearMissed = true;
            c.nearMissPending = false;
            this.nearMissCombo = Math.min(10, this.nearMissCombo + 1);
            this.nearMissComboTimer = 3.2;
            const bonus = 75 * this.nearMissCombo + Math.round(p.speedKmh * 0.15);
            p.nitro = Math.min(s.nitroCapacity, p.nitro + 14);
            callbacks.onCash(bonus);
            callbacks.onNearMiss(bonus, this.nearMissCombo);
            this.fx.addPopup(p.x, p.y - 26, `NEAR MISS x${this.nearMissCombo} +$${bonus}`, '#38bdf8', 1.05);
          }
        }

        // Collision with Traffic Car (high-speed glancing knock instead of instant frustrating hard stop!)
        if (dist < c.radius + p.radius) {
          c.collidedWithPlayer = true;
          c.nearMissPending = false;
          this.nearMissCombo = 0;

          const nx = dx / (dist || 1);
          const ny = dy / (dist || 1);
          const overlap = c.radius + p.radius - dist;
          p.x += nx * overlap * 0.55;
          p.y += ny * overlap * 0.55;
          c.x -= nx * overlap * 0.45;
          c.y -= ny * overlap * 0.45;

          const rvx = p.vx - c.vx;
          const rvy = p.vy - c.vy;
          const relN = rvx * nx + rvy * ny;
          if (relN < 0) {
            const hitSpd = -relN;
            p.vx += nx * hitSpd * 0.48;
            p.vy += ny * hitSpd * 0.35;
            // Knock traffic car dramatically aside!
            c.vx -= nx * Math.min(750, hitSpd * 1.1) + (nx >= 0 ? -120 : 120);
            c.vy -= ny * Math.min(600, hitSpd * 0.8);
            c.stunTimer = 2.0;

            if (hitSpd > 80) {
              this.fx.spawnSparks((p.x + c.x) * 0.5, (p.y + c.y) * 0.5, 12, '#ffd166');
              this.shake = Math.min(14, hitSpd * 0.02);
              callbacks.onImpact(Ent.clamp(hitSpd / 450, 0.3, 1.0));
              // Auto-repairing armor bar (gives feedback without kicking you out of highway flow)
              p.hp = Math.max(15, p.hp - Math.round(Ent.clamp(hitSpd * 0.03, 4, 24)));
            }
          }
        }
      }

      // Passive slow armor regen on highway so you can keep cruising infinitely
      if (p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + 3.5 * dt);
      }

      // Animate snow & speed lines
      if (this.snowAlpha > 0.01) {
        const snowSpeedBoost = 1 + Math.min(3.5, curKmh / 450);
        for (let i = 0; i < this.snowflakes.length; i++) {
          const sf = this.snowflakes[i];
          sf.y += sf.vy * snowSpeedBoost * dt;
          sf.x += (sf.vx + Math.sin(performance.now() * 0.002 + sf.phase) * 0.05) * dt;
          if (sf.y > 1.02) { sf.y = -0.02; sf.x = Math.random(); }
          if (sf.x < -0.02) sf.x = 1.02;
          if (sf.x > 1.02) sf.x = -0.02;
        }
      }

      if (curKmh > 380) {
        const lineBoost = Ent.clamp((curKmh - 350) / 500, 0.5, 4.5);
        for (let i = 0; i < this.speedLines.length; i++) {
          const sl = this.speedLines[i];
          sl.y += sl.speed * lineBoost * dt;
          if (sl.y > 1.2) {
            sl.y = -0.2;
            sl.x = Math.random() < 0.5 ? Math.random() * 0.24 : 0.76 + Math.random() * 0.24;
          }
        }
      }

      this.fx.update(dt);

      // Update camera (smooth forward look-ahead scaling with speed so you see traffic far ahead at 2000 km/h!)
      const lookAheadY = 125 + Math.min(240, curKmh * 0.14);
      const targetCamX = p.x * 0.42;
      const targetCamY = p.y - lookAheadY;
      this.camX += (targetCamX - this.camX) * (1 - Math.exp(-8 * dt));
      this.camY += (targetCamY - this.camY) * (1 - Math.exp(-12 * dt));

      const baseScale = Math.min(this.renderer.width, this.renderer.height) < 420 ? 0.86 : 0.96;
      const targetZoom = baseScale - Math.min(0.32, (curKmh / 1600) * 0.32);
      this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-4.5 * dt));
      if (this.shake > 0) this.shake = Math.max(0, this.shake - 34 * dt);
    }

    render(timeOfDay) {
      const r = this.renderer;
      const ctx = r.ctx;
      const now = performance.now() * 0.001;
      const light = r.getLighting(timeOfDay);

      // Sync renderer camera so helper methods (drawBuilding25D, drawTrees) compute 2.5D parallax accurately!
      r.camX = this.camX;
      r.camY = this.camY;

      ctx.save();
      ctx.scale(r.dpr, r.dpr);

      const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
      const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

      const viewW = r.width / this.zoom;
      const viewH = r.height / this.zoom;
      const minX = this.camX - viewW * 0.5 - 160;
      const maxX = this.camX + viewW * 0.5 + 160;
      const minY = this.camY - viewH * 0.5 - 160;
      const maxY = this.camY + viewH * 0.5 + 160;

      ctx.fillStyle = getBiomeDef(this.currentBiomeId).ground;
      ctx.fillRect(0, 0, r.width, r.height);

      ctx.translate(r.width * 0.5 + shakeX, r.height * 0.5 + shakeY);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX, -this.camY);

      // 1. Draw Biome Ground Chunks + Seamless Biome Transitions + Beach Ocean + Farm Fields + Highway Surface!
      const visBuildings = [];
      const visTrees = [];
      const visLamps = [];

      for (let i = 0; i < this.chunks.length; i++) {
        const ch = this.chunks[i];
        if (ch.yEnd > maxY || ch.yStart < minY) continue;
        const bDef = getBiomeDef(ch.biomeId);

        // Ground fill
        ctx.fillStyle = bDef.ground;
        ctx.fillRect(minX - 200, ch.yEnd - 2, maxX - minX + 400, CHUNK_LEN + 4);

        // Soft biome transition gradient if previous chunk had a different biome!
        if (i > 0 && this.chunks[i - 1].biomeId !== ch.biomeId) {
          const prevDef = getBiomeDef(this.chunks[i - 1].biomeId);
          const grad = ctx.createLinearGradient(0, ch.yStart + 100, 0, ch.yStart - 100);
          grad.addColorStop(0, prevDef.ground);
          grad.addColorStop(1, bDef.ground);
          ctx.fillStyle = grad;
          ctx.fillRect(minX - 200, ch.yStart - 100, maxX - minX + 400, 200);
        }

        // Beach animated turquoise ocean on left!
        if (ch.biomeId === 'beach') {
          ctx.fillStyle = '#0e7490';
          ctx.fillRect(minX - 200, ch.yEnd - 2, (-460) - (minX - 200), CHUNK_LEN + 4);
          const foamX = -460 + Math.sin(now * 2.2 + ch.yEnd * 0.01) * 10;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
          ctx.fillRect(foamX - 6, ch.yEnd - 2, 12, CHUNK_LEN + 4);
          for (const u of ch.umbrellas) {
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.beginPath();
            ctx.arc(u.x + 5, u.y + 5, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = u.color;
            ctx.beginPath();
            ctx.arc(u.x, u.y, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(u.x, u.y, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Rural crop fields
        for (const f of ch.fields) {
          ctx.fillStyle = f.color;
          ctx.fillRect(f.x, f.y, f.w, f.h);
          ctx.fillStyle = f.stripe;
          for (let sy = f.y + 14; sy < f.y + f.h - 8; sy += 26) {
            ctx.fillRect(f.x + 8, sy, f.w - 16, 9);
          }
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 4;
          ctx.strokeRect(f.x + 2, f.y + 2, f.w - 4, f.h - 4);
        }

        // Highway shoulders & asphalt
        ctx.fillStyle = ch.biomeId === 'snow' ? '#94a3b8' : ch.biomeId === 'pinewood' ? '#dc2626' : '#475569';
        ctx.fillRect(-SHOULDER_HALF_W - 8, ch.yEnd - 2, (SHOULDER_HALF_W + 8) * 2, CHUNK_LEN + 4);

        if (ch.biomeId === 'pinewood') {
          // Alternating white racing curbs on Pinewood highway!
          ctx.fillStyle = '#f8fafc';
          for (let cy = ch.yEnd; cy < ch.yStart; cy += 64) {
            ctx.fillRect(-SHOULDER_HALF_W - 8, cy, 12, 32);
            ctx.fillRect(SHOULDER_HALF_W - 4, cy, 12, 32);
          }
        }

        // Main 4-lane road surface
        ctx.fillStyle = bDef.road;
        ctx.fillRect(-SHOULDER_HALF_W + 4, ch.yEnd - 2, (SHOULDER_HALF_W - 4) * 2, CHUNK_LEN + 4);

        // Snowy icy sheen patches on Snowy Spruce highway
        if (ch.biomeId === 'snow') {
          for (const ip of ch.icePatches) {
            ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
            ctx.beginPath();
            ctx.ellipse(ip.x, ip.y, ip.rx, ip.ry, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          // Snow drifts along edges of shoulders
          ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
          ctx.fillRect(-SHOULDER_HALF_W + 4, ch.yEnd - 2, 18, CHUNK_LEN + 4);
          ctx.fillRect(SHOULDER_HALF_W - 22, ch.yEnd - 2, 18, CHUNK_LEN + 4);
        }

        // Outer solid white shoulder lines
        ctx.fillStyle = 'rgba(248, 250, 252, 0.7)';
        ctx.fillRect(-HIGHWAY_HALF_W, ch.yEnd - 2, 4, CHUNK_LEN + 4);
        ctx.fillRect(HIGHWAY_HALF_W - 4, ch.yEnd - 2, 4, CHUNK_LEN + 4);

        // Metallic guardrails
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-SHOULDER_HALF_W - 4, ch.yEnd - 2, 6, CHUNK_LEN + 4);
        ctx.fillRect(SHOULDER_HALF_W - 2, ch.yEnd - 2, 6, CHUNK_LEN + 4);

        // 3 Dashed lane dividers (4 lanes total)
        ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
        for (const lx of [-95, 0, 95]) {
          if (lx === 0) ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
          else ctx.fillStyle = 'rgba(248, 250, 252, 0.45)';
          for (let dy = ch.yEnd + 16; dy < ch.yStart; dy += 64) {
            ctx.fillRect(lx - 2, dy, 4, 34);
          }
        }

        // Collect scenery for layered 2.5D pass
        for (let k = 0; k < ch.buildings.length; k++) visBuildings.push(ch.buildings[k]);
        for (let k = 0; k < ch.trees.length; k++) visTrees.push(ch.trees[k]);
        if (ch.hasLamps) {
          const ly = ch.yEnd + CHUNK_LEN * 0.5;
          visLamps.push({ x: -SHOULDER_HALF_W - 14, y: ly, armX: -HIGHWAY_HALF_W + 18, armY: ly });
          visLamps.push({ x: SHOULDER_HALF_W + 14, y: ly, armX: HIGHWAY_HALF_W - 18, armY: ly });
        }
      }

      // 2. Skidmarks
      r.drawSkids(ctx, this.fx.skids, minX, maxX, minY, maxY);

      // 3. Highway Traffic & Player Car
      for (let i = 0; i < this.traffic.length; i++) {
        const tc = this.traffic[i];
        if (tc.y < minY || tc.y > maxY) continue;
        r.drawTrafficCar(ctx, tc, light.nightFactor);
      }
      r.drawPlayerCar(ctx, this.player, this.sirenBlink, light.nightFactor);

      // 4. 2.5D Buildings (with windows!) sorted back-to-front
      visBuildings.sort((a, b) => {
        const da = (a.x + a.w * 0.5 - this.camX) ** 2 + (a.y + a.h * 0.5 - this.camY) ** 2;
        const db = (b.x + b.w * 0.5 - this.camX) ** 2 + (b.y + b.h * 0.5 - this.camY) ** 2;
        return db - da;
      });
      for (let i = 0; i < visBuildings.length; i++) {
        r.drawBuilding25D(ctx, visBuildings[i], light.nightFactor);
      }

      // 5. Physical 2.5D Streetlights
      r.drawStreetlights(ctx, visLamps, light.nightFactor);

      // 6. Trees (including Snow-Capped Spruce Trees!)
      this.drawHighwayTrees(ctx, visTrees, now);

      // 7. Particles & Popups
      r.drawParticles(ctx, this.fx.particles);
      r.drawPopups(ctx, this.fx.popups);

      // 8. Sunset/Night Lighting, Headlights & Streetlamp Pools
      if (light.nightFactor > 0.05 || light.tint) {
        if (light.tint) {
          ctx.fillStyle = light.tint;
          ctx.fillRect(minX - 100, minY - 100, maxX - minX + 200, maxY - minY + 200);
        }
        if (light.nightFactor > 0.1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const drawBeam = (x, y, angle, len, alpha) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            const grad = ctx.createLinearGradient(16, 0, len, 0);
            grad.addColorStop(0, `rgba(254, 249, 195, ${(0.38 * alpha).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(18, -9);
            ctx.lineTo(len, -60);
            ctx.lineTo(len, 60);
            ctx.lineTo(18, 9);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          };
          drawBeam(this.player.x, this.player.y, this.player.angle, 300, light.nightFactor);
          for (let i = 0; i < this.traffic.length; i++) {
            const tc = this.traffic[i];
            if (tc.y < minY || tc.y > maxY) continue;
            drawBeam(tc.x, tc.y, tc.angle, 155, light.nightFactor * 0.65);
          }
          for (let i = 0; i < visLamps.length; i++) {
            const l = visLamps[i];
            const g = ctx.createRadialGradient(l.armX, l.armY, 6, l.armX, l.armY, 120);
            g.addColorStop(0, `rgba(255, 218, 128, ${(0.34 * light.nightFactor).toFixed(3)})`);
            g.addColorStop(1, 'rgba(255, 195, 90, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(l.armX, l.armY, 120, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      ctx.restore();

      // 9. Screen-Space Falling Snow Overlay (Snowy Spruce Forest!)
      if (this.snowAlpha > 0.02) {
        ctx.save();
        ctx.scale(r.dpr, r.dpr);
        // Subtle cool winter frost vignette
        ctx.fillStyle = `rgba(224, 242, 254, ${(0.08 * this.snowAlpha).toFixed(3)})`;
        ctx.fillRect(0, 0, r.width, r.height);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.88 * this.snowAlpha).toFixed(3)})`;
        for (let i = 0; i < this.snowflakes.length; i++) {
          const sf = this.snowflakes[i];
          ctx.beginPath();
          ctx.arc(sf.x * r.width, sf.y * r.height, sf.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 10. Screen-Space Hyper-Speed Lines (> 400 km/h up to 2000 km/h!)
      if (this.player.speedKmh > 400) {
        const intensity = Ent.clamp((this.player.speedKmh - 400) / 1100, 0, 0.55);
        ctx.save();
        ctx.scale(r.dpr, r.dpr);
        ctx.strokeStyle = `rgba(224, 242, 254, ${intensity.toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < this.speedLines.length; i++) {
          const sl = this.speedLines[i];
          const sx = sl.x * r.width;
          const sy = sl.y * r.height;
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + sl.len * r.height * (0.7 + intensity));
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    drawHighwayTrees(ctx, trees, now) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        const sway = Math.sin(now * 2 + t.x * 0.01) * 2.5;
        const persp = 0.0014 * t.height;
        const topX = t.x + (t.x - this.camX) * persp + sway;
        const topY = t.y + (t.y - this.camY) * persp;

        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(t.x + 7, t.y + 7, t.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();

        if (t.kind === 'spruce_snow') {
          // Layered dark alpine spruce with snowy frosted branches & white peak!
          ctx.fillStyle = '#0f3d36';
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#14534a';
          ctx.beginPath();
          ctx.arc(topX, topY, t.radius * 0.76, 0, Math.PI * 2);
          ctx.fill();
          // Bright snow-dusted crown
          ctx.fillStyle = '#e2eef8';
          ctx.beginPath();
          ctx.arc(topX - 2, topY - 2, t.radius * 0.52, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(topX - 3, topY - 3, t.radius * 0.28, 0, Math.PI * 2);
          ctx.fill();
        } else if (t.kind === 'palm') {
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(t.x, t.y);
          ctx.lineTo(topX, topY);
          ctx.stroke();
          ctx.save();
          ctx.translate(topX, topY);
          ctx.rotate(t.rot);
          ctx.fillStyle = '#22c55e';
          for (let f = 0; f < 6; f++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.ellipse(t.radius * 0.52, 0, t.radius * 0.55, 6, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else if (t.kind === 'oak') {
          ctx.fillStyle = '#2d6a3e';
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3f8f4e';
          ctx.beginPath();
          ctx.arc(topX, topY, t.radius * 0.82, 0, Math.PI * 2);
          ctx.fill();
        } else if (t.kind === 'pine') {
          ctx.fillStyle = '#14532d';
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#166534';
          ctx.beginPath();
          ctx.arc(topX, topY, t.radius * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(topX, topY, t.radius * 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  window.OverdriveHighway = {
    BIOMES,
    InfiniteHighway,
    getBiomeDef
  };
})();
