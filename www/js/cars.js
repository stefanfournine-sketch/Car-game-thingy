// Overdrive Bay — Vehicle Roster, Customization & Persistent Save
(function () {
  const SAVE_KEY = 'overdrive_bay_save_v1';

  const PAINTS = [
    { id: 'coral', name: 'Sunset Coral', primary: '#ff4d6d', secondary: '#c9184a', trim: '#ffe5ec' },
    { id: 'cyan', name: 'Cyber Cyan', primary: '#00d4ff', secondary: '#0077b6', trim: '#caf0f8' },
    { id: 'yellow', name: 'Apex Yellow', primary: '#ffd166', secondary: '#f4a261', trim: '#fff8e7' },
    { id: 'violet', name: 'Midnight Violet', primary: '#9d4edd', secondary: '#5a189a', trim: '#e0aaff' },
    { id: 'lime', name: 'Nitro Lime', primary: '#52e37d', secondary: '#2d9c52', trim: '#d8f3dc' },
    { id: 'crimson', name: 'Track Crimson', primary: '#ef233c', secondary: '#8d0801', trim: '#ffd6da' },
    { id: 'pearl', name: 'Pearl White', primary: '#f1f5f9', secondary: '#94a3b8', trim: '#38bdf8' },
    { id: 'stealth', name: 'Stealth Matte', primary: '#334155', secondary: '#0f172a', trim: '#f43f5e' },
    { id: 'cobalt', name: 'Cobalt Blue', primary: '#3b82f6', secondary: '#1d4ed8', trim: '#bfdbfe' },
    { id: 'gold', name: 'Solar Gold', primary: '#f59e0b', secondary: '#b45309', trim: '#fef3c7' }
  ];

  const UNDERGLOWS = [
    { id: 'none', name: 'Off', color: null, price: 0 },
    { id: 'cyan', name: 'Cyber Cyan', color: '#00f5ff', price: 800 },
    { id: 'magenta', name: 'Neon Pink', color: '#ff2a85', price: 800 },
    { id: 'lime', name: 'Toxic Lime', color: '#39ff14', price: 800 },
    { id: 'gold', name: 'Solar Gold', color: '#ffbe0b', price: 1000 },
    { id: 'violet', name: 'Ultraviolet', color: '#b5179e', price: 1000 },
    { id: 'white', name: 'Ice White', color: '#e0f2fe', price: 1200 }
  ];

  const CARS = [
    {
      id: 'kuro_rs',
      name: 'Kuro RS',
      className: 'Street Hatchback',
      tagline: 'Agile, forgiving daily tuner. Great for learning the streets.',
      price: 0,
      defaultPaint: 'cyan',
      width: 24,
      length: 46,
      style: 'hatch',
      maxSpeed: 560,
      accel: 540,
      brake: 680,
      turnRate: 3.35,
      grip: 7.4,
      driftGrip: 2.35,
      offroadFactor: 0.72,
      nitroPower: 250,
      nitroCapacity: 100,
      hp: 110,
      enginePitch: 1.05,
      engineType: 'tuner'
    },
    {
      id: 'silvia_s0',
      name: 'Silvia S-Zero',
      className: 'JDM Drift Coupe',
      tagline: 'Tail-happy drift weapon tuned for long, smoky corner slides.',
      price: 3500,
      defaultPaint: 'coral',
      width: 25,
      length: 50,
      style: 'coupe',
      maxSpeed: 625,
      accel: 610,
      brake: 720,
      turnRate: 3.6,
      grip: 6.4,
      driftGrip: 1.75,
      offroadFactor: 0.68,
      nitroPower: 280,
      nitroCapacity: 115,
      hp: 115,
      enginePitch: 1.18,
      engineType: 'tuner'
    },
    {
      id: 'vipera_69',
      name: 'Vipera 69',
      className: 'Classic Muscle V8',
      tagline: 'Raw supercharged V8 torque. Heavy, loud, and loves burnouts.',
      price: 6500,
      defaultPaint: 'yellow',
      width: 27,
      length: 54,
      style: 'muscle',
      maxSpeed: 660,
      accel: 690,
      brake: 660,
      turnRate: 3.1,
      grip: 6.1,
      driftGrip: 1.85,
      offroadFactor: 0.76,
      nitroPower: 310,
      nitroCapacity: 120,
      hp: 155,
      enginePitch: 0.72,
      engineType: 'v8'
    },
    {
      id: 'dune_crusher',
      name: 'Dune Crusher',
      className: 'Baja Offroad Truck',
      tagline: 'Zero slowdown on sand & dirt. Smashes through chaos like a tank.',
      price: 9000,
      defaultPaint: 'lime',
      width: 30,
      length: 55,
      style: 'truck',
      maxSpeed: 615,
      accel: 630,
      brake: 650,
      turnRate: 3.15,
      grip: 6.8,
      driftGrip: 2.2,
      offroadFactor: 0.98,
      nitroPower: 295,
      nitroCapacity: 125,
      hp: 220,
      enginePitch: 0.64,
      engineType: 'v8'
    },
    {
      id: 'enforcer_v8',
      name: 'Enforcer V8',
      className: 'Police Interceptor',
      tagline: 'Pursuit-spec cruiser with working siren & lightbar (tap Horn!).',
      price: 13500,
      defaultPaint: 'stealth',
      width: 26,
      length: 53,
      style: 'police',
      maxSpeed: 710,
      accel: 740,
      brake: 790,
      turnRate: 3.45,
      grip: 7.7,
      driftGrip: 2.15,
      offroadFactor: 0.82,
      nitroPower: 335,
      nitroCapacity: 135,
      hp: 190,
      enginePitch: 0.84,
      engineType: 'v8',
      hasSiren: true
    },
    {
      id: 'apex_valkyrie',
      name: 'Apex Valkyrie',
      className: 'Hypercar Prototype',
      tagline: 'Razor-sharp aero monster with blistering top speed and plasma boost.',
      price: 22000,
      defaultPaint: 'violet',
      width: 27,
      length: 54,
      style: 'hyper',
      maxSpeed: 810,
      accel: 860,
      brake: 880,
      turnRate: 3.7,
      grip: 8.4,
      driftGrip: 2.05,
      offroadFactor: 0.65,
      nitroPower: 400,
      nitroCapacity: 150,
      hp: 145,
      enginePitch: 1.42,
      engineType: 'hyper'
    }
  ];

  const UPGRADE_COSTS = [900, 1800, 3200, 5200];

  function createDefaultSave() {
    return {
      cash: 1200,
      ownedCars: ['kuro_rs'],
      selectedCar: 'kuro_rs',
      paints: { kuro_rs: 'cyan' },
      underglows: { kuro_rs: 'none' },
      ownedUnderglows: ['none'],
      upgrades: {
        kuro_rs: { engine: 0, drift: 0, nitro: 0, armor: 0 }
      },
      collectedCrates: [],
      completedMissions: {},
      bestJumps: {},
      bestDrift: 0,
      topSpeedKmh: 0,
      totalDistanceKm: 0,
      escapes: 0,
      settings: {
        controlMode: 'buttons', // 'buttons' | 'joystick'
        sound: true,
        haptics: true,
        timeMode: 'cycle', // 'cycle' | 'day' | 'sunset' | 'night'
        chillMode: false
      }
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw);
      const def = createDefaultSave();
      const merged = Object.assign(def, parsed);
      merged.settings = Object.assign(def.settings, parsed.settings || {});
      merged.paints = Object.assign({}, def.paints, parsed.paints || {});
      merged.underglows = Object.assign({}, def.underglows, parsed.underglows || {});
      merged.upgrades = Object.assign({}, def.upgrades, parsed.upgrades || {});
      merged.completedMissions = Object.assign({}, parsed.completedMissions || {});
      merged.bestJumps = Object.assign({}, parsed.bestJumps || {});
      if (!Array.isArray(merged.ownedCars) || merged.ownedCars.length === 0) {
        merged.ownedCars = ['kuro_rs'];
      }
      if (!Array.isArray(merged.ownedUnderglows)) {
        merged.ownedUnderglows = ['none'];
      }
      if (!Array.isArray(merged.collectedCrates)) {
        merged.collectedCrates = [];
      }
      if (!getCarById(merged.selectedCar)) {
        merged.selectedCar = 'kuro_rs';
      }
      return merged;
    } catch (e) {
      return createDefaultSave();
    }
  }

  function saveGame(save) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function getCarById(id) {
    return CARS.find((c) => c.id === id) || CARS[0];
  }

  function getPaintById(id) {
    return PAINTS.find((p) => p.id === id) || PAINTS[0];
  }

  function getUnderglowById(id) {
    return UNDERGLOWS.find((u) => u.id === id) || UNDERGLOWS[0];
  }

  function getCarUpgrades(save, carId) {
    if (!save.upgrades[carId]) {
      save.upgrades[carId] = { engine: 0, drift: 0, nitro: 0, armor: 0 };
    }
    return save.upgrades[carId];
  }

  function getEffectiveCarStats(carId, save) {
    const base = getCarById(carId);
    const up = getCarUpgrades(save, carId);
    const paintId = save.paints[carId] || base.defaultPaint;
    const underglowId = save.underglows[carId] || 'none';
    return {
      ...base,
      paint: getPaintById(paintId),
      underglow: getUnderglowById(underglowId),
      maxSpeed: base.maxSpeed * (1 + up.engine * 0.065),
      accel: base.accel * (1 + up.engine * 0.085),
      turnRate: base.turnRate * (1 + up.drift * 0.045),
      grip: base.grip * (1 + up.drift * 0.06),
      driftGrip: base.driftGrip * (1 - up.drift * 0.03),
      nitroPower: base.nitroPower * (1 + up.nitro * 0.1),
      nitroCapacity: base.nitroCapacity * (1 + up.nitro * 0.14),
      hp: Math.round(base.hp * (1 + up.armor * 0.18)),
      upgradeLevels: up
    };
  }

  window.OverdriveCars = {
    CARS,
    PAINTS,
    UNDERGLOWS,
    UPGRADE_COSTS,
    loadSave,
    saveGame,
    createDefaultSave,
    getCarById,
    getPaintById,
    getUnderglowById,
    getCarUpgrades,
    getEffectiveCarStats
  };
})();
