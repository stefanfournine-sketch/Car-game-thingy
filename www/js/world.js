// Overdrive Bay v1.1 — 18000x18000 (3x Expanded) Open World with Metro City & Rural Zones
(function () {
  const WORLD_SIZE = 18000;
  const CELL_SIZE = 450;
  const GRID_COLS = Math.ceil(WORLD_SIZE / CELL_SIZE);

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

  function createSpatialGrid(items, getBounds) {
    const grid = Array.from({ length: GRID_COLS * GRID_COLS }, () => []);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const b = getBounds(it);
      const minC = Math.max(0, Math.floor(b.x1 / CELL_SIZE));
      const maxC = Math.min(GRID_COLS - 1, Math.floor(b.x2 / CELL_SIZE));
      const minR = Math.max(0, Math.floor(b.y1 / CELL_SIZE));
      const maxR = Math.min(GRID_COLS - 1, Math.floor(b.y2 / CELL_SIZE));
      for (let rr = minR; rr <= maxR; rr++) {
        for (let cc = minC; cc <= maxC; cc++) {
          grid[rr * GRID_COLS + cc].push(it);
        }
      }
    }
    return grid;
  }

  function querySpatialGrid(grid, x, y, radius) {
    const minC = Math.max(0, Math.floor((x - radius) / CELL_SIZE));
    const maxC = Math.min(GRID_COLS - 1, Math.floor((x + radius) / CELL_SIZE));
    const minR = Math.max(0, Math.floor((y - radius) / CELL_SIZE));
    const maxR = Math.min(GRID_COLS - 1, Math.floor((y + radius) / CELL_SIZE));
    const seen = new Set();
    const out = [];
    for (let rr = minR; rr <= maxR; rr++) {
      for (let cc = minC; cc <= maxC; cc++) {
        const list = grid[rr * GRID_COLS + cc];
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          if (!seen.has(it)) {
            seen.add(it);
            out.push(it);
          }
        }
      }
    }
    return out;
  }

  function createWorld() {
    const rand = mulberry32(20261224);

    const districts = [
      {
        id: 'downtown',
        name: 'Metro Downtown',
        subtitle: 'High-Rise Financial & Neon City Core',
        color: '#38bdf8',
        fastTravel: { x: 8550, y: 9480, angle: -Math.PI / 2 }
      },
      {
        id: 'coast',
        name: 'Sunset Coast & Pier',
        subtitle: 'Pacific Highway, Beaches & Boardwalk',
        color: '#fb7185',
        fastTravel: { x: 3100, y: 8800, angle: Math.PI }
      },
      {
        id: 'rural',
        name: 'Cloverdale Farmlands',
        subtitle: 'Rural Barns, Dirt Rally Lanes & Pastures',
        color: '#84cc16',
        fastTravel: { x: 4200, y: 3400, angle: 0 }
      },
      {
        id: 'hills',
        name: 'Pinewood Raceway',
        subtitle: 'Alpine Forest & Grand Apex Circuit',
        color: '#22c55e',
        fastTravel: { x: 10500, y: 4050, angle: 0 }
      },
      {
        id: 'canyon',
        name: 'Redrock Canyon',
        subtitle: 'Desert Mesas & High-Speed Dirt Trails',
        color: '#f59e0b',
        fastTravel: { x: 13800, y: 8800, angle: 0 }
      },
      {
        id: 'harbor',
        name: 'Harbor Stunt Park',
        subtitle: 'Container Docks & Mega Ramp Arena',
        color: '#60a5fa',
        fastTravel: { x: 7400, y: 13900, angle: 0 }
      },
      {
        id: 'valley',
        name: 'Oakridge Valley',
        subtitle: 'South Rural Roads, Orchards & Gravel Stages',
        color: '#a3e635',
        fastTravel: { x: 13600, y: 14100, angle: -Math.PI * 0.5 }
      }
    ];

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

    // 1. METRO DOWNTOWN GRID (7x7 sprawling city boulevards & avenues!)
    const gridX = [5400, 6450, 7500, 8550, 9600, 10650, 11700];
    const gridY = [5800, 6800, 7800, 8800, 9800, 10800, 11800];
    for (const gx of gridX) {
      const isMain = gx === 5400 || gx === 8550 || gx === 11700;
      addRoad(gx, 5800, gx, 11800, isMain ? 196 : 162, isMain ? 'boulevard' : 'avenue', true);
    }
    for (const gy of gridY) {
      const isMain = gy === 5800 || gy === 8800 || gy === 11800;
      addRoad(5400, gy, 11700, gy, isMain ? 196 : 162, isMain ? 'boulevard' : 'avenue', true);
    }

    // City Intersections (for crosswalks & traffic lights!)
    const intersections = [];
    for (const gx of gridX) {
      for (const gy of gridY) {
        if (gx === 8550 && gy === 8800) continue; // Central plaza fountain roundabout
        intersections.push({
          x: gx,
          y: gy,
          size: (gx === 5400 || gx === 8550 || gx === 11700 || gy === 5800 || gy === 8800 || gy === 11800) ? 196 : 162,
          hasSignals: ((gx + gy) / 50) % 2 === 0
        });
      }
    }

    // 2. SUNSET COAST HIGHWAY & BOARDWALK PIER (West)
    addRoad(3100, 2600, 3100, 14900, 188, 'highway', true);
    addRoad(3100, 5800, 5400, 5800, 182, 'boulevard', true);
    addRoad(3100, 7800, 5400, 7800, 164, 'avenue', true);
    addRoad(3100, 8800, 5400, 8800, 192, 'boulevard', true);
    addRoad(3100, 10800, 5400, 10800, 164, 'avenue', true);
    addRoad(3100, 11800, 5400, 11800, 182, 'boulevard', true);
    // Mid-coast residential avenue
    addRoad(4250, 5800, 4250, 11800, 152, 'avenue', true);
    // Sunset Wooden Pier jutting west into the ocean
    addRoad(3100, 8800, 960, 8800, 144, 'pier', false);

    // 3. CLOVERDALE RURAL FARMLANDS (North-West — country lanes & packed dirt rally tracks!)
    // Paved country highway looping coast -> rural -> south approach to Raceway (cleanly clear of the track!)
    addPolylineRoad([
      [3100, 2600],
      [3850, 1850],
      [5400, 1650]
    ], 158, 'highway', false, true);
    addRoad(5400, 1650, 5400, 5800, 150, 'avenue', true);
    addRoad(5400, 4650, 7500, 4650, 158, 'highway', true);
    addRoad(7500, 4650, 7500, 5800, 158, 'avenue', true);
    addRoad(7500, 4650, 7850, 4050, 158, 'avenue', true);
    // Cloverdale Winding Gravel/Dirt Rally Stages (built for the Gravel RS WRC!)
    addPolylineRoad([
      [3100, 4400],
      [3950, 3600],
      [4600, 3950],
      [5400, 3400],
      [6450, 3950],
      [6450, 5800]
    ], 146, 'dirt', false, false);
    addPolylineRoad([
      [2550, 3200],
      [3100, 2600],
      [4200, 2900],
      [4850, 2250],
      [5400, 1650]
    ], 140, 'dirt', false, false);

    // 4. PINEWOOD MOUNTAINS & GRAND APEX RACEWAY (North)
    addRoad(8550, 5800, 8550, 4050, 184, 'boulevard', true);
    addRoad(11700, 5800, 11700, 4050, 176, 'avenue', true);
    addRoad(9600, 5800, 9600, 4050, 160, 'avenue', true);

    const racewayPts = [
      [7850, 4050],
      [13100, 4050],
      [13950, 3500],
      [13850, 2350],
      [12700, 1750],
      [11200, 2050],
      [10450, 2750],
      [9400, 2750],
      [8650, 1850],
      [7600, 1850],
      [7150, 2950]
    ];
    addPolylineRoad(racewayPts, 200, 'track', true, true);

    // Scenic mountain dirt rally link (Raceway East -> Canyon North)
    addPolylineRoad([
      [13950, 3500],
      [15200, 4100],
      [15850, 5400],
      [15400, 6800]
    ], 150, 'dirt', false, false);

    // 5. REDROCK CANYON & RALLY DUNES (East)
    const canyonOuter = [
      [11700, 5800],
      [13500, 5700],
      [15400, 6800],
      [16250, 8500],
      [15900, 10400],
      [14600, 11700],
      [11700, 11800]
    ];
    addPolylineRoad(canyonOuter, 158, 'dirt', false, false);
    // Cross-canyon fast dirt rally trails
    addPolylineRoad([
      [11700, 8800],
      [13500, 8800],
      [14800, 9350],
      [16250, 8500]
    ], 150, 'dirt', false, false);
    addPolylineRoad([
      [13500, 5700],
      [13650, 7400],
      [13500, 8800],
      [13100, 10450],
      [14600, 11700]
    ], 144, 'dirt', false, false);

    // 6. HARBOR DOCKS & MEGA STUNT PARK (South)
    addRoad(5400, 11800, 5400, 15650, 178, 'boulevard', true);
    addRoad(11700, 11800, 11700, 15650, 178, 'boulevard', true);
    addRoad(8550, 11800, 8550, 12800, 176, 'avenue', true);
    addRoad(8550, 15050, 8550, 15650, 176, 'avenue', true);
    // Southern Coastal Expressway
    addPolylineRoad([
      [3100, 14900],
      [4100, 15650],
      [5400, 15650],
      [11700, 15650],
      [13800, 15550],
      [15400, 14500],
      [15900, 12600],
      [14600, 11700]
    ], 182, 'highway', false, true);

    // 7. OAKRIDGE VALLEY RURAL FARMLANDS (South-East — sweeping dirt & rural orchard roads!)
    addPolylineRoad([
      [11700, 13400],
      [13200, 13200],
      [14200, 14100],
      [15400, 14500]
    ], 148, 'dirt', false, false);
    addPolylineRoad([
      [13100, 11800],
      [13450, 13700],
      [13800, 15550]
    ], 148, 'dirt', false, false);

    // Special Drivable Concrete/Plaza Pads
    const pads = [
      // Huge Harbor Mega Stunt Arena
      { x: 5850, y: 12750, w: 3150, h: 2350, type: 'stunt_pad' },
      // Harbor Shipping Container Yard
      { x: 9150, y: 12750, w: 2300, h: 2350, type: 'concrete' },
      // Central Metro Fountain Plaza
      { x: 8220, y: 8470, w: 660, h: 660, type: 'plaza' },
      // Metro Urban Park (lush downtown park block with pathways!)
      { x: 6600, y: 6950, w: 750, h: 700, type: 'park' },
      { x: 9750, y: 9950, w: 750, h: 700, type: 'park' }
    ];

    // Rural Patchwork Farm Fields (visual ground patches in Cloverdale & Oakridge Valley!)
    const farmFields = [
      // Cloverdale NW
      { x: 2400, y: 1900, w: 580, h: 480, color: '#a3b844', stripe: '#8ea335' },
      { x: 3500, y: 2350, w: 620, h: 520, color: '#d4a74a', stripe: '#c09338' },
      { x: 4300, y: 4250, w: 820, h: 560, color: '#6b8e3d', stripe: '#5b7a32' },
      { x: 3450, y: 4750, w: 760, h: 540, color: '#c89b44', stripe: '#b58835' },
      { x: 5650, y: 2150, w: 720, h: 620, color: '#7c9a3e', stripe: '#6a8632' },
      { x: 5650, y: 4450, w: 620, h: 680, color: '#d4a74a', stripe: '#bd9038' },
      // Oakridge Valley SE
      { x: 12050, y: 12150, w: 840, h: 740, color: '#7ea140', stripe: '#6b8b34' },
      { x: 12050, y: 14050, w: 960, h: 920, color: '#cfa346', stripe: '#b88e36' },
      { x: 14250, y: 12350, w: 1050, h: 980, color: '#6b8e3d', stripe: '#5a7831' },
      { x: 13850, y: 14650, w: 920, h: 640, color: '#8ea63b', stripe: '#7a9030' }
    ];

    // Lakes & Ponds
    const lakes = [
      { x: 6350, y: 2700, rx: 380, ry: 270, name: 'Pinewood Lake' },
      { x: 14650, y: 8050, rx: 260, ry: 190, name: 'Redrock Oasis' },
      { x: 3820, y: 4180, rx: 190, ry: 135, name: 'Clover Pond' },
      { x: 14600, y: 13600, rx: 210, ry: 145, name: 'Oakridge Pond' }
    ];

    function getWestCoastX(y) {
      return 1520 + Math.sin(y * 0.00075) * 180 + Math.cos(y * 0.0018) * 75;
    }

    function isOnPier(x, y) {
      return x >= 880 && x <= 3100 && Math.abs(y - 8800) <= 78;
    }

    function isOcean(x, y) {
      if (isOnPier(x, y)) return false;
      if (x < getWestCoastX(y)) return true;
      if (y < 760 + Math.sin(x * 0.0009) * 90) return true;
      if (x > 17150 + Math.cos(y * 0.001) * 90) return true;
      if (y > 16750 + Math.sin(x * 0.00085) * 90) return true;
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
      if (x < coastX + 680 && y > 2400 && y < 15600) return 'beach';
      if (y < 5450 && x < 6800) return 'rural';
      if (y > 11950 && x > 11850) return 'rural';
      if (y < 5350) return 'hills';
      if (y > 12050 && x > 4500 && x <= 11850) return 'harbor';
      if (x > 12000) return 'canyon';
      if (x < 4850) return 'coast';
      return 'downtown';
    }

    function getDistrict(x, y) {
      const b = getBiome(x, y);
      if (b === 'beach' || b === 'coast' || b === 'ocean') return districts[1];
      if (b === 'rural') return y > 10000 ? districts[6] : districts[2];
      if (b === 'hills') return districts[3];
      if (b === 'canyon') return districts[4];
      if (b === 'harbor') return districts[5];
      return districts[0];
    }

    const roadGrid = createSpatialGrid(roads, (r) => {
      const pad = r.width * 0.65 + 45;
      return {
        x1: Math.min(r.x1, r.x2) - pad,
        y1: Math.min(r.y1, r.y2) - pad,
        x2: Math.max(r.x1, r.x2) + pad,
        y2: Math.max(r.y1, r.y2) + pad
      };
    });

    function isNearRoad(x, y, extraMargin = 0) {
      const c = Math.floor(x / CELL_SIZE);
      const r = Math.floor(y / CELL_SIZE);
      if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_COLS) return null;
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
          return p.type === 'park' ? 'grass' : 'asphalt';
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
      if (biome === 'harbor' || biome === 'downtown') return 'concrete';
      return 'grass';
    }

    // Drive-Thru Repair & Nitro Shops (7 across the giant map!)
    const repairShops = [
      { id: 'rep_dt_w', name: 'Midtown Pit Stop', x: 6975, y: 8300, radius: 78 },
      { id: 'rep_dt_e', name: 'Eastside Garage', x: 10125, y: 7300, radius: 78 },
      { id: 'rep_coast', name: 'Boardwalk Service', x: 3560, y: 8350, radius: 78 },
      { id: 'rep_rural', name: 'Cloverdale Barn Shop', x: 4860, y: 3120, radius: 78 },
      { id: 'rep_hills', name: 'Apex Pit Lane', x: 10500, y: 3750, radius: 78 },
      { id: 'rep_canyon', name: 'Redrock Outpost', x: 13500, y: 9220, radius: 78 },
      { id: 'rep_harbor', name: 'Dockside Service', x: 6250, y: 13200, radius: 78 },
      { id: 'rep_valley', name: 'Oakridge Farm Auto', x: 13180, y: 13620, radius: 78 }
    ];

    // 16 Named Stunt Ramps across all biomes!
    const ramps = [
      { id: 'ramp_pier', name: 'Sunset Pier Leap', x: 1180, y: 8800, w: 130, h: 78, angle: Math.PI, power: 480 },
      { id: 'ramp_beach_n', name: 'Pacific Wave Hop', x: 2450, y: 6900, w: 115, h: 70, angle: -Math.PI / 2, power: 420 },
      { id: 'ramp_beach_s', name: 'Surfside Launch', x: 2450, y: 11600, w: 115, h: 70, angle: Math.PI / 2, power: 420 },
      { id: 'ramp_plaza', name: 'Metro Plaza Skyhop', x: 8550, y: 9240, w: 115, h: 68, angle: -Math.PI / 2, power: 430 },
      { id: 'ramp_dt_n', name: 'Midtown Overpass', x: 9600, y: 6300, w: 115, h: 68, angle: 0, power: 420 },
      { id: 'ramp_dt_s', name: 'Downtown Skyline', x: 7500, y: 11300, w: 115, h: 68, angle: Math.PI, power: 420 },
      { id: 'ramp_stunt_1', name: 'Arena Mega East', x: 7020, y: 13900, w: 145, h: 84, angle: 0, power: 510 },
      { id: 'ramp_stunt_2', name: 'Arena Mega West', x: 7780, y: 13900, w: 145, h: 84, angle: Math.PI, power: 510 },
      { id: 'ramp_stunt_3', name: 'Arena North Flip', x: 7400, y: 13420, w: 130, h: 78, angle: Math.PI / 2, power: 460 },
      { id: 'ramp_stunt_4', name: 'Harbor Crane Vault', x: 7400, y: 14380, w: 130, h: 78, angle: -Math.PI / 2, power: 470 },
      { id: 'ramp_rural', name: 'Clover Hay Jump', x: 4620, y: 3940, w: 115, h: 70, angle: 0.3, power: 420 },
      { id: 'ramp_valley', name: 'Oakridge Creek Hop', x: 13850, y: 13900, w: 115, h: 70, angle: 0.5, power: 430 },
      { id: 'ramp_canyon_1', name: 'Redrock Dune Jump', x: 14650, y: 9280, w: 130, h: 76, angle: 0, power: 460 },
      { id: 'ramp_canyon_2', name: 'Mesa Ridge Drop', x: 15250, y: 11050, w: 120, h: 72, angle: Math.PI * 0.75, power: 440 },
      { id: 'ramp_canyon_3', name: 'Oasis Vault', x: 14250, y: 6350, w: 120, h: 72, angle: 0.45, power: 440 },
      { id: 'ramp_hills', name: 'Apex Crest Jump', x: 11200, y: 4050, w: 120, h: 74, angle: 0, power: 440 }
    ];

    // 6 Speed Traps across highways & straightaways
    const speedTraps = [
      { id: 'trap_dt', name: 'Metro Boulevard', x: 8550, y: 7300, radius: 92, targetKmh: 200, reward: 1200 },
      { id: 'trap_coast', name: 'Pacific Coast Hwy', x: 3100, y: 10200, radius: 92, targetKmh: 220, reward: 1500 },
      { id: 'trap_track', name: 'Grand Apex Straight', x: 10400, y: 4050, radius: 100, targetKmh: 245, reward: 2200 },
      { id: 'trap_harbor', name: 'South Expressway', x: 8550, y: 15650, radius: 92, targetKmh: 225, reward: 1600 },
      { id: 'trap_rural', name: 'Cloverdale Rally Trap', x: 5400, y: 2550, radius: 92, targetKmh: 190, reward: 1400 },
      { id: 'trap_canyon', name: 'Redrock Dirt Trap', x: 13500, y: 7600, radius: 92, targetKmh: 195, reward: 1800 }
    ];

    // 9 Replayable Open-World Missions (including Rural & Canyon Rally events!)
    const missions = [
      {
        id: 'm_dt_sprint',
        name: 'Metro Skyline Sprint',
        type: 'race',
        district: 'Metro Downtown',
        desc: 'Weave through 9 downtown boulevards before time runs out!',
        x: 8550,
        y: 10300,
        timeLimit: 62,
        reward: 2400,
        checkpoints: [
          [9600, 9800],
          [10650, 8800],
          [11700, 7800],
          [10650, 6800],
          [8550, 5800],
          [6450, 6800],
          [5400, 8800],
          [6450, 10800],
          [8550, 10800]
        ]
      },
      {
        id: 'm_apex_lap',
        name: 'Grand Apex Time Attack',
        type: 'race',
        district: 'Pinewood Raceway',
        desc: 'Set a scorching hotlap around the massive Grand Apex Circuit!',
        x: 9800,
        y: 4050,
        timeLimit: 64,
        reward: 3200,
        checkpoints: [
          [13100, 4050],
          [13950, 3500],
          [13850, 2350],
          [12700, 1750],
          [11200, 2050],
          [10450, 2750],
          [9400, 2750],
          [8650, 1850],
          [7600, 1850],
          [7150, 2950],
          [7850, 4050],
          [9800, 4050]
        ]
      },
      {
        id: 'm_clover_rally',
        name: 'Cloverdale Dirt Stage',
        type: 'race',
        district: 'Cloverdale Farmlands',
        desc: 'Rip across rural dirt lanes — Gravel RS WRC dominates here!',
        x: 3420,
        y: 4080,
        timeLimit: 54,
        reward: 2800,
        checkpoints: [
          [3950, 3600],
          [4600, 3950],
          [5400, 3400],
          [5400, 1650],
          [4850, 2250],
          [4200, 2900],
          [3100, 2600],
          [3100, 4400]
        ]
      },
      {
        id: 'm_canyon_rally',
        name: 'Redrock Dust Rally',
        type: 'race',
        district: 'Redrock Canyon',
        desc: 'High-speed desert rally stage through canyons and mesas!',
        x: 12250,
        y: 5760,
        timeLimit: 68,
        reward: 3400,
        checkpoints: [
          [13500, 5700],
          [15400, 6800],
          [16250, 8500],
          [14800, 9350],
          [13500, 8800],
          [13100, 10450],
          [14600, 11700],
          [15900, 10400]
        ]
      },
      {
        id: 'm_coast_cannonball',
        name: 'Pacific Coast Cannonball',
        type: 'race',
        district: 'Sunset Coast',
        desc: 'Full-throttle run along the entire west coast highway!',
        x: 3100,
        y: 12800,
        timeLimit: 64,
        reward: 3000,
        checkpoints: [
          [3100, 10800],
          [3100, 8800],
          [3100, 6800],
          [3100, 4400],
          [3100, 2600],
          [3850, 1850],
          [5400, 1650],
          [5400, 3400],
          [5400, 4650]
        ]
      },
      {
        id: 'm_valley_stage',
        name: 'Oakridge Gravel Blitz',
        type: 'race',
        district: 'Oakridge Valley',
        desc: 'Blast through southern farmland dirt roads & expressway!',
        x: 12150,
        y: 13350,
        timeLimit: 50,
        reward: 2600,
        checkpoints: [
          [13200, 13200],
          [14200, 14100],
          [15400, 14500],
          [15900, 12600],
          [14600, 11700],
          [13100, 11800],
          [13450, 13700],
          [13800, 15550]
        ]
      },
      {
        id: 'm_harbor_drift',
        name: 'Harbor Drift Showdown',
        type: 'drift',
        district: 'Harbor Stunt Park',
        desc: 'Use Brake while turning to chain 4,500 Drift Pts in the Stunt Park!',
        x: 6750,
        y: 13900,
        timeLimit: 45,
        targetScore: 4500,
        reward: 2500
      },
      {
        id: 'm_dt_drift',
        name: 'Midnight Boulevard Drift',
        type: 'drift',
        district: 'Metro Downtown',
        desc: 'Shred downtown avenues for 7,000 Drift Pts before time expires!',
        x: 6450,
        y: 7800,
        timeLimit: 52,
        targetScore: 7000,
        reward: 3500
      },
      {
        id: 'm_harbor_smash',
        name: 'Dockyard Demolition',
        type: 'smash',
        district: 'Harbor Stunt Park',
        desc: 'Smash 15 barrels & crates around the stunt park in 45 seconds!',
        x: 8250,
        y: 13900,
        timeLimit: 45,
        targetCount: 15,
        reward: 2500
      }
    ];

    // 24 Hidden Golden Supply Crates ($1,500 each!)
    const collectibles = [
      { id: 'c_pier', x: 960, y: 8800, hint: 'Tip of Sunset Pier' },
      { id: 'c_beach_n', x: 2080, y: 4600, hint: 'North Sunset Beach' },
      { id: 'c_beach_s', x: 2150, y: 12900, hint: 'South Sandy Cove' },
      { id: 'c_plaza', x: 8550, y: 8560, hint: 'Metro Plaza Fountain' },
      { id: 'c_dt_park1', x: 6975, y: 7300, hint: 'Midtown Central Park' },
      { id: 'c_dt_park2', x: 10125, y: 10300, hint: 'Eastside Plaza Park' },
      { id: 'c_dt_nw', x: 5925, y: 6300, hint: 'Downtown NW Courtyard' },
      { id: 'c_dt_ne', x: 11175, y: 6300, hint: 'Financial Tower Alley' },
      { id: 'c_dt_sw', x: 5925, y: 11300, hint: 'South Metro Loft' },
      { id: 'c_rural_pond', x: 3820, y: 3920, hint: 'Clover Pond Shore' },
      { id: 'c_rural_barn', x: 4550, y: 2650, hint: 'Cloverdale Red Barn' },
      { id: 'c_rural_nw', x: 2680, y: 2150, hint: 'West Wheat Field' },
      { id: 'c_valley_pond', x: 14600, y: 13260, hint: 'Oakridge Pond' },
      { id: 'c_valley_farm', x: 12600, y: 14850, hint: 'South Orchard' },
      { id: 'c_stunt_center', x: 7400, y: 13900, hint: 'Stunt Arena Center' },
      { id: 'c_containers', x: 10300, y: 13900, hint: 'Harbor Container Maze' },
      { id: 'c_dock_s', x: 6250, y: 16150, hint: 'South Harbor Seawall' },
      { id: 'c_oasis', x: 14650, y: 7750, hint: 'Redrock Oasis Shore' },
      { id: 'c_canyon_e', x: 16650, y: 8500, hint: 'Eastern Rim Overlook' },
      { id: 'c_canyon_n', x: 15550, y: 4550, hint: 'North Desert Pass' },
      { id: 'c_canyon_s', x: 15350, y: 11350, hint: 'South Canyon Mesa' },
      { id: 'c_lake', x: 6350, y: 3150, hint: 'Pinewood Lake Bank' },
      { id: 'c_track_infield', x: 10000, y: 3350, hint: 'Apex Raceway Infield' },
      { id: 'c_track_ne', x: 13900, y: 1850, hint: 'Raceway Turn 2' }
    ];

    function rectIntersectsSpecial(x, y, w, h, pad = 32, allowConcretePad = false) {
      const rx1 = x - pad;
      const ry1 = y - pad;
      const rx2 = x + w + pad;
      const ry2 = y + h + pad;
      const step = 80;
      for (let py = ry1; py <= ry2; py += step) {
        for (let px = rx1; px <= rx2; px += step) {
          if (isNearRoad(px, py, 26)) return true;
          if (isOcean(px, py) || isInLake(px, py)) return true;
        }
      }
      for (const p of pads) {
        if (rx1 < p.x + p.w && rx2 > p.x && ry1 < p.y + p.h && ry2 > p.y) {
          if (!(allowConcretePad && p.type === 'concrete')) return true;
        }
      }
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const rad = Math.hypot(w, h) * 0.5 + pad + 50;
      for (const s of repairShops) {
        if (Math.hypot(cx - s.x, cy - s.y) < rad + s.radius) return true;
      }
      for (const r of ramps) {
        if (Math.hypot(cx - r.x, cy - r.y) < rad + 95) return true;
      }
      for (const m of missions) {
        if (Math.hypot(cx - m.x, cy - m.y) < rad + 85) return true;
      }
      for (const c of collectibles) {
        if (Math.hypot(cx - c.x, cy - c.y) < rad + 45) return true;
      }
      return false;
    }

    // 2.5D Buildings with architectural window metadata!
    const buildings = [];
    function addBuilding(b) {
      b.winSeed = Math.floor(rand() * 10000);
      buildings.push(b);
    }

    // A. DENSE METRO DOWNTOWN (6x6 City Blocks = Rich Skyline + Apartments + Office Towers!)
    const dtPalettes = [
      { wall: '#1e293b', roof: '#334155', winStyle: 'glass', accent: '#38bdf8' },
      { wall: '#283044', roof: '#3b465e', winStyle: 'office', accent: '#f472b6' },
      { wall: '#2a2638', roof: '#3e3852', winStyle: 'apartment', accent: '#fbbf24' },
      { wall: '#1f333a', roof: '#2d4952', winStyle: 'glass', accent: '#34d399' },
      { wall: '#3b2d2f', roof: '#524043', winStyle: 'brick', accent: '#fb923c' },
      { wall: '#252f3f', roof: '#37465c', winStyle: 'office', accent: '#a78bfa' }
    ];

    for (let bx = 0; bx < gridX.length - 1; bx++) {
      for (let by = 0; by < gridY.length - 1; by++) {
        const blockX0 = gridX[bx] + 130;
        const blockY0 = gridY[by] + 130;
        const blockW = (gridX[bx + 1] - gridX[bx]) - 260;
        const blockH = (gridY[by + 1] - gridY[by]) - 260;

        // Place 2x2 or 3x2 buildings per city block with crisp alleys!
        const cols = 3;
        const rows = 2;
        const gap = 26;
        const cellW = (blockW - gap * (cols - 1)) / cols;
        const cellH = (blockH - gap * (rows - 1)) / rows;

        for (let cx = 0; cx < cols; cx++) {
          for (let cy = 0; cy < rows; cy++) {
            const x = blockX0 + cx * (cellW + gap) + rand() * 8;
            const y = blockY0 + cy * (cellH + gap) + rand() * 8;
            const w = cellW - 10 - rand() * 14;
            const h = cellH - 10 - rand() * 14;
            if (w < 95 || h < 90) continue;
            if (rectIntersectsSpecial(x, y, w, h, 24)) continue;

            const distCenter = Math.hypot(x + w * 0.5 - 8550, y + h * 0.5 - 8800);
            const isCore = distCenter < 2200;
            const height = Math.round(
              (isCore ? 115 : 65) +
              Math.max(0, 1 - distCenter / 3800) * 105 +
              rand() * 55
            );
            const pal = dtPalettes[Math.floor(rand() * dtPalettes.length)];
            addBuilding({
              x,
              y,
              w,
              h,
              height,
              wallColor: pal.wall,
              roofColor: pal.roof,
              winStyle: pal.winStyle,
              floors: Math.max(3, Math.min(10, Math.round(height / 24))),
              neon: isCore && rand() < 0.45 ? pal.accent : null,
              style: height > 155 ? 'tower' : 'city',
              hasHelipad: height > 170 && rand() < 0.35
            });
          }
        }
      }
    }

    // B. Sunset Coast Resorts, Apartments & Beachfront Shops
    for (let y = 4500; y <= 13800; y += 390) {
      for (const baseX of [3320, 4480]) {
        const x = baseX + rand() * 160;
        const w = 155 + rand() * 95;
        const h = 135 + rand() * 90;
        if (!rectIntersectsSpecial(x, y, w, h, 30)) {
          const isHotel = baseX === 3320;
          addBuilding({
            x,
            y,
            w,
            h,
            height: isHotel ? 68 + rand() * 48 : 48 + rand() * 34,
            wallColor: isHotel ? '#cbd5e1' : '#b8a99a',
            roofColor: isHotel ? (rand() < 0.5 ? '#fb7185' : '#38bdf8') : '#64748b',
            winStyle: 'apartment',
            floors: isHotel ? 4 : 3,
            neon: null,
            style: 'resort'
          });
        }
      }
    }

    // C. RURAL BARNS, FARMHOUSES & SILOS (Cloverdale NW & Oakridge SE!)
    const ruralClusters = [
      // Cloverdale NW
      { x: 2550, y: 2480 }, { x: 3680, y: 2150 }, { x: 4460, y: 2740 },
      { x: 4720, y: 4550 }, { x: 3520, y: 5050 }, { x: 5850, y: 2950 },
      { x: 5820, y: 4950 }, { x: 2820, y: 3820 }, { x: 4220, y: 3220 },
      // Oakridge Valley SE
      { x: 12350, y: 12450 }, { x: 12450, y: 14550 }, { x: 14550, y: 12750 },
      { x: 14850, y: 14950 }, { x: 13650, y: 12650 }, { x: 12750, y: 15150 }
    ];
    for (const rc of ruralClusters) {
      // Main Red Barn or Country Farmhouse
      const isBarn = rand() < 0.55;
      const bw = isBarn ? 165 : 130;
      const bh = isBarn ? 110 : 105;
      if (!rectIntersectsSpecial(rc.x, rc.y, bw, bh, 36)) {
        addBuilding({
          x: rc.x,
          y: rc.y,
          w: bw,
          h: bh,
          height: isBarn ? 48 : 38,
          wallColor: isBarn ? '#991b1b' : '#d6cfc2',
          roofColor: isBarn ? '#b91c1c' : '#78350f',
          winStyle: isBarn ? 'barn' : 'cottage',
          floors: 2,
          neon: null,
          style: isBarn ? 'barn' : 'cottage'
        });
      }
      // Nearby companion cottage / shed
      const sx = rc.x + 210;
      const sy = rc.y + 30;
      if (!rectIntersectsSpecial(sx, sy, 95, 80, 32)) {
        addBuilding({
          x: sx,
          y: sy,
          w: 95,
          h: 80,
          height: 32,
          wallColor: '#e7e5e4',
          roofColor: '#57534e',
          winStyle: 'cottage',
          floors: 1,
          neon: null,
          style: 'cottage'
        });
      }
    }

    // D. HARBOR SHIPPING CONTAINERS & WAREHOUSES
    const containerColors = [
      { wall: '#b91c1c', roof: '#ef4444' },
      { wall: '#1d4ed8', roof: '#3b82f6' },
      { wall: '#c2410c', roof: '#f97316' },
      { wall: '#047857', roof: '#10b981' },
      { wall: '#a16207', roof: '#eab308' }
    ];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 6; col++) {
        if ((row === 3 || row === 4) && (col === 2 || col === 3)) continue; // Hidden crate clearing
        const x = 9300 + col * 345;
        const y = 12950 + row * 295;
        const colSet = containerColors[(row * 6 + col) % containerColors.length];
        addBuilding({
          x,
          y,
          w: 195,
          h: 72,
          height: 38 + ((row + col) % 2) * 26,
          wallColor: colSet.wall,
          roofColor: colSet.roof,
          winStyle: 'none',
          floors: 0,
          neon: null,
          style: 'container'
        });
      }
    }
    const warehouses = [
      { x: 4720, y: 12750, w: 460, h: 240 },
      { x: 4720, y: 13350, w: 460, h: 260 },
      { x: 4720, y: 14100, w: 460, h: 240 }
    ];
    for (const wh of warehouses) {
      if (!rectIntersectsSpecial(wh.x, wh.y, wh.w, wh.h, 24)) {
        addBuilding({
          ...wh,
          height: 64,
          wallColor: '#475569',
          roofColor: '#64748b',
          winStyle: 'office',
          floors: 2,
          neon: null,
          style: 'warehouse'
        });
      }
    }

    // E. REDROCK CANYON 2.5D MESAS & DESERT OUTPOSTS
    for (let i = 0; i < 65; i++) {
      const x = 12250 + rand() * 4400;
      const y = 4900 + rand() * 6800;
      const w = 150 + rand() * 240;
      const h = 130 + rand() * 210;
      if (!rectIntersectsSpecial(x, y, w, h, 44)) {
        addBuilding({
          x,
          y,
          w,
          h,
          height: 60 + rand() * 105,
          wallColor: '#9a3412',
          roofColor: '#c2410c',
          winStyle: 'none',
          floors: 0,
          neon: null,
          style: 'mesa'
        });
      }
    }

    // F. GRAND APEX RACEWAY GRANDSTANDS & PIT GARAGES
    const grandstands = [
      { x: 8950, y: 4250, w: 680, h: 110, height: 56, wallColor: '#334155', roofColor: '#ef4444', winStyle: 'office', floors: 2, neon: null, style: 'grandstand' },
      { x: 10150, y: 4250, w: 680, h: 110, height: 56, wallColor: '#334155', roofColor: '#3b82f6', winStyle: 'office', floors: 2, neon: null, style: 'grandstand' },
      { x: 11950, y: 4250, w: 540, h: 110, height: 52, wallColor: '#334155', roofColor: '#f59e0b', winStyle: 'office', floors: 2, neon: null, style: 'grandstand' }
    ];
    for (const g of grandstands) {
      if (!rectIntersectsSpecial(g.x, g.y, g.w, g.h, 14)) addBuilding(g);
    }

    const buildingGrid = createSpatialGrid(buildings, (b) => ({
      x1: b.x,
      y1: b.y,
      x2: b.x + b.w,
      y2: b.y + b.h
    }));

    function queryBuildings(x, y, radius) {
      return querySpatialGrid(buildingGrid, x, y, radius);
    }

    function pointHitsBuilding(x, y, margin = 10) {
      const nearby = queryBuildings(x, y, margin + 25);
      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (x >= b.x - margin && x <= b.x + b.w + margin && y >= b.y - margin && y <= b.y + b.h + margin) {
          return b;
        }
      }
      return null;
    }

    // PHYSICAL STREETLIGHTS along all City Boulevards, Avenues & Coast Highway!
    // Each lamp has { x, y, armX, armY, kind } where (armX, armY) is the overhang bulb extending over the street!
    const streetlamps = [];
    for (const gx of gridX) {
      const half = (gx === 5400 || gx === 8550 || gx === 11700) ? 106 : 90;
      for (let y = 6020; y <= 11580; y += 340) {
        // Skip right inside intersections
        if (gridY.some((gy) => Math.abs(y - gy) < 130)) continue;
        streetlamps.push({ x: gx - half, y, armX: gx - half + 28, armY: y, kind: 'city' });
        streetlamps.push({ x: gx + half, y, armX: gx + half - 28, armY: y, kind: 'city' });
      }
    }
    for (const gy of gridY) {
      const half = (gy === 5800 || gy === 8800 || gy === 11800) ? 106 : 90;
      for (let x = 5620; x <= 11480; x += 360) {
        if (gridX.some((gx) => Math.abs(x - gx) < 130)) continue;
        streetlamps.push({ x, y: gy - half, armX: x, armY: gy - half + 28, kind: 'city' });
        streetlamps.push({ x, y: gy + half, armX: x, armY: gy + half - 28, kind: 'city' });
      }
    }
    // Sunset Coast Highway lamps
    for (let y = 3200; y <= 14400; y += 440) {
      if ([5800, 7800, 8800, 10800, 11800].some((gy) => Math.abs(y - gy) < 140)) continue;
      streetlamps.push({ x: 3100 - 102, y, armX: 3100 - 76, armY: y, kind: 'coast' });
      streetlamps.push({ x: 3100 + 102, y, armX: 3100 + 76, armY: y, kind: 'coast' });
    }
    // Southern Expressway lamps
    for (let x = 5600; x <= 11500; x += 480) {
      streetlamps.push({ x, y: 15650 - 98, armX: x, armY: 15650 - 72, kind: 'city' });
    }

    const lampGrid = createSpatialGrid(streetlamps, (l) => ({
      x1: l.x - 100,
      y1: l.y - 100,
      x2: l.x + 100,
      y2: l.y + 100
    }));

    const intersectionGrid = createSpatialGrid(intersections, (it) => ({
      x1: it.x - 160,
      y1: it.y - 160,
      x2: it.x + 160,
      y2: it.y + 160
    }));

    // TREES & FOLIAGE across the huge 18000x18000 world (Palms, Pines, Rural Oaks, Cacti!)
    const trees = [];
    for (let i = 0; i < 820; i++) {
      const x = 1650 + rand() * 15100;
      const y = 950 + rand() * 15500;
      if (isOcean(x, y) || isInLake(x, y) || isNearRoad(x, y, 36) || pointHitsBuilding(x, y, 28)) continue;

      let onConcretePad = false;
      for (const p of pads) {
        if (p.type !== 'park' && x >= p.x - 20 && x <= p.x + p.w + 20 && y >= p.y - 20 && y <= p.y + p.h + 20) {
          onConcretePad = true;
        }
      }
      if (onConcretePad) continue;

      const biome = getBiome(x, y);
      if (biome === 'harbor') continue;
      if (biome === 'downtown') {
        // Only place trees in downtown parks or sparse avenues
        const inPark = pads.some((p) => p.type === 'park' && x >= p.x + 25 && x <= p.x + p.w - 25 && y >= p.y + 25 && y <= p.y + p.h - 25);
        if (!inPark && rand() > 0.12) continue;
      }

      let kind = 'pine';
      if (biome === 'beach' || biome === 'coast') kind = 'palm';
      else if (biome === 'canyon') kind = Math.hypot(x - 14650, y - 8050) < 480 ? 'palm' : 'cactus';
      else if (biome === 'rural') kind = rand() < 0.65 ? 'oak' : 'pine';
      else if (biome === 'downtown') kind = rand() < 0.5 ? 'oak' : 'palm';

      trees.push({
        x,
        y,
        kind,
        radius: kind === 'cactus' ? 14 : 26 + rand() * 16,
        rot: rand() * Math.PI * 2,
        height: kind === 'palm' ? 44 : kind === 'pine' ? 48 : kind === 'oak' ? 38 : 22
      });
    }

    const treeGrid = createSpatialGrid(trees, (t) => ({
      x1: t.x - 50,
      y1: t.y - 50,
      x2: t.x + 50,
      y2: t.y + 50
    }));

    // SMASHABLE PROPS (barrels, crates, cones, hydrants, rural hay bales!)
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

    // Stunt Park clusters
    for (let i = 0; i < 65; i++) {
      const px = 6000 + rand() * 2850;
      const py = 12900 + rand() * 2050;
      if (ramps.some((r) => Math.hypot(px - r.x, py - r.y) < 120)) continue;
      spawnProp(px, py, i % 3 === 0 ? 'barrel' : i % 3 === 1 ? 'crate' : 'cone');
    }
    // Harbor Container Yard props
    for (let i = 0; i < 36; i++) {
      const px = 9250 + rand() * 2100;
      const py = 12850 + rand() * 2100;
      if (pointHitsBuilding(px, py, 22)) continue;
      spawnProp(px, py, i % 2 === 0 ? 'barrel' : 'crate');
    }
    // Downtown street corners (hydrants & traffic cones)
    for (const gx of gridX) {
      for (const gy of gridY) {
        if (rand() < 0.7) spawnProp(gx + 112, gy + 112, 'hydrant');
        if (rand() < 0.65) spawnProp(gx - 112, gy - 112, 'cone');
      }
    }
    // Rural Hay Bales in Cloverdale & Oakridge!
    for (const f of farmFields) {
      for (let k = 0; k < 4; k++) {
        const hx = f.x + 60 + rand() * (f.w - 120);
        const hy = f.y + 60 + rand() * (f.h - 120);
        if (!isNearRoad(hx, hy, 22) && !pointHitsBuilding(hx, hy, 22)) {
          spawnProp(hx, hy, 'hay');
        }
      }
    }
    // Canyon barrels
    for (let i = 0; i < 42; i++) {
      const px = 12300 + rand() * 4100;
      const py = 5200 + rand() * 6400;
      if (pointHitsBuilding(px, py, 24) || isInLake(px, py)) continue;
      spawnProp(px, py, i % 2 === 0 ? 'crate' : 'barrel');
    }

    // TRAFFIC LANES across Downtown, Coast Highway, Country Highways & South Expressway
    const trafficLanes = [];
    for (const gx of gridX) {
      trafficLanes.push({ x1: gx + 40, y1: 5800, x2: gx + 40, y2: 11800 });
      trafficLanes.push({ x1: gx - 40, y1: 11800, x2: gx - 40, y2: 5800 });
    }
    for (const gy of gridY) {
      trafficLanes.push({ x1: 5400, y1: gy - 40, x2: 11700, y2: gy - 40 });
      trafficLanes.push({ x1: 11700, y1: gy + 40, x2: 5400, y2: gy + 40 });
    }
    // Sunset Coast Highway
    trafficLanes.push({ x1: 3142, y1: 2700, x2: 3142, y2: 14800 });
    trafficLanes.push({ x1: 3058, y1: 14800, x2: 3058, y2: 2700 });
    // Coast-Downtown connectors
    for (const gy of [5800, 8800, 11800]) {
      trafficLanes.push({ x1: 3100, y1: gy - 40, x2: 5400, y2: gy - 40 });
      trafficLanes.push({ x1: 5400, y1: gy + 40, x2: 3100, y2: gy + 40 });
    }
    // South Expressway
    trafficLanes.push({ x1: 5400, y1: 15610, x2: 13700, y2: 15610 });
    trafficLanes.push({ x1: 13700, y1: 15690, x2: 5400, y2: 15690 });
    // Rural north highway
    trafficLanes.push({ x1: 5440, y1: 1700, x2: 5440, y2: 5800 });
    trafficLanes.push({ x1: 5360, y1: 5800, x2: 5360, y2: 1700 });

    const fountain = { x: 8550, y: 8800, radius: 78 };

    return {
      WORLD_SIZE,
      CELL_SIZE,
      districts,
      roads,
      racewayPts,
      intersections,
      pads,
      farmFields,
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
      queryTrees: (x, y, r) => querySpatialGrid(treeGrid, x, y, r),
      queryLamps: (x, y, r) => querySpatialGrid(lampGrid, x, y, r),
      queryIntersections: (x, y, r) => querySpatialGrid(intersectionGrid, x, y, r),
      pointHitsBuilding
    };
  }

  window.OverdriveWorld = { createWorld };
})();
