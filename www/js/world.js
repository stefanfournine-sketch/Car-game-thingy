// Overdrive Bay — 7200x7200 Seamless 5-District Open World Generator
(function () {
  const WORLD_SIZE = 7200;
  const CELL_SIZE = 300;
  const GRID_COLS = Math.ceil(WORLD_SIZE / CELL_SIZE);

  // Deterministic PRNG so the world is identical every launch
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function distToSegmentSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return (px - cx) * (px - cx) + (py - cy) * (py - cy);
  }

  function createWorld() {
    const rand = mulberry32(20261223);

    const districts = [
      {
        id: 'downtown',
        name: 'Neon Downtown',
        subtitle: 'High-Rise Financial & Neon Core',
        color: '#00d4ff',
        fastTravel: { x: 3500, y: 3920, angle: -Math.PI / 2 }
      },
      {
        id: 'coast',
        name: 'Sunset Coast & Pier',
        subtitle: 'Golden Beaches & Ocean Boardwalk',
        color: '#ff6b6b',
        fastTravel: { x: 1480, y: 3500, angle: Math.PI }
      },
      {
        id: 'canyon',
        name: 'Redrock Canyon',
        subtitle: 'Desert Mesas & Rally Dirt Trails',
        color: '#f59e0b',
        fastTravel: { x: 5450, y: 3500, angle: 0 }
      },
      {
        id: 'harbor',
        name: 'Harbor Stunt Park',
        subtitle: 'Container Docks & Mega Ramp Arena',
        color: '#38bdf8',
        fastTravel: { x: 3200, y: 5480, angle: 0 }
      },
      {
        id: 'hills',
        name: 'Pinewood Raceway',
        subtitle: 'Alpine Forest & Apex Speed Circuit',
        color: '#52e37d',
        fastTravel: { x: 3850, y: 1740, angle: 0 }
      }
    ];

    // Road segments: { x1, y1, x2, y2, width, type: 'highway'|'avenue'|'dirt'|'track'|'pier', markings: bool }
    const roads = [];

    function addRoad(x1, y1, x2, y2, width, type = 'avenue', markings = true) {
      roads.push({ x1, y1, x2, y2, width, type, markings });
    }

    function addPolylineRoad(pts, width, type, closed = false, markings = true) {
      for (let i = 0; i < pts.length - 1; i++) {
        addRoad(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, type, markings);
      }
      if (closed && pts.length > 2) {
        addRoad(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1], width, type, markings);
      }
    }

    // 1. Downtown Grid Avenues
    const gridX = [2200, 2850, 3500, 4150, 4800];
    const gridY = [2200, 2850, 3500, 4150, 4700];
    for (const gx of gridX) {
      addRoad(gx, 2200, gx, 4700, gx === 3500 || gx === 2200 || gx === 4800 ? 184 : 156, 'avenue', true);
    }
    for (const gy of gridY) {
      addRoad(2200, gy, 4800, gy, gy === 3500 || gy === 2200 || gy === 4700 ? 184 : 156, 'avenue', true);
    }

    // 2. Sunset Coast Boulevard & Connectors
    addRoad(1480, 1450, 1480, 5650, 176, 'highway', true);
    addRoad(1480, 2200, 2200, 2200, 170, 'avenue', true);
    addRoad(1480, 3500, 2200, 3500, 184, 'avenue', true);
    addRoad(1480, 4700, 2200, 4700, 170, 'avenue', true);
    // North coastal scenic highway connecting Coast -> Pinewood Hills
    addPolylineRoad([
      [1480, 1450],
      [1820, 880],
      [2520, 720],
      [3500, 720]
    ], 170, 'highway', false, true);
    // South coastal connector to Harbor
    addPolylineRoad([
      [1480, 5650],
      [1850, 6040],
      [2450, 6080],
      [4800, 6080]
    ], 170, 'highway', false, true);

    // 3. Sunset Wooden Pier jutting west into the ocean
    addRoad(1480, 3500, 520, 3500, 132, 'pier', false);

    // 4. Harbor Docks connectors & perimeter
    addRoad(2200, 4700, 2200, 6080, 168, 'avenue', true);
    addRoad(4800, 4700, 4800, 6080, 168, 'avenue', true);
    addRoad(3500, 4700, 3500, 5050, 168, 'avenue', true);
    addRoad(3500, 5900, 3500, 6080, 168, 'avenue', true);

    // 5. Pinewood Hills Connectors & Apex Raceway Circuit
    addRoad(3500, 2200, 3500, 1760, 176, 'avenue', true);
    addRoad(4800, 2200, 4800, 1760, 168, 'avenue', true);
    addRoad(2200, 2200, 2200, 1680, 152, 'avenue', true);

    const racewayPts = [
      [2680, 1740],
      [4960, 1740],
      [5300, 1480],
      [5240, 1020],
      [4760, 840],
      [4140, 960],
      [3820, 1260],
      [3380, 1260],
      [3040, 920],
      [2560, 920],
      [2380, 1340]
    ];
    addPolylineRoad(racewayPts, 190, 'track', true, true);

    // 6. Redrock Canyon Dirt Rally Network
    const canyonLoop = [
      [4800, 2200],
      [5540, 2240],
      [6240, 2720],
      [6360, 3520],
      [6020, 4280],
      [6300, 5060],
      [5700, 5780],
      [4800, 5880]
    ];
    addPolylineRoad(canyonLoop, 156, 'dirt', false, false);
    addRoad(4800, 3500, 5600, 3500, 146, 'dirt', false);
    addRoad(5600, 3500, 6360, 3520, 146, 'dirt', false);
    addRoad(4800, 4700, 5580, 4660, 146, 'dirt', false);
    addRoad(5580, 4660, 6020, 4280, 146, 'dirt', false);
    // North Canyon Trail linking Raceway -> Canyon
    addPolylineRoad([
      [5300, 1480],
      [5920, 1760],
      [6240, 2720]
    ], 144, 'dirt', false, false);

    // Special flat drivable pads
    const pads = [
      // Stunt Arena concrete pad
      { x: 2420, y: 5020, w: 1520, h: 900, type: 'stunt_pad' },
      // Container Yard concrete pad
      { x: 3940, y: 5020, w: 1080, h: 900, type: 'concrete' },
      // Central Downtown Plaza
      { x: 3280, y: 3280, w: 440, h: 440, type: 'plaza' }
    ];

    // Water bodies (besides outer ocean)
    const lakes = [
      { x: 1960, y: 1280, rx: 230, ry: 165, name: 'Pinewood Lake' },
      { x: 5620, y: 3040, rx: 140, ry: 105, name: 'Canyon Oasis' }
    ];

    // Helper to check coastal ocean boundary (organic coastline)
    function getWestCoastX(y) {
      return 840 + Math.sin(y * 0.0014) * 95 + Math.cos(y * 0.0031) * 45;
    }

    function isOnPier(x, y) {
      return x >= 450 && x <= 1480 && Math.abs(y - 3500) <= 72;
    }

    function isOcean(x, y) {
      if (isOnPier(x, y)) return false;
      if (x < getWestCoastX(y)) return true;
      if (y < 420 + Math.sin(x * 0.0018) * 55) return true;
      if (x > 6840 + Math.cos(y * 0.002) * 55) return true;
      if (y > 6420 + Math.sin(x * 0.0016) * 55) return true;
      return false;
    }

    function isInLake(x, y) {
      for (const l of lakes) {
        const dx = (x - l.x) / l.rx;
        const dy = (y - l.y) / l.ry;
        if (dx * dx + dy * dy < 1) return true;
      }
      return false;
    }

    function getBiome(x, y) {
      if (isOcean(x, y)) return 'ocean';
      const coastX = getWestCoastX(y);
      if (x < coastX + 410 && y > 1250 && y < 6100) return 'beach';
      if (y < 2060) return 'hills';
      if (y > 4800 && x > 1950 && x < 5150) return 'harbor';
      if (x > 4920) return 'canyon';
      if (x < 2040) return 'coast';
      return 'downtown';
    }

    function getDistrict(x, y) {
      const b = getBiome(x, y);
      if (b === 'beach' || b === 'coast' || b === 'ocean') return districts[1];
      if (b === 'hills') return districts[4];
      if (b === 'harbor') return districts[3];
      if (b === 'canyon') return districts[2];
      return districts[0];
    }

    // Spatial hash for roads so getSurface & placement checks are O(1)
    const roadGrid = Array.from({ length: GRID_COLS * GRID_COLS }, () => []);
    for (const r of roads) {
      const pad = r.width * 0.65 + 40;
      const minC = Math.max(0, Math.floor((Math.min(r.x1, r.x2) - pad) / CELL_SIZE));
      const maxC = Math.min(GRID_COLS - 1, Math.floor((Math.max(r.x1, r.x2) + pad) / CELL_SIZE));
      const minR = Math.max(0, Math.floor((Math.min(r.y1, r.y2) - pad) / CELL_SIZE));
      const maxR = Math.min(GRID_COLS - 1, Math.floor((Math.max(r.y1, r.y2) + pad) / CELL_SIZE));
      for (let rr = minR; rr <= maxR; rr++) {
        for (let cc = minC; cc <= maxC; cc++) {
          roadGrid[rr * GRID_COLS + cc].push(r);
        }
      }
    }

    function isNearRoad(x, y, extraMargin = 0) {
      const c = Math.floor(x / CELL_SIZE);
      const r = Math.floor(y / CELL_SIZE);
      if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_COLS) return false;
      const list = roadGrid[r * GRID_COLS + c];
      for (let i = 0; i < list.length; i++) {
        const seg = list[i];
        const half = seg.width * 0.5 + extraMargin;
        if (distToSegmentSq(x, y, seg.x1, seg.y1, seg.x2, seg.y2) <= half * half) {
          return seg;
        }
      }
      return null;
    }

    function getSurface(x, y) {
      if (isOnPier(x, y)) return 'pier';
      if (isOcean(x, y) || isInLake(x, y)) return 'water';
      for (const p of pads) {
        if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
          return 'asphalt';
        }
      }
      const road = isNearRoad(x, y, 0);
      if (road) {
        if (road.type === 'dirt') return 'dirt';
        if (road.type === 'pier') return 'pier';
        return 'asphalt';
      }
      const biome = getBiome(x, y);
      if (biome === 'beach') return 'sand';
      if (biome === 'canyon') return 'dirt';
      if (biome === 'harbor') return 'concrete';
      if (biome === 'downtown') return 'concrete';
      return 'grass';
    }

    // Repair & Nitro Drive-Thru Shops (1 per district)
    const repairShops = [
      { id: 'rep_dt', name: 'Downtown Pit Stop', x: 2525, y: 3175, radius: 72 },
      { id: 'rep_coast', name: 'Boardwalk Garage', x: 1650, y: 3170, radius: 72 },
      { id: 'rep_canyon', name: 'Redrock Outpost', x: 5450, y: 3680, radius: 72 },
      { id: 'rep_harbor', name: 'Dockside Service', x: 2640, y: 5220, radius: 72 },
      { id: 'rep_hills', name: 'Apex Pit Lane', x: 3820, y: 1580, radius: 72 }
    ];

    // Stunt Jump Ramps (12 named ramps across all 5 biomes!)
    const ramps = [
      { id: 'ramp_pier', name: 'Sunset Pier Leap', x: 640, y: 3500, w: 120, h: 74, angle: Math.PI, power: 460 },
      { id: 'ramp_beach', name: 'Boardwalk Wave', x: 1180, y: 2740, w: 110, h: 68, angle: -Math.PI / 2, power: 400 },
      { id: 'ramp_plaza', name: 'Downtown Skyhop', x: 3500, y: 3740, w: 110, h: 66, angle: -Math.PI / 2, power: 410 },
      { id: 'ramp_dt_east', name: 'Neon Overpass', x: 4475, y: 3500, w: 115, h: 68, angle: 0, power: 420 },
      { id: 'ramp_stunt_1', name: 'Arena Mega East', x: 2980, y: 5480, w: 135, h: 80, angle: 0, power: 490 },
      { id: 'ramp_stunt_2', name: 'Arena Mega West', x: 3420, y: 5480, w: 135, h: 80, angle: Math.PI, power: 490 },
      { id: 'ramp_stunt_3', name: 'Arena North Flip', x: 3200, y: 5250, w: 120, h: 74, angle: Math.PI / 2, power: 440 },
      { id: 'ramp_stunt_4', name: 'Harbor Crane Launch', x: 3200, y: 5740, w: 120, h: 74, angle: -Math.PI / 2, power: 450 },
      { id: 'ramp_canyon_1', name: 'Redrock Dune Jump', x: 5840, y: 3500, w: 120, h: 74, angle: 0, power: 440 },
      { id: 'ramp_canyon_2', name: 'Mesa Ridge Drop', x: 5860, y: 4720, w: 115, h: 70, angle: Math.PI * 0.75, power: 430 },
      { id: 'ramp_canyon_3', name: 'Oasis Vault', x: 5340, y: 2560, w: 115, h: 70, angle: -Math.PI * 0.25, power: 420 },
      { id: 'ramp_hills', name: 'Pinewood Crest', x: 4320, y: 1740, w: 115, h: 72, angle: 0, power: 430 }
    ];

    // Speed Traps (glowing radar arches across fast straightaways)
    const speedTraps = [
      { id: 'trap_dt', name: 'Downtown Straight', x: 3500, y: 2525, radius: 85, targetKmh: 195, reward: 1200 },
      { id: 'trap_coast', name: 'Sunset Highway', x: 1480, y: 4200, radius: 85, targetKmh: 215, reward: 1500 },
      { id: 'trap_track', name: 'Apex Backstretch', x: 3820, y: 1740, radius: 95, targetKmh: 235, reward: 2000 },
      { id: 'trap_harbor', name: 'Dockside Drag', x: 3650, y: 6080, radius: 85, targetKmh: 210, reward: 1500 }
    ];

    // Replayable Open-World Missions (drive into glowing beacon to launch!)
    const missions = [
      {
        id: 'm_dt_sprint',
        name: 'Neon Street Sprint',
        type: 'race',
        district: 'Neon Downtown',
        desc: 'Blast through 8 downtown checkpoints before time runs out!',
        x: 3500,
        y: 4400,
        timeLimit: 48,
        reward: 2200,
        checkpoints: [
          [4150, 4150],
          [4800, 3500],
          [4150, 2850],
          [3500, 2200],
          [2850, 2850],
          [2200, 3500],
          [2850, 4150],
          [3500, 4150]
        ]
      },
      {
        id: 'm_apex_lap',
        name: 'Apex Circuit Time Attack',
        type: 'race',
        district: 'Pinewood Raceway',
        desc: 'Complete a scorching hotlap around Apex Raceway!',
        x: 3600,
        y: 1740,
        timeLimit: 44,
        reward: 2800,
        checkpoints: [
          [4960, 1740],
          [5300, 1480],
          [5240, 1020],
          [4760, 840],
          [4140, 960],
          [3600, 1260],
          [3040, 920],
          [2560, 920],
          [2380, 1340],
          [2680, 1740],
          [3600, 1740]
        ]
      },
      {
        id: 'm_coast_run',
        name: 'Sunset Cannonball',
        type: 'race',
        district: 'Sunset Coast',
        desc: 'High-speed coastal blitz from Sunset Pier up to Pinewood!',
        x: 1480,
        y: 3820,
        timeLimit: 42,
        reward: 2400,
        checkpoints: [
          [1480, 3000],
          [1480, 2200],
          [1480, 1450],
          [1820, 880],
          [2520, 720],
          [3500, 720],
          [3500, 1740]
        ]
      },
      {
        id: 'm_canyon_rally',
        name: 'Redrock Dust Rally',
        type: 'race',
        district: 'Redrock Canyon',
        desc: 'Master loose canyon dirt through 7 desert waypoints!',
        x: 5120,
        y: 2220,
        timeLimit: 48,
        reward: 2700,
        checkpoints: [
          [5540, 2240],
          [6240, 2720],
          [6360, 3520],
          [6020, 4280],
          [6300, 5060],
          [5700, 5780],
          [4800, 5880]
        ]
      },
      {
        id: 'm_harbor_drift',
        name: 'Harbor Drift Showdown',
        type: 'drift',
        district: 'Harbor Stunt Park',
        desc: 'Chain slides across the Stunt Park to score 4,500 Drift Pts!',
        x: 2800,
        y: 5480,
        timeLimit: 42,
        targetScore: 4500,
        reward: 2500
      },
      {
        id: 'm_dt_drift',
        name: 'Midnight Drift King',
        type: 'drift',
        district: 'Neon Downtown',
        desc: 'Shred downtown avenues for 7,000 Drift Pts before the clock hits zero!',
        x: 2850,
        y: 2520,
        timeLimit: 48,
        targetScore: 7000,
        reward: 3400
      },
      {
        id: 'm_harbor_smash',
        name: 'Dockyard Demolition',
        type: 'smash',
        district: 'Harbor Stunt Park',
        desc: 'Smash 14 barrels & crates around the harbor in 40 seconds!',
        x: 3720,
        y: 5480,
        timeLimit: 40,
        targetCount: 14,
        reward: 2400
      }
    ];

    // 18 Golden Supply Crates hidden in memorable spots across all 5 districts ($1,500 each!)
    const collectibles = [
      { id: 'c_pier', x: 500, y: 3500, hint: 'Tip of Sunset Pier' },
      { id: 'c_beach_n', x: 1090, y: 1960, hint: 'North Sunset Beach' },
      { id: 'c_beach_s', x: 1120, y: 5050, hint: 'South Sandy Cove' },
      { id: 'c_plaza', x: 3500, y: 3340, hint: 'Central Plaza Fountain' },
      { id: 'c_dt_nw', x: 2525, y: 2525, hint: 'Downtown NW Courtyard' },
      { id: 'c_dt_se', x: 4475, y: 4425, hint: 'Downtown SE Alley' },
      { id: 'c_stunt_center', x: 3200, y: 5480, hint: 'Stunt Park Center' },
      { id: 'c_containers', x: 4480, y: 5480, hint: 'Harbor Container Maze' },
      { id: 'c_dock_edge', x: 2680, y: 6250, hint: 'South Seawall' },
      { id: 'c_oasis', x: 5620, y: 2860, hint: 'Redrock Oasis Shore' },
      { id: 'c_canyon_e', x: 6560, y: 3520, hint: 'Eastern Rim Overlook' },
      { id: 'c_canyon_s', x: 6040, y: 5560, hint: 'South Canyon Mesa' },
      { id: 'c_canyon_n', x: 6180, y: 1850, hint: 'North Desert Pass' },
      { id: 'c_lake', x: 1960, y: 1510, hint: 'Pinewood Lake Bank' },
      { id: 'c_track_infield', x: 3820, y: 1480, hint: 'Apex Raceway Infield' },
      { id: 'c_track_ne', x: 5380, y: 920, hint: 'Raceway Turn 2' },
      { id: 'c_hills_nw', x: 1700, y: 740, hint: 'Cliffside Lookout' },
      { id: 'c_harbor_e', x: 5080, y: 6220, hint: 'East Dock Crane' }
    ];

    // Helper: check if rect overlaps any road, repair shop, ramp, mission, or collectible
    function rectIntersectsSpecial(x, y, w, h, pad = 28) {
      // Sample corners + center + edge midpoints against roads
      const rx1 = x - pad;
      const ry1 = y - pad;
      const rx2 = x + w + pad;
      const ry2 = y + h + pad;
      const step = 70;
      for (let py = ry1; py <= ry2; py += step) {
        for (let px = rx1; px <= rx2; px += step) {
          if (isNearRoad(px, py, 24)) return true;
          if (isOcean(px, py) || isInLake(px, py)) return true;
        }
      }
      // Check pads
      for (const p of pads) {
        if (rx1 < p.x + p.w && rx2 > p.x && ry1 < p.y + p.h && ry2 > p.y) {
          // Allow container yard buildings inside concrete pad selectively (handled separately)
          if (p.type !== 'concrete') return true;
        }
      }
      // Check shops, ramps, missions, collectibles
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const rad = Math.hypot(w, h) * 0.5 + pad + 45;
      for (const s of repairShops) {
        if (Math.hypot(cx - s.x, cy - s.y) < rad + s.radius) return true;
      }
      for (const r of ramps) {
        if (Math.hypot(cx - r.x, cy - r.y) < rad + 90) return true;
      }
      for (const m of missions) {
        if (Math.hypot(cx - m.x, cy - m.y) < rad + 80) return true;
      }
      for (const c of collectibles) {
        if (Math.hypot(cx - c.x, cy - c.y) < rad + 40) return true;
      }
      return false;
    }

    // 2.5D Buildings & Solid Obstacles
    const buildings = [];
    const neonColors = ['#00f5ff', '#ff2a85', '#ffbe0b', '#39ff14', '#a855f7', '#38bdf8'];

    function addBuilding(b) {
      buildings.push(b);
    }

    // A. Downtown City Blocks (structured skyscrapers with alleyways!)
    const blockXs = [2200, 2850, 3500, 4150];
    const blockYs = [2200, 2850, 3500, 4150];
    const dtPalettes = [
      { wall: '#1e293b', roof: '#334155', accent: '#00f5ff' },
      { wall: '#27273f', roof: '#3b3b5c', accent: '#ff2a85' },
      { wall: '#1f2d3d', roof: '#2e445c', accent: '#fbbf24' },
      { wall: '#262638', roof: '#3f3f58', accent: '#a855f7' },
      { wall: '#1d3538', roof: '#2a4d52', accent: '#34d399' }
    ];

    for (let bx = 0; bx < blockXs.length; bx++) {
      for (let by = 0; by < blockYs.length; by++) {
        const x0 = blockXs[bx] + 125;
        const y0 = blockYs[by] + 125;
        const bw = 400;
        const bh = (blockYs[by] === 4150 ? 550 : 650) - 250;
        // Skip repair shop courtyard block частично
        const subCols = 2;
        const subRows = 2;
        const cellW = (bw - 32) / subCols;
        const cellH = (bh - 32) / subRows;
        for (let sx = 0; sx < subCols; sx++) {
          for (let sy = 0; sy < subRows; sy++) {
            const x = x0 + sx * (cellW + 32) + rand() * 8;
            const y = y0 + sy * (cellH + 32) + rand() * 8;
            const w = cellW - 14 - rand() * 14;
            const h = cellH - 14 - rand() * 14;
            if (w < 80 || h < 70) continue;
            if (rectIntersectsSpecial(x, y, w, h, 22)) continue;

            const pal = dtPalettes[Math.floor(rand() * dtPalettes.length)];
            const distCenter = Math.hypot(x + w * 0.5 - 3500, y + h * 0.5 - 3500);
            const height = Math.round(75 + Math.max(0, 1 - distCenter / 1800) * 95 + rand() * 45);
            addBuilding({
              x,
              y,
              w,
              h,
              height,
              wallColor: pal.wall,
              roofColor: pal.roof,
              neon: rand() < 0.72 ? pal.accent : null,
              style: height > 140 ? 'tower' : 'modern',
              hasHelipad: height > 155 && rand() < 0.35
            });
          }
        }
      }
    }

    // B. Sunset Coast Beach Resorts & Cafes
    for (let y = 1620; y < 5400; y += 320) {
      const x = 1660 + rand() * 160;
      const w = 130 + rand() * 80;
      const h = 110 + rand() * 70;
      if (!rectIntersectsSpecial(x, y, w, h, 26)) {
        addBuilding({
          x,
          y,
          w,
          h,
          height: 44 + rand() * 36,
          wallColor: '#e2d4c0',
          roofColor: rand() < 0.5 ? '#ff7b7b' : '#38bdf8',
          neon: rand() < 0.55 ? '#ffbe0b' : '#00f5ff',
          style: 'resort'
        });
      }
    }

    // C. Harbor Shipping Containers (colorful drivable maze!)
    const containerColors = [
      { wall: '#b91c1c', roof: '#ef4444' },
      { wall: '#1d4ed8', roof: '#3b82f6' },
      { wall: '#c2410c', roof: '#f97316' },
      { wall: '#047857', roof: '#10b981' },
      { wall: '#a16207', roof: '#eab308' }
    ];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        if ((row === 1 || row === 2) && col === 2) continue; // Leave opening for hidden crate!
        const x = 4030 + col * 235;
        const y = 5100 + row * 200;
        const colSet = containerColors[(row * 4 + col) % containerColors.length];
        addBuilding({
          x,
          y,
          w: 138,
          h: 56,
          height: 36 + ((row + col) % 2) * 24,
          wallColor: colSet.wall,
          roofColor: colSet.roof,
          neon: null,
          style: 'container'
        });
      }
    }
    // Harbor Warehouses
    const warehouses = [
      { x: 2040, y: 5060, w: 260, h: 150 },
      { x: 2040, y: 5400, w: 260, h: 170 }
    ];
    for (const wh of warehouses) {
      if (!rectIntersectsSpecial(wh.x, wh.y, wh.w, wh.h, 16)) {
        addBuilding({
          ...wh,
          height: 62,
          wallColor: '#475569',
          roofColor: '#64748b',
          neon: '#38bdf8',
          style: 'warehouse'
        });
      }
    }

    // D. Redrock Canyon 2.5D Mesas & Outpost Buildings
    for (let i = 0; i < 36; i++) {
      const x = 5020 + rand() * 1640;
      const y = 1750 + rand() * 4150;
      const w = 110 + rand() * 170;
      const h = 100 + rand() * 150;
      if (!rectIntersectsSpecial(x, y, w, h, 36)) {
        addBuilding({
          x,
          y,
          w,
          h,
          height: 55 + rand() * 85,
          wallColor: '#9a3412',
          roofColor: '#c2410c',
          neon: null,
          style: 'mesa'
        });
      }
    }

    // E. Pinewood Raceway Grandstands & Pit Buildings
    const grandstands = [
      { x: 3180, y: 1875, w: 420, h: 74, height: 48, wallColor: '#334155', roofColor: '#ef4444', neon: '#f8fafc', style: 'grandstand' },
      { x: 4050, y: 1875, w: 360, h: 74, height: 48, wallColor: '#334155', roofColor: '#3b82f6', neon: '#f8fafc', style: 'grandstand' }
    ];
    for (const g of grandstands) {
      if (!rectIntersectsSpecial(g.x, g.y, g.w, g.h, 10)) {
        addBuilding(g);
      }
    }

    // Spatial hash for buildings
    const buildingGrid = Array.from({ length: GRID_COLS * GRID_COLS }, () => []);
    for (const b of buildings) {
      const minC = Math.max(0, Math.floor(b.x / CELL_SIZE));
      const maxC = Math.min(GRID_COLS - 1, Math.floor((b.x + b.w) / CELL_SIZE));
      const minR = Math.max(0, Math.floor(b.y / CELL_SIZE));
      const maxR = Math.min(GRID_COLS - 1, Math.floor((b.y + b.h) / CELL_SIZE));
      for (let rr = minR; rr <= maxR; rr++) {
        for (let cc = minC; cc <= maxC; cc++) {
          buildingGrid[rr * GRID_COLS + cc].push(b);
        }
      }
    }

    function queryBuildings(x, y, radius) {
      const minC = Math.max(0, Math.floor((x - radius) / CELL_SIZE));
      const maxC = Math.min(GRID_COLS - 1, Math.floor((x + radius) / CELL_SIZE));
      const minR = Math.max(0, Math.floor((y - radius) / CELL_SIZE));
      const maxR = Math.min(GRID_COLS - 1, Math.floor((y + radius) / CELL_SIZE));
      const seen = new Set();
      const out = [];
      for (let rr = minR; rr <= maxR; rr++) {
        for (let cc = minC; cc <= maxC; cc++) {
          const list = buildingGrid[rr * GRID_COLS + cc];
          for (let i = 0; i < list.length; i++) {
            const b = list[i];
            if (!seen.has(b)) {
              seen.add(b);
              out.push(b);
            }
          }
        }
      }
      return out;
    }

    function pointHitsBuilding(x, y, margin = 10) {
      const nearby = queryBuildings(x, y, margin + 20);
      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (x >= b.x - margin && x <= b.x + b.w + margin && y >= b.y - margin && y <= b.y + b.h + margin) {
          return b;
        }
      }
      return null;
    }

    // Trees & Foliage (Palms along coast/oasis, Pines in hills, Cacti in canyon)
    const trees = [];
    for (let i = 0; i < 290; i++) {
      const x = 900 + rand() * 5800;
      const y = 520 + rand() * 5800;
      if (isOcean(x, y) || isInLake(x, y) || isNearRoad(x, y, 28) || pointHitsBuilding(x, y, 24)) continue;
      // Don't place trees on stunt pad or container yard
      let onPad = false;
      for (const p of pads) {
        if (x >= p.x - 15 && x <= p.x + p.w + 15 && y >= p.y - 15 && y <= p.y + p.h + 15) onPad = true;
      }
      if (onPad) continue;
      const biome = getBiome(x, y);
      if (biome === 'harbor') continue;
      if (biome === 'downtown' && rand() > 0.25) continue;

      let kind = 'pine';
      if (biome === 'beach' || biome === 'coast') kind = 'palm';
      else if (biome === 'canyon') kind = Math.hypot(x - 5620, y - 3040) < 340 ? 'palm' : 'cactus';
      else if (biome === 'downtown') kind = 'palm';

      trees.push({
        x,
        y,
        kind,
        radius: kind === 'cactus' ? 14 : 24 + rand() * 14,
        rot: rand() * Math.PI * 2,
        height: kind === 'palm' ? 42 : kind === 'pine' ? 46 : 22
      });
    }

    // Streetlamps along Downtown & Sunset Coast (glow beautifully at Dusk/Night!)
    const streetlamps = [];
    for (const gx of gridX) {
      for (let y = 2360; y <= 4540; y += 320) {
        streetlamps.push({ x: gx - 98, y });
        streetlamps.push({ x: gx + 98, y });
      }
    }
    for (let y = 1700; y <= 5400; y += 360) {
      streetlamps.push({ x: 1380, y });
      streetlamps.push({ x: 1580, y });
    }

    // Smashable Props (barrels, crates, traffic cones, fire hydrants!)
    const props = [];
    function spawnProp(x, y, kind) {
      props.push({
        x,
        y,
        homeX: x,
        homeY: y,
        vx: 0,
        vy: 0,
        rot: rand() * Math.PI * 2,
        vrot: 0,
        kind,
        smashed: false,
        respawnTimer: 0
      });
    }

    // Stunt Park clusters (super satisfying to plow through!)
    for (let i = 0; i < 42; i++) {
      const px = 2500 + rand() * 1360;
      const py = 5080 + rand() * 780;
      if (ramps.some((r) => Math.hypot(px - r.x, py - r.y) < 110)) continue;
      spawnProp(px, py, i % 3 === 0 ? 'barrel' : i % 3 === 1 ? 'crate' : 'cone');
    }
    // Container Yard & Harbor crates
    for (let i = 0; i < 28; i++) {
      const px = 3980 + rand() * 980;
      const py = 5050 + rand() * 820;
      if (pointHitsBuilding(px, py, 20)) continue;
      spawnProp(px, py, i % 2 === 0 ? 'barrel' : 'crate');
    }
    // Downtown sidewalks (cones & hydrants)
    for (const gx of gridX) {
      for (const gy of gridY) {
        if (rand() < 0.75) spawnProp(gx + 104, gy + 104, 'hydrant');
        if (rand() < 0.75) spawnProp(gx - 104, gy - 104, 'cone');
      }
    }
    // Canyon barrels & Raceway cones
    for (let i = 0; i < 36; i++) {
      const px = 4980 + rand() * 1500;
      const py = 2100 + rand() * 3600;
      if (pointHitsBuilding(px, py, 20) || isInLake(px, py)) continue;
      spawnProp(px, py, i % 2 === 0 ? 'crate' : 'barrel');
    }

    // Traffic Spawn Lanes (clean axis-aligned & highway corridors)
    const trafficLanes = [];
    for (const gx of gridX) {
      trafficLanes.push({ x1: gx + 38, y1: 2200, x2: gx + 38, y2: 4700 });
      trafficLanes.push({ x1: gx - 38, y1: 4700, x2: gx - 38, y2: 2200 });
    }
    for (const gy of gridY) {
      trafficLanes.push({ x1: 2200, y1: gy - 38, x2: 4800, y2: gy - 38 });
      trafficLanes.push({ x1: 4800, y1: gy + 38, x2: 2200, y2: gy + 38 });
    }
    // Sunset Coast Blvd lanes
    trafficLanes.push({ x1: 1518, y1: 1550, x2: 1518, y2: 5550 });
    trafficLanes.push({ x1: 1442, y1: 5550, x2: 1442, y2: 1550 });
    // Harbor South Highway lanes
    trafficLanes.push({ x1: 2450, y1: 6042, x2: 4800, y2: 6042 });
    trafficLanes.push({ x1: 4800, y1: 6118, x2: 2450, y2: 6118 });
    // Apex Raceway straight lanes
    trafficLanes.push({ x1: 2700, y1: 1705, x2: 4920, y2: 1705 });

    // Fountain obstacle at Central Plaza
    const fountain = { x: 3500, y: 3500, radius: 68 };

    return {
      WORLD_SIZE,
      CELL_SIZE,
      districts,
      roads,
      racewayPts,
      pads,
      lakes,
      fountain,
      buildings,
      trees,
      streetlamps,
      props,
      repairShops,
      ramps,
      speedTraps,
      missions,
      collectibles,
      trafficLanes,
      getWestCoastX,
      isOcean,
      isOnPier,
      isInLake,
      getBiome,
      getDistrict,
      getSurface,
      isNearRoad,
      queryBuildings,
      pointHitsBuilding
    };
  }

  window.OverdriveWorld = { createWorld };
})();
