// Overdrive Bay — 2.5D Extruded Perspective Open-World Renderer & Maps
(function () {
  class WorldRenderer {
    constructor(canvas, minimapCanvas, world) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.minimapCanvas = minimapCanvas;
      this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      this.world = world;

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;

      this.camX = 3500;
      this.camY = 3920;
      this.zoom = 1.0;
      this.shake = 0;

      // Offscreen cached map for ultra-fast minimap & full world map rendering
      this.mapCache = this.buildMapCache(360);
      this.resize();
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
    }

    addShake(amount) {
      this.shake = Math.min(18, Math.max(this.shake, amount));
    }

    buildMapCache(size) {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const c = off.getContext('2d');
      const w = this.world;
      const scale = size / w.WORLD_SIZE;

      // Ocean background
      c.fillStyle = '#0c4a6e';
      c.fillRect(0, 0, size, size);

      // Sample biomes on coarse grid for clean island shape
      const step = 4;
      for (let py = 0; py < size; py += step) {
        for (let px = 0; px < size; px += step) {
          const wx = (px + step * 0.5) / scale;
          const wy = (py + step * 0.5) / scale;
          const b = w.getBiome(wx, wy);
          if (b === 'ocean') continue;
          if (b === 'beach') c.fillStyle = '#e6c28b';
          else if (b === 'coast') c.fillStyle = '#3f6e52';
          else if (b === 'hills') c.fillStyle = '#2d5a3c';
          else if (b === 'canyon') c.fillStyle = '#b45a32';
          else if (b === 'harbor') c.fillStyle = '#475569';
          else c.fillStyle = '#283244';
          c.fillRect(px, py, step + 0.5, step + 0.5);
        }
      }

      // Lakes
      c.fillStyle = '#0ea5e9';
      for (const l of w.lakes) {
        c.beginPath();
        c.ellipse(l.x * scale, l.y * scale, l.rx * scale, l.ry * scale, 0, 0, Math.PI * 2);
        c.fill();
      }

      // Pads
      c.fillStyle = '#334155';
      for (const p of w.pads) {
        c.fillRect(p.x * scale, p.y * scale, p.w * scale, p.h * scale);
      }

      // Roads
      c.lineCap = 'round';
      for (const r of w.roads) {
        c.strokeStyle = r.type === 'dirt' ? '#d98a4e' : r.type === 'pier' ? '#b07b4f' : r.type === 'track' ? '#1e293b' : '#64748b';
        c.lineWidth = Math.max(2, r.width * scale);
        c.beginPath();
        c.moveTo(r.x1 * scale, r.y1 * scale);
        c.lineTo(r.x2 * scale, r.y2 * scale);
        c.stroke();
      }

      // Buildings
      c.fillStyle = 'rgba(15, 23, 42, 0.55)';
      for (const b of w.buildings) {
        c.fillRect(b.x * scale, b.y * scale, Math.max(1.5, b.w * scale), Math.max(1.5, b.h * scale));
      }

      return off;
    }

    updateCamera(dt, targetX, targetY, vx, vy, speed, mode) {
      if (mode === 'title') {
        // Scenic cinematic orbit over Neon Downtown & Sunset Coast!
        const t = performance.now() * 0.00018;
        this.camX = 3300 + Math.cos(t) * 880;
        this.camY = 3500 + Math.sin(t * 1.3) * 650;
        this.zoom = 0.88;
        return;
      }

      const lookAhead = 0.28;
      const desiredX = targetX + vx * lookAhead;
      const desiredY = targetY + vy * lookAhead;
      const smooth = 1 - Math.exp(-7.5 * dt);
      this.camX += (desiredX - this.camX) * smooth;
      this.camY += (desiredY - this.camY) * smooth;

      // Dynamic zoom out at high speed so you can see corners coming!
      const baseScale = Math.min(this.width, this.height) < 420 ? 0.84 : 0.96;
      const speedZoom = Math.min(0.24, (speed / 850) * 0.24);
      const targetZoom = baseScale - speedZoom;
      this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-4.0 * dt));

      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - 36 * dt);
      }
    }

    // Returns { darkness: 0..0.72, tintColor, lampAlpha } from timeOfDay (0..1)
    getLighting(timeOfDay) {
      // 0.0-0.42 Day, 0.42-0.60 Sunset, 0.60-0.88 Night, 0.88-1.0 Dawn
      if (timeOfDay < 0.42) {
        return { darkness: 0, tint: null, nightFactor: 0 };
      } else if (timeOfDay < 0.58) {
        const t = (timeOfDay - 0.42) / 0.16;
        return {
          darkness: t * 0.28,
          tint: `rgba(255, 110, 50, ${(Math.sin(t * Math.PI) * 0.22).toFixed(3)})`,
          nightFactor: t * 0.6
        };
      } else if (timeOfDay < 0.86) {
        return {
          darkness: 0.58,
          tint: 'rgba(10, 18, 46, 0.48)',
          nightFactor: 1.0
        };
      } else {
        const t = (timeOfDay - 0.86) / 0.14;
        return {
          darkness: (1 - t) * 0.58,
          tint: `rgba(255, 150, 90, ${(Math.sin(t * Math.PI) * 0.18).toFixed(3)})`,
          nightFactor: 1 - t
        };
      }
    }

    render(state) {
      const ctx = this.ctx;
      const w = this.world;
      const now = performance.now() * 0.001;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
      const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

      const viewW = this.width / this.zoom;
      const viewH = this.height / this.zoom;
      const minX = this.camX - viewW * 0.5 - 180;
      const maxX = this.camX + viewW * 0.5 + 180;
      const minY = this.camY - viewH * 0.5 - 180;
      const maxY = this.camY + viewH * 0.5 + 180;

      // Clear with deep ocean
      ctx.fillStyle = '#0c5c7a';
      ctx.fillRect(0, 0, this.width, this.height);

      // Camera transform
      ctx.translate(this.width * 0.5 + shakeX, this.height * 0.5 + shakeY);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX, -this.camY);

      // 1. Biome Ground Layer
      this.drawGround(ctx, minX, maxX, minY, maxY, now);

      // 2. Pads & Roads
      this.drawPadsAndRoads(ctx, minX, maxX, minY, maxY, now);

      // 3. Persistent Skidmarks
      this.drawSkids(ctx, state.fx.skids, minX, maxX, minY, maxY);

      // 4. World Interactive Zones (Repair Shops, Ramps, Speed Traps, Missions, Collectibles)
      this.drawInteractiveSpots(ctx, state, minX, maxX, minY, maxY, now);

      // 5. Smashable Props
      this.drawProps(ctx, w.props, minX, maxX, minY, maxY);

      // 6. Central Plaza Fountain
      this.drawFountain(ctx, w.fountain, now);

      // 7. Vehicles (Traffic, Police, Player)
      const light = this.getLighting(state.timeOfDay);
      for (let i = 0; i < state.traffic.cars.length; i++) {
        const tc = state.traffic.cars[i];
        if (tc.x < minX || tc.x > maxX || tc.y < minY || tc.y > maxY) continue;
        this.drawTrafficCar(ctx, tc, light.nightFactor);
      }
      for (let i = 0; i < state.traffic.cops.length; i++) {
        const cop = state.traffic.cops[i];
        if (cop.x < minX || cop.x > maxX || cop.y < minY || cop.y > maxY) continue;
        this.drawPoliceCar(ctx, cop, state.traffic.sirenBlink, light.nightFactor);
      }
      if (state.mode !== 'title') {
        this.drawPlayerCar(ctx, state.player, state.traffic.sirenBlink, light.nightFactor);
      }

      // 8. 2.5D Extruded Buildings & Trees (sorted roughly back-to-front from camera center)
      const visibleBuildings = w.queryBuildings(this.camX, this.camY, Math.hypot(viewW, viewH) * 0.58 + 200);
      visibleBuildings.sort((a, b) => {
        const da = (a.x + a.w * 0.5 - this.camX) ** 2 + (a.y + a.h * 0.5 - this.camY) ** 2;
        const db = (b.x + b.w * 0.5 - this.camX) ** 2 + (b.y + b.h * 0.5 - this.camY) ** 2;
        return db - da; // Farther buildings first so closer roofs overlap cleanly!
      });
      for (let i = 0; i < visibleBuildings.length; i++) {
        this.drawBuilding25D(ctx, visibleBuildings[i], light.nightFactor);
      }

      // Trees
      this.drawTrees(ctx, w.trees, minX, maxX, minY, maxY, now);

      // 9. Particles
      this.drawParticles(ctx, state.fx.particles);

      // 10. Active Mission Checkpoint Ring & GPS Guidance Arrow
      if (state.mode !== 'title') {
        this.drawMissionAndGPS(ctx, state, now);
      }

      // 11. World Floating Text Popups
      this.drawPopups(ctx, state.fx.popups);

      // 12. Dynamic Lighting & Night Glows (Streetlamps + Headlights + Neon!)
      if (light.nightFactor > 0.05 || light.tint) {
        this.drawLighting(ctx, state, light, minX, maxX, minY, maxY, now);
      }

      ctx.restore();

      // 13. Minimap
      if (this.mctx && state.mode === 'playing') {
        this.renderMinimap(state, now);
      }
    }

    drawGround(ctx, minX, maxX, minY, maxY, now) {
      const w = this.world;

      // Subtle animated ocean ripples
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 3;
      const waveStep = 140;
      const startWX = Math.floor(minX / waveStep) * waveStep;
      const startWY = Math.floor(minY / waveStep) * waveStep;
      ctx.beginPath();
      for (let wy = startWY; wy <= maxY; wy += waveStep) {
        for (let wx = startWX; wx <= maxX; wx += waveStep) {
          if (wx < 1100 || wy < 520 || wy > 6300 || wx > 6700) {
            const ox = Math.sin(now * 1.4 + wy * 0.01) * 18;
            ctx.moveTo(wx + ox, wy);
            ctx.lineTo(wx + ox + 46, wy);
          }
        }
      }
      ctx.stroke();

      // Base island landmass shapes (fast layered rectangles + organic west coastline!)
      // Pinewood Hills (North)
      ctx.fillStyle = '#2d5a3e';
      ctx.fillRect(860, 420, 5980, 1740);
      // Neon Downtown (Center)
      ctx.fillStyle = '#273041';
      ctx.fillRect(2020, 2060, 2940, 2760);
      // Sunset Coast grassy strip
      ctx.fillStyle = '#3b6e4c';
      ctx.fillRect(1140, 2060, 900, 3980);
      // Redrock Canyon (East)
      ctx.fillStyle = '#b45a30';
      ctx.fillRect(4900, 1980, 1940, 4440);
      // Harbor Concrete (South)
      ctx.fillStyle = '#475569';
      ctx.fillRect(1980, 4780, 3100, 1640);

      // Organic Golden Beach Strip & Surf Foam along the West Coast
      if (minX < 1500) {
        ctx.beginPath();
        ctx.moveTo(1320, 420);
        for (let y = 420; y <= 6450; y += 90) {
          ctx.lineTo(w.getWestCoastX(y), y);
        }
        ctx.lineTo(1320, 6450);
        ctx.closePath();
        ctx.fillStyle = '#eab676';
        ctx.fill();

        // Ocean overlap left of west coast
        ctx.beginPath();
        ctx.moveTo(0, 400);
        for (let y = 400; y <= 6500; y += 90) {
          ctx.lineTo(w.getWestCoastX(y), y);
        }
        ctx.lineTo(0, 6500);
        ctx.closePath();
        ctx.fillStyle = '#0e7490';
        ctx.fill();

        // Animated Shoreline Foam
        ctx.beginPath();
        for (let y = Math.max(420, Math.floor(minY / 80) * 80); y <= Math.min(6450, maxY + 80); y += 80) {
          const fx = w.getWestCoastX(y) + Math.sin(now * 2.2 + y * 0.015) * 8;
          if (y === Math.max(420, Math.floor(minY / 80) * 80)) ctx.moveTo(fx, y);
          else ctx.lineTo(fx, y);
        }
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.lineWidth = 10;
        ctx.stroke();

        // Colorful beach umbrellas on the sand!
        const umbrellaColors = ['#ff4d6d', '#00d4ff', '#ffd166', '#a855f7'];
        for (let y = 1680; y < 5400; y += 260) {
          if (y < minY - 40 || y > maxY + 40 || Math.abs(y - 3500) < 150) continue;
          const ux = w.getWestCoastX(y) + 170 + ((y * 17) % 90);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.beginPath();
          ctx.arc(ux + 6, y + 6, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = umbrellaColors[(y / 260) % umbrellaColors.length | 0];
          ctx.beginPath();
          ctx.arc(ux, y, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ux, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Lakes (Alpine Lake & Canyon Oasis)
      for (const l of w.lakes) {
        if (l.x + l.rx < minX || l.x - l.rx > maxX || l.y + l.ry < minY || l.y - l.ry > maxY) continue;
        // Shore ring
        ctx.fillStyle = l.name === 'Canyon Oasis' ? '#eab676' : '#4d7c5f';
        ctx.beginPath();
        ctx.ellipse(l.x, l.y, l.rx + 26, l.ry + 26, 0, 0, Math.PI * 2);
        ctx.fill();
        // Water
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.ellipse(l.x, l.y, l.rx, l.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        // Inner highlight
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(l.x, l.y, l.rx * (0.72 + Math.sin(now * 2) * 0.03), l.ry * (0.72 + Math.sin(now * 2) * 0.03), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawPadsAndRoads(ctx, minX, maxX, minY, maxY, now) {
      const w = this.world;

      // Special Pads (Stunt Arena, Container Yard, Central Plaza)
      for (const p of w.pads) {
        if (p.x + p.w < minX || p.x > maxX || p.y + p.h < minY || p.y > maxY) continue;
        if (p.type === 'stunt_pad') {
          ctx.fillStyle = '#334155';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 6;
          ctx.strokeRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);
          // Drift donut target ring in Stunt Park center
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 10;
          ctx.setLineDash([28, 18]);
          ctx.beginPath();
          ctx.arc(3200, 5480, 290, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (p.type === 'concrete') {
          ctx.fillStyle = '#3f4b5b';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 3;
          ctx.strokeRect(p.x + 8, p.y + 8, p.w - 16, p.h - 16);
        } else if (p.type === 'plaza') {
          ctx.fillStyle = '#334155';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.strokeStyle = 'rgba(0, 245, 255, 0.32)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(3500, 3500, 175, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Draw Roads in 2 passes: 1) Roadbed / shoulders, 2) Asphalt + lane dashes
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Pass 1: Shoulders & Curbs
      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        const pad = r.width;
        if (Math.max(r.x1, r.x2) + pad < minX || Math.min(r.x1, r.x2) - pad > maxX ||
            Math.max(r.y1, r.y2) + pad < minY || Math.min(r.y1, r.y2) - pad > maxY) continue;

        if (r.type === 'pier') {
          // Pier timber frame
          ctx.strokeStyle = '#6b4226';
          ctx.lineWidth = r.width + 14;
        } else if (r.type === 'dirt') {
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = r.width + 18;
        } else if (r.type === 'track') {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = r.width + 20;
        } else {
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = r.width + 18;
        }
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();

        // White alternating raceway apex curb dashes
        if (r.type === 'track') {
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = r.width + 20;
          ctx.setLineDash([28, 28]);
          ctx.beginPath();
          ctx.moveTo(r.x1, r.y1);
          ctx.lineTo(r.x2, r.y2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Pass 2: Road surface
      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        const pad = r.width;
        if (Math.max(r.x1, r.x2) + pad < minX || Math.min(r.x1, r.x2) - pad > maxX ||
            Math.max(r.y1, r.y2) + pad < minY || Math.min(r.y1, r.y2) - pad > maxY) continue;

        if (r.type === 'pier') ctx.strokeStyle = '#a47148';
        else if (r.type === 'dirt') ctx.strokeStyle = '#c26d3a';
        else if (r.type === 'track') ctx.strokeStyle = '#1e2530';
        else ctx.strokeStyle = '#1f2937';

        ctx.lineWidth = r.width;
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();

        // Pier wood plank lines
        if (r.type === 'pier') {
          ctx.strokeStyle = 'rgba(70, 38, 16, 0.45)';
          ctx.lineWidth = 3;
          for (let px = 520; px <= 1460; px += 22) {
            ctx.beginPath();
            ctx.moveTo(px, 3500 - r.width * 0.48);
            ctx.lineTo(px, 3500 + r.width * 0.48);
            ctx.stroke();
          }
        }
      }

      // Pass 3: Center dashed lines
      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        if (!r.markings) continue;
        const pad = r.width;
        if (Math.max(r.x1, r.x2) + pad < minX || Math.min(r.x1, r.x2) - pad > maxX ||
            Math.max(r.y1, r.y2) + pad < minY || Math.min(r.y1, r.y2) - pad > maxY) continue;

        ctx.strokeStyle = r.type === 'track' ? 'rgba(255,255,255,0.28)' : 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 4;
        ctx.setLineDash([26, 26]);
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Checkered Start/Finish Line on Apex Raceway
      if (minX < 3950 && maxX > 3700 && minY < 1860 && maxY > 1620) {
        const sx = 3820;
        const sy = 1648;
        const sq = 16;
        for (let row = 0; row < 12; row++) {
          for (let col = 0; col < 2; col++) {
            ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#0f172a';
            ctx.fillRect(sx + col * sq, sy + row * sq, sq, sq);
          }
        }
      }
    }

    drawSkids(ctx, skids, minX, maxX, minY, maxY) {
      ctx.lineCap = 'round';
      for (let i = 0; i < skids.length; i++) {
        const s = skids[i];
        if (s.x1 < minX && s.x2 < minX) continue;
        if (s.x1 > maxX && s.x2 > maxX) continue;
        if (s.y1 < minY && s.y2 < minY) continue;
        if (s.y1 > maxY && s.y2 > maxY) continue;
        const fade = Math.min(1, s.life / 4);
        ctx.globalAlpha = s.alpha * fade;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    drawInteractiveSpots(ctx, state, minX, maxX, minY, maxY, now) {
      const w = this.world;

      // 1. Repair & Nitro Drive-Thru Shops
      for (const s of w.repairShops) {
        if (s.x < minX || s.x > maxX || s.y < minY || s.y > maxY) continue;
        const pulse = 0.85 + Math.sin(now * 4) * 0.15;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * 0.82, 0, Math.PI * 2);
        ctx.stroke();

        // Cross / Wrench icon
        ctx.fillStyle = '#ecfdf5';
        ctx.fillRect(s.x - 18, s.y - 6, 36, 12);
        ctx.fillRect(s.x - 6, s.y - 18, 12, 36);

        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText('REPAIR + NITRO', s.x, s.y + s.radius + 16);
      }

      // 2. Stunt Jump Ramps
      for (const r of w.ramps) {
        if (r.x < minX || r.x > maxX || r.y < minY || r.y > maxY) continue;
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.angle);

        // Ramp shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(-r.w * 0.5 + 8, -r.h * 0.5 + 8, r.w, r.h);

        // Metallic ramp deck with gradient (high end on +X)
        const grad = ctx.createLinearGradient(-r.w * 0.5, 0, r.w * 0.5, 0);
        grad.addColorStop(0, '#334155');
        grad.addColorStop(0.75, '#64748b');
        grad.addColorStop(1, '#facc15');
        ctx.fillStyle = grad;
        ctx.fillRect(-r.w * 0.5, -r.h * 0.5, r.w, r.h);

        // Animated chevron arrows pointing in launch direction
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        for (let k = -1; k <= 1; k++) {
          const cx = k * 28 + ((now * 50) % 28) - 14;
          if (cx > -r.w * 0.42 && cx < r.w * 0.38) {
            ctx.beginPath();
            ctx.moveTo(cx - 10, -r.h * 0.28);
            ctx.lineTo(cx + 8, 0);
            ctx.lineTo(cx - 10, r.h * 0.28);
            ctx.stroke();
          }
        }

        // Yellow/black hazard borders
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 4;
        ctx.strokeRect(-r.w * 0.5, -r.h * 0.5, r.w, r.h);
        ctx.restore();
      }

      // 3. Speed Traps
      for (const t of w.speedTraps) {
        if (t.x < minX || t.x > maxX || t.y < minY || t.y > maxY) continue;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`⚡ SPEED TRAP ${t.targetKmh} KM/H`, t.x, t.y - t.radius - 8);
      }

      // 4. Open-World Mission Beacons (hide while in a mission)
      if (!state.activeMission) {
        for (const m of w.missions) {
          if (m.x < minX || m.x > maxX || m.y < minY || m.y > maxY) continue;
          const color = m.type === 'drift' ? '#ff2a85' : m.type === 'smash' ? '#f97316' : '#00f5ff';
          const pulse = 54 + Math.sin(now * 5) * 8;
          ctx.fillStyle = m.type === 'drift' ? 'rgba(255,42,133,0.18)' : m.type === 'smash' ? 'rgba(249,115,22,0.18)' : 'rgba(0,245,255,0.18)';
          ctx.beginPath();
          ctx.arc(m.x, m.y, pulse, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(m.x, m.y, pulse, 0, Math.PI * 2);
          ctx.stroke();

          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(m.name.toUpperCase(), m.x, m.y - 6);
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.fillStyle = color;
          const done = state.save.completedMissions[m.id] ? '★ ' : '';
          ctx.fillText(`${done}$${m.reward.toLocaleString()} • DRIVE IN`, m.x, m.y + 12);
        }
      }

      // 5. Golden Hidden Supply Crates
      for (const c of w.collectibles) {
        if (state.save.collectedCrates.includes(c.id)) continue;
        if (c.x < minX || c.x > maxX || c.y < minY || c.y > maxY) continue;

        const bob = Math.sin(now * 4 + c.x) * 4;
        ctx.save();
        ctx.translate(c.x, c.y + bob);
        // Glow halo
        ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 28 + Math.sin(now * 6) * 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(now * 1.8);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.fillRect(-13, -13, 26, 26);
        ctx.strokeRect(-13, -13, 26, 26);
        ctx.fillStyle = '#92400e';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
        ctx.restore();
      }
    }

    drawProps(ctx, props, minX, maxX, minY, maxY) {
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.smashed) ctx.globalAlpha = 0.55;

        if (p.kind === 'barrel') {
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else if (p.kind === 'crate') {
          ctx.fillStyle = '#b45309';
          ctx.fillRect(-11, -11, 22, 22);
          ctx.strokeStyle = '#fcd34d';
          ctx.lineWidth = 2;
          ctx.strokeRect(-11, -11, 22, 22);
          ctx.beginPath();
          ctx.moveTo(-11, -11);
          ctx.lineTo(11, 11);
          ctx.stroke();
        } else if (p.kind === 'cone') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'hydrant') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(-10, -3, 20, 6);
        }
        ctx.restore();
      }
    }

    drawFountain(ctx, f, now) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(0, 0, f.radius - 10, 0, Math.PI * 2);
      ctx.fill();
      const r1 = ((now * 32) % 45) + 8;
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawCarBody(ctx, width, length, primary, secondary, trim, style, steerVisual, braking, nitroActive, sirenBlink, hasSiren, underglowColor, nightFactor) {
      const hw = width * 0.5;
      const hl = length * 0.5;

      // Underglow
      if (underglowColor) {
        ctx.save();
        ctx.shadowColor = underglowColor;
        ctx.shadowBlur = 18 + nightFactor * 16;
        ctx.fillStyle = underglowColor;
        ctx.globalAlpha = 0.28 + nightFactor * 0.35;
        ctx.beginPath();
        ctx.roundRect(-hl - 2, -hw - 2, length + 4, width + 4, 8);
        ctx.fill();
        ctx.restore();
      }

      // Wheels (front wheels visibly turn!)
      ctx.fillStyle = '#0f172a';
      const wheelW = style === 'truck' ? 12 : 10;
      const wheelH = style === 'truck' ? 6.5 : 5;
      // Rear wheels
      ctx.fillRect(-hl + 7, -hw - 2.5, wheelW, wheelH);
      ctx.fillRect(-hl + 7, hw - wheelH + 2.5, wheelW, wheelH);
      // Front wheels
      for (const wy of [-hw - 0.5, hw + 0.5]) {
        ctx.save();
        ctx.translate(hl - 11, wy);
        ctx.rotate(steerVisual * 0.42);
        ctx.fillRect(-wheelW * 0.5, -wheelH * 0.5, wheelW, wheelH);
        ctx.restore();
      }

      // Main chassis
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.roundRect(-hl, -hw, length, width, style === 'hyper' ? 9 : style === 'truck' ? 4 : 6);
      ctx.fill();

      // Side bevel / shading
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Racing stripe or Police hood/doors
      if (style === 'police') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-hl * 0.35, -hw + 1, length * 0.42, width - 2);
      } else if (style === 'muscle' || style === 'hyper') {
        ctx.fillStyle = trim;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-hl + 2, -3.5, length - 4, 2.5);
        ctx.fillRect(-hl + 2, 1, length - 4, 2.5);
        ctx.globalAlpha = 1;
      }

      // Windshield & Cabin Roof
      ctx.fillStyle = '#0f172a';
      const cabinX = style === 'truck' ? -hl * 0.08 : -hl * 0.38;
      const cabinW = style === 'truck' ? length * 0.48 : length * 0.56;
      ctx.beginPath();
      ctx.roundRect(cabinX, -hw + 3.5, cabinW, width - 7, 4);
      ctx.fill();

      // Roof panel
      ctx.fillStyle = style === 'police' ? '#f8fafc' : secondary;
      ctx.beginPath();
      ctx.roundRect(cabinX + 3, -hw + 5.5, cabinW * 0.52, width - 11, 3);
      ctx.fill();

      // Windshield specular highlight
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.fillRect(cabinX + cabinW - 8, -hw + 5, 4, width - 10);

      // Style-specific details
      if (style === 'coupe' || style === 'hyper') {
        // Rear spoiler wing
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-hl - 1, -hw + 1, 5, width - 2);
      } else if (style === 'truck') {
        // Truck bed + rollbar
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-hl + 3, -hw + 3, length * 0.38, width - 6);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.strokeRect(-hl * 0.14, -hw + 4, 4, width - 8);
      }

      // Headlights
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(hl - 3, -hw + 2.5, 3.5, 5);
      ctx.fillRect(hl - 3, hw - 7.5, 3.5, 5);

      // Tail / Brake Lights
      ctx.fillStyle = braking ? '#ff2244' : '#991b1b';
      ctx.fillRect(-hl - 0.5, -hw + 2.5, 3, 5.5);
      ctx.fillRect(-hl - 0.5, hw - 8, 3, 5.5);

      // Nitro exhaust flare
      if (nitroActive) {
        const fl = 14 + Math.random() * 14;
        ctx.fillStyle = style === 'hyper' ? '#c084fc' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(-hl, -5);
        ctx.lineTo(-hl - fl, -3);
        ctx.lineTo(-hl, -1);
        ctx.moveTo(-hl, 1);
        ctx.lineTo(-hl - fl, 3);
        ctx.lineTo(-hl, 5);
        ctx.fill();
      }

      // Police Lightbar
      if (hasSiren) {
        const phase = Math.floor(sirenBlink) % 2 === 0;
        ctx.fillStyle = phase ? '#ef4444' : '#3b82f6';
        ctx.fillRect(cabinX + cabinW * 0.25, -hw + 5, 5, (width - 10) * 0.5);
        ctx.fillStyle = phase ? '#3b82f6' : '#ef4444';
        ctx.fillRect(cabinX + cabinW * 0.25, 0, 5, (width - 10) * 0.5);
      }
    }

    drawPlayerCar(ctx, player, sirenBlink, nightFactor) {
      const s = player.stats;
      const jumpScale = 1 + player.z * 0.008;

      // Ground shadow (offsets when airborne!)
      ctx.save();
      ctx.translate(player.x + 6 + player.z * 0.45, player.y + 8 + player.z * 0.45);
      ctx.rotate(player.angle);
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.14, 0.42 - player.z * 0.0025)})`;
      ctx.beginPath();
      ctx.roundRect(-s.length * 0.5, -s.width * 0.5, s.length, s.width, 7);
      ctx.fill();
      ctx.restore();

      // Car body
      ctx.save();
      ctx.translate(player.x, player.y - player.z * 0.35);
      ctx.rotate(player.angle);
      ctx.scale(jumpScale, jumpScale);
      if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 12) % 2 === 0) {
        ctx.globalAlpha = 0.6;
      }
      this.drawCarBody(
        ctx,
        s.width,
        s.length,
        s.paint.primary,
        s.paint.secondary,
        s.paint.trim,
        s.style,
        player.steerVisual,
        player.braking,
        player.nitroActive,
        sirenBlink,
        s.hasSiren && player.sirenOn,
        s.underglow ? s.underglow.color : null,
        nightFactor
      );
      ctx.restore();
    }

    drawTrafficCar(ctx, tc, nightFactor) {
      ctx.save();
      ctx.translate(tc.x + 4, tc.y + 5);
      ctx.rotate(tc.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.roundRect(-tc.length * 0.5, -tc.width * 0.5, tc.length, tc.width, 5);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(tc.x, tc.y);
      ctx.rotate(tc.angle);
      this.drawCarBody(
        ctx,
        tc.width,
        tc.length,
        tc.color,
        '#1e293b',
        '#ffffff',
        tc.isVan ? 'truck' : 'hatch',
        0,
        false,
        false,
        0,
        false,
        null,
        nightFactor
      );
      if (tc.isTaxi) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-4, -5, 8, 10);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-3, -4, 6, 8);
      }
      ctx.restore();
    }

    drawPoliceCar(ctx, cop, sirenBlink, nightFactor) {
      ctx.save();
      ctx.translate(cop.x + 5, cop.y + 6);
      ctx.rotate(cop.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath();
      ctx.roundRect(-cop.length * 0.5, -cop.width * 0.5, cop.length, cop.width, 6);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(cop.x, cop.y);
      ctx.rotate(cop.angle);
      this.drawCarBody(
        ctx,
        cop.width,
        cop.length,
        '#0f172a',
        '#334155',
        '#f8fafc',
        'police',
        0,
        false,
        false,
        sirenBlink,
        true,
        null,
        nightFactor
      );
      ctx.restore();
    }

    drawBuilding25D(ctx, b, nightFactor) {
      // 2.5D radial extrusion from camera center!
      const persp = 0.0022 * b.height;
      const x1 = b.x;
      const y1 = b.y;
      const x2 = b.x + b.w;
      const y2 = b.y + b.h;

      const rx1 = x1 + (x1 - this.camX) * persp;
      const ry1 = y1 + (y1 - this.camY) * persp;
      const rx2 = x2 + (x2 - this.camX) * persp;
      const ry2 = y2 + (y2 - this.camY) * persp;

      // Ground cast shadow
      const sh = b.height * 0.24;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x1 + sh, y1 + sh, b.w, b.h);

      // Visible extruded side walls
      const drawQuad = (ax, ay, bx, by, cx, cy, dx, dy, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(cx, cy);
        ctx.lineTo(dx, dy);
        ctx.closePath();
        ctx.fill();
      };

      const shadeDark = b.style === 'mesa' ? '#7c2d12' : b.style === 'resort' ? '#cbd5e1' : '#111827';
      const shadeMid = b.wallColor;

      if (this.camY < y1) {
        drawQuad(x1, y1, x2, y1, rx2, ry1, rx1, ry1, shadeMid);
      }
      if (this.camY > y2) {
        drawQuad(x1, y2, x2, y2, rx2, ry2, rx1, ry2, shadeDark);
      }
      if (this.camX < x1) {
        drawQuad(x1, y1, x1, y2, rx1, ry2, rx1, ry1, shadeMid);
      }
      if (this.camX > x2) {
        drawQuad(x2, y1, x2, y2, rx2, ry2, rx2, ry1, shadeDark);
      }

      // Roof polygon
      const rw = rx2 - rx1;
      const rh = ry2 - ry1;
      ctx.fillStyle = b.roofColor;
      ctx.fillRect(rx1, ry1, rw, rh);

      // Roof architectural details
      if (b.style === 'container') {
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 2;
        for (let cx = rx1 + 14; cx < rx2 - 8; cx += 16) {
          ctx.beginPath();
          ctx.moveTo(cx, ry1 + 3);
          ctx.lineTo(cx, ry2 - 3);
          ctx.stroke();
        }
      } else if (b.style === 'mesa') {
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(rx1 + rw * 0.14, ry1 + rh * 0.14, rw * 0.72, rh * 0.72);
      } else {
        // Inset rooftop frame
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx1 + 6, ry1 + 6, rw - 12, rh - 12);

        if (b.hasHelipad && rw > 70 && rh > 70) {
          const cx = (rx1 + rx2) * 0.5;
          const cy = (ry1 + ry2) * 0.5;
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(rw, rh) * 0.28, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.font = 'bold 20px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('H', cx, cy + 1);
        }
      }

      // Neon rooftop trim (extra vibrant at sunset/night!)
      if (b.neon) {
        ctx.strokeStyle = b.neon;
        ctx.lineWidth = 2.5 + nightFactor * 1.5;
        ctx.globalAlpha = 0.55 + nightFactor * 0.45;
        ctx.strokeRect(rx1 + 1, ry1 + 1, rw - 2, rh - 2);
        ctx.globalAlpha = 1;
      }
    }

    drawTrees(ctx, trees, minX, maxX, minY, maxY, now) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        if (t.x < minX || t.x > maxX || t.y < minY || t.y > maxY) continue;
        const sway = Math.sin(now * 2 + t.x * 0.01) * 2.5;
        const persp = 0.0014 * t.height;
        const topX = t.x + (t.x - this.camX) * persp + sway;
        const topY = t.y + (t.y - this.camY) * persp;

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(t.x + 8, t.y + 8, t.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();

        if (t.kind === 'palm') {
          // Trunk
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(t.x, t.y);
          ctx.lineTo(topX, topY);
          ctx.stroke();

          // Fronds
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
          // Cactus
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const ratio = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = p.alpha * ratio;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    drawMissionAndGPS(ctx, state, now) {
      const p = state.player;
      let targetX = null;
      let targetY = null;
      let arrowColor = '#00f5ff';

      if (state.activeMission && state.activeMission.type === 'race') {
        const cp = state.activeMission.checkpoints[state.activeMission.cpIndex];
        if (cp) {
          targetX = cp[0];
          targetY = cp[1];
          arrowColor = '#facc15';

          // Draw pulsing race checkpoint beacon in world!
          const pulse = 68 + Math.sin(now * 7) * 10;
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.beginPath();
          ctx.arc(targetX, targetY, pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(targetX, targetY, pulse, 0, Math.PI * 2);
          ctx.stroke();

          // Next checkpoint ghost preview
          const nextCp = state.activeMission.checkpoints[state.activeMission.cpIndex + 1];
          if (nextCp) {
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
            ctx.lineWidth = 3;
            ctx.setLineDash([14, 14]);
            ctx.beginPath();
            ctx.moveTo(targetX, targetY);
            ctx.lineTo(nextCp[0], nextCp[1]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      } else if (state.waypoint) {
        targetX = state.waypoint.x;
        targetY = state.waypoint.y;
        arrowColor = '#ff2a85';

        // Draw waypoint marker
        ctx.strokeStyle = '#ff2a85';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(targetX, targetY, 44 + Math.sin(now * 6) * 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (targetX !== null) {
        const dx = targetX - p.x;
        const dy = targetY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 130) {
          const ang = Math.atan2(dy, dx);
          const ax = p.x + Math.cos(ang) * 74;
          const ay = p.y + Math.sin(ang) * 74;
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.fillStyle = arrowColor;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(16, 0);
          ctx.lineTo(-10, -10);
          ctx.lineTo(-5, 0);
          ctx.lineTo(-10, 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    drawPopups(ctx, popups) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < popups.length; i++) {
        const pop = popups[i];
        const alpha = Math.min(1, pop.life / (pop.maxLife * 0.4));
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${Math.round(18 * pop.scale)}px system-ui, sans-serif`;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 5;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;
    }

    drawLighting(ctx, state, light, minX, maxX, minY, maxY) {
      // Ambient Sunset/Night Veil
      if (light.tint) {
        ctx.fillStyle = light.tint;
        ctx.fillRect(minX - 100, minY - 100, maxX - minX + 200, maxY - minY + 200);
      }

      if (light.nightFactor <= 0.1) return;

      // Additive headlights, streetlamps & police strobes!
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Headlight beam helper
      const drawHeadlights = (x, y, angle, len, alpha) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(16, 0, len, 0);
        grad.addColorStop(0, `rgba(254, 249, 195, ${(0.36 * alpha).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(18, -9);
        ctx.lineTo(len, -58);
        ctx.lineTo(len, 58);
        ctx.lineTo(18, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      if (state.mode !== 'title') {
        drawHeadlights(state.player.x, state.player.y, state.player.angle, 240, light.nightFactor);
      }
      for (let i = 0; i < state.traffic.cars.length; i++) {
        const tc = state.traffic.cars[i];
        if (tc.x < minX || tc.x > maxX || tc.y < minY || tc.y > maxY) continue;
        drawHeadlights(tc.x, tc.y, tc.angle, 150, light.nightFactor * 0.7);
      }
      for (let i = 0; i < state.traffic.cops.length; i++) {
        const cop = state.traffic.cops[i];
        if (cop.x < minX || cop.x > maxX || cop.y < minY || cop.y > maxY) continue;
        drawHeadlights(cop.x, cop.y, cop.angle, 190, light.nightFactor * 0.85);
        // Police strobe glow pool
        const isRed = Math.floor(state.traffic.sirenBlink) % 2 === 0;
        const g = ctx.createRadialGradient(cop.x, cop.y, 4, cop.x, cop.y, 95);
        g.addColorStop(0, isRed ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cop.x, cop.y, 95, 0, Math.PI * 2);
        ctx.fill();
      }

      // Streetlamp pools
      const lamps = this.world.streetlamps;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        if (l.x < minX || l.x > maxX || l.y < minY || l.y > maxY) continue;
        const g = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 88);
        g.addColorStop(0, `rgba(255, 214, 130, ${(0.24 * light.nightFactor).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 214, 130, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(l.x, l.y, 88, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    renderMinimap(state, now) {
      const mctx = this.mctx;
      const mc = this.minimapCanvas;
      const size = mc.width;
      const w = this.world;
      const cacheSize = this.mapCache.width;
      const p = state.player;

      mctx.clearRect(0, 0, size, size);

      // Zoomed window centered on player!
      const mapRadiusWorld = 1650;
      const pxCache = (p.x / w.WORLD_SIZE) * cacheSize;
      const pyCache = (p.y / w.WORLD_SIZE) * cacheSize;
      const radCache = (mapRadiusWorld / w.WORLD_SIZE) * cacheSize;

      mctx.save();
      mctx.beginPath();
      mctx.roundRect(0, 0, size, size, 16);
      mctx.clip();

      mctx.fillStyle = '#0c4a6e';
      mctx.fillRect(0, 0, size, size);
      mctx.drawImage(
        this.mapCache,
        pxCache - radCache,
        pyCache - radCache,
        radCache * 2,
        radCache * 2,
        0,
        0,
        size,
        size
      );

      const toMini = (wx, wy) => ({
        x: size * 0.5 + ((wx - p.x) / (mapRadiusWorld * 2)) * size,
        y: size * 0.5 + ((wy - p.y) / (mapRadiusWorld * 2)) * size
      });

      // Repair shops (green dots)
      mctx.fillStyle = '#34d399';
      for (const s of w.repairShops) {
        const pt = toMini(s.x, s.y);
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
        mctx.fill();
      }

      // Missions (cyan/pink squares)
      if (!state.activeMission) {
        for (const m of w.missions) {
          const pt = toMini(m.x, m.y);
          mctx.fillStyle = m.type === 'drift' ? '#ff2a85' : m.type === 'smash' ? '#f97316' : '#00f5ff';
          mctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
        }
      } else if (state.activeMission.type === 'race') {
        const cp = state.activeMission.checkpoints[state.activeMission.cpIndex];
        if (cp) {
          const pt = toMini(cp[0], cp[1]);
          mctx.fillStyle = '#facc15';
          mctx.beginPath();
          mctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
          mctx.fill();
        }
      }

      // Waypoint
      if (state.waypoint) {
        const pt = toMini(state.waypoint.x, state.waypoint.y);
        mctx.strokeStyle = '#ff2a85';
        mctx.lineWidth = 2.5;
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        mctx.stroke();
      }

      // Cops (flashing red/blue!)
      const flashRed = Math.floor(now * 8) % 2 === 0;
      for (const cop of state.traffic.cops) {
        const pt = toMini(cop.x, cop.y);
        mctx.fillStyle = flashRed ? '#ef4444' : '#3b82f6';
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        mctx.fill();
      }

      // Player directional arrow at center
      mctx.translate(size * 0.5, size * 0.5);
      mctx.rotate(p.angle);
      mctx.fillStyle = '#ffffff';
      mctx.strokeStyle = '#0f172a';
      mctx.lineWidth = 2;
      mctx.beginPath();
      mctx.moveTo(8, 0);
      mctx.lineTo(-6, -5.5);
      mctx.lineTo(-3, 0);
      mctx.lineTo(-6, 5.5);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();
      mctx.restore();
    }

    renderFullMap(targetCanvas, state) {
      const c = targetCanvas.getContext('2d');
      const size = targetCanvas.width;
      const w = this.world;
      const scale = size / w.WORLD_SIZE;

      c.clearRect(0, 0, size, size);
      c.drawImage(this.mapCache, 0, 0, size, size);

      // District Labels
      c.font = 'bold 11px system-ui, sans-serif';
      c.textAlign = 'center';
      const labels = [
        ['NEON DOWNTOWN', 3500, 3500, '#00f5ff'],
        ['SUNSET COAST', 1350, 2700, '#ff8fa3'],
        ['REDROCK CANYON', 5750, 3600, '#fbbf24'],
        ['STUNT PARK', 3300, 5480, '#7dd3fc'],
        ['APEX RACEWAY', 3850, 1280, '#86efac']
      ];
      for (const [text, lx, ly, col] of labels) {
        c.fillStyle = 'rgba(15,23,42,0.72)';
        c.fillText(text, lx * scale + 1, ly * scale + 1);
        c.fillStyle = col;
        c.fillText(text, lx * scale, ly * scale);
      }

      // Repair Shops
      c.fillStyle = '#34d399';
      for (const s of w.repairShops) {
        c.beginPath();
        c.arc(s.x * scale, s.y * scale, 4.5, 0, Math.PI * 2);
        c.fill();
      }

      // Missions
      for (const m of w.missions) {
        c.fillStyle = m.type === 'drift' ? '#ff2a85' : m.type === 'smash' ? '#f97316' : '#00f5ff';
        c.fillRect(m.x * scale - 4, m.y * scale - 4, 8, 8);
      }

      // Uncollected Golden Crates
      c.fillStyle = '#facc15';
      for (const cr of w.collectibles) {
        if (state.save.collectedCrates.includes(cr.id)) continue;
        c.beginPath();
        c.arc(cr.x * scale, cr.y * scale, 3, 0, Math.PI * 2);
        c.fill();
      }

      // Waypoint
      if (state.waypoint) {
        c.strokeStyle = '#ff2a85';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(state.waypoint.x * scale, state.waypoint.y * scale, 9, 0, Math.PI * 2);
        c.stroke();
      }

      // Player
      c.save();
      c.translate(state.player.x * scale, state.player.y * scale);
      c.rotate(state.player.angle);
      c.fillStyle = '#ffffff';
      c.strokeStyle = '#0f172a';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(9, 0);
      c.lineTo(-6, -6);
      c.lineTo(-3, 0);
      c.lineTo(-6, 6);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }

  window.OverdriveRenderer = { WorldRenderer };
})();
