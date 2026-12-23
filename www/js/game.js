// Overdrive Bay — Main Game Controller, Touch/Keyboard Input, Missions, Heat & UI
(function () {
  const Cars = window.OverdriveCars;
  const Audio = window.OverdriveAudio;
  const WorldMod = window.OverdriveWorld;
  const Ent = window.OverdriveEntities;
  const Rend = window.OverdriveRenderer;

  function haptic(ms) {
    try {
      if (state && !state.save.settings.haptics) return;
      if (window.AndroidBridge && typeof window.AndroidBridge.vibrate === 'function') {
        window.AndroidBridge.vibrate(ms);
      } else if (navigator.vibrate) {
        navigator.vibrate(ms);
      }
    } catch (e) {
      // Ignore haptics errors
    }
  }

  const world = WorldMod.createWorld();
  const save = Cars.loadSave();
  Audio.setEnabled(save.settings.sound);

  const canvas = document.getElementById('gameCanvas');
  const minimapCanvas = document.getElementById('minimapCanvas');
  const renderer = new Rend.WorldRenderer(canvas, minimapCanvas, world);

  const spawn = world.districts[0].fastTravel;
  const player = new Ent.PlayerCar(
    Cars.getEffectiveCarStats(save.selectedCar, save),
    spawn.x,
    spawn.y,
    spawn.angle
  );

  const fx = new Ent.EffectsManager();
  const traffic = new Ent.TrafficManager(world);

  const state = {
    mode: 'title', // 'title' | 'playing' | 'garage' | 'map' | 'paused'
    prevMode: 'title',
    world,
    save,
    player,
    fx,
    traffic,
    timeOfDay: 0.48, // Start at gorgeous golden-hour sunset!
    heat: 0,
    heatCrimeScore: 0,
    cooldownTimer: 0,
    bustedTimer: 0,
    activeMission: null,
    missionCooldown: 0,
    speedTrapCooldowns: {},
    repairCooldown: 0,
    waypoint: null,
    currentDistrictId: 'downtown',
    bannerTimer: 0,
    garagePreviewCarId: save.selectedCar,
    saveDirtyTimer: 0
  };

  // Unified Input State (supports multi-touch buttons, joystick, and keyboard simultaneously!)
  const input = {
    gas: 0,
    brake: 0,
    steer: 0,
    drift: false,
    nitro: false
  };

  const keys = {};
  const touchState = {
    steer: 0,
    steerPointerId: null,
    joySteer: 0,
    joyGas: 0,
    joyBrake: 0,
    joyPointerId: null,
    gasPointers: new Set(),
    brakePointers: new Set(),
    driftPointers: new Set(),
    nitroPointers: new Set()
  };

  // DOM References
  const el = {
    titleOverlay: document.getElementById('titleOverlay'),
    hud: document.getElementById('hud'),
    hudCash: document.getElementById('hudCash'),
    hudDistrict: document.getElementById('hudDistrict'),
    hudCrates: document.getElementById('hudCrates'),
    hudSpeed: document.getElementById('hudSpeed'),
    hpBar: document.getElementById('hpBar'),
    hpText: document.getElementById('hpText'),
    nitroBar: document.getElementById('nitroBar'),
    nitroText: document.getElementById('nitroText'),
    heatWrap: document.getElementById('heatWrap'),
    heatStars: document.getElementById('heatStars'),
    heatBarTrack: document.getElementById('heatBarTrack'),
    heatBarFill: document.getElementById('heatBarFill'),
    heatStatusText: document.getElementById('heatStatusText'),
    missionHud: document.getElementById('missionHud'),
    missionTitle: document.getElementById('missionTitle'),
    missionTimer: document.getElementById('missionTimer'),
    missionProgress: document.getElementById('missionProgress'),
    driftBadge: document.getElementById('driftBadge'),
    driftScore: document.getElementById('driftScore'),
    driftMult: document.getElementById('driftMult'),
    bannerToast: document.getElementById('bannerToast'),
    bannerTitle: document.getElementById('bannerTitle'),
    bannerSub: document.getElementById('bannerSub'),
    timeIcon: document.getElementById('timeIcon'),
    timeLabel: document.getElementById('timeLabel'),
    steerButtonsWrap: document.getElementById('steerButtonsWrap'),
    steerPad: document.getElementById('steerPad'),
    btnLeft: document.getElementById('btnLeft'),
    btnRight: document.getElementById('btnRight'),
    joystickWrap: document.getElementById('joystickWrap'),
    joystickBase: document.getElementById('joystickBase'),
    joystickKnob: document.getElementById('joystickKnob'),
    btnGas: document.getElementById('btnGas'),
    btnBrake: document.getElementById('btnBrake'),
    btnDrift: document.getElementById('btnDrift'),
    btnNitro: document.getElementById('btnNitro'),
    garageModal: document.getElementById('garageModal'),
    garageCash: document.getElementById('garageCash'),
    garageCarList: document.getElementById('garageCarList'),
    garageDetail: document.getElementById('garageDetail'),
    mapModal: document.getElementById('mapModal'),
    fullMapCanvas: document.getElementById('fullMapCanvas'),
    fastTravelList: document.getElementById('fastTravelList'),
    pauseModal: document.getElementById('pauseModal'),
    optControlMode: document.getElementById('optControlMode'),
    optSound: document.getElementById('optSound'),
    optHaptics: document.getElementById('optHaptics'),
    optChill: document.getElementById('optChill'),
    recordsList: document.getElementById('recordsList')
  };

  function showBanner(title, sub, duration = 2.6) {
    el.bannerTitle.textContent = title;
    el.bannerSub.textContent = sub || '';
    el.bannerToast.classList.remove('hidden');
    state.bannerTimer = duration;
  }

  function addCash(amount) {
    state.save.cash = Math.max(0, Math.round(state.save.cash + amount));
    el.hudCash.textContent = state.save.cash.toLocaleString();
    el.garageCash.textContent = state.save.cash.toLocaleString();
    state.saveDirtyTimer = 0.4;
  }

  function addHeat(points) {
    if (state.save.settings.chillMode) return;
    state.heatCrimeScore += points;
    const newHeat = Math.min(5, Math.floor(state.heatCrimeScore / 100));
    if (newHeat > state.heat) {
      state.heat = newHeat;
      state.cooldownTimer = 0;
      haptic(45);
      showBanner(`WANTED LEVEL ${'★'.repeat(state.heat)}`, 'Outrun the police to earn an Escape Bonus!', 2.5);
    }
  }

  function clearHeat() {
    state.heat = 0;
    state.heatCrimeScore = 0;
    state.cooldownTimer = 0;
    state.bustedTimer = 0;
    traffic.clearPolice();
  }

  function applyControlVisibility() {
    const isJoy = state.save.settings.controlMode === 'joystick';
    el.steerButtonsWrap.classList.toggle('hidden', isJoy);
    el.joystickWrap.classList.toggle('hidden', !isJoy);
    el.optControlMode.textContent = isJoy ? 'Joystick' : 'Buttons';
  }

  function updateTimeButtonLabel() {
    const mode = state.save.settings.timeMode;
    if (mode === 'day') {
      el.timeIcon.textContent = '☀️';
      el.timeLabel.textContent = 'DAY';
    } else if (mode === 'sunset') {
      el.timeIcon.textContent = '🌅';
      el.timeLabel.textContent = 'SUNSET';
    } else if (mode === 'night') {
      el.timeIcon.textContent = '🌙';
      el.timeLabel.textContent = 'NIGHT';
    } else {
      el.timeIcon.textContent = '⏱️';
      el.timeLabel.textContent = 'CYCLE';
    }
  }

  function setMode(newMode) {
    if (state.mode !== newMode) {
      state.prevMode = state.mode;
    }
    state.mode = newMode;

    el.titleOverlay.classList.toggle('hidden', newMode !== 'title');
    el.hud.classList.toggle('hidden', newMode !== 'playing');
    el.garageModal.classList.toggle('hidden', newMode !== 'garage');
    el.mapModal.classList.toggle('hidden', newMode !== 'map');
    el.pauseModal.classList.toggle('hidden', newMode !== 'paused');

    const paused = newMode !== 'playing';
    Audio.setPaused(paused);
    if (paused) {
      clearAllInputs();
    }

    if (newMode === 'garage') {
      state.garagePreviewCarId = state.save.selectedCar;
      renderGarage();
    } else if (newMode === 'map') {
      renderMapModal();
    } else if (newMode === 'paused') {
      renderPauseModal();
    }
  }

  function clearAllInputs() {
    touchState.steer = 0;
    touchState.steerPointerId = null;
    touchState.joySteer = 0;
    touchState.joyGas = 0;
    touchState.joyBrake = 0;
    touchState.joyPointerId = null;
    touchState.gasPointers.clear();
    touchState.brakePointers.clear();
    touchState.driftPointers.clear();
    touchState.nitroPointers.clear();
    el.btnLeft.classList.remove('active');
    el.btnRight.classList.remove('active');
    el.btnGas.classList.remove('active');
    el.btnBrake.classList.remove('active');
    el.btnDrift.classList.remove('active');
    el.btnNitro.classList.remove('active');
    el.joystickKnob.style.transform = 'translate(0px, 0px)';
  }

  // ---- Multi-Touch Controls Wiring ----
  function wireHoldButton(domEl, setRef) {
    domEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      Audio.init();
      domEl.setPointerCapture(e.pointerId);
      setRef.add(e.pointerId);
      domEl.classList.add('active');
    });
    const end = (e) => {
      setRef.delete(e.pointerId);
      if (setRef.size === 0) domEl.classList.remove('active');
    };
    domEl.addEventListener('pointerup', end);
    domEl.addEventListener('pointercancel', end);
  }

  wireHoldButton(el.btnGas, touchState.gasPointers);
  wireHoldButton(el.btnBrake, touchState.brakePointers);
  wireHoldButton(el.btnDrift, touchState.driftPointers);
  wireHoldButton(el.btnNitro, touchState.nitroPointers);

  // Sliding Left/Right Steering Pad (you can smoothly slide thumb between Left and Right!)
  function updateSteerPadFromEvent(e) {
    const rect = el.steerPad.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.47) {
      touchState.steer = -1;
      el.btnLeft.classList.add('active');
      el.btnRight.classList.remove('active');
    } else if (relX > 0.53) {
      touchState.steer = 1;
      el.btnRight.classList.add('active');
      el.btnLeft.classList.remove('active');
    } else {
      touchState.steer = 0;
      el.btnLeft.classList.remove('active');
      el.btnRight.classList.remove('active');
    }
  }

  el.steerPad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    Audio.init();
    el.steerPad.setPointerCapture(e.pointerId);
    touchState.steerPointerId = e.pointerId;
    updateSteerPadFromEvent(e);
  });
  el.steerPad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touchState.steerPointerId) return;
    updateSteerPadFromEvent(e);
  });
  const endSteer = (e) => {
    if (e.pointerId !== touchState.steerPointerId) return;
    touchState.steerPointerId = null;
    touchState.steer = 0;
    el.btnLeft.classList.remove('active');
    el.btnRight.classList.remove('active');
  };
  el.steerPad.addEventListener('pointerup', endSteer);
  el.steerPad.addEventListener('pointercancel', endSteer);

  // Virtual Joystick (optional mode in Settings)
  function updateJoystick(e) {
    const rect = el.joystickBase.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    el.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    touchState.joySteer = Ent.clamp(dx / maxR, -1, 1);
  }

  el.joystickBase.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    Audio.init();
    el.joystickBase.setPointerCapture(e.pointerId);
    touchState.joyPointerId = e.pointerId;
    updateJoystick(e);
  });
  el.joystickBase.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touchState.joyPointerId) return;
    updateJoystick(e);
  });
  const endJoy = (e) => {
    if (e.pointerId !== touchState.joyPointerId) return;
    touchState.joyPointerId = null;
    touchState.joySteer = 0;
    el.joystickKnob.style.transform = 'translate(0px, 0px)';
  };
  el.joystickBase.addEventListener('pointerup', endJoy);
  el.joystickBase.addEventListener('pointercancel', endJoy);

  // Keyboard support (great for testing & Bluetooth controllers/keyboards!)
  window.addEventListener('keydown', (e) => {
    Audio.init();
    keys[e.code] = true;
    if (e.code === 'Escape') {
      if (state.mode === 'playing') setMode('paused');
      else if (state.mode !== 'title') setMode('playing');
    } else if (e.code === 'KeyM' && state.mode === 'playing') {
      setMode('map');
    } else if (e.code === 'KeyG' && state.mode === 'playing') {
      setMode('garage');
    } else if (e.code === 'KeyH' && state.mode === 'playing') {
      triggerHornOrSiren();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // ---- HUD & Modal Button Listeners ----
  document.getElementById('btnPlay').addEventListener('click', () => {
    Audio.init();
    haptic(25);
    setMode('playing');
    showBanner('WELCOME TO OVERDRIVE BAY', 'Explore 5 districts • Drive into glowing beacons for missions!', 3.2);
  });

  document.getElementById('btnTitleGarage').addEventListener('click', () => {
    Audio.init();
    setMode('garage');
  });

  document.getElementById('btnHudGarage').addEventListener('click', () => setMode('garage'));
  document.getElementById('btnCloseGarage').addEventListener('click', () => setMode('playing'));

  document.getElementById('minimapBtn').addEventListener('click', () => setMode('map'));
  document.getElementById('btnCloseMap').addEventListener('click', () => setMode('playing'));

  document.getElementById('btnPause').addEventListener('click', () => setMode('paused'));
  document.getElementById('btnResume').addEventListener('click', () => setMode('playing'));

  document.getElementById('btnTimeCycle').addEventListener('click', () => {
    const order = ['cycle', 'day', 'sunset', 'night'];
    const idx = (order.indexOf(state.save.settings.timeMode) + 1) % order.length;
    state.save.settings.timeMode = order[idx];
    if (order[idx] === 'day') state.timeOfDay = 0.2;
    else if (order[idx] === 'sunset') state.timeOfDay = 0.50;
    else if (order[idx] === 'night') state.timeOfDay = 0.72;
    updateTimeButtonLabel();
    Cars.saveGame(state.save);
  });

  function triggerHornOrSiren() {
    Audio.init();
    if (player.stats.hasSiren) {
      player.sirenOn = !player.sirenOn;
      showBanner(player.sirenOn ? 'SIREN ACTIVE' : 'SIREN OFF', 'Enforcer V8 Pursuit Mode', 1.4);
    } else {
      Audio.playHorn();
    }
    haptic(20);
  }
  document.getElementById('btnHorn').addEventListener('click', triggerHornOrSiren);

  document.getElementById('btnCancelMission').addEventListener('click', () => {
    if (state.activeMission) {
      state.activeMission = null;
      state.missionCooldown = 2.5;
      showBanner('MISSION CANCELLED', 'Back to Free Roam', 1.8);
    }
  });

  document.getElementById('btnClearWaypoint').addEventListener('click', () => {
    state.waypoint = null;
    renderMapModal();
  });

  // Settings Toggles
  el.optControlMode.addEventListener('click', () => {
    state.save.settings.controlMode = state.save.settings.controlMode === 'buttons' ? 'joystick' : 'buttons';
    applyControlVisibility();
    Cars.saveGame(state.save);
  });

  el.optSound.addEventListener('click', () => {
    state.save.settings.sound = !state.save.settings.sound;
    Audio.setEnabled(state.save.settings.sound);
    renderPauseModal();
    Cars.saveGame(state.save);
  });

  el.optHaptics.addEventListener('click', () => {
    state.save.settings.haptics = !state.save.settings.haptics;
    if (state.save.settings.haptics) haptic(30);
    renderPauseModal();
    Cars.saveGame(state.save);
  });

  el.optChill.addEventListener('click', () => {
    state.save.settings.chillMode = !state.save.settings.chillMode;
    if (state.save.settings.chillMode) clearHeat();
    renderPauseModal();
    Cars.saveGame(state.save);
  });

  document.getElementById('btnRespawnRoad').addEventListener('click', () => {
    const dist = world.getDistrict(player.x, player.y);
    player.repairFull();
    player.teleport(dist.fastTravel.x, dist.fastTravel.y, dist.fastTravel.angle);
    clearHeat();
    setMode('playing');
    showBanner('CAR RECOVERED', `Reset in ${dist.name}`, 2.0);
  });

  // Full Map Tap-to-Waypoint
  el.fullMapCanvas.addEventListener('click', (e) => {
    const rect = el.fullMapCanvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    state.waypoint = {
      x: Ent.clamp(nx * world.WORLD_SIZE, 400, world.WORLD_SIZE - 400),
      y: Ent.clamp(ny * world.WORLD_SIZE, 400, world.WORLD_SIZE - 400)
    };
    haptic(20);
    renderer.renderFullMap(el.fullMapCanvas, state);
  });

  // Android Native Back Button Hook
  window.onAndroidBackPressed = function () {
    if (state.mode === 'garage' || state.mode === 'map' || state.mode === 'paused') {
      setMode('playing');
      return true;
    }
    if (state.mode === 'playing') {
      setMode('paused');
      return true;
    }
    return false;
  };

  // ---- Garage Rendering ----
  function renderGarage() {
    el.garageCash.textContent = state.save.cash.toLocaleString();
    el.garageCarList.innerHTML = '';

    Cars.CARS.forEach((car) => {
      const owned = state.save.ownedCars.includes(car.id);
      const equipped = state.save.selectedCar === car.id;
      const btn = document.createElement('button');
      btn.className = 'car-item' + (state.garagePreviewCarId === car.id ? ' selected' : '');
      btn.innerHTML = `
        <div class="car-item-name">${car.name}</div>
        <div class="car-item-meta">
          <span>${car.className}</span>
          ${equipped ? '<span class="owned-tag">DRIVING</span>' : owned ? '<span class="owned-tag">OWNED</span>' : `<span class="price-tag">$${car.price.toLocaleString()}</span>`}
        </div>
      `;
      btn.addEventListener('click', () => {
        state.garagePreviewCarId = car.id;
        renderGarage();
      });
      el.garageCarList.appendChild(btn);
    });

    const carId = state.garagePreviewCarId;
    const stats = Cars.getEffectiveCarStats(carId, state.save);
    const owned = state.save.ownedCars.includes(carId);
    const equipped = state.save.selectedCar === carId;

    const speedPct = Math.min(100, Math.round((stats.maxSpeed / 1000) * 100));
    const accelPct = Math.min(100, Math.round((stats.accel / 1050) * 100));
    const driftPct = Math.min(100, Math.round(((4.0 - stats.driftGrip) / 2.6) * 100));
    const armorPct = Math.min(100, Math.round((stats.hp / 320) * 100));

    let actionBtnHtml = '';
    if (!owned) {
      const canBuy = state.save.cash >= stats.price;
      actionBtnHtml = `<button id="btnCarAction" class="btn-primary" ${canBuy ? '' : 'disabled style="opacity:0.45"'}>BUY $${stats.price.toLocaleString()}</button>`;
    } else if (!equipped) {
      actionBtnHtml = `<button id="btnCarAction" class="btn-primary">SELECT CAR</button>`;
    } else {
      actionBtnHtml = `<button class="btn-secondary" disabled style="opacity:0.75">EQUIPPED</button>`;
    }

    const up = stats.upgradeLevels;
    const upMeta = [
      ['engine', 'Engine Power'],
      ['drift', 'Drift & Tires'],
      ['nitro', 'Nitro Tank'],
      ['armor', 'Chassis Armor']
    ];

    el.garageDetail.innerHTML = `
      <div class="detail-top">
        <div>
          <div class="detail-class">${stats.className}</div>
          <div class="detail-name">${stats.name}</div>
          <div class="detail-desc">${stats.tagline}</div>
        </div>
        <div>${actionBtnHtml}</div>
      </div>

      <div class="stats-bars">
        <div class="stat-bar-row"><span><em>Top Speed</em><em>${Math.round(stats.maxSpeed * 0.36)} km/h</em></span><div class="stat-track"><div class="stat-fill" style="width:${speedPct}%"></div></div></div>
        <div class="stat-bar-row"><span><em>Acceleration</em><em>${accelPct}</em></span><div class="stat-track"><div class="stat-fill" style="width:${accelPct}%"></div></div></div>
        <div class="stat-bar-row"><span><em>Drift Control</em><em>${driftPct}</em></span><div class="stat-track"><div class="stat-fill" style="width:${driftPct}%"></div></div></div>
        <div class="stat-bar-row"><span><em>Armor</em><em>${stats.hp} HP</em></span><div class="stat-track"><div class="stat-fill" style="width:${armorPct}%"></div></div></div>
      </div>

      ${owned ? `
        <div>
          <div class="swatch-section-title">PAINT FINISH (FREE)</div>
          <div class="swatches" id="paintSwatches"></div>
        </div>
        <div>
          <div class="swatch-section-title">NEON UNDERGLOW</div>
          <div class="swatches" id="glowSwatches"></div>
        </div>
        <div>
          <div class="swatch-section-title">PERFORMANCE UPGRADES</div>
          <div class="upgrade-grid" id="upgradeGrid"></div>
        </div>
      ` : '<div style="font-size:12px;color:#94a3b8;padding-top:6px;">Buy this ride to unlock custom paint, neon underglow &amp; performance upgrades!</div>'}
    `;

    const actionBtn = document.getElementById('btnCarAction');
    if (actionBtn) {
      actionBtn.addEventListener('click', () => {
        if (!owned) {
          if (state.save.cash < stats.price) return;
          addCash(-stats.price);
          state.save.ownedCars.push(carId);
          state.save.selectedCar = carId;
          player.applyStats(Cars.getEffectiveCarStats(carId, state.save));
          player.repairFull();
          Audio.playMissionWin();
          haptic(45);
          Cars.saveGame(state.save);
          renderGarage();
        } else if (!equipped) {
          state.save.selectedCar = carId;
          player.applyStats(Cars.getEffectiveCarStats(carId, state.save));
          player.repairFull();
          Audio.playCheckpoint();
          haptic(25);
          Cars.saveGame(state.save);
          renderGarage();
        }
      });
    }

    if (owned) {
      const paintWrap = document.getElementById('paintSwatches');
      const curPaint = state.save.paints[carId] || stats.defaultPaint;
      Cars.PAINTS.forEach((p) => {
        const sw = document.createElement('button');
        sw.className = 'swatch' + (curPaint === p.id ? ' active' : '');
        sw.style.background = `linear-gradient(135deg, ${p.primary}, ${p.secondary})`;
        sw.title = p.name;
        sw.addEventListener('click', () => {
          state.save.paints[carId] = p.id;
          if (state.save.selectedCar === carId) {
            player.applyStats(Cars.getEffectiveCarStats(carId, state.save));
          }
          Cars.saveGame(state.save);
          renderGarage();
        });
        paintWrap.appendChild(sw);
      });

      const glowWrap = document.getElementById('glowSwatches');
      const curGlow = state.save.underglows[carId] || 'none';
      Cars.UNDERGLOWS.forEach((g) => {
        const hasGlow = state.save.ownedUnderglows.includes(g.id);
        const sw = document.createElement('button');
        sw.className = 'swatch' + (curGlow === g.id ? ' active' : '');
        sw.style.background = g.color || '#1e293b';
        sw.title = hasGlow ? g.name : `${g.name} ($${g.price})`;
        if (!hasGlow) sw.innerHTML = '<span style="font-size:10px;color:#0f172a;font-weight:900">$</span>';
        sw.addEventListener('click', () => {
          if (!hasGlow) {
            if (state.save.cash < g.price) return;
            addCash(-g.price);
            state.save.ownedUnderglows.push(g.id);
            Audio.playPickup();
          }
          state.save.underglows[carId] = g.id;
          if (state.save.selectedCar === carId) {
            player.applyStats(Cars.getEffectiveCarStats(carId, state.save));
          }
          Cars.saveGame(state.save);
          renderGarage();
        });
        glowWrap.appendChild(sw);
      });

      const upWrap = document.getElementById('upgradeGrid');
      upMeta.forEach(([key, label]) => {
        const lvl = up[key] || 0;
        const maxLvl = Cars.UPGRADE_COSTS.length;
        const cost = lvl < maxLvl ? Cars.UPGRADE_COSTS[lvl] : 0;
        const btn = document.createElement('button');
        btn.className = 'upgrade-btn';
        btn.disabled = lvl >= maxLvl || state.save.cash < cost;
        btn.innerHTML = `
          <span>${label} <em style="color:#38bdf8">Lv.${lvl}/${maxLvl}</em></span>
          <span class="upgrade-cost">${lvl >= maxLvl ? 'MAX' : '$' + cost.toLocaleString()}</span>
        `;
        btn.addEventListener('click', () => {
          if (lvl >= maxLvl || state.save.cash < cost) return;
          addCash(-cost);
          up[key] = lvl + 1;
          if (state.save.selectedCar === carId) {
            player.applyStats(Cars.getEffectiveCarStats(carId, state.save));
            player.repairFull();
          }
          Audio.playPickup();
          haptic(30);
          Cars.saveGame(state.save);
          renderGarage();
        });
        upWrap.appendChild(btn);
      });
    }
  }

  function renderMapModal() {
    renderer.renderFullMap(el.fullMapCanvas, state);
    el.fastTravelList.innerHTML = '';
    world.districts.forEach((d) => {
      const btn = document.createElement('button');
      btn.className = 'ft-btn';
      btn.innerHTML = `<span>${d.name}</span><span>GO ▸</span>`;
      btn.addEventListener('click', () => {
        player.teleport(d.fastTravel.x, d.fastTravel.y, d.fastTravel.angle);
        state.activeMission = null;
        haptic(25);
        setMode('playing');
        showBanner(d.name.toUpperCase(), d.subtitle, 2.2);
      });
      el.fastTravelList.appendChild(btn);
    });
  }

  function renderPauseModal() {
    applyControlVisibility();
    el.optSound.textContent = state.save.settings.sound ? 'ON' : 'OFF';
    el.optSound.classList.toggle('on', state.save.settings.sound);
    el.optHaptics.textContent = state.save.settings.haptics ? 'ON' : 'OFF';
    el.optHaptics.classList.toggle('on', state.save.settings.haptics);
    el.optChill.textContent = state.save.settings.chillMode ? 'ON' : 'OFF';
    el.optChill.classList.toggle('on', state.save.settings.chillMode);

    const bestJump = Math.max(0, ...Object.values(state.save.bestJumps || {}));
    const missionsDone = Object.keys(state.save.completedMissions || {}).length;
    el.recordsList.innerHTML = `
      <div class="record-row"><span>Top Speed</span><strong>${state.save.topSpeedKmh} km/h</strong></div>
      <div class="record-row"><span>Best Single Drift</span><strong>${state.save.bestDrift.toLocaleString()} pts</strong></div>
      <div class="record-row"><span>Longest Stunt Jump</span><strong>${bestJump} m</strong></div>
      <div class="record-row"><span>Distance Driven</span><strong>${state.save.totalDistanceKm.toFixed(1)} km</strong></div>
      <div class="record-row"><span>Police Escapes</span><strong>${state.save.escapes}</strong></div>
      <div class="record-row"><span>Hidden Crates</span><strong>${state.save.collectedCrates.length} / ${world.collectibles.length}</strong></div>
      <div class="record-row"><span>Missions Completed</span><strong>${missionsDone} / ${world.missions.length}</strong></div>
    `;
  }

  // ---- Mission Logic ----
  function startMission(m) {
    state.activeMission = {
      ...m,
      timeLeft: m.timeLimit,
      cpIndex: 0,
      score: 0,
      count: 0
    };
    Audio.playCheckpoint();
    haptic(35);
    showBanner(m.name.toUpperCase(), m.desc, 2.8);
  }

  function finishMission(won) {
    const m = state.activeMission;
    state.activeMission = null;
    state.missionCooldown = 3.5;
    if (won) {
      addCash(m.reward);
      state.save.completedMissions[m.id] = true;
      Cars.saveGame(state.save);
      Audio.playMissionWin();
      haptic(60);
      fx.spawnBurst(player.x, player.y, '#4ade80', 26);
      showBanner('MISSION COMPLETE!', `${m.name} • +$${m.reward.toLocaleString()}`, 3.2);
    } else {
      Audio.playBusted();
      haptic(40);
      showBanner('TIME UP!', `Try ${m.name} again anytime!`, 2.6);
    }
  }

  // ---- Player Event Callbacks ----
  const playerCallbacks = {
    onDistance(px) {
      state.save.totalDistanceKm += px / 9500;
      if (player.speedKmh > state.save.topSpeedKmh) {
        state.save.topSpeedKmh = player.speedKmh;
      }
    },
    onImpact(intensity, isWall) {
      Audio.playImpact(intensity);
      renderer.addShake(intensity * 10);
      haptic(Math.round(18 + intensity * 32));
      if (!isWall && intensity > 0.5) addHeat(18);
    },
    onTrafficHit(speed) {
      addHeat(Math.round(speed * 0.22));
    },
    onNearMiss(x, y) {
      addCash(75);
      player.nitro = Math.min(player.stats.nitroCapacity, player.nitro + 12);
      fx.addPopup(player.x, player.y - 24, 'NEAR MISS +$75', '#38bdf8', 0.95);
    },
    onDriftBanked(points, mult) {
      const cashReward = Math.max(40, Math.round(points * 0.14));
      addCash(cashReward);
      if (points > state.save.bestDrift) state.save.bestDrift = points;
      fx.addPopup(player.x, player.y - 26, `DRIFT ${points.toLocaleString()} +$${cashReward}`, '#ff2a85', 1.1);
      haptic(22);
      if (state.activeMission && state.activeMission.type === 'drift') {
        state.activeMission.score += points;
        if (state.activeMission.score >= state.activeMission.targetScore) {
          finishMission(true);
        }
      }
    },
    onJumpLaunch(ramp) {
      Audio.playJump();
      haptic(30);
      fx.addPopup(player.x, player.y - 24, `${ramp.name.toUpperCase()}!`, '#facc15', 1.05);
    },
    onJumpLand(meters, rampId, rampName) {
      const reward = meters * 12;
      addCash(reward);
      const prevBest = state.save.bestJumps[rampId] || 0;
      const isRecord = meters > prevBest;
      if (isRecord) state.save.bestJumps[rampId] = meters;
      renderer.addShake(8);
      haptic(40);
      fx.addPopup(
        player.x,
        player.y - 28,
        `${isRecord ? 'NEW RECORD! ' : ''}JUMP ${meters}m +$${reward}`,
        '#facc15',
        1.15
      );
    },
    onSplash() {
      fx.addPopup(player.x, player.y - 20, 'SPLASH! BACK ON SHORE', '#7dd3fc', 0.95);
      haptic(35);
    },
    onCopTakedown(x, y) {
      addCash(600);
      addHeat(60);
      Audio.playMissionWin();
      renderer.addShake(12);
      haptic(55);
      fx.addPopup(x, y - 20, 'INTERCEPTOR TAKEDOWN +$600', '#ff4d6d', 1.15);
    },
    onWreck() {
      Audio.playBusted();
      renderer.addShake(15);
      haptic(80);
      fx.spawnBurst(player.x, player.y, '#ef4444', 28);
      showBanner('CAR WRECKED!', 'Auto-repairing in 2 seconds...', 2.1);
    },
    onRespawn() {
      showBanner('BACK ON THE ROAD', 'Full armor & nitro restored!', 1.8);
    }
  };

  // ---- World Interactions Update ----
  function updateWorldInteractions(dt) {
    const px = player.x;
    const py = player.y;

    // 1. District Detection Banner
    const dist = world.getDistrict(px, py);
    if (dist.id !== state.currentDistrictId) {
      state.currentDistrictId = dist.id;
      el.hudDistrict.textContent = dist.name.toUpperCase();
      if (!state.activeMission) {
        showBanner(dist.name.toUpperCase(), dist.subtitle, 2.2);
      }
    }

    // 2. Drive-Thru Repair Shops
    if (state.repairCooldown > 0) state.repairCooldown -= dt;
    for (const s of world.repairShops) {
      if (state.repairCooldown <= 0 && Math.hypot(px - s.x, py - s.y) < s.radius) {
        if (player.hp < player.maxHp || player.nitro < player.stats.nitroCapacity * 0.95) {
          player.repairFull();
          state.repairCooldown = 4.0;
          Audio.playRepair();
          haptic(35);
          fx.spawnBurst(px, py, '#34d399', 18);
          fx.addPopup(px, py - 24, 'REPAIRED + FULL NITRO!', '#34d399', 1.1);
        }
      }
    }

    // 3. Golden Hidden Supply Crates
    for (const c of world.collectibles) {
      if (state.save.collectedCrates.includes(c.id)) continue;
      if (Math.hypot(px - c.x, py - c.y) < 42) {
        state.save.collectedCrates.push(c.id);
        addCash(1500);
        Cars.saveGame(state.save);
        Audio.playMissionWin();
        haptic(50);
        fx.spawnBurst(c.x, c.y, '#facc15', 26);
        fx.addPopup(c.x, c.y - 24, `SUPPLY CRATE +$1,500 (${state.save.collectedCrates.length}/${world.collectibles.length})`, '#facc15', 1.15);
      }
    }

    // 4. Speed Traps
    for (const t of world.speedTraps) {
      if (state.speedTrapCooldowns[t.id] > 0) {
        state.speedTrapCooldowns[t.id] -= dt;
        continue;
      }
      if (Math.hypot(px - t.x, py - t.y) < t.radius) {
        state.speedTrapCooldowns[t.id] = 8;
        if (player.speedKmh >= t.targetKmh) {
          addCash(t.reward);
          Audio.playMissionWin();
          haptic(45);
          fx.spawnBurst(px, py, '#38bdf8', 22);
          fx.addPopup(px, py - 26, `SPEED TRAP ${player.speedKmh} KM/H! +$${t.reward}`, '#38bdf8', 1.15);
          addHeat(55);
        } else {
          fx.addPopup(px, py - 26, `${player.speedKmh}/${t.targetKmh} KM/H — FASTER!`, '#94a3b8', 0.95);
        }
      }
    }

    // 5. Smashable Props
    for (let i = 0; i < world.props.length; i++) {
      const pr = world.props[i];
      if (pr.smashed) {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.vx *= 0.92;
        pr.vy *= 0.92;
        pr.rot += pr.vrot * dt;
        pr.respawnTimer -= dt;
        if (pr.respawnTimer <= 0 && Math.hypot(px - pr.homeX, py - pr.homeY) > 650) {
          pr.smashed = false;
          pr.x = pr.homeX;
          pr.y = pr.homeY;
          pr.vx = 0;
          pr.vy = 0;
          pr.vrot = 0;
        }
        continue;
      }
      if (player.z < 18 && Math.abs(px - pr.x) < 30 && Math.abs(py - pr.y) < 30 && Math.hypot(px - pr.x, py - pr.y) < 28) {
        pr.smashed = true;
        pr.respawnTimer = 28;
        pr.vx = player.vx * 1.45 + (Math.random() - 0.5) * 140;
        pr.vy = player.vy * 1.45 + (Math.random() - 0.5) * 140;
        pr.vrot = (Math.random() - 0.5) * 14;
        player.nitro = Math.min(player.stats.nitroCapacity, player.nitro + 8);
        addCash(25);
        Audio.playImpact(0.28);
        haptic(14);
        fx.spawnSparks(pr.x, pr.y, 6, pr.kind === 'hydrant' ? '#7dd3fc' : pr.kind === 'barrel' ? '#f87171' : '#fcd34d');
        if (state.activeMission && state.activeMission.type === 'smash') {
          state.activeMission.count++;
          if (state.activeMission.count >= state.activeMission.targetCount) {
            finishMission(true);
          }
        }
      }
    }

    // 6. Mission Trigger & Active Mission Updates
    if (state.missionCooldown > 0) state.missionCooldown -= dt;
    if (!state.activeMission && state.missionCooldown <= 0) {
      for (const m of world.missions) {
        if (Math.hypot(px - m.x, py - m.y) < 58) {
          startMission(m);
          break;
        }
      }
    } else if (state.activeMission) {
      const m = state.activeMission;
      m.timeLeft -= dt;
      if (m.timeLeft <= 0) {
        finishMission(false);
      } else if (m.type === 'race') {
        const cp = m.checkpoints[m.cpIndex];
        if (cp && Math.hypot(px - cp[0], py - cp[1]) < 92) {
          m.cpIndex++;
          Audio.playCheckpoint();
          haptic(25);
          if (m.cpIndex >= m.checkpoints.length) {
            finishMission(true);
          } else {
            fx.addPopup(cp[0], cp[1] - 20, `CHECKPOINT ${m.cpIndex}/${m.checkpoints.length}`, '#facc15', 1.0);
          }
        }
      }
    }

    // Clear GPS waypoint on arrival
    if (state.waypoint && Math.hypot(px - state.waypoint.x, py - state.waypoint.y) < 95) {
      state.waypoint = null;
      Audio.playCheckpoint();
      fx.addPopup(px, py - 24, 'ARRIVED AT WAYPOINT', '#ff2a85', 1.05);
    }
  }

  // ---- Main Simulation & Render Loop ----
  let lastTime = performance.now();

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastTime) * 0.001);
    lastTime = now;

    // Day/Sunset/Night clock
    if (state.save.settings.timeMode === 'cycle') {
      state.timeOfDay = (state.timeOfDay + dt / 210) % 1; // Full scenic cycle every 3.5 mins
    } else if (state.save.settings.timeMode === 'day') {
      state.timeOfDay = 0.2;
    } else if (state.save.settings.timeMode === 'sunset') {
      state.timeOfDay = 0.50;
    } else {
      state.timeOfDay = 0.72;
    }

    if (state.mode === 'playing') {
      // Combine touch + keyboard inputs
      const kbSteer = (keys['ArrowRight'] || keys['KeyD'] ? 1 : 0) - (keys['ArrowLeft'] || keys['KeyA'] ? 1 : 0);
      const kbGas = keys['ArrowUp'] || keys['KeyW'] ? 1 : 0;
      const kbBrake = keys['ArrowDown'] || keys['KeyS'] ? 1 : 0;
      const kbDrift = !!(keys['Space']);
      const kbNitro = !!(keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyN']);

      const isJoy = state.save.settings.controlMode === 'joystick';
      input.steer = Ent.clamp((isJoy ? touchState.joySteer : touchState.steer) + kbSteer, -1, 1);
      input.gas = Math.max(touchState.gasPointers.size > 0 ? 1 : 0, kbGas);
      input.brake = Math.max(touchState.brakePointers.size > 0 ? 1 : 0, kbBrake);
      input.drift = touchState.driftPointers.size > 0 || kbDrift;
      input.nitro = touchState.nitroPointers.size > 0 || kbNitro;

      player.update(dt, input, world, fx, playerCallbacks);
      const nearestCopDist = traffic.update(dt, player, state.heat, state.save.settings.chillMode, fx, playerCallbacks);
      updateWorldInteractions(dt);
      fx.update(dt);

      // Police Heat Cooldown & Busted Check
      if (state.heat > 0) {
        if (nearestCopDist > 780) {
          state.cooldownTimer += dt;
          state.bustedTimer = Math.max(0, state.bustedTimer - dt * 2);
          if (state.cooldownTimer >= 8.0) {
            const bonus = state.heat * 800;
            state.save.escapes++;
            addCash(bonus);
            clearHeat();
            Audio.playMissionWin();
            haptic(55);
            showBanner('POLICE EVADED!', `Escape Bonus +$${bonus.toLocaleString()}`, 2.8);
          }
        } else {
          state.cooldownTimer = Math.max(0, state.cooldownTimer - dt * 1.5);
          if (nearestCopDist < 105 && player.speed < 45) {
            state.bustedTimer += dt;
            if (state.bustedTimer >= 3.2) {
              const fine = Math.min(state.save.cash, 250 * state.heat);
              addCash(-fine);
              clearHeat();
              player.repairFull();
              Audio.playBusted();
              haptic(80);
              showBanner('BUSTED!', fine > 0 ? `Paid $${fine} ticket — Heat cleared!` : 'Warning issued — Heat cleared!', 2.8);
            }
          } else {
            state.bustedTimer = Math.max(0, state.bustedTimer - dt * 2);
          }
        }
      }

      // Continuous procedural Web Audio update
      const sirenVol = player.sirenOn
        ? 0.85
        : state.heat > 0 && nearestCopDist < 1200
          ? Ent.clamp(1 - nearestCopDist / 1200, 0, 1)
          : 0;
      Audio.updateContinuous(dt, {
        speedRatio: player.speed / player.stats.maxSpeed,
        throttle: input.gas,
        enginePitch: player.stats.enginePitch,
        engineType: player.stats.engineType,
        driftIntensity: player.driftIntensity,
        onDirt: player.surface === 'dirt' || player.surface === 'sand',
        nitroActive: player.nitroActive,
        airborne: player.z > 2,
        sirenVolume: sirenVol
      });

      // Periodic auto-save
      if (state.saveDirtyTimer > 0) {
        state.saveDirtyTimer -= dt;
        if (state.saveDirtyTimer <= 0) Cars.saveGame(state.save);
      }

      updateHUD(dt);
    } else if (state.mode === 'title') {
      // Keep traffic cruising smoothly during the live animated title screen!
      traffic.update(dt, { x: renderer.camX, y: renderer.camY, vx: 0, vy: 0, z: 99, radius: 1, speed: 0 }, 0, true, fx, playerCallbacks);
      fx.update(dt);
    }

    renderer.updateCamera(dt, player.x, player.y, player.vx, player.vy, player.speed, state.mode);
    renderer.render(state);
  }

  function updateHUD(dt) {
    el.hudSpeed.textContent = player.speedKmh;
    el.hudCash.textContent = state.save.cash.toLocaleString();
    el.hudCrates.textContent = `${state.save.collectedCrates.length}/${world.collectibles.length}`;

    const hpPct = Math.round((player.hp / player.maxHp) * 100);
    el.hpBar.style.width = hpPct + '%';
    el.hpText.textContent = hpPct + '%';

    const nitroPct = Math.round((player.nitro / player.stats.nitroCapacity) * 100);
    el.nitroBar.style.width = nitroPct + '%';
    el.nitroText.textContent = nitroPct + '%';
    el.btnNitro.classList.toggle('ready', nitroPct > 20);

    // Drift combo badge
    if (player.driftPoints >= 60) {
      el.driftBadge.classList.remove('hidden');
      el.driftScore.textContent = Math.round(player.driftPoints).toLocaleString();
      el.driftMult.textContent = 'x' + player.driftMultiplier;
    } else {
      el.driftBadge.classList.add('hidden');
    }

    // Police Heat UI
    if (state.heat > 0) {
      el.heatWrap.classList.remove('hidden');
      el.heatStars.textContent = '★'.repeat(state.heat) + '☆'.repeat(5 - state.heat);
      if (state.bustedTimer > 0.25) {
        el.heatStatusText.textContent = 'BUSTING...';
        el.heatBarTrack.classList.remove('hidden');
        el.heatBarFill.style.background = '#ef4444';
        el.heatBarFill.style.width = Math.min(100, (state.bustedTimer / 3.2) * 100) + '%';
      } else if (state.cooldownTimer > 0.2) {
        el.heatStatusText.textContent = 'ESCAPING...';
        el.heatBarTrack.classList.remove('hidden');
        el.heatBarFill.style.background = '#38bdf8';
        el.heatBarFill.style.width = Math.min(100, (state.cooldownTimer / 8.0) * 100) + '%';
      } else {
        el.heatStatusText.textContent = 'PURSUIT ACTIVE';
        el.heatBarTrack.classList.add('hidden');
      }
    } else {
      el.heatWrap.classList.add('hidden');
    }

    // Active Mission HUD
    if (state.activeMission) {
      const m = state.activeMission;
      el.missionHud.classList.remove('hidden');
      el.missionTitle.textContent = m.name.toUpperCase();
      el.missionTimer.textContent = Math.max(0, m.timeLeft).toFixed(1) + 's';
      if (m.type === 'race') {
        el.missionProgress.textContent = `CHECKPOINT ${m.cpIndex + 1} / ${m.checkpoints.length}`;
      } else if (m.type === 'drift') {
        const liveTotal = Math.round(m.score + player.driftPoints);
        el.missionProgress.textContent = `DRIFT ${liveTotal.toLocaleString()} / ${m.targetScore.toLocaleString()}`;
      } else if (m.type === 'smash') {
        el.missionProgress.textContent = `SMASHED ${m.count} / ${m.targetCount}`;
      }
    } else {
      el.missionHud.classList.add('hidden');
    }

    // Banner Toast Timer
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) {
        el.bannerToast.classList.add('hidden');
      }
    }
  }

  window.addEventListener('resize', () => renderer.resize());

  // Initialize UI & start loop
  applyControlVisibility();
  updateTimeButtonLabel();
  el.hudCash.textContent = state.save.cash.toLocaleString();
  el.hudCrates.textContent = `${state.save.collectedCrates.length}/${world.collectibles.length}`;
  requestAnimationFrame(tick);

  // Expose debug handle for quick verification if needed
  window.__overdrive = { state, setMode };
})();
