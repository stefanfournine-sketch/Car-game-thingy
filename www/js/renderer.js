// Overdrive Bay v1.1 — 2.5D Extruded Renderer with Building Windows, Streetlights, Crosswalks & Rural Detail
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

      this.camX = 8550;
      this.camY = 9480;
      this.zoom = 1.0;
      this.shake = 0;

      this.mapCache = this.buildMapCache(480);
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

      c.fillStyle = '#0c4a6e';
      c.fillRect(0, 0, size, size);

      const step = 4;
      for (let py = 0; py < size; py += step) {
        for (let px = 0; px < size; px += step) {
          const wx = (px + step * 0.5) / scale;
          const wy = (py + step * 0.5) / scale;
          const b = w.getBiome(wx, wy);
          if (b === 'ocean') continue;
          if (b === 'beach') c.fillStyle = '#e6c28b';
          else if (b === 'coast') c.fillStyle = '#3f6e52';
          else if (b === 'rural') c.fillStyle = '#4e7a3b';
          else if (b === 'hills') c.fillStyle = '#2d5a3c';
          else if (b === 'canyon') c.fillStyle = '#b45a32';
          else if (b === 'harbor') c.fillStyle = '#475569';
          else c.fillStyle = '#283244';
          c.fillRect(px, py, step + 0.5, step + 0.5);
        }
      }

      // Rural farm fields on map
      for (const f of w.farmFields) {
        c.fillStyle = f.color;
        c.fillRect(f.x * scale, f.y * scale, f.w * scale, f.h * scale);
      }

      // Lakes
      c.fillStyle = '#0ea5e9';
      for (const l of w.lakes) {
        c.beginPath();
        c.ellipse(l.x * scale, l.y * scale, l.rx * scale, l.ry * scale, 0, 0, Math.PI * 2);
        c.fill();
      }

      // Pads & Urban Parks
      for (const p of w.pads) {
        c.fillStyle = p.type === 'park' ? '#2e7d47' : '#334155';
        c.fillRect(p.x * scale, p.y * scale, p.w * scale, p.h * scale);
      }

      // Roads (dirt underneath paved & track)
      c.lineCap = 'round';
      c.lineJoin = 'round';
      const roadOrder = (t) => (t === 'dirt' ? 0 : t === 'track' ? 2 : 1);
      const sortedRoads = w.roads.slice().sort((a, b) => roadOrder(a.type) - roadOrder(b.type));
      for (const r of sortedRoads) {
        c.strokeStyle =
          r.type === 'dirt' ? '#d98a4e' :
          r.type === 'pier' ? '#b07b4f' :
          r.type === 'track' ? '#1e293b' : '#64748b';
        c.lineWidth = Math.max(1.8, r.width * scale);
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
        const t = performance.now() * 0.00016;
        this.camX = 8550 + Math.cos(t) * 1400;
        this.camY = 8800 + Math.sin(t * 1.25) * 1100;
        this.zoom = 0.88;
        return;
      }

      const lookAhead = 0.28;
      const desiredX = targetX + vx * lookAhead;
      const desiredY = targetY + vy * lookAhead;
      const smooth = 1 - Math.exp(-7.5 * dt);
      this.camX += (desiredX - this.camX) * smooth;
      this.camY += (desiredY - this.camY) * smooth;

      const baseScale = Math.min(this.width, this.height) < 420 ? 0.84 : 0.96;
      const speedZoom = Math.min(0.24, (speed / 860) * 0.24);
      const targetZoom = baseScale - speedZoom;
      this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-4.0 * dt));

      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - 36 * dt);
      }
    }

    getLighting(timeOfDay) {
      if (timeOfDay < 0.42) {
        return { darkness: 0, tint: null, nightFactor: 0 };
      } else if (timeOfDay < 0.58) {
        const t = (timeOfDay - 0.42) / 0.16;
        return {
          darkness: t * 0.28,
          tint: `rgba(255, 110, 50, ${(Math.sin(t * Math.PI) * 0.2).toFixed(3)})`,
          nightFactor: t * 0.62
        };
      } else if (timeOfDay < 0.86) {
        return {
          darkness: 0.56,
          tint: 'rgba(10, 18, 46, 0.46)',
          nightFactor: 1.0
        };
      } else {
        const t = (timeOfDay - 0.86) / 0.14;
        return {
          darkness: (1 - t) * 0.56,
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
      const viewRad = Math.hypot(viewW, viewH) * 0.58 + 220;
      const minX = this.camX - viewW * 0.5 - 200;
      const maxX = this.camX + viewW * 0.5 + 200;
      const minY = this.camY - viewH * 0.5 - 200;
      const maxY = this.camY + viewH * 0.5 + 200;

      ctx.fillStyle = '#0c5c7a';
      ctx.fillRect(0, 0, this.width, this.height);

      ctx.translate(this.width * 0.5 + shakeX, this.height * 0.5 + shakeY);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX, -this.camY);

      // 1. Biome Ground, Rural Farm Fields, Beaches & Lakes
      this.drawGround(ctx, minX, maxX, minY, maxY, now);

      // 2. Pads, Roads, Sidewalks & Crosswalks
      this.drawPadsAndRoads(ctx, minX, maxX, minY, maxY, now);
      const visIntersections = w.queryIntersections(this.camX, this.camY, viewRad);
      this.drawIntersections(ctx, visIntersections, now);

      // 3. Persistent Skidmarks
      this.drawSkids(ctx, state.fx.skids, minX, maxX, minY, maxY);

      // 4. Interactive Spots (Repair Shops, Ramps, Speed Traps, Missions, Crates)
      this.drawInteractiveSpots(ctx, state, minX, maxX, minY, maxY, now);

      // 5. Smashable Props (including rural hay bales!)
      this.drawProps(ctx, w.props, minX, maxX, minY, maxY);

      // 6. Central Plaza Fountain
      if (w.fountain.x > minX - 100 && w.fountain.x < maxX + 100 && w.fountain.y > minY - 100 && w.fountain.y < maxY + 100) {
        this.drawFountain(ctx, w.fountain, now);
      }

      // 7. Vehicles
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

      // 8. 2.5D Extruded Buildings WITH PERSPECTIVE WINDOWS!
      const visibleBuildings = w.queryBuildings(this.camX, this.camY, viewRad);
      visibleBuildings.sort((a, b) => {
        const da = (a.x + a.w * 0.5 - this.camX) ** 2 + (a.y + a.h * 0.5 - this.camY) ** 2;
        const db = (b.x + b.w * 0.5 - this.camX) ** 2 + (b.y + b.h * 0.5 - this.camY) ** 2;
        return db - da;
      });
      for (let i = 0; i < visibleBuildings.length; i++) {
        this.drawBuilding25D(ctx, visibleBuildings[i], light.nightFactor);
      }

      // 9. Physical 2.5D Streetlights & Traffic Signal Posts!
      const visLamps = w.queryLamps(this.camX, this.camY, viewRad);
      this.drawStreetlights(ctx, visLamps, light.nightFactor);

      // 10. Trees
      const visTrees = w.queryTrees(this.camX, this.camY, viewRad);
      this.drawTrees(ctx, visTrees, minX, maxX, minY, maxY, now);

      // 11. Particles
      this.drawParticles(ctx, state.fx.particles);

      // 12. Mission Checkpoint & GPS Guidance Arrow
      if (state.mode !== 'title') {
        this.drawMissionAndGPS(ctx, state, now);
      }

      // 13. Floating Popups
      this.drawPopups(ctx, state.fx.popups);

      // 14. Dynamic Sunset / Night Lighting, Headlights & Glowing Streetlamp Pools
      if (light.nightFactor > 0.05 || light.tint) {
        this.drawLighting(ctx, state, light, visLamps, minX, maxX, minY, maxY);
      }

      ctx.restore();

      // 15. Minimap
      if (this.mctx && state.mode === 'playing') {
        this.renderMinimap(state, now);
      }
    }

    drawGround(ctx, minX, maxX, minY, maxY, now) {
      const w = this.world;

      // Animated Ocean Ripples
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 3;
      const waveStep = 170;
      const startWX = Math.floor(minX / waveStep) * waveStep;
      const startWY = Math.floor(minY / waveStep) * waveStep;
      ctx.beginPath();
      for (let wy = startWY; wy <= maxY; wy += waveStep) {
        for (let wx = startWX; wx <= maxX; wx += waveStep) {
          if (wx < 1900 || wy < 900 || wy > 16500 || wx > 16900) {
            const ox = Math.sin(now * 1.4 + wy * 0.008) * 20;
            ctx.moveTo(wx + ox, wy);
            ctx.lineTo(wx + ox + 52, wy);
          }
        }
      }
      ctx.stroke();

      // Base Island Landmasses across 18000x18000
      // Pinewood Hills (North)
      ctx.fillStyle = '#2d5a3e';
      ctx.fillRect(1500, 760, 15650, 4800);
      // Cloverdale Rural Farmlands (North-West)
      ctx.fillStyle = '#4c773a';
      ctx.fillRect(1500, 760, 5350, 4850);
      // Soft gradient blend between Cloverdale (#4c773a) and Pinewood (#2d5a3e) so there is zero hard vertical seam!
      if (maxX > 6500 && minX < 7200 && minY < 5700) {
        const g1 = ctx.createLinearGradient(6580, 0, 7120, 0);
        g1.addColorStop(0, '#4c773a');
        g1.addColorStop(1, '#2d5a3e');
        ctx.fillStyle = g1;
        ctx.fillRect(6580, 760, 540, 4850);
      }
      // Sunset Coast Grassy Strip (West)
      ctx.fillStyle = '#3b6e4c';
      ctx.fillRect(1800, 5400, 3250, 10800);
      // Metro Downtown Urban Concrete Base (Center)
      ctx.fillStyle = '#273041';
      ctx.fillRect(4900, 5450, 7100, 6650);
      // Redrock Canyon Desert (East)
      ctx.fillStyle = '#b45a30';
      ctx.fillRect(11950, 4800, 5200, 7250);
      // Soft blend between Pinewood Hills (#2d5a3e) and Redrock Canyon (#b45a30)
      if (maxX > 11900 && minY < 5300 && maxY > 4500) {
        const g2 = ctx.createLinearGradient(0, 4580, 0, 5120);
        g2.addColorStop(0, '#2d5a3e');
        g2.addColorStop(1, '#b45a30');
        ctx.fillStyle = g2;
        ctx.fillRect(11950, 4580, 5200, 540);
      }
      // Harbor Industrial Concrete (South)
      ctx.fillStyle = '#475569';
      ctx.fillRect(4600, 12000, 7350, 4750);
      // Oakridge Valley Rural Farmlands (South-East)
      ctx.fillStyle = '#4f7a3c';
      ctx.fillRect(11850, 11950, 5300, 4800);
      // Soft blend between Redrock Canyon (#b45a30) and Oakridge Valley (#4f7a3c)
      if (maxX > 11800 && minY < 12300 && maxY > 11650) {
        const g3 = ctx.createLinearGradient(0, 11700, 0, 12220);
        g3.addColorStop(0, '#b45a30');
        g3.addColorStop(1, '#4f7a3c');
        ctx.fillStyle = g3;
        ctx.fillRect(11850, 11700, 5300, 520);
      }

      // Rural Patchwork Farm Fields with Plowed Furrows & Wooden Fences!
      for (const f of w.farmFields) {
        if (f.x + f.w < minX || f.x > maxX || f.y + f.h < minY || f.y > maxY) continue;
        ctx.fillStyle = f.color;
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.fillStyle = f.stripe;
        for (let sy = f.y + 16; sy < f.y + f.h - 10; sy += 28) {
          ctx.fillRect(f.x + 8, sy, f.w - 16, 10);
        }
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        ctx.strokeRect(f.x + 2, f.y + 2, f.w - 4, f.h - 4);
      }

      // Organic Golden Beach Strip & Surf Foam along the West Coast
      if (minX < 2800) {
        ctx.beginPath();
        ctx.moveTo(2550, 760);
        for (let y = 760; y <= 16800; y += 160) {
          ctx.lineTo(w.getWestCoastX(y), y);
        }
        ctx.lineTo(2550, 16800);
        ctx.closePath();
        ctx.fillStyle = '#eab676';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, 720);
        for (let y = 720; y <= 16900; y += 160) {
          ctx.lineTo(w.getWestCoastX(y), y);
        }
        ctx.lineTo(0, 16900);
        ctx.closePath();
        ctx.fillStyle = '#0e7490';
        ctx.fill();

        ctx.beginPath();
        const y0 = Math.max(760, Math.floor(minY / 120) * 120);
        const y1 = Math.min(16750, maxY + 120);
        for (let y = y0; y <= y1; y += 120) {
          const fx = w.getWestCoastX(y) + Math.sin(now * 2.2 + y * 0.012) * 10;
          if (y === y0) ctx.moveTo(fx, y);
          else ctx.lineTo(fx, y);
        }
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.lineWidth = 10;
        ctx.stroke();

        const umbrellaColors = ['#ff4d6d', '#00d4ff', '#ffd166', '#a855f7'];
        for (let y = 4400; y < 14200; y += 340) {
          if (y < minY - 40 || y > maxY + 40 || Math.abs(y - 8800) < 180) continue;
          const ux = w.getWestCoastX(y) + 240 + ((y * 17) % 140);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.beginPath();
          ctx.arc(ux + 6, y + 6, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = umbrellaColors[(y / 340) % umbrellaColors.length | 0];
          ctx.beginPath();
          ctx.arc(ux, y, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ux, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Lakes & Ponds
      for (const l of w.lakes) {
        if (l.x + l.rx < minX || l.x - l.rx > maxX || l.y + l.ry < minY || l.y - l.ry > maxY) continue;
        ctx.fillStyle = l.name === 'Redrock Oasis' ? '#eab676' : '#4d7c5f';
        ctx.beginPath();
        ctx.ellipse(l.x, l.y, l.rx + 28, l.ry + 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.ellipse(l.x, l.y, l.rx, l.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(l.x, l.y, l.rx * (0.72 + Math.sin(now * 2) * 0.03), l.ry * (0.72 + Math.sin(now * 2) * 0.03), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawPadsAndRoads(ctx, minX, maxX, minY, maxY, now) {
      const w = this.world;

      // Special Pads & Downtown Urban Parks
      for (const p of w.pads) {
        if (p.x + p.w < minX || p.x > maxX || p.y + p.h < minY || p.y > maxY) continue;
        if (p.type === 'stunt_pad') {
          ctx.fillStyle = '#334155';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 6;
          ctx.strokeRect(p.x + 14, p.y + 14, p.w - 28, p.h - 28);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 10;
          ctx.setLineDash([28, 18]);
          ctx.beginPath();
          ctx.arc(7400, 13900, 420, 0, Math.PI * 2);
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
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(8550, 8800, 220, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.type === 'park') {
          ctx.fillStyle = '#2d6a4f';
          ctx.fillRect(p.x, p.y, p.w, p.h);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 10;
          ctx.strokeRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(p.x + p.w * 0.5 - 24, p.y + 10, 48, p.h - 20);
          ctx.fillRect(p.x + 10, p.y + p.h * 0.5 - 24, p.w - 20, 48);
          ctx.beginPath();
          ctx.arc(p.x + p.w * 0.5, p.y + p.h * 0.5, 64, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const inView = (r) => {
        const pad = r.width + 40;
        return !(Math.max(r.x1, r.x2) + pad < minX || Math.min(r.x1, r.x2) - pad > maxX ||
                 Math.max(r.y1, r.y2) + pad < minY || Math.min(r.y1, r.y2) - pad > maxY);
      };

      // LAYER 1: DIRT ROADS FIRST (strictly underneath paved roads & raceway so dirt caps NEVER paste over tarmac!)
      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        if (r.type !== 'dirt' || !inView(r)) continue;
        ctx.strokeStyle = '#8b4513';
        ctx.lineWidth = r.width + 20;
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
      }
      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        if (r.type !== 'dirt' || !inView(r)) continue;
        ctx.strokeStyle = '#c2713c';
        ctx.lineWidth = r.width;
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
      }

      // LAYER 2: PAVED ROADS & PIER (Sidewalks/Shoulders -> Asphalt -> Dashed Centerlines)
      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        if (r.type === 'dirt' || r.type === 'track' || !inView(r)) continue;
        if (r.type === 'pier') {
          ctx.strokeStyle = '#6b4226';
          ctx.lineWidth = r.width + 14;
        } else if (r.type === 'boulevard' || r.type === 'avenue') {
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = r.width + 36;
        } else {
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = r.width + 18;
        }
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
      }

      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        if (r.type === 'dirt' || r.type === 'track' || !inView(r)) continue;
        ctx.strokeStyle = r.type === 'pier' ? '#a47148' : '#1f2937';
        ctx.lineWidth = r.width;
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();

        if (r.type === 'pier') {
          ctx.strokeStyle = 'rgba(70, 38, 16, 0.45)';
          ctx.lineWidth = 3;
          for (let px = 960; px <= 3080; px += 24) {
            if (px < minX || px > maxX) continue;
            ctx.beginPath();
            ctx.moveTo(px, 8800 - r.width * 0.48);
            ctx.lineTo(px, 8800 + r.width * 0.48);
            ctx.stroke();
          }
        }
      }

      for (let i = 0; i < w.roads.length; i++) {
        const r = w.roads[i];
        if (r.type === 'dirt' || r.type === 'track' || !r.markings || !inView(r)) continue;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 4;
        ctx.setLineDash([28, 28]);
        ctx.beginPath();
        ctx.moveTo(r.x1, r.y1);
        ctx.lineTo(r.x2, r.y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // LAYER 3: GRAND APEX RACEWAY (drawn ON TOP as one seamless continuous closed circuit — zero corner artifacts or dirt overlaps!)
      if (maxX > 6900 && minX < 14200 && maxY > 1500 && minY < 4300) {
        const pts = w.racewayPts;
        const traceTrack = () => {
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) {
            ctx.lineTo(pts[k][0], pts[k][1]);
          }
          ctx.closePath();
        };

        // Red & white alternating apex curbs
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 222;
        traceTrack();
        ctx.stroke();

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 222;
        ctx.setLineDash([32, 32]);
        traceTrack();
        ctx.stroke();
        ctx.setLineDash([]);

        // Dark racing tarmac
        ctx.strokeStyle = '#1e2530';
        ctx.lineWidth = 200;
        traceTrack();
        ctx.stroke();

        // Crisp subtle racing centerline
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 4;
        ctx.setLineDash([30, 30]);
        traceTrack();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Checkered Start/Finish Line on Grand Apex Raceway
      if (minX < 10700 && maxX > 10300 && minY < 4200 && maxY > 3900) {
        const sx = 10480;
        const sy = 3954;
        const sq = 16;
        for (let row = 0; row < 12; row++) {
          for (let col = 0; col < 2; col++) {
            ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#0f172a';
            ctx.fillRect(sx + col * sq, sy + row * sq, sq, sq);
          }
        }
      }
    }

    drawIntersections(ctx, intersections, now) {
      // Zebra crosswalks & stop lines at every downtown intersection for real city vibes!
      const signalPhase = Math.floor(now / 6) % 2;
      for (let i = 0; i < intersections.length; i++) {
        const it = intersections[i];
        const half = it.size * 0.5;
        ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
        const stripeCount = 6;
        const span = it.size * 0.72;
        const step = span / stripeCount;

        // North & South crosswalks
        for (let k = 0; k < stripeCount; k++) {
          const sx = it.x - span * 0.5 + k * step + 4;
          ctx.fillRect(sx, it.y - half - 22, step * 0.52, 18);
          ctx.fillRect(sx, it.y + half + 4, step * 0.52, 18);
        }
        // West & East crosswalks
        for (let k = 0; k < stripeCount; k++) {
          const sy = it.y - span * 0.5 + k * step + 4;
          ctx.fillRect(it.x - half - 22, sy, 18, step * 0.52);
          ctx.fillRect(it.x + half + 4, sy, 18, step * 0.52);
        }

        // Corner traffic signal indicator dots
        if (it.hasSignals) {
          const nsCol = signalPhase === 0 ? '#22c55e' : '#ef4444';
          const ewCol = signalPhase === 0 ? '#ef4444' : '#22c55e';
          const off = half + 12;
          const corners = [
            [it.x - off, it.y - off, nsCol],
            [it.x + off, it.y + off, nsCol],
            [it.x + off, it.y - off, ewCol],
            [it.x - off, it.y + off, ewCol]
          ];
          for (const [cx, cy, col] of corners) {
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(cx, cy, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(cx, cy, 4, 0, Math.PI * 2);
            ctx.fill();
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

      for (const s of w.repairShops) {
        if (s.x < minX || s.x > maxX || s.y < minY || s.y > maxY) continue;
        const pulse = 0.88 + Math.sin(now * 4) * 0.12;
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * 0.82, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ecfdf5';
        ctx.fillRect(s.x - 18, s.y - 6, 36, 12);
        ctx.fillRect(s.x - 6, s.y - 18, 12, 36);

        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText('REPAIR + NITRO', s.x, s.y + s.radius + 16);
      }

      for (const r of w.ramps) {
        if (r.x < minX || r.x > maxX || r.y < minY || r.y > maxY) continue;
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.angle);

        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(-r.w * 0.5 + 8, -r.h * 0.5 + 8, r.w, r.h);

        const grad = ctx.createLinearGradient(-r.w * 0.5, 0, r.w * 0.5, 0);
        grad.addColorStop(0, '#334155');
        grad.addColorStop(0.75, '#64748b');
        grad.addColorStop(1, '#facc15');
        ctx.fillStyle = grad;
        ctx.fillRect(-r.w * 0.5, -r.h * 0.5, r.w, r.h);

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

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 4;
        ctx.strokeRect(-r.w * 0.5, -r.h * 0.5, r.w, r.h);
        ctx.restore();
      }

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
        ctx.fillText(`SPEED TRAP ${t.targetKmh} KM/H`, t.x, t.y - t.radius - 8);
      }

      if (!state.activeMission) {
        for (const m of w.missions) {
          if (m.x < minX || m.x > maxX || m.y < minY || m.y > maxY) continue;
          const color = m.type === 'drift' ? '#fb7185' : m.type === 'smash' ? '#fb923c' : '#38bdf8';
          const pulse = 56 + Math.sin(now * 5) * 7;
          ctx.fillStyle = m.type === 'drift' ? 'rgba(251,113,133,0.18)' : m.type === 'smash' ? 'rgba(251,146,60,0.18)' : 'rgba(56,189,248,0.18)';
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

      for (const c of w.collectibles) {
        if (state.save.collectedCrates.includes(c.id)) continue;
        if (c.x < minX || c.x > maxX || c.y < minY || c.y > maxY) continue;

        const bob = Math.sin(now * 4 + c.x) * 4;
        ctx.save();
        ctx.translate(c.x, c.y + bob);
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
        } else if (p.kind === 'hay') {
          // Rural golden hay bale!
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.roundRect(-14, -10, 28, 20, 4);
          ctx.fill();
          ctx.strokeStyle = '#a16207';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-6, -10);
          ctx.lineTo(-6, 10);
          ctx.moveTo(6, -10);
          ctx.lineTo(6, 10);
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
      const r1 = ((now * 32) % 52) + 8;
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

      // Wheels
      ctx.fillStyle = '#0f172a';
      const wheelW = style === 'truck' || style === 'rally' ? 11.5 : 10;
      const wheelH = style === 'truck' ? 6.5 : style === 'rally' ? 5.5 : 5;
      ctx.fillRect(-hl + 7, -hw - 2.5, wheelW, wheelH);
      ctx.fillRect(-hl + 7, hw - wheelH + 2.5, wheelW, wheelH);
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
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (style === 'police') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-hl * 0.35, -hw + 1, length * 0.42, width - 2);
      } else if (style === 'rally') {
        // Group B Rally livery stripe + hood scoop + quad rally fog lamps!
        ctx.fillStyle = trim;
        ctx.fillRect(-hl + 3, -hw + 2, length - 6, 3);
        ctx.fillRect(-hl + 3, hw - 5, length - 6, 3);
        // Hood vents
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(hl * 0.22, -5, 8, 3.5);
        ctx.fillRect(hl * 0.22, 1.5, 8, 3.5);
        // Quad rally pod fog lights on nose
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(hl - 1, -7, 3, 3);
        ctx.fillRect(hl - 1, -2.5, 3, 3);
        ctx.fillRect(hl - 1, 1.5, 3, 3);
        ctx.fillRect(hl - 1, 5, 3, 3);
      } else if (style === 'muscle' || style === 'hyper') {
        ctx.fillStyle = trim;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-hl + 2, -3.5, length - 4, 2.5);
        ctx.fillRect(-hl + 2, 1, length - 4, 2.5);
        ctx.globalAlpha = 1;
      }

      // Windshield & Cabin
      ctx.fillStyle = '#0f172a';
      const cabinX = style === 'truck' ? -hl * 0.08 : -hl * 0.38;
      const cabinW = style === 'truck' ? length * 0.48 : length * 0.56;
      ctx.beginPath();
      ctx.roundRect(cabinX, -hw + 3.5, cabinW, width - 7, 4);
      ctx.fill();

      ctx.fillStyle = style === 'police' ? '#f8fafc' : secondary;
      ctx.beginPath();
      ctx.roundRect(cabinX + 3, -hw + 5.5, cabinW * 0.52, width - 11, 3);
      ctx.fill();

      // Roof air scoop on Rally car
      if (style === 'rally') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cabinX + cabinW * 0.28, -3, 7, 6);
      }

      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.fillRect(cabinX + cabinW - 8, -hw + 5, 4, width - 10);

      if (style === 'coupe' || style === 'hyper' || style === 'rally') {
        ctx.fillStyle = style === 'rally' ? trim : '#0f172a';
        ctx.fillRect(-hl - 1, -hw + 1, 5, width - 2);
      } else if (style === 'truck') {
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

      ctx.save();
      ctx.translate(player.x + 6 + player.z * 0.45, player.y + 8 + player.z * 0.45);
      ctx.rotate(player.angle);
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.14, 0.42 - player.z * 0.0025)})`;
      ctx.beginPath();
      ctx.roundRect(-s.length * 0.5, -s.width * 0.5, s.length, s.width, 7);
      ctx.fill();
      ctx.restore();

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

    // Perspective-mapped architectural windows drawn cleanly across each visible 2.5D wall face!
    drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, nightFactor, faceId) {
      if (!b.floors || b.floors <= 0 || b.winStyle === 'none') return;

      const edgeLen = Math.hypot(bx - ax, by - ay);
      const wallDepth = Math.hypot(dx - ax, dy - ay);
      if (wallDepth < 8 || edgeLen < 35) return; // Skip razor-thin sliver faces

      const cols = Math.max(2, Math.min(7, Math.floor(edgeLen / 30)));
      const rows = Math.max(1, Math.min(8, b.floors));

      // Bilinear point inside wall quad: u in [0..1] along wall width, v in [0..1] ground->roof
      const pt = (u, v) => {
        const gx = ax + (bx - ax) * u;
        const gy = ay + (by - ay) * u;
        const rx = dx + (cx - dx) * u;
        const ry = dy + (cy - dy) * u;
        return [gx + (rx - gx) * v, gy + (ry - gy) * v];
      };

      const padU = 0.08;
      const padV = 0.11;
      const stepU = (1 - padU * 2) / cols;
      const stepV = (1 - padV * 2) / rows;
      const winW = stepU * (b.winStyle === 'glass' ? 0.72 : 0.58);
      const winH = stepV * 0.56;

      for (let r = 0; r < rows; r++) {
        const v0 = padV + r * stepV + (stepV - winH) * 0.5;
        const v1 = v0 + winH;
        for (let c = 0; c < cols; c++) {
          const u0 = padU + c * stepU + (stepU - winW) * 0.5;
          const u1 = u0 + winW;

          // Deterministic hash decides if this window is lit at dusk/night
          const h = ((b.winSeed * 13 + r * 37 + c * 19 + faceId * 53) & 255);
          const isLit = nightFactor > 0.25 && (h % 100) < (b.winStyle === 'office' ? 62 : 50);

          if (isLit) {
            const warm = h % 3 !== 0;
            ctx.fillStyle = warm
              ? `rgba(253, 230, 138, ${(0.55 + nightFactor * 0.42).toFixed(2)})`
              : `rgba(186, 230, 253, ${(0.5 + nightFactor * 0.4).toFixed(2)})`;
          } else if (b.winStyle === 'barn') {
            ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
          } else if (b.winStyle === 'glass') {
            ctx.fillStyle = nightFactor > 0.5 ? 'rgba(30, 58, 95, 0.85)' : 'rgba(125, 200, 245, 0.58)';
          } else {
            ctx.fillStyle = nightFactor > 0.5 ? 'rgba(15, 23, 42, 0.82)' : 'rgba(148, 197, 235, 0.48)';
          }

          const p0 = pt(u0, v0);
          const p1 = pt(u1, v0);
          const p2 = pt(u1, v1);
          const p3 = pt(u0, v1);

          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
          ctx.lineTo(p2[0], p2[1]);
          ctx.lineTo(p3[0], p3[1]);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    drawBuilding25D(ctx, b, nightFactor) {
      const persp = 0.0025 * b.height;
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

      const drawWall = (ax, ay, bx, by, cx, cy, dx, dy, fill, faceId) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(cx, cy);
        ctx.lineTo(dx, dy);
        ctx.closePath();
        ctx.fill();
        // Subtle architectural wall outline
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Draw perspective-mapped windows on this wall!
        this.drawWallWindows(ctx, ax, ay, bx, by, cx, cy, dx, dy, b, nightFactor, faceId);
      };

      const shadeDark =
        b.style === 'mesa' ? '#7c2d12' :
        b.style === 'barn' ? '#7f1d1d' :
        b.style === 'cabin' ? '#4a2e16' :
        b.style === 'cottage' ? '#a8a29e' :
        b.style === 'resort' ? '#94a3b8' : '#111827';
      const shadeMid = b.wallColor;

      if (this.camY < y1) drawWall(x1, y1, x2, y1, rx2, ry1, rx1, ry1, shadeMid, 1);
      if (this.camY > y2) drawWall(x1, y2, x2, y2, rx2, ry2, rx1, ry2, shadeDark, 2);
      if (this.camX < x1) drawWall(x1, y1, x1, y2, rx1, ry2, rx1, ry1, shadeMid, 3);
      if (this.camX > x2) drawWall(x2, y1, x2, y2, rx2, ry2, rx2, ry1, shadeDark, 4);

      // Rooftop
      const rw = rx2 - rx1;
      const rh = ry2 - ry1;
      ctx.fillStyle = b.roofColor;
      ctx.fillRect(rx1, ry1, rw, rh);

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
      } else if (b.style === 'barn' || b.style === 'cottage' || b.style === 'cabin') {
        // Pitched ridge line down center of rural / snow cabin roof!
        ctx.strokeStyle = b.style === 'barn' ? '#f8fafc' : b.style === 'cabin' ? '#cbd5e1' : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (rw >= rh) {
          ctx.moveTo(rx1 + 6, ry1 + rh * 0.5);
          ctx.lineTo(rx2 - 6, ry1 + rh * 0.5);
        } else {
          ctx.moveTo(rx1 + rw * 0.5, ry1 + 6);
          ctx.lineTo(rx1 + rw * 0.5, ry2 - 6);
        }
        ctx.stroke();
      } else {
        // City rooftop parapet & AC units
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx1 + 6, ry1 + 6, rw - 12, rh - 12);
        if (rw > 65 && rh > 65 && !b.hasHelipad) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
          ctx.fillRect(rx1 + 14, ry1 + 14, rw * 0.24, rh * 0.2);
          ctx.fillRect(rx2 - 14 - rw * 0.18, ry2 - 14 - rh * 0.18, rw * 0.18, rh * 0.18);
        }
        if (b.hasHelipad && rw > 75 && rh > 75) {
          const cx = (rx1 + rx2) * 0.5;
          const cy = (ry1 + ry2) * 0.5;
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(rw, rh) * 0.26, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.font = 'bold 20px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('H', cx, cy + 1);
        }
      }

      if (b.neon) {
        ctx.strokeStyle = b.neon;
        ctx.lineWidth = 2 + nightFactor * 1.5;
        ctx.globalAlpha = 0.45 + nightFactor * 0.5;
        ctx.strokeRect(rx1 + 1, ry1 + 1, rw - 2, rh - 2);
        ctx.globalAlpha = 1;
      }
    }

    // Physical 2.5D Streetlights (pole + overhang arm + lamp fixture + glowing bulb!)
    drawStreetlights(ctx, lamps, nightFactor) {
      const polePersp = 0.0025 * 44;
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const topX = l.x + (l.x - this.camX) * polePersp;
        const topY = l.y + (l.y - this.camY) * polePersp;
        const headX = l.armX + (l.armX - this.camX) * polePersp;
        const headY = l.armY + (l.armY - this.camY) * polePersp;

        // Pole base
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(l.x, l.y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Metallic pole shaft + overhang arm
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(topX, topY);
        ctx.lineTo(headX, headY);
        ctx.stroke();

        // Lamp housing
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(headX, headY, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // Glowing lamp bulb (subtle pale glow in day, bright warm gold at dusk/night!)
        ctx.fillStyle = nightFactor > 0.2 ? '#fef08a' : '#e2e8f0';
        ctx.beginPath();
        ctx.arc(headX, headY, nightFactor > 0.2 ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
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

        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(t.x + 8, t.y + 8, t.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();

        if (t.kind === 'palm') {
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
          // Rural / Park broad leafy oak canopy
          ctx.fillStyle = '#2d6a3e';
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3f8f4e';
          ctx.beginPath();
          ctx.arc(topX, topY, t.radius * 0.82, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#5bb35c';
          ctx.beginPath();
          ctx.arc(topX - 4, topY - 4, t.radius * 0.45, 0, Math.PI * 2);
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
      let arrowColor = '#38bdf8';

      if (state.activeMission && state.activeMission.type === 'race') {
        const cp = state.activeMission.checkpoints[state.activeMission.cpIndex];
        if (cp) {
          targetX = cp[0];
          targetY = cp[1];
          arrowColor = '#facc15';

          const pulse = 72 + Math.sin(now * 7) * 10;
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.beginPath();
          ctx.arc(targetX, targetY, pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(targetX, targetY, pulse, 0, Math.PI * 2);
          ctx.stroke();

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
        arrowColor = '#fb7185';

        ctx.strokeStyle = '#fb7185';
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

    drawLighting(ctx, state, light, visLamps, minX, maxX, minY, maxY) {
      if (light.tint) {
        ctx.fillStyle = light.tint;
        ctx.fillRect(minX - 100, minY - 100, maxX - minX + 200, maxY - minY + 200);
      }

      if (light.nightFactor <= 0.1) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const drawHeadlights = (x, y, angle, len, alpha) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(16, 0, len, 0);
        grad.addColorStop(0, `rgba(254, 249, 195, ${(0.38 * alpha).toFixed(3)})`);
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
        const beamLen = state.player.stats.style === 'rally' ? 285 : 245;
        drawHeadlights(state.player.x, state.player.y, state.player.angle, beamLen, light.nightFactor);
      }
      for (let i = 0; i < state.traffic.cars.length; i++) {
        const tc = state.traffic.cars[i];
        if (tc.x < minX || tc.x > maxX || tc.y < minY || tc.y > maxY) continue;
        drawHeadlights(tc.x, tc.y, tc.angle, 155, light.nightFactor * 0.7);
      }
      for (let i = 0; i < state.traffic.cops.length; i++) {
        const cop = state.traffic.cops[i];
        if (cop.x < minX || cop.x > maxX || cop.y < minY || cop.y > maxY) continue;
        drawHeadlights(cop.x, cop.y, cop.angle, 195, light.nightFactor * 0.85);
        const isRed = Math.floor(state.traffic.sirenBlink) % 2 === 0;
        const g = ctx.createRadialGradient(cop.x, cop.y, 4, cop.x, cop.y, 95);
        g.addColorStop(0, isRed ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cop.x, cop.y, 95, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warm Glowing Streetlamp Light Pools on the Road!
      for (let i = 0; i < visLamps.length; i++) {
        const l = visLamps[i];
        const g = ctx.createRadialGradient(l.armX, l.armY, 6, l.armX, l.armY, 118);
        g.addColorStop(0, `rgba(255, 218, 128, ${(0.34 * light.nightFactor).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(255, 195, 90, ${(0.14 * light.nightFactor).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 195, 90, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(l.armX, l.armY, 118, 0, Math.PI * 2);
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

      const mapRadiusWorld = 2400;
      const pxCache = (p.x / w.WORLD_SIZE) * cacheSize;
      const pyCache = (p.y / w.WORLD_SIZE) * cacheSize;
      const radCache = (mapRadiusWorld / w.WORLD_SIZE) * cacheSize;

      mctx.save();
      mctx.beginPath();
      mctx.roundRect(0, 0, size, size, 12);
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

      mctx.fillStyle = '#34d399';
      for (const s of w.repairShops) {
        const pt = toMini(s.x, s.y);
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        mctx.fill();
      }

      if (!state.activeMission) {
        for (const m of w.missions) {
          const pt = toMini(m.x, m.y);
          mctx.fillStyle = m.type === 'drift' ? '#fb7185' : m.type === 'smash' ? '#fb923c' : '#38bdf8';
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

      if (state.waypoint) {
        const pt = toMini(state.waypoint.x, state.waypoint.y);
        mctx.strokeStyle = '#fb7185';
        mctx.lineWidth = 2.5;
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        mctx.stroke();
      }

      const flashRed = Math.floor(now * 8) % 2 === 0;
      for (const cop of state.traffic.cops) {
        const pt = toMini(cop.x, cop.y);
        mctx.fillStyle = flashRed ? '#ef4444' : '#3b82f6';
        mctx.beginPath();
        mctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        mctx.fill();
      }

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

      c.font = 'bold 10px system-ui, sans-serif';
      c.textAlign = 'center';
      const labels = [
        ['METRO DOWNTOWN', 8550, 8800, '#38bdf8'],
        ['SUNSET COAST', 3100, 7400, '#fda4af'],
        ['CLOVERDALE FARMS', 4300, 3100, '#bef264'],
        ['APEX RACEWAY', 10500, 2900, '#86efac'],
        ['REDROCK CANYON', 14500, 8600, '#fcd34d'],
        ['STUNT PARK', 7400, 14000, '#7dd3fc'],
        ['OAKRIDGE VALLEY', 13900, 14100, '#bef264']
      ];
      for (const [text, lx, ly, col] of labels) {
        c.fillStyle = 'rgba(15,23,42,0.8)';
        c.fillText(text, lx * scale + 1, ly * scale + 1);
        c.fillStyle = col;
        c.fillText(text, lx * scale, ly * scale);
      }

      c.fillStyle = '#34d399';
      for (const s of w.repairShops) {
        c.beginPath();
        c.arc(s.x * scale, s.y * scale, 4, 0, Math.PI * 2);
        c.fill();
      }

      for (const m of w.missions) {
        c.fillStyle = m.type === 'drift' ? '#fb7185' : m.type === 'smash' ? '#fb923c' : '#38bdf8';
        c.fillRect(m.x * scale - 3.5, m.y * scale - 3.5, 7, 7);
      }

      c.fillStyle = '#facc15';
      for (const cr of w.collectibles) {
        if (state.save.collectedCrates.includes(cr.id)) continue;
        c.beginPath();
        c.arc(cr.x * scale, cr.y * scale, 2.8, 0, Math.PI * 2);
        c.fill();
      }

      if (state.waypoint) {
        c.strokeStyle = '#fb7185';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(state.waypoint.x * scale, state.waypoint.y * scale, 9, 0, Math.PI * 2);
        c.stroke();
      }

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
