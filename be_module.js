// ===================================================================
// ===== TASK 11-c (v2): ADVANCED BATTLE ENHANCEMENTS =================
// Single IIFE module. Prefix: be_
//
// Builds on top of the existing tw_ real-time battle engine and adds:
//   1. Weather system (6 weather types, mid-battle changes, lightning)
//   2. Advanced formations (testudo, schiltron, orb, skirmish, phalanx,
//      levy_line) added beyond the original 5
//   3. Battle phases (deployment / opening / climax / turning / endgame)
//   4. Heroic actions (last_stand, berserker_rage, heroic_charge,
//      inspiring_speech, desperate_defense, cowardice, rally_cry)
//   5. Enhanced terrain interaction (high_ground, river_crossing,
//      dense_forest, open_field, marsh, road, bridge, walls)
//   6. Detailed post-battle casualty report + wounded/dead/routed
//      tracking + captured-unit ransoms
//   7. Naval battles (ship types + ram/boarding/fire-ship tactics)
//   8. Siege enhancements (siege engines on map, sorties, starvation,
//      surrender negotiation)
//   9. Adaptive battle AI with 4 commander personalities
//   10. Procedural battle narrative saved to the realm chronicle
//
// Integration:
//   - Hooks window.initiateBattleSimulation (BE state init + parallel rAF)
//   - Hooks window.tw_endTacticalBattle (BE cleanup + narrative generation)
//   - Hooks window.tw_cycleFormation (extended formation list with type filtering)
//   - Hooks global handleBattleOutcome (post-battle narrative + aftermath)
//   - All hooks wrapped in try/catch + _beWrapped flag to prevent double-wrap
//
// Public API (window.be_*):
//   be_setFormation(unitId, formId)   - manually set a unit's formation
//   be_triggerHeroic(actionId)        - manually trigger a heroic action on selection
//   be_giveSpeech()                   - commander inspiring speech (once per battle)
//   be_siegeSally()                   - defenders sortie out (siege only)
//   be_siegeNegotiate()               - offer surrender terms (siege only)
//   be_navalRam(shipId, targetId)     - order a ship to ram
//   be_navalBoard(shipId, targetId)   - order a ship to board
//   be_navalFireShip(shipId)          - convert ship to fire ship (one-way)
//   be_ransomChoice(unitId, choice)   - 'ransom'|'recruit'|'execute' a captured unit
//   be_toggleSetting(name, value)     - enable/disable a subsystem at runtime
//   be_getSettings()                  - returns current settings object
//   be_getState()                     - returns current per-battle BE state (or null)
//   be_viewReport()                   - re-opens the last after-battle report
//   be_getBattleHistory()             - returns list of past battle landmarks
// ===================================================================
(function() {
    'use strict';

    const TAG = '[BE]';
    const log  = (...a) => { try { console.log(TAG, ...a);  } catch(e){} };
    const warn = (...a) => { try { console.warn(TAG, ...a); } catch(e){} };
    const err  = (...a) => { try { console.error(TAG, ...a); } catch(e){} };

    // =================================================================
    // CONSTANTS
    // =================================================================
    const CW = 900, CH = 550;

    // ----- Weather definitions (10 distinct, multi-effect) -----
    const BE_WEATHER = {
        clear: { id:'clear', name:'Clear',  icon:'[SUN]',  color:'#ffe6a8', tint:'rgba(255,230,150,0.06)',
                 rangedAcc:1.00, cavCharge:1.00, fatigueMult:1.00, vision:1.00, moveMult:1.00, ambush:0.0,
                 desc:'Clear skies — no modifiers.' },
        rain:  { id:'rain',  name:'Rain',   icon:'[RAIN]', color:'#a8c4e0', tint:'rgba(120,150,180,0.18)',
                 rangedAcc:0.70, cavCharge:0.80, fatigueMult:1.10, vision:0.90, moveMult:0.95, ambush:0.05,
                 desc:'Rain reduces ranged accuracy (-30%) and cavalry charge (-20%); fatigue accrues faster (+10%).' },
        storm: { id:'storm', name:'Storm',  icon:'[STM]',  color:'#6a7a9a', tint:'rgba(60,70,100,0.32)',
                 rangedAcc:0.50, cavCharge:0.60, fatigueMult:1.20, vision:0.65, moveMult:0.85, ambush:0.10, lightning:true,
                 desc:'Storm wreaks havoc: -50% ranged, -40% cavalry, +20% fatigue, visibility cut. Lightning may strike.' },
        fog:   { id:'fog',   name:'Fog',    icon:'[FOG]',  color:'#d0d0d0', tint:'rgba(220,220,220,0.22)',
                 rangedAcc:0.80, cavCharge:1.00, fatigueMult:1.00, vision:0.50, moveMult:1.00, ambush:0.30,
                 desc:'Fog halves vision, enables ambushes (+30%), and reduces ranged accuracy (-20%).' },
        snow:  { id:'snow',  name:'Snow',   icon:'[SNOW]', color:'#e8e8f0', tint:'rgba(230,230,250,0.20)',
                 rangedAcc:0.85, cavCharge:0.70, fatigueMult:1.30, vision:0.85, moveMult:0.60, ambush:0.05,
                 desc:'Snow slows movement (-40%), exhausts troops (+30% fatigue), and weakens cavalry (-30%).' },
        heat:  { id:'heat',  name:'Heat',   icon:'[HOT]',  color:'#ffcc66', tint:'rgba(255,180,80,0.14)',
                 rangedAcc:1.00, cavCharge:0.95, fatigueMult:1.30, vision:1.00, moveMult:0.95, ambush:0.0, heavyInfPenalty:0.80,
                 desc:'Searing heat fatigues troops (+30%) and reduces heavy-infantry effectiveness (-20%).' },
    };

    // ----- Battle phases -----
    const BE_PHASES = {
        deployment: { id:'deployment', name:'Deployment',     tMin:0,   tMax:10,  moraleMod:+5,  dmgMod:1.00, rallyMod:1.00, desc:'Forces deploying — morale steady.' },
        opening:    { id:'opening',    name:'Opening',        tMin:10,  tMax:60,  moraleMod:0,   dmgMod:1.00, rallyMod:1.00, desc:'Initial clashes.' },
        climax:     { id:'climax',     name:'Climax',         tMin:60,  tMax:180, moraleMod:0,   dmgMod:1.10, rallyMod:1.00, desc:'Peak fighting — damage +10%, morale checks more frequent.' },
        turning:    { id:'turning',    name:'Turning Point',  tMin:180, tMax:300, moraleMod:-5,  dmgMod:1.05, rallyMod:0.60, desc:'Decisive moment — routing units harder to rally.' },
        endgame:    { id:'endgame',    name:'Endgame',        tMin:300, tMax:Infinity, moraleMod:-10, dmgMod:0.80, rallyMod:0.50, desc:'Exhaustion grips all — stats -20%.' },
    };
    const BE_PHASE_ORDER = ['deployment','opening','climax','turning','endgame'];

    // ----- Advanced formations (added beyond the 5 originals) -----
    // Modifiers are baked into u.atk/def/spd each tick (since FORM is closure-scoped)
    const BE_FORMATIONS = {
        // Existing 5 — defined here for reference; original engine handles them
        line:      { id:'line',      name:'Line',        sM:1.0, dM:1.0, aM:1.0, types:null, desc:'Balanced formation.' },
        column:    { id:'column',    name:'Column',      sM:1.3, dM:0.8, aM:0.9, types:null, desc:'+30% movement, -20% defense.' },
        wedge:     { id:'wedge',     name:'Wedge',       sM:1.1, dM:0.8, aM:1.5, types:['light_cavalry'], charge:true, desc:'+50% charge bonus, -20% defense (cavalry).' },
        square:    { id:'square',    name:'Square',      sM:0.7, dM:1.3, aM:1.0, types:null, antiCav:true, desc:'Anti-cavalry defensive square.' },
        scattered: { id:'scattered', name:'Scattered',   sM:1.1, dM:0.8, aM:1.0, types:null, desc:'Ranged units spread out.' },
        // New advanced formations
        testudo:    { id:'testudo',   name:'Testudo',     sM:0.4, dM:1.2, aM:0.9, types:['heavy_infantry','pikemen'], missileDef:0.80, chargeVuln:1.30, desc:'Shield-wall. +80% missile defense, -60% movement, vulnerable to cavalry charge.' },
        schiltron:  { id:'schiltron', name:'Schiltron',   sM:0.0, dM:2.0, aM:1.0, types:['pikemen'], immobile:true, desc:'Pikemen form a defensive circle. +100% defense vs all, can\'t move.' },
        orb:        { id:'orb',       name:'Orb',         sM:0.3, dM:1.6, aM:0.5, types:['heavy_infantry','pikemen','scouts'], surroundDef:1.5, desc:'Compact defensive formation. +60% defense, -50% attack, good vs surround.' },
        skirmish:   { id:'skirmish',  name:'Skirmish',    sM:1.4, dM:0.5, aM:1.0, types:['archers','scouts'], evasion:0.30, desc:'Ranged units spread out. +30% evasion, -50% melee defense.' },
        phalanx:    { id:'phalanx',   name:'Phalanx',     sM:0.6, dM:1.7, aM:1.1, types:['pikemen','heavy_infantry'], frontal:1.70, flankVuln:1.40, desc:'Pikemen in long line. +70% frontal defense, vulnerable to flank.' },
        levy_line:  { id:'levy_line', name:'Levy Line',   sM:1.0, dM:0.8, aM:1.1, types:null, numbersBonus:1.10, desc:'Cheap infantry formation. +10% numbers bonus, -20% quality (defense).' },
    };
    const BE_FORM_ORDER = ['line','column','wedge','square','scattered','testudo','schiltron','orb','skirmish','phalanx','levy_line'];

    // ----- Heroic action definitions -----
    const BE_HEROIC = {
        last_stand:        { id:'last_stand',        name:'Last Stand',         icon:'[SKULL]',  desc:'Unit at <20% HP gains +200% DEF, inspires allies (+15 morale).' },
        berserker_rage:    { id:'berserker_rage',    name:'Berserker Rage',     icon:'[AXE]',    desc:'On kill, +50% ATK for 10s, ignores fatigue.' },
        heroic_charge:     { id:'heroic_charge',     name:'Heroic Charge',      icon:'[HORN]',   desc:'Cavalry +100% charge damage, immune to morale loss for charge.' },
        inspiring_speech:  { id:'inspiring_speech',  name:'Inspiring Speech',   icon:'[SPEAK]',  desc:'Commander\'s speech: all allies +20 morale (once per battle).' },
        desperate_defense: { id:'desperate_defense', name:'Desperate Defense',  icon:'[SHD]',    desc:'Surrounded unit +80% DEF, -50% ATK, may hold until reinforced.' },
        cowardice:         { id:'cowardice',         name:'Cowardice',          icon:'[RUN]',    desc:'Unit at <30% morale may flee early (negative).' },
        rally_cry:         { id:'rally_cry',         name:'Rally Cry',          icon:'[FLAG]',   desc:'Routing unit 20% chance to rally with +30 morale (once).' },
    };

    // ----- Enhanced terrain types (per-position) -----
    const BE_TERRAIN = {
        high_ground:    { id:'high_ground',   name:'High Ground',   atk:1.25, def:1.15, rangedRange:1.15, vision:1.10, color:'#a89060', desc:'+25% atk, +15% ranged range, +10% vision.' },
        river_crossing: { id:'river_crossing', name:'River Crossing', spd:0.50, def:0.70, fatigue:1.20, cavCharge:0.0, color:'#5a90c0', desc:'-50% speed, -30% def, +20% fatigue, cavalry can\'t charge.' },
        dense_forest:   { id:'dense_forest',  name:'Dense Forest',   ambush:0.30, vision:0.40, cavAtk:0.50, infDef:1.20, color:'#2a4a1a', desc:'+30% ambush, -60% vision, -50% cavalry, +20% infantry defense.' },
        open_field:     { id:'open_field',    name:'Open Field',     cavCharge:1.20, missileDef:0.90, vision:1.00, color:'#5a7a32', desc:'+20% cavalry charge, -10% missile defense, full visibility.' },
        marsh:          { id:'marsh',         name:'Marsh',          spd:0.60, def:0.80, fatigue:1.30, color:'#4a4a3a', desc:'-40% movement, -20% defense, +30% fatigue.' },
        road:           { id:'road',          name:'Road',           spd:1.30, color:'#a89070', desc:'+30% movement, no combat bonus.' },
        bridge:         { id:'bridge',        name:'Bridge / Chokepoint', defenderDef:1.50, color:'#7a5a3a', desc:'Defender +50% defense, attacker funneled.' },
        walls:          { id:'walls',         name:'Walls / Fortifications', def:2.00, missileDef:1.50, color:'#666666', desc:'+100% defense, +50% missile defense. Siege engines needed.' },
    };

    // ----- Naval ship types -----
    const BE_SHIP_TYPES = {
        galley:   { id:'galley',   name:'Galley',   icon:'[SHP]', hp:120, atk:15, def:12, spd:4, range:1, ram:1.5,  special:'Ramming (+50% dmg on ram)', desc:'Fast oared warship. Devastating ram.' },
        cog:      { id:'cog',      name:'Cog',      icon:'[SHP]', hp:160, atk:10, def:18, spd:2, range:2, special:'Cargo (transports troops)', desc:'Sturdy merchant ship. Tough, slow.' },
        longship: { id:'longship', name:'Longship', icon:'[SHP]', hp:100, atk:14, def:8,  spd:6, range:1, ram:1.3, special:'Boarding (+25% boarding dmg)', desc:'Viking longship. Very fast, fragile.' },
        carrack:  { id:'carrack',  name:'Carrack',  icon:'[SHP]', hp:200, atk:20, def:22, spd:2, range:3, special:'Bombardment (range 3)', desc:'Great warship with cannons. Slow, powerful.' },
        dromon:   { id:'dromon',   name:'Dromon',   icon:'[SHP]', hp:110, atk:16, def:10, spd:3, range:2, special:'Greek Fire (ignites enemy)', desc:'Byzantine warship spewing Greek fire.' },
    };

    // ----- Siege engines -----
    const BE_SIEGE_ENGINES = {
        tower:    { id:'tower',    name:'Siege Tower', icon:'[TWR]',  hp:200, def:25, special:'Allows scaling walls', desc:'Rolls up to walls, allowing infantry to assault.' },
        ram:      { id:'ram',      name:'Battering Ram', icon:'[RAM]', hp:150, def:15, special:'Destroys gates', desc:'Slowly breaches the gatehouse.' },
        trebuchet:{ id:'trebuchet',name:'Trebuchet',   icon:'[TRB]',  hp:80,  def:5,  special:'Ranged wall damage (range 4)', desc:'Hurls boulders at walls from afar.' },
    };

    // ----- AI commander personalities -----
    const BE_PERSONALITIES = {
        aggressive: { id:'aggressive', name:'Aggressive', chargeTendency:0.80, holdGround:0.20, flankPref:0.40, retreatAt:0.15, targetWeakest:true,  desc:'Charges hard, retreats late.' },
        defensive:  { id:'defensive',  name:'Defensive',  chargeTendency:0.20, holdGround:0.85, flankPref:0.30, retreatAt:0.45, targetWeakest:false, desc:'Holds terrain, retreats early.' },
        balanced:   { id:'balanced',   name:'Balanced',   chargeTendency:0.50, holdGround:0.50, flankPref:0.50, retreatAt:0.30, targetWeakest:true,  desc:'Adapts to the situation.' },
        cunning:    { id:'cunning',    name:'Cunning',    chargeTendency:0.30, holdGround:0.40, flankPref:0.85, retreatAt:0.35, targetWeakest:true,  desc:'Flanks aggressively, picks weak targets.' },
    };

    // ----- Per-battle BE state -----
    let be_state = null;
    let be_raf = null;
    let be_lastTime = 0;
    let be_uiTimer = 0;
    let be_overlayFrame = 0;

    // Last after-action report HTML (so player can re-open)
    let be_lastReportHTML = '';

    // Persistent battle landmarks (ghost morale effects)
    let be_battleHistory = [];
    try {
        const saved = (typeof localStorage !== 'undefined') ? localStorage.getItem('cb_be_history_v1') : null;
        if (saved) be_battleHistory = JSON.parse(saved) || [];
    } catch(e) {}

    // Settings (per-subsystem toggle)
    const be_settings = {
        weather: true, formations: true, phases: true, heroic: true,
        terrain: true, aftermath: true, naval: true, siege: true,
        ai: true, narrative: true,
    };

    // =================================================================
    // HELPERS
    // =================================================================
    function getB() { try { return (typeof gameState !== 'undefined') ? gameState.activeBattle : null; } catch(e) { return null; } }
    function safe(fn, label) { try { return fn(); } catch(e) { err(label + ':', e); return undefined; } }
    function rng(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function chance(p) { return Math.random() < p; }
    function round(n, d) { d = d || 0; const m = Math.pow(10, d); return Math.round(n * m) / m; }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function pad2(n) { return n < 10 ? '0' + n : '' + n; }
    function fmtTime(t) {
        const m = Math.floor(t / 60), s = Math.floor(t % 60);
        return m + ':' + pad2(s);
    }
    function unitName(u) { return u ? (u.name || u.id) : '???'; }

    // Add a log line both to BE log array (if battle active) and to the tw_ battle log element
    function be_log(side, text) {
        if (!be_state) return;
        be_state.log.push({ side: side, text: text, t: be_state.battleTime || 0 });
        if (be_state.log.length > 200) be_state.log.shift();
        // Mirror to the tw_ battle log if possible
        try {
            const B = getB();
            if (B && B.logEl) {
                const div = document.createElement('div');
                div.className = side;
                div.textContent = text;
                B.logEl.appendChild(div);
                B.logEl.scrollTop = B.logEl.scrollHeight;
                while (B.logEl.childNodes.length > 80) B.logEl.removeChild(B.logEl.firstChild);
            }
        } catch(e) {}
    }

    // =================================================================
    // CSS INJECTION
    // =================================================================
    function be_injectCSS() {
        if (document.getElementById('be-battle-css')) return;
        const css =
            '<style id="be-battle-css">' +
            '.be-status-bar { display:flex; gap:10px; align-items:center; padding:4px 10px; background:rgba(0,0,0,0.45); border:1px solid var(--border-color); border-radius:4px; font-size:0.85em; flex-wrap:wrap; margin-bottom:4px; }' +
            '.be-status-item { display:flex; align-items:center; gap:4px; color:var(--text-color); }' +
            '.be-status-item .be-icon { font-size:1.0em; }' +
            '.be-status-item .be-label { color:var(--text-muted); font-size:0.9em; }' +
            '.be-status-item .be-value { color:var(--accent-hover); font-weight:bold; }' +
            '.be-status-item.be-phase-climax .be-value { color:#ff8866; }' +
            '.be-status-item.be-phase-turning .be-value { color:#e08040; }' +
            '.be-status-item.be-phase-endgame .be-value { color:#a0a0a0; }' +
            '.be-status-sep { color:var(--border-color); }' +
            '.be-formation-panel { padding:6px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:4px; margin-top:6px; font-size:0.8em; }' +
            '.be-formation-panel .be-fp-title { color:var(--accent-color); font-family:var(--font-heading); font-size:0.9em; margin-bottom:4px; }' +
            '.be-formation-grid { display:grid; grid-template-columns:1fr 1fr; gap:3px; }' +
            '.be-form-btn { padding:4px 6px; background:rgba(0,0,0,0.4); border:1px solid var(--border-color); color:var(--text-color); cursor:pointer; border-radius:3px; font-size:0.85em; text-align:left; }' +
            '.be-form-btn:hover { border-color:var(--accent-color); color:var(--accent-hover); }' +
            '.be-form-btn.active { background:var(--accent-color); color:#1a1a1a; font-weight:bold; border-color:var(--accent-color); }' +
            '.be-form-btn:disabled { opacity:0.35; cursor:not-allowed; }' +
            '.be-form-btn .be-form-icon { margin-right:3px; }' +
            '.be-heroic-panel { padding:6px; background:rgba(40,20,30,0.4); border:1px solid #a04050; border-radius:4px; margin-top:6px; font-size:0.8em; }' +
            '.be-heroic-panel .be-hp-title { color:#e08090; font-family:var(--font-heading); font-size:0.9em; margin-bottom:4px; }' +
            '.be-heroic-btn { display:block; width:100%; padding:5px 6px; margin:2px 0; background:rgba(80,30,40,0.5); border:1px solid #a04050; color:#e0a0a8; cursor:pointer; border-radius:3px; font-size:0.82em; text-align:left; }' +
            '.be-heroic-btn:hover { background:rgba(160,60,70,0.5); color:#ffe0e4; border-color:#e08090; }' +
            '.be-heroic-btn:disabled { opacity:0.4; cursor:not-allowed; }' +
            '.be-heroic-btn .be-h-icon { margin-right:4px; font-size:1.0em; }' +
            '.be-popup { position:absolute; left:50%; top:60px; transform:translateX(-50%); padding:8px 16px; background:rgba(40,30,10,0.95); border:2px solid #d4af37; color:#ffe6a8; font-family:var(--font-heading); border-radius:4px; font-size:0.95em; z-index:20; pointer-events:none; animation:be-fade 4s forwards; box-shadow:0 0 18px rgba(212,175,55,0.5); text-align:center; max-width:80%; }' +
            '.be-popup.be-popup-bad { background:rgba(60,15,20,0.95); border-color:#a44; color:#ffaaaa; box-shadow:0 0 18px rgba(180,60,60,0.5); }' +
            '.be-popup.be-popup-good { background:rgba(20,50,30,0.95); border-color:#4a8; color:#aaffcc; box-shadow:0 0 18px rgba(80,180,120,0.5); }' +
            '@keyframes be-fade { 0% { opacity:0; transform:translate(-50%, -10px); } 8% { opacity:1; transform:translate(-50%, 0); } 80% { opacity:1; } 100% { opacity:0; } }' +
            '.be-settings-btn { position:absolute; top:6px; right:8px; padding:3px 8px; background:rgba(0,0,0,0.5); border:1px solid var(--border-color); color:var(--text-color); cursor:pointer; border-radius:3px; font-size:0.8em; z-index:15; }' +
            '.be-settings-btn:hover { border-color:var(--accent-color); color:var(--accent-hover); }' +
            '.be-settings-modal { position:absolute; top:38px; right:8px; padding:8px; background:rgba(20,20,20,0.97); border:1px solid var(--accent-color); border-radius:4px; z-index:15; min-width:180px; font-size:0.85em; }' +
            '.be-settings-modal .be-sm-title { color:var(--accent-color); font-family:var(--font-heading); margin-bottom:4px; font-size:0.9em; }' +
            '.be-settings-modal label { display:block; padding:2px 0; color:var(--text-color); cursor:pointer; }' +
            '.be-settings-modal input[type=checkbox] { margin-right:5px; vertical-align:middle; }' +
            '.be-outcome { padding:18px 24px !important; max-width:640px !important; font-size:1.0em !important; text-align:left !important; font-family:var(--font-body) !important; line-height:1.5 !important; }' +
            '.be-outcome h2 { text-align:center; font-family:var(--font-heading); font-size:1.6em; margin:0 0 8px 0; }' +
            '.be-outcome h2.victory { color:#8d8; }' +
            '.be-outcome h2.defeat { color:#e88; }' +
            '.be-outcome h2.retreat { color:#d4af37; }' +
            '.be-outcome .be-narrative { font-style:italic; color:var(--text-muted); margin:8px 0; padding:8px; background:rgba(0,0,0,0.3); border-left:3px solid var(--accent-color); font-size:0.95em; line-height:1.55; }' +
            '.be-outcome .be-section { margin:8px 0; }' +
            '.be-outcome .be-section-title { color:var(--accent-color); font-family:var(--font-heading); font-size:0.95em; margin:8px 0 4px 0; border-bottom:1px solid var(--border-color); padding-bottom:2px; }' +
            '.be-outcome table { width:100%; border-collapse:collapse; font-size:0.85em; margin:4px 0; }' +
            '.be-outcome th { text-align:left; color:var(--text-muted); padding:2px 6px; border-bottom:1px solid var(--border-color); font-weight:normal; }' +
            '.be-outcome td { padding:2px 6px; color:var(--text-color); }' +
            '.be-outcome tr.be-dead td { color:#a06060; text-decoration:line-through; }' +
            '.be-outcome tr.be-wounded td { color:#d4af37; }' +
            '.be-outcome tr.be-routed td { color:#e08040; }' +
            '.be-outcome .be-loot { display:flex; flex-wrap:wrap; gap:6px; margin:6px 0; }' +
            '.be-outcome .be-loot-pill { padding:3px 8px; background:rgba(212,175,55,0.15); border:1px solid #d4af37; color:#ffe6a8; border-radius:10px; font-size:0.85em; }' +
            '.be-outcome .be-captured { margin:6px 0; }' +
            '.be-outcome .be-captured-row { display:flex; justify-content:space-between; padding:3px 6px; background:rgba(0,0,0,0.3); border-radius:3px; margin:2px 0; font-size:0.85em; }' +
            '.be-outcome .be-captured-row button { padding:2px 6px; margin-left:3px; background:rgba(0,0,0,0.4); border:1px solid var(--border-color); color:var(--text-color); border-radius:2px; font-size:0.85em; cursor:pointer; }' +
            '.be-outcome .be-captured-row button:hover { border-color:var(--accent-color); color:var(--accent-hover); }' +
            '.be-outcome .be-actions { text-align:center; margin-top:14px; }' +
            '.be-outcome .be-actions button { padding:8px 20px; background:var(--accent-color); color:#1a1a1a; border:none; border-radius:3px; cursor:pointer; font-family:var(--font-heading); font-size:0.95em; font-weight:bold; }' +
            '.be-outcome .be-actions button:hover { background:var(--accent-hover); }' +
            '.be-siege-panel { padding:6px; background:rgba(40,30,20,0.5); border:1px solid #8a6a3a; border-radius:4px; margin-top:6px; font-size:0.8em; }' +
            '.be-siege-panel .be-sp-title { color:#d4af37; font-family:var(--font-heading); font-size:0.9em; margin-bottom:4px; }' +
            '.be-siege-row { display:flex; justify-content:space-between; padding:2px 0; color:var(--text-muted); }' +
            '.be-siege-row span:last-child { color:var(--text-color); }' +
            '.be-naval-panel { padding:6px; background:rgba(20,30,50,0.5); border:1px solid #4070a0; border-radius:4px; margin-top:6px; font-size:0.8em; }' +
            '.be-naval-panel .be-np-title { color:#8db8ff; font-family:var(--font-heading); font-size:0.9em; margin-bottom:4px; }' +
            '.be-naval-btn { padding:3px 6px; margin:2px 0; background:rgba(20,40,80,0.6); border:1px solid #4070a0; color:#8db8ff; cursor:pointer; border-radius:3px; font-size:0.85em; display:block; width:100%; text-align:left; }' +
            '.be-naval-btn:hover { background:rgba(40,80,140,0.6); }' +
            '.be-naval-btn:disabled { opacity:0.4; cursor:not-allowed; }' +
            '</style>';
        document.head.insertAdjacentHTML('beforeend', css);
    }

    // =================================================================
    // 1. WEATHER SYSTEM
    // =================================================================
    function be_pickWeather() {
        // Probabilistic selection — clear most common
        const r = Math.random();
        if (r < 0.40) return 'clear';
        if (r < 0.55) return 'rain';
        if (r < 0.65) return 'fog';
        if (r < 0.75) return 'snow';
        if (r < 0.85) return 'heat';
        return 'storm';
    }

    function be_initWeather() {
        const w = be_pickWeather();
        be_state.weather = {
            current: w,
            changeIn: 60 + Math.random() * 60,   // seconds until next change
            lightningCd: 0,
        };
        be_log('system', 'Weather: ' + BE_WEATHER[w].name + '. ' + BE_WEATHER[w].desc);
    }

    function be_weatherTick(dt) {
        if (!be_state.weather) return;
        be_state.weather.changeIn -= dt;
        if (be_state.weather.changeIn <= 0) {
            // Transition to a new weather (different from current)
            const choices = Object.keys(BE_WEATHER).filter(k => k !== be_state.weather.current);
            const newW = rng(choices);
            be_state.weather.current = newW;
            be_state.weather.changeIn = 60 + Math.random() * 60;
            be_log('system', 'Weather shifts to ' + BE_WEATHER[newW].name + '. ' + BE_WEATHER[newW].desc);
            be_showPopup('[WEATHER] ' + BE_WEATHER[newW].icon + ' ' + BE_WEATHER[newW].name, 'good');
        }
        // Lightning during storm
        const w = BE_WEATHER[be_state.weather.current];
        if (w.lightning) {
            be_state.weather.lightningCd -= dt;
            if (be_state.weather.lightningCd <= 0) {
                be_state.weather.lightningCd = 6 + Math.random() * 8;
                be_strikeLightning();
            }
        }
    }

    function be_strikeLightning() {
        try {
            const B = getB();
            if (!B) return;
            // 50/50 chance player or enemy unit
            const pool = B.units.filter(u => u.alive);
            if (pool.length === 0) return;
            const victim = rng(pool);
            const dmg = 40 + Math.floor(Math.random() * 40);
            victim.hp = Math.max(0, victim.hp - dmg);
            victim.morale = Math.max(0, victim.morale - 15);
            be_state.lightningFlash = 0.4;   // visual flash timer
            be_log(victim.owner, '[STM] Lightning strikes ' + unitName(victim) + '! (' + dmg + ' dmg)');
            be_showPopup('[STM] Lightning strikes ' + unitName(victim) + '!', 'bad');
            if (victim.hp <= 0 && typeof tw_killUnit === 'function') {
                // Trigger kill via the engine if available — note: tw_killUnit is closure-scoped,
                // so we mark the unit dead here and let the engine's tw_checkBattleEnd detect it.
                victim.alive = false;
                victim.status = 'Dead';
                victim.order = 'idle';
                victim.inMeleeWith = null;
                victim.waypoint = null;
                be_log(victim.owner, unitName(victim) + ' has been destroyed!');
            }
        } catch(e) { err('lightning', e); }
    }

    function be_weatherMods() {
        return BE_WEATHER[be_state.weather ? be_state.weather.current : 'clear'] || BE_WEATHER.clear;
    }

    // =================================================================
    // 2. ADVANCED FORMATIONS
    // =================================================================
    function be_isFormationAllowed(unitType, formId) {
        const f = BE_FORMATIONS[formId];
        if (!f) return false;
        if (!f.types) return true;   // null types = allowed for everyone
        return f.types.indexOf(unitType) >= 0;
    }

    function be_setFormation(unitId, formId) {
        try {
            const B = getB();
            if (!B) return false;
            let u = null;
            for (let i = 0; i < B.units.length; i++) {
                if (B.units[i].id === unitId) { u = B.units[i]; break; }
            }
            if (!u || !u.alive || u.owner !== 'player') return false;
            if (u.order === 'rout') return false;
            if (!be_isFormationAllowed(u.type, formId)) {
                be_log('system', unitName(u) + ' cannot adopt ' + (BE_FORMATIONS[formId] ? BE_FORMATIONS[formId].name : formId) + '.');
                return false;
            }
            // Immobile formations clear any active waypoint
            const f = BE_FORMATIONS[formId];
            if (f && f.immobile) {
                u.waypoint = null;
                u.order = 'idle';
            }
            // Vulnerability window during switch
            u._beFormSwitch = 2.5;
            u.formation = formId;
            be_log('player', unitName(u) + ' adopts ' + f.name + ' formation. (' + f.desc + ')');
            return true;
        } catch(e) { err('setFormation', e); return false; }
    }

    // Override of tw_cycleFormation — uses extended formation list and skips disallowed
    function be_cycleFormationEnhanced() {
        try {
            const B = getB();
            if (!B || B.selected.size === 0) return;
            const sel = B.units.filter(u => B.selected.has(u.id) && u.alive && u.owner === 'player');
            if (sel.length === 0) return;
            const u = sel[0];
            const cur = u.formation;
            const idx = BE_FORM_ORDER.indexOf(cur);
            // Find next allowed formation
            for (let i = 1; i <= BE_FORM_ORDER.length; i++) {
                const next = BE_FORM_ORDER[(idx + i) % BE_FORM_ORDER.length];
                if (be_isFormationAllowed(u.type, next)) {
                    sel.forEach(s => be_setFormation(s.id, next));
                    return;
                }
            }
        } catch(e) { err('cycleFormation', e); }
    }

    function be_applyFormationModifiers(u) {
        if (!u._beBase) return;
        const f = BE_FORMATIONS[u.formation] || BE_FORMATIONS.line;
        let atkM = f.aM, defM = f.dM, spdM = f.sM;

        // Special-case modifiers
        if (u.formation === 'testudo') {
            // missile defense & charge vulnerability applied elsewhere via _beMods
            u._beMods = u._beMods || {};
            u._beMods.missileDef = 0.20;       // takes only 20% missile dmg
            u._beMods.chargeVuln = 1.30;        // 30% more charge dmg taken
        } else if (u.formation === 'schiltron') {
            u._beMods = u._beMods || {};
            u._beMods.allDef = 2.0;             // +100% defense vs all
            u._beMods.immobile = true;
        } else if (u.formation === 'orb') {
            u._beMods = u._beMods || {};
            u._beMods.surroundDef = 1.6;        // +60% def when surrounded
            u._beMods.orbAtk = 0.5;             // -50% attack
            atkM = 0.5;
        } else if (u.formation === 'skirmish') {
            u._beMods = u._beMods || {};
            u._beMods.evasion = 0.30;          // 30% chance to dodge ranged
            u._beMods.meleeDef = 0.5;
            defM = 0.5;
        } else if (u.formation === 'phalanx') {
            u._beMods = u._beMods || {};
            u._beMods.frontalDef = 1.7;
            u._beMods.flankVuln = 1.4;
        } else if (u.formation === 'levy_line') {
            u._beMods = u._beMods || {};
            u._beMods.numbersBonus = 1.10;
            defM = 0.8;
            atkM = 1.1;
        } else {
            // clear special mods for default formations
            u._beMods = u._beMods || {};
            // Keep existing modifiers (e.g., from terrain) — only clear formation-specific ones
            delete u._beMods.missileDef;
            delete u._beMods.chargeVuln;
            delete u._beMods.allDef;
            delete u._beMods.immobile;
            delete u._beMods.surroundDef;
            delete u._beMods.orbAtk;
            delete u._beMods.evasion;
            delete u._beMods.meleeDef;
            delete u._beMods.frontalDef;
            delete u._beMods.flankVuln;
            delete u._beMods.numbersBonus;
        }

        // During formation switch: vulnerable
        if (u._beFormSwitch && u._beFormSwitch > 0) {
            defM *= 0.7;
        }
        if (f.immobile) spdM = 0.0;

        u.atk = u._beBase.atk * atkM;
        u.def = u._beBase.def * defM;
        u.spd = u._beBase.spd * spdM;
    }

    // =================================================================
    // 3. BATTLE PHASES
    // =================================================================
    function be_computePhase(t) {
        for (let i = BE_PHASE_ORDER.length - 1; i >= 0; i--) {
            if (t >= BE_PHASES[BE_PHASE_ORDER[i]].tMin) return BE_PHASE_ORDER[i];
        }
        return 'deployment';
    }

    function be_phaseTick(dt) {
        if (!be_state) return;
        const B = getB();
        if (!B) return;
        const prev = be_state.phase;
        be_state.phase = be_computePhase(B.battleTime);
        if (prev !== be_state.phase) {
            const p = BE_PHASES[be_state.phase];
            be_log('system', 'Phase shift: ' + p.name + '. ' + p.desc);
            be_showPopup('[PHASE] ' + p.name, be_state.phase === 'climax' ? 'bad' : 'good');
        }
    }

    function be_phaseMods() {
        return BE_PHASES[be_state ? be_state.phase : 'deployment'];
    }

    function be_applyPhaseModifiers(u) {
        if (!u._beBase) return;
        const p = be_phaseMods();
        let atkM = 1.0, defM = 1.0;
        if (p.dmgMod !== 1.0) {
            // +dmg = +atk only; -dmg = -atk
            atkM *= p.dmgMod;
        }
        if (be_state.phase === 'endgame') {
            // -20% all stats
            atkM *= 0.8; defM *= 0.8;
        }
        // Compose with current u.atk (already weather/terrain/formation-adjusted) — we re-derive from base each tick
        // Phase modifier applied multiplicatively on top of other multipliers
        u.atk *= atkM;
        u.def *= defM;
        // Morale drift
        if (p.moraleMod !== 0 && u.alive && u.order !== 'rout') {
            u.morale = clamp(u.morale + p.moraleMod * 0.02, 0, 100);  // ~1 morale/sec during climax
        }
    }

    // =================================================================
    // 4. HEROIC ACTIONS
    // =================================================================
    function be_initHeroic() {
        be_state.heroic = {
            speechGiven: false,
            triggers: {},   // actionId -> count
            unitTriggers: {}, // unitId -> { actionId: count }
        };
    }

    function be_checkHeroicTriggers(dt) {
        if (!be_state.heroic) return;
        const B = getB();
        if (!B) return;
        for (let i = 0; i < B.units.length; i++) {
            const u = B.units[i];
            if (!u.alive || u.order === 'rout') continue;
            // Last Stand: <20% HP, hasn't triggered yet
            if (u.hp / u.maxHp < 0.20 && !be_hasHeroicFired(u.id, 'last_stand')) {
                be_triggerHeroic('last_stand', u);
            }
            // Desperate Defense: surrounded (>=2 enemies within melee range) and <50% HP
            if (u.hp / u.maxHp < 0.50 && !be_hasHeroicFired(u.id, 'desperate_defense')) {
                let surrounders = 0;
                for (let j = 0; j < B.units.length; j++) {
                    const e = B.units[j];
                    if (e === u || !e.alive || e.owner === u.owner) continue;
                    if (Math.hypot(e.x - u.x, e.y - u.y) < 50) surrounders++;
                }
                if (surrounders >= 2) be_triggerHeroic('desperate_defense', u);
            }
            // Cowardice: <30% morale, 8% chance per second
            if (u.morale < 30 && u.order !== 'rout' && chance(0.08 * dt)) {
                be_triggerHeroic('cowardice', u);
            }
            // Rally Cry: routing unit, 20% chance per second, once per unit
            if (u.order === 'rout' && !be_hasHeroicFired(u.id, 'rally_cry') && chance(0.20 * dt)) {
                be_triggerHeroic('rally_cry', u);
            }
            // Heroic Charge: cavalry on attack order with no charge yet, 5% chance per second
            if (u.type === 'light_cavalry' && !be_hasHeroicFired(u.id, 'heroic_charge') &&
                u.order === 'attack' && !u.hasCharged && chance(0.05 * dt)) {
                be_triggerHeroic('heroic_charge', u);
            }
            // Berserker Rage: handled in be_onUnitKill — track via flag
            // Inspiring Speech: manual player trigger
        }
    }

    function be_hasHeroicFired(unitId, actionId) {
        if (!be_state.heroic.unitTriggers[unitId]) return false;
        return be_state.heroic.unitTriggers[unitId][actionId] > 0;
    }

    function be_markHeroicFired(unitId, actionId) {
        if (!be_state.heroic.unitTriggers[unitId]) be_state.heroic.unitTriggers[unitId] = {};
        be_state.heroic.unitTriggers[unitId][actionId] = (be_state.heroic.unitTriggers[unitId][actionId] || 0) + 1;
        be_state.heroic.triggers[actionId] = (be_state.heroic.triggers[actionId] || 0) + 1;
    }

    function be_triggerHeroic(actionId, unit) {
        try {
            const B = getB();
            if (!B || !be_state.heroic) return false;
            const def = BE_HEROIC[actionId];
            if (!def) return false;

            switch (actionId) {
                case 'last_stand': {
                    if (!unit || be_hasHeroicFired(unit.id, 'last_stand')) return false;
                    be_markHeroicFired(unit.id, 'last_stand');
                    unit._beMods = unit._beMods || {};
                    unit._beMods.lastStand = 3.0;  // +200% DEF
                    unit.morale = Math.max(unit.morale, 60);  // fights to death
                    // Inspire allies +15 morale
                    for (let i = 0; i < B.units.length; i++) {
                        const a = B.units[i];
                        if (a === unit || !a.alive || a.owner !== unit.owner) continue;
                        if (Math.hypot(a.x - unit.x, a.y - unit.y) < 200) {
                            a.morale = clamp(a.morale + 15, 0, 100);
                        }
                    }
                    be_log(unit.owner, '[HEROIC] ' + unitName(unit) + ' makes a Last Stand! Allies inspired (+15 morale).');
                    be_showPopup('[HEROIC] Last Stand by ' + unitName(unit) + '!', 'good');
                    be_state.notableActions.push({ kind: 'heroic', action: 'Last Stand', unit: unitName(unit), side: unit.owner });
                    break;
                }
                case 'berserker_rage': {
                    if (!unit) return false;
                    unit._beMods = unit._beMods || {};
                    unit._beMods.berserker = 8.0;   // +50% ATK for 10s (we'll tick down)
                    unit._beMods.berserkerDur = 10.0;
                    be_log(unit.owner, '[HEROIC] ' + unitName(unit) + ' flies into a Berserker Rage! (+50% ATK, ignores fatigue)');
                    be_showPopup('[HEROIC] ' + unitName(unit) + ' enters Berserker Rage!', 'good');
                    be_state.notableActions.push({ kind: 'heroic', action: 'Berserker Rage', unit: unitName(unit), side: unit.owner });
                    break;
                }
                case 'heroic_charge': {
                    if (!unit || be_hasHeroicFired(unit.id, 'heroic_charge')) return false;
                    be_markHeroicFired(unit.id, 'heroic_charge');
                    unit._beMods = unit._beMods || {};
                    unit._beMods.heroicCharge = 1;   // flag — applied in combat overlay
                    be_log(unit.owner, '[HEROIC] ' + unitName(unit) + ' begins a Heroic Charge! (+100% charge dmg, immune to charge morale loss)');
                    be_showPopup('[HEROIC] ' + unitName(unit) + ' Heroic Charge!', 'good');
                    be_state.notableActions.push({ kind: 'heroic', action: 'Heroic Charge', unit: unitName(unit), side: unit.owner });
                    break;
                }
                case 'desperate_defense': {
                    if (!unit || be_hasHeroicFired(unit.id, 'desperate_defense')) return false;
                    be_markHeroicFired(unit.id, 'desperate_defense');
                    unit._beMods = unit._beMods || {};
                    unit._beMods.desperateDef = 1;
                    be_log(unit.owner, '[HEROIC] ' + unitName(unit) + ' fights Desperately! (+80% DEF, -50% ATK)');
                    be_showPopup('[HEROIC] Desperate Defense by ' + unitName(unit) + '!', 'good');
                    be_state.notableActions.push({ kind: 'heroic', action: 'Desperate Defense', unit: unitName(unit), side: unit.owner });
                    break;
                }
                case 'cowardice': {
                    if (!unit) return false;
                    unit.order = 'rout';
                    unit.status = 'Fled (Cowardice)';
                    unit.waypoint = null;
                    unit.inMeleeWith = null;
                    be_log(unit.owner, '[COWARDICE] ' + unitName(unit) + ' loses nerve and flees early!');
                    be_showPopup('[COWARDICE] ' + unitName(unit) + ' flees!', 'bad');
                    be_state.notableActions.push({ kind: 'heroic', action: 'Cowardice', unit: unitName(unit), side: unit.owner });
                    break;
                }
                case 'rally_cry': {
                    if (!unit || be_hasHeroicFired(unit.id, 'rally_cry')) return false;
                    be_markHeroicFired(unit.id, 'rally_cry');
                    unit.order = 'idle';
                    unit.status = 'Rallied';
                    unit._routTimer = 0;
                    unit.morale = clamp(unit.morale + 30, 0, 100);
                    unit.fatigue = Math.max(20, unit.fatigue - 20);
                    be_log(unit.owner, '[HEROIC] ' + unitName(unit) + ' rallies with a mighty cry! (+30 morale)');
                    be_showPopup('[HEROIC] ' + unitName(unit) + ' rallies!', 'good');
                    be_state.notableActions.push({ kind: 'heroic', action: 'Rally Cry', unit: unitName(unit), side: unit.owner });
                    break;
                }
                case 'inspiring_speech': {
                    return be_inspiringSpeech();
                }
                default:
                    return false;
            }
            return true;
        } catch(e) { err('triggerHeroic', e); return false; }
    }

    function be_inspiringSpeech() {
        try {
            const B = getB();
            if (!B || !be_state.heroic) return false;
            if (be_state.heroic.speechGiven) {
                be_log('system', 'Inspiring Speech has already been given this battle.');
                return false;
            }
            be_state.heroic.speechGiven = true;
            let count = 0;
            for (let i = 0; i < B.playerUnits.length; i++) {
                const u = B.playerUnits[i];
                if (u.alive) {
                    u.morale = clamp(u.morale + 20, 0, 100);
                    count++;
                }
            }
            be_log('player', '[HEROIC] Commander delivers an Inspiring Speech! ' + count + ' units bolstered (+20 morale).');
            be_showPopup('[HEROIC] Inspiring Speech! +20 morale to all units', 'good');
            be_state.notableActions.push({ kind: 'heroic', action: 'Inspiring Speech', unit: 'Commander', side: 'player' });
            return true;
        } catch(e) { err('inspiringSpeech', e); return false; }
    }

    // Called via kill hook (if available) — fallback: poll-based detection of new deaths
    function be_onUnitKill(u, killer) {
        try {
            if (!be_state || !be_state.heroic) return;
            if (!killer || !killer.alive) return;
            // 25% chance the killer enters Berserker Rage
            if (chance(0.25) && !be_hasHeroicFired(killer.id, 'berserker_rage')) {
                be_markHeroicFired(killer.id, 'berserker_rage');
                be_triggerHeroic('berserker_rage', killer);
            }
        } catch(e) {}
    }

    // =================================================================
    // 5. TERRAIN INTERACTION
    // =================================================================
    function be_enhanceTerrain() {
        try {
            const B = getB();
            if (!B || !B.terrain) return;
            // Add marshes
            if (!B.terrain.marshes) {
                B.terrain.marshes = [];
                if (chance(0.45)) {
                    const n = 1 + Math.floor(Math.random() * 2);
                    for (let i = 0; i < n; i++) {
                        B.terrain.marshes.push({
                            x: 100 + Math.random() * (CW - 200),
                            y: 130 + Math.random() * (CH - 260),
                            r: 40 + Math.random() * 30,
                        });
                    }
                }
            }
            // Add roads (a horizontal-ish path)
            if (!B.terrain.roads) {
                B.terrain.roads = [];
                if (chance(0.55)) {
                    const pts = [];
                    const y0 = CH * (0.4 + Math.random() * 0.2);
                    for (let x = 0; x <= CW; x += 40) {
                        pts.push({ x: x, y: y0 + Math.sin(x * 0.012) * 30 });
                    }
                    B.terrain.roads.push({ pts: pts });
                }
            }
            // Add bridges (over rivers)
            if (!B.terrain.bridges) {
                B.terrain.bridges = [];
                if (B.terrain.rivers && B.terrain.rivers.length > 0) {
                    for (let i = 0; i < B.terrain.rivers.length; i++) {
                        const r = B.terrain.rivers[i];
                        if (r.pts.length < 4) continue;
                        const mid = r.pts[Math.floor(r.pts.length / 2)];
                        B.terrain.bridges.push({ x: mid.x, y: mid.y, r: 22 });
                    }
                }
            }
            // Add walls (siege only)
            if (!B.terrain.walls) {
                B.terrain.walls = [];
                if (be_state.siege) {
                    // Wall along the enemy deployment zone edge
                    B.terrain.walls.push({ x1: 0, y1: DEPLOY_E_YMAX + 4, x2: CW, y2: DEPLOY_E_YMAX + 4, hp: 200, maxHp: 200 });
                }
            }
        } catch(e) { err('enhanceTerrain', e); }
    }

    function be_terrainTypeAt(x, y) {
        try {
            const B = getB();
            if (!B || !B.terrain) return 'open_field';
            // Walls (siege)
            if (B.terrain.walls) {
                for (let i = 0; i < B.terrain.walls.length; i++) {
                    const w = B.terrain.walls[i];
                    if (Math.abs(y - w.y1) < 8 && x >= Math.min(w.x1, w.x2) && x <= Math.max(w.x1, w.x2)) return 'walls';
                }
            }
            // Bridge
            if (B.terrain.bridges) {
                for (let i = 0; i < B.terrain.bridges.length; i++) {
                    const b = B.terrain.bridges[i];
                    if (Math.hypot(b.x - x, b.y - y) < b.r) return 'bridge';
                }
            }
            // Marsh
            if (B.terrain.marshes) {
                for (let i = 0; i < B.terrain.marshes.length; i++) {
                    const m = B.terrain.marshes[i];
                    if (Math.hypot(m.x - x, m.y - y) < m.r) return 'marsh';
                }
            }
            // Road
            if (B.terrain.roads) {
                for (let i = 0; i < B.terrain.roads.length; i++) {
                    const r = B.terrain.roads[i];
                    for (let k = 0; k < r.pts.length - 1; k++) {
                        const a = r.pts[k], b = r.pts[k+1];
                        const dx = b.x - a.x, dy = b.y - a.y;
                        const len2 = dx*dx + dy*dy;
                        if (len2 < 1) continue;
                        let t = ((x - a.x)*dx + (y - a.y)*dy) / len2;
                        if (t < 0) t = 0; else if (t > 1) t = 1;
                        const px = a.x + t*dx, py = a.y + t*dy;
                        if (Math.hypot(x - px, y - py) < 12) return 'road';
                    }
                }
            }
            // Use existing tw_ terrain helpers' results — re-derive via simple geometric tests
            // Hill
            if (B.terrain.hills) {
                for (let i = 0; i < B.terrain.hills.length; i++) {
                    const h = B.terrain.hills[i];
                    const dx = (x - h.x) / h.rx, dy = (y - h.y) / h.ry;
                    if (dx*dx + dy*dy < 1) return 'high_ground';
                }
            }
            // River
            if (B.terrain.rivers) {
                for (let i = 0; i < B.terrain.rivers.length; i++) {
                    const r = B.terrain.rivers[i];
                    for (let k = 0; k < r.pts.length - 1; k++) {
                        const a = r.pts[k], b = r.pts[k+1];
                        const dx = b.x - a.x, dy = b.y - a.y;
                        const len2 = dx*dx + dy*dy;
                        if (len2 < 1) continue;
                        let t = ((x - a.x)*dx + (y - a.y)*dy) / len2;
                        if (t < 0) t = 0; else if (t > 1) t = 1;
                        const px = a.x + t*dx, py = a.y + t*dy;
                        if (Math.hypot(x - px, y - py) < 10) return 'river_crossing';
                    }
                }
            }
            // Dense forest
            if (B.terrain.forests) {
                for (let i = 0; i < B.terrain.forests.length; i++) {
                    const f = B.terrain.forests[i];
                    let near = 0;
                    for (let j = 0; j < f.trees.length; j++) {
                        const tr = f.trees[j];
                        if (Math.hypot(tr.x - x, tr.y - y) < (tr.r + 8)) near++;
                    }
                    if (near >= 2) return 'dense_forest';
                }
            }
            return 'open_field';
        } catch(e) { return 'open_field'; }
    }

    function be_applyTerrainModifiers(u) {
        if (!u._beBase) return;
        const t = be_terrainTypeAt(u.x, u.y);
        const tdef = BE_TERRAIN[t] || BE_TERRAIN.open_field;
        u._beMods = u._beMods || {};
        u._beMods.terrain = t;

        // Apply terrain modifiers on top of (already formation-adjusted) atk/def/spd
        if (tdef.atk) u.atk *= tdef.atk;
        if (tdef.def) u.def *= tdef.def;
        if (tdef.spd) u.spd *= tdef.spd;
        if (tdef.fatigue) u._beMods.fatigueMult = (u._beMods.fatigueMult || 1) * tdef.fatigue;
        if (tdef.cavCharge && u.type === 'light_cavalry') u._beMods.cavChargeMult = (u._beMods.cavChargeMult || 1) * tdef.cavCharge;
        if (tdef.cavAtk && u.type === 'light_cavalry') u.atk *= tdef.cavAtk;
        if (tdef.infDef && u.type !== 'light_cavalry' && u.type !== 'archers') u.def *= tdef.infDef;
        if (tdef.missileDef && u.range > 1) u._beMods.missileDef = (u._beMods.missileDef || 1) * tdef.missileDef;
        // Walls/bridge defender bonus
        if ((t === 'walls' || t === 'bridge') && u.owner === 'enemy') {
            u.def *= 1.5;
            u._beMods.chokepoint = true;
        }
    }

    // =================================================================
    // 6. POST-BATTLE CASUALTIES AND AFTERMATH
    // =================================================================
    function be_classifyUnit(u) {
        // Returns 'dead' | 'wounded' | 'routed' | 'survived'
        if (!u) return 'survived';
        if (!u.alive && u.status === 'Fled') return 'routed';
        if (!u.alive && (u.status === 'Dead' || u.hp <= 0)) {
            // 35% of "dead" are actually wounded (recoverable)
            // Use deterministic hash so re-computation is stable
            const h = be_hash(u.id + ':dead');
            return (h % 100 < 35) ? 'wounded' : 'dead';
        }
        // Alive but low HP -> wounded
        if (u.alive && u.hp / u.maxHp < 0.30) return 'wounded';
        // Routed status
        if (u.alive && u.order === 'rout') return 'routed';
        return 'survived';
    }

    function be_hash(s) {
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xfffff;
        return h;
    }

    function be_computeCasualties() {
        const B = getB();
        if (!B) return null;
        const result = { player: { dead:[], wounded:[], routed:[], survived:[], captured:[] },
                         enemy:  { dead:[], wounded:[], routed:[], survived:[], captured:[] } };
        for (let i = 0; i < B.playerUnits.length; i++) {
            const u = B.playerUnits[i];
            const cls = be_classifyUnit(u);
            result.player[cls].push(u);
        }
        for (let i = 0; i < B.enemyUnits.length; i++) {
            const u = B.enemyUnits[i];
            const cls = be_classifyUnit(u);
            // Captured = enemy wounded/routed when player wins
            result.enemy[cls].push(u);
        }
        // If victory, enemy wounded+routed are capturable
        if (B.outcome === 'victory') {
            result.enemy.captured = result.enemy.wounded.concat(result.enemy.routed).filter(u => u.alive || u.status === 'Fled');
        }
        return result;
    }

    function be_applyAftermath() {
        try {
            const B = getB();
            if (!B) return;
            const cas = be_computeCasualties();
            if (!cas) return;
            // Apply to barracks squads:
            // - dead units removed from barracks
            // - wounded units marked wounded (return after 1-3 months)
            // - routed units get -20 morale penalty flag for next battle
            const barracks = gameState.barracks;
            if (barracks && barracks.squads) {
                const playerSquads = barracks.squads;
                for (let i = 0; i < cas.player.dead.length; i++) {
                    const u = cas.player.dead[i];
                    // Map battle unit id back to barracks squad id: 'p_sq_X' -> 'sq_X'
                    const sqId = u.id.replace(/^p_/, '');
                    const idx = playerSquads.findIndex(s => s.id === sqId);
                    if (idx >= 0) {
                        playerSquads.splice(idx, 1);
                    }
                }
                for (let i = 0; i < cas.player.wounded.length; i++) {
                    const u = cas.player.wounded[i];
                    const sqId = u.id.replace(/^p_/, '');
                    const sq = playerSquads.find(s => s.id === sqId);
                    if (sq) {
                        sq.wounded = true;
                        sq.recoverMonth = (gameState.date.year * 12 + gameState.date.month) + 1 + Math.floor(Math.random() * 3);
                    }
                }
                for (let i = 0; i < cas.player.routed.length; i++) {
                    const u = cas.player.routed[i];
                    const sqId = u.id.replace(/^p_/, '');
                    const sq = playerSquads.find(s => s.id === sqId);
                    if (sq) sq.moralePenalty = true;   // -20 morale next battle
                }
            }
            // Wounded recovery check on progressTime hook (added below)
        } catch(e) { err('applyAftermath', e); }
    }

    // Recover wounded squads whose recovery month has passed
    function be_recoverWounded() {
        try {
            const barracks = gameState.barracks;
            if (!barracks || !barracks.squads) return;
            const cur = gameState.date.year * 12 + gameState.date.month;
            for (let i = barracks.squads.length - 1; i >= 0; i--) {
                const sq = barracks.squads[i];
                if (sq.wounded && sq.recoverMonth && sq.recoverMonth <= cur) {
                    sq.wounded = false;
                    sq.recoverMonth = null;
                    if (typeof addNotification === 'function') {
                        addNotification('success', 'Squad Recovered', sq.name + ' has recovered from wounds and returned to active duty.');
                    }
                }
            }
        } catch(e) {}
    }

    function be_ransomChoice(unitIdx, choice) {
        try {
            const B = getB();
            if (!B || !be_state.aftermath) return;
            const cap = be_state.aftermath.captures[unitIdx];
            if (!cap) return;
            const ut = (typeof UNIT_TYPES !== 'undefined') ? UNIT_TYPES[cap.type] : { name: cap.type };
            switch (choice) {
                case 'ransom': {
                    const gold = 80 + Math.floor(Math.random() * 200);
                    if (typeof updatePlayerResource === 'function') updatePlayerResource('gold', gold, false);
                    be_log('system', 'Ransomed ' + cap.name + ' for ' + gold + ' gold.');
                    if (typeof addNotification === 'function') addNotification('success', 'Prisoner Ransomed', cap.name + ' ransomed for ' + gold + ' gold.');
                    break;
                }
                case 'recruit': {
                    // Attempt to recruit — 50% success
                    if (chance(0.50)) {
                        const barracks = gameState.barracks;
                        if (barracks && barracks.squads) {
                            const newId = 'sq_' + (barracks.nextSquadId || (barracks.squads.length + 1)) + '_r';
                            if (barracks.nextSquadId) barracks.nextSquadId++;
                            barracks.squads.push({ id: newId, name: cap.name + ' (Turned)', type: cap.type, count: 10, brigadeId: null });
                        }
                        be_log('system', cap.name + ' swears fealty and joins your army!');
                        if (typeof addNotification === 'function') addNotification('success', 'Prisoner Recruited', cap.name + ' has joined your ranks.');
                    } else {
                        be_log('system', cap.name + ' refuses to defect and is executed.');
                        if (typeof addNotification === 'function') addNotification('info', 'Recruitment Failed', cap.name + ' refused to defect and was executed.');
                        // -2 prestige for executing
                        if (typeof updatePlayerResource === 'function') updatePlayerResource('prestige', -2, false);
                    }
                    break;
                }
                case 'execute': {
                    be_log('system', cap.name + ' is executed.');
                    if (typeof updatePlayerResource === 'function') updatePlayerResource('prestige', -5, false);
                    // Add to chronicle
                    if (typeof addLoreEntry === 'function') addLoreEntry('In the year ' + gameState.date.year + ', the captive ' + cap.name + ' was put to the sword.');
                    break;
                }
            }
            cap.resolved = true;
            // Re-render the report
            be_renderAftermathReport();
        } catch(e) { err('ransomChoice', e); }
    }

    // =================================================================
    // 7. NAVAL BATTLES
    // =================================================================
    function be_isNavalBattle(war) {
        try {
            // Heuristic — 35% chance for naval context if any coastal province is involved
            if (!war) return false;
            if (war.type && war.type.toLowerCase().indexOf('naval') >= 0) return true;
            // Check war ID for "coastal" province IDs (heuristic)
            const idHash = be_hash(war.id || '');
            return (idHash % 100) < 35;
        } catch(e) { return false; }
    }

    function be_setupNaval(war) {
        try {
            be_state.naval = true;
            be_state.navalActions = {
                ramsAvailable: 3,    // player can issue 3 ram orders
                boardingAvailable: 3,
                fireShipsAvailable: 1,
            };
            // Convert units to ships (visual + stat swap)
            const B = getB();
            if (!B) return;
            const shipTypeKeys = Object.keys(BE_SHIP_TYPES);
            for (let i = 0; i < B.units.length; i++) {
                const u = B.units[i];
                const shipType = shipTypeKeys[i % shipTypeKeys.length];
                const st = BE_SHIP_TYPES[shipType];
                u._beShipType = shipType;
                u._beShipDef = st;
                // Override stats
                if (!u._beBase) u._beBase = { atk: u.atk, def: u.def, spd: u.spd };
                u._beBase.atk = st.atk;
                u._beBase.def = st.def;
                u._beBase.spd = st.spd;
                u.maxHp = st.hp; u.hp = st.hp;
                u.range = st.range;
                u.name = st.name + ' (' + u.name + ')';
            }
            be_log('system', '[NAVAL] Naval battle engaged! Ships: ' + shipTypeKeys.join(', ') + '.');
            be_log('system', '[NAVAL] Tactics available: Ram, Board, Fire Ship (limited uses).');
        } catch(e) { err('setupNaval', e); }
    }

    function be_navalRam(shipId, targetId) {
        try {
            if (!be_state.naval) return;
            if (be_state.navalActions.ramsAvailable <= 0) {
                be_log('system', 'No ram actions remaining.');
                return;
            }
            const B = getB();
            let ship = null, target = null;
            for (let i = 0; i < B.units.length; i++) {
                if (B.units[i].id === shipId) ship = B.units[i];
                if (B.units[i].id === targetId) target = B.units[i];
            }
            if (!ship || !target || !ship.alive || !target.alive) return;
            if (ship.owner !== 'player' || target.owner !== 'enemy') return;
            const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
            if (dist > 60) {
                be_log('system', 'Target too far to ram.');
                return;
            }
            be_state.navalActions.ramsAvailable--;
            const st = ship._beShipDef || {};
            const ramMult = st.ram || 1.5;
            const dmg = Math.round(40 * ramMult);
            target.hp = Math.max(0, target.hp - dmg);
            target.morale = Math.max(0, target.morale - 25);
            be_log('player', '[NAVAL] ' + unitName(ship) + ' rams ' + unitName(target) + '! (' + dmg + ' dmg)');
            be_showPopup('[NAVAL] Ramming speed! ' + dmg + ' dmg', 'good');
            // Recoil
            ship.x -= Math.cos(ship.facing) * 10;
            ship.y -= Math.sin(ship.facing) * 10;
            if (target.hp <= 0) {
                target.alive = false;
                target.status = 'Sunk';
                be_log('player', unitName(target) + ' has been sunk!');
            }
        } catch(e) { err('navalRam', e); }
    }

    function be_navalBoard(shipId, targetId) {
        try {
            if (!be_state.naval) return;
            if (be_state.navalActions.boardingAvailable <= 0) {
                be_log('system', 'No boarding actions remaining.');
                return;
            }
            const B = getB();
            let ship = null, target = null;
            for (let i = 0; i < B.units.length; i++) {
                if (B.units[i].id === shipId) ship = B.units[i];
                if (B.units[i].id === targetId) target = B.units[i];
            }
            if (!ship || !target || !ship.alive || !target.alive) return;
            if (ship.owner !== 'player' || target.owner !== 'enemy') return;
            const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
            if (dist > 40) {
                be_log('system', 'Target too far to board.');
                return;
            }
            be_state.navalActions.boardingAvailable--;
            // Boarding = decisive melee — both take damage, lower HP unit is captured
            const dmg = Math.round(50 + Math.random() * 30);
            target.hp = Math.max(0, target.hp - dmg);
            ship.hp = Math.max(0, ship.hp - Math.round(dmg * 0.4));
            be_log('player', '[NAVAL] ' + unitName(ship) + ' boards ' + unitName(target) + '! (' + dmg + ' dmg)');
            be_showPopup('[NAVAL] Boarding action!', 'good');
            if (target.hp <= 0) {
                target.alive = false;
                target.status = 'Captured';
                be_log('player', unitName(target) + ' has been captured!');
            }
        } catch(e) { err('navalBoard', e); }
    }

    function be_navalFireShip(shipId) {
        try {
            if (!be_state.naval) return;
            if (be_state.navalActions.fireShipsAvailable <= 0) {
                be_log('system', 'No fire ships remaining.');
                return;
            }
            const B = getB();
            let ship = null;
            for (let i = 0; i < B.units.length; i++) {
                if (B.units[i].id === shipId) ship = B.units[i];
            }
            if (!ship || !ship.alive || ship.owner !== 'player') return;
            be_state.navalActions.fireShipsAvailable--;
            // Ship becomes a fire ship — sails into nearest enemy and explodes
            ship._beFireShip = 4.0;  // 4 seconds until impact
            ship.status = 'Fire Ship (Aimed)';
            be_log('player', '[NAVAL] ' + unitName(ship) + ' is set ablaze and steered toward the enemy!');
            be_showPopup('[NAVAL] Fire ship deployed!', 'good');
        } catch(e) { err('navalFireShip', e); }
    }

    function be_navalTick(dt) {
        try {
            const B = getB();
            if (!B) return;
            for (let i = 0; i < B.units.length; i++) {
                const u = B.units[i];
                if (!u.alive) continue;
                if (u._beFireShip && u._beFireShip > 0) {
                    u._beFireShip -= dt;
                    // Auto-target nearest enemy
                    let nearest = null, nd = Infinity;
                    for (let j = 0; j < B.units.length; j++) {
                        const e = B.units[j];
                        if (e.owner === u.owner || !e.alive) continue;
                        const d = Math.hypot(e.x - u.x, e.y - u.y);
                        if (d < nd) { nd = d; nearest = e; }
                    }
                    if (nearest) {
                        // Move toward nearest at high speed
                        const dx = nearest.x - u.x, dy = nearest.y - u.y;
                        const dl = Math.hypot(dx, dy) || 1;
                        u.x += (dx / dl) * 80 * dt;
                        u.y += (dy / dl) * 80 * dt;
                        if (nd < 30 || u._beFireShip <= 0) {
                            // Explode
                            const dmg = 80 + Math.floor(Math.random() * 40);
                            nearest.hp = Math.max(0, nearest.hp - dmg);
                            nearest.morale = Math.max(0, nearest.morale - 40);
                            // Splash damage to nearby enemies
                            for (let k = 0; k < B.units.length; k++) {
                                const e = B.units[k];
                                if (e.owner === u.owner || !e.alive || e === nearest) continue;
                                if (Math.hypot(e.x - u.x, e.y - u.y) < 60) {
                                    e.hp = Math.max(0, e.hp - Math.round(dmg * 0.4));
                                }
                            }
                            be_log('player', '[NAVAL] Fire ship explodes against ' + unitName(nearest) + '! (' + dmg + ' dmg)');
                            u.alive = false;
                            u.status = 'Sunk (Fire Ship)';
                            u.hp = 0;
                            if (nearest.hp <= 0) {
                                nearest.alive = false;
                                nearest.status = 'Sunk';
                            }
                        }
                    }
                }
            }
        } catch(e) { err('navalTick', e); }
    }

    // =================================================================
    // 8. SIEGE ENHANCEMENTS
    // =================================================================
    function be_isSiege(war) {
        try {
            if (!war) return false;
            if (war.type && war.type.toLowerCase().indexOf('siege') >= 0) return true;
            // 25% chance otherwise
            const h = be_hash((war.id || '') + ':siege');
            return (h % 100) < 25;
        } catch(e) { return false; }
    }

    function be_setupSiege(war) {
        try {
            be_state.siege = {
                day: 0,
                wallsHp: 200,
                wallsMaxHp: 200,
                gatesHp: 100,
                gatesMaxHp: 100,
                defendersStarving: 0,
                besiegerExhaustion: 0,
                engines: [],
                sortieCd: 0,
                negotiationsOpen: false,
            };
            // Spawn siege engines for the attacker (player) — 1 of each
            const B = getB();
            if (!B) return;
            const engineTypes = ['tower', 'ram', 'trebuchet'];
            for (let i = 0; i < engineTypes.length; i++) {
                const e = BE_SIEGE_ENGINES[engineTypes[i]];
                be_state.siege.engines.push({
                    id: 'be_se_' + i,
                    type: engineTypes[i],
                    name: e.name,
                    icon: e.icon,
                    x: 80 + i * 70,
                    y: CH - 70,
                    hp: e.hp,
                    maxHp: e.hp,
                    progress: 0,  // 0..100 (how close to walls)
                    deployed: false,
                    alive: true,
                });
            }
            be_log('system', '[SIEGE] Siege engines deployed: Siege Tower, Battering Ram, Trebuchet.');
            be_log('system', '[SIEGE] Walls HP: 200, Gates HP: 100. Use trebuchets to breach from afar, rams to break gates, towers to scale walls.');
        } catch(e) { err('setupSiege', e); }
    }

    function be_siegeTick(dt) {
        try {
            if (!be_state.siege) return;
            be_state.siege.day += dt * 0.1;  // 1 battle-day per 10 real seconds
            // Trebuchet auto-fires on walls
            const B = getB();
            for (let i = 0; i < be_state.siege.engines.length; i++) {
                const e = be_state.siege.engines[i];
                if (!e.alive) continue;
                if (e.type === 'trebuchet') {
                    e._fireCd = (e._fireCd || 0) - dt;
                    if (e._fireCd <= 0) {
                        e._fireCd = 8;
                        const dmg = 8 + Math.floor(Math.random() * 8);
                        be_state.siege.wallsHp = Math.max(0, be_state.siege.wallsHp - dmg);
                        be_log('player', '[SIEGE] Trebuchet hurls a boulder! Walls take ' + dmg + ' damage. (' + be_state.siege.wallsHp + '/' + be_state.siege.wallsMaxHp + ')');
                    }
                } else if (e.type === 'ram') {
                    // Ram moves toward gates
                    if (!e.deployed) {
                        e.progress += dt * 8;
                        e.x += dt * 12;
                        if (e.progress >= 100) {
                            e.deployed = true;
                            be_log('player', '[SIEGE] Battering Ram reaches the gates!');
                        }
                    } else {
                        e._batterCd = (e._batterCd || 0) - dt;
                        if (e._batterCd <= 0) {
                            e._batterCd = 3;
                            const dmg = 5 + Math.floor(Math.random() * 5);
                            be_state.siege.gatesHp = Math.max(0, be_state.siege.gatesHp - dmg);
                            be_log('player', '[SIEGE] Battering Ram strikes gates! (' + be_state.siege.gatesHp + '/' + be_state.siege.gatesMaxHp + ')');
                        }
                    }
                } else if (e.type === 'tower') {
                    // Tower moves toward walls
                    if (!e.deployed) {
                        e.progress += dt * 6;
                        e.x += dt * 8;
                        if (e.progress >= 100) {
                            e.deployed = true;
                            be_log('player', '[SIEGE] Siege Tower reaches the walls! Player infantry can now assault the defenders.');
                            // Buff player units near the tower
                            for (let j = 0; j < B.playerUnits.length; j++) {
                                const u = B.playerUnits[j];
                                if (Math.hypot(u.x - e.x, u.y - e.y) < 80) {
                                    u._beMods = u._beMods || {};
                                    u._beMods.wallAssault = 1.2;
                                }
                            }
                        }
                    }
                }
            }
            // Starvation: defenders lose morale over time (after day 3)
            if (be_state.siege.day > 3) {
                be_state.siege.defendersStarving += dt;
                if (be_state.siege.defendersStarving > 5) {
                    be_state.siege.defendersStarving = 0;
                    for (let i = 0; i < B.enemyUnits.length; i++) {
                        const u = B.enemyUnits[i];
                        if (u.alive) u.morale = Math.max(0, u.morale - 2);
                    }
                    be_log('system', '[SIEGE] Starvation saps the defenders\' morale.');
                }
            }
            // Sortie cooldown
            if (be_state.siege.sortieCd > 0) be_state.siege.sortieCd -= dt;
            // Wall breach → defender penalty
            if (be_state.siege.wallsHp <= 0 && !be_state.siege._breachLogged) {
                be_state.siege._breachLogged = true;
                be_log('system', '[SIEGE] The walls are breached! Defenders lose their fortification bonus.');
                be_showPopup('[SIEGE] Walls breached!', 'good');
                // Remove wall terrain
                if (B.terrain && B.terrain.walls) B.terrain.walls = [];
            }
            // Gates breach → defender route penalty
            if (be_state.siege.gatesHp <= 0 && !be_state.siege._gatesLogged) {
                be_state.siege._gatesLogged = true;
                be_log('system', '[SIEGE] The gates are smashed! Defenders waver.');
                for (let i = 0; i < B.enemyUnits.length; i++) {
                    const u = B.enemyUnits[i];
                    if (u.alive) u.morale = Math.max(0, u.morale - 20);
                }
                be_showPopup('[SIEGE] Gates breached! Defenders -20 morale', 'good');
            }
            // Surrender check: if defenders average morale < 25, 10% per second chance
            let avgMorale = 0, count = 0;
            for (let i = 0; i < B.enemyUnits.length; i++) {
                if (B.enemyUnits[i].alive) { avgMorale += B.enemyUnits[i].morale; count++; }
            }
            if (count > 0) avgMorale /= count;
            if (avgMorale < 25 && chance(0.10 * dt)) {
                be_siegeSurrender();
            }
        } catch(e) { err('siegeTick', e); }
    }

    function be_siegeSally() {
        try {
            if (!be_state.siege) return;
            if (be_state.siege.sortieCd > 0) {
                be_log('system', '[SIEGE] Defenders cannot sortie again so soon.');
                return;
            }
            be_state.siege.sortieCd = 60;
            const B = getB();
            // Move all enemy units out of deployment zone toward player
            for (let i = 0; i < B.enemyUnits.length; i++) {
                const u = B.enemyUnits[i];
                if (u.alive && u.owner === 'enemy') {
                    u.order = 'attack';
                    // Find nearest player unit
                    let nearest = null, nd = Infinity;
                    for (let j = 0; j < B.playerUnits.length; j++) {
                        const p = B.playerUnits[j];
                        if (!p.alive) continue;
                        const d = Math.hypot(p.x - u.x, p.y - u.y);
                        if (d < nd) { nd = d; nearest = p; }
                    }
                    if (nearest) u.orderTarget = nearest.id;
                    u.morale = clamp(u.morale + 20, 0, 100);  // sortie boosts morale temporarily
                }
            }
            be_log('enemy', '[SIEGE] Defenders sally forth from the gates!');
            be_showPopup('[SIEGE] Enemy sallies out!', 'bad');
            be_state.notableActions.push({ kind: 'siege', action: 'Enemy Sortie', side: 'enemy' });
        } catch(e) { err('sally', e); }
    }

    function be_siegeNegotiate() {
        try {
            if (!be_state.siege) return;
            const B = getB();
            // Compute defender morale strength
            let avgMorale = 0, count = 0;
            for (let i = 0; i < B.enemyUnits.length; i++) {
                if (B.enemyUnits[i].alive) { avgMorale += B.enemyUnits[i].morale; count++; }
            }
            if (count > 0) avgMorale /= count;
            // Probability of surrender = (1 - morale/100) * 0.7
            const pSurrender = (1 - avgMorale / 100) * 0.7;
            if (chance(pSurrender)) {
                be_log('system', '[SIEGE] The defenders accept terms and surrender!');
                be_showPopup('[SIEGE] Defenders surrender!', 'good');
                // Force all enemy units to rout then end battle as victory
                for (let i = 0; i < B.enemyUnits.length; i++) {
                    const u = B.enemyUnits[i];
                    if (u.alive) { u.alive = false; u.status = 'Surrendered'; }
                }
                be_state.surrendered = true;
                be_state.notableActions.push({ kind: 'siege', action: 'Defenders Surrendered', side: 'enemy' });
            } else {
                be_log('system', '[SIEGE] The defenders refuse your terms.');
                be_showPopup('[SIEGE] Defenders refuse terms', 'bad');
            }
        } catch(e) { err('negotiate', e); }
    }

    function be_siegeSurrender() {
        try {
            const B = getB();
            be_log('system', '[SIEGE] The garrison, starved and broken, raises the white flag!');
            be_showPopup('[SIEGE] Garrison surrenders!', 'good');
            for (let i = 0; i < B.enemyUnits.length; i++) {
                const u = B.enemyUnits[i];
                if (u.alive) { u.alive = false; u.status = 'Surrendered'; }
            }
            be_state.surrendered = true;
            be_state.notableActions.push({ kind: 'siege', action: 'Garrison Surrendered', side: 'enemy' });
        } catch(e) { err('surrender', e); }
    }

    // =================================================================
    // 9. BATTLE AI ENHANCEMENT
    // =================================================================
    function be_pickPersonality() {
        const arr = Object.keys(BE_PERSONALITIES);
        return rng(arr);
    }

    function be_initAI() {
        be_state.personality = be_pickPersonality();
        be_log('system', 'Enemy commander: ' + BE_PERSONALITIES[be_state.personality].name + '. ' + BE_PERSONALITIES[be_state.personality].desc);
    }

    function be_aiTick(dt) {
        try {
            const B = getB();
            if (!B) return;
            const p = BE_PERSONALITIES[be_state.personality];
            for (let i = 0; i < B.enemyUnits.length; i++) {
                const u = B.enemyUnits[i];
                if (!u.alive || u.order === 'rout') continue;
                // Only override AI every ~0.7s per unit (stagger via hash)
                const phase = Math.floor(B.battleTime * 1.4 + be_hash(u.id) * 0.01);
                if (phase !== u._beAILastPhase) {
                    u._beAILastPhase = phase;
                } else {
                    continue;
                }
                // Retreat if low morale and below personality threshold
                if (u.morale / 100 < p.retreatAt) {
                    u.order = 'rout';
                    u.waypoint = null;
                    u.inMeleeWith = null;
                    be_log('enemy', unitName(u) + ' retreats (commander: ' + p.name + ').');
                    continue;
                }
                // Pikemen form schiltron when player cavalry nearby
                if (be_settings.formations && u.type === 'pikemen' && u.formation !== 'schiltron') {
                    let cavNear = false;
                    for (let j = 0; j < B.playerUnits.length; j++) {
                        const pc = B.playerUnits[j];
                        if (pc.alive && pc.type === 'light_cavalry' && Math.hypot(pc.x - u.x, pc.y - u.y) < 150) {
                            cavNear = true; break;
                        }
                    }
                    if (cavNear) {
                        u.formation = 'schiltron';
                        u.waypoint = null;
                        u.order = 'idle';
                        be_log('enemy', unitName(u) + ' forms Schiltron against cavalry.');
                    }
                }
                // Defensive personality: hold ground on hills
                if (p.holdGround > 0.5 && u.order === 'idle' && chance(p.holdGround * 0.5)) {
                    // Don't move — let player come to us
                    u.waypoint = null;
                    continue;
                }
                // Cunning: flank by issuing offset waypoint
                if (p.flankPref > 0.5 && chance(p.flankPref * 0.3) && u.type === 'light_cavalry' && u.order === 'attack' && u.orderTarget) {
                    const t = B.playerUnits.find(x => x.id === u.orderTarget);
                    if (t) {
                        // 90° offset waypoint to circle around target
                        const dx = t.x - u.x, dy = t.y - u.y;
                        const angle = Math.atan2(dy, dx) + Math.PI / 2;
                        u.waypoint = { x: u.x + Math.cos(angle) * 80, y: u.y + Math.sin(angle) * 80 };
                        u.order = 'move';
                        u.orderTarget = null;
                    }
                }
                // Aggressive: charge tendency (cavalry auto-attacks)
                if (p.chargeTendency > 0.5 && u.type === 'light_cavalry' && u.order === 'idle') {
                    let nearest = null, nd = Infinity;
                    for (let j = 0; j < B.playerUnits.length; j++) {
                        const pp = B.playerUnits[j];
                        if (!pp.alive) continue;
                        const d = Math.hypot(pp.x - u.x, pp.y - u.y);
                        if (d < nd) { nd = d; nearest = pp; }
                    }
                    if (nearest && nd < 300) {
                        u.order = 'attack';
                        u.orderTarget = nearest.id;
                    }
                }
                // Target weakest in range (ranged units)
                if (p.targetWeakest && u.range > 1 && u.order === 'idle') {
                    let weakest = null, lowHp = Infinity;
                    for (let j = 0; j < B.playerUnits.length; j++) {
                        const pp = B.playerUnits[j];
                        if (!pp.alive) continue;
                        const d = Math.hypot(pp.x - u.x, pp.y - u.y);
                        if (d <= u.range * 78 && pp.hp < lowHp) {
                            lowHp = pp.hp; weakest = pp;
                        }
                    }
                    if (weakest) {
                        u.order = 'attack';
                        u.orderTarget = weakest.id;
                    }
                }
                // Use terrain — if on open field, move toward nearest hill (defensive)
                if (p.holdGround > 0.4 && u.order === 'idle' && B.terrain && B.terrain.hills && B.terrain.hills.length > 0) {
                    let bestHill = null, hd = Infinity;
                    for (let j = 0; j < B.terrain.hills.length; j++) {
                        const h = B.terrain.hills[j];
                        const d = Math.hypot(h.x - u.x, h.y - u.y);
                        if (d < hd) { hd = d; bestHill = h; }
                    }
                    if (bestHill && hd > 30 && hd < 250) {
                        u.waypoint = { x: bestHill.x, y: bestHill.y };
                        u.order = 'move';
                    }
                }
            }
        } catch(e) { err('aiTick', e); }
    }

    // =================================================================
    // 10. BATTLE NARRATIVE
    // =================================================================
    function be_generateNarrative() {
        try {
            const B = getB();
            if (!B) return '';
            const war = gameData.wars[B.warId];
            const warName = (war && war.name) ? war.name : 'the frontier';
            const year = (gameState.date && gameState.date.year) ? gameState.date.year : '???';
            const kingdomName = (gameState.kingdomName) || 'the realm';
            const enemyName = (war && war.name) ? war.name.replace(/^War of /, '').replace(/^Rebellion of /, 'rebels from ') : 'the enemy';
            // Terrain summary
            const t = (B.terrain && B.terrain.hills && B.terrain.hills.length > 0) ? 'rolling hills' :
                      (B.terrain && B.terrain.forests && B.terrain.forests.length > 1) ? 'dense woodland' :
                      (B.terrain && B.terrain.rivers && B.terrain.rivers.length > 0) ? 'a river crossing' : 'open fields';
            // Commander formation
            let vanguardForm = 'Line';
            for (let i = 0; i < B.playerUnits.length; i++) {
                if (B.playerUnits[i].isGeneral) {
                    const f = BE_FORMATIONS[B.playerUnits[i].formation];
                    if (f) vanguardForm = f.name;
                    break;
                }
            }
            // Turning point event
            const notable = be_state.notableActions;
            let turning = 'the lines held firm';
            if (notable.length > 0) {
                const n = notable[Math.floor(notable.length / 2)];  // middle event
                if (n.kind === 'heroic') {
                    turning = n.unit + ' of the ' + (n.side === 'player' ? kingdomName : 'enemy') + ' performed ' + n.action + ', swinging the tide';
                } else if (n.kind === 'siege') {
                    turning = n.action + ' reshaped the assault';
                } else if (n.kind === 'weather') {
                    turning = n.action + ' altered the course of the battle';
                }
            }
            // Outcome
            const outcome = B.outcome;
            let outcomeLine = '';
            if (outcome === 'victory') outcomeLine = kingdomName + ' emerged victorious';
            else if (outcome === 'defeat') outcomeLine = 'the enemy carried the day';
            else outcomeLine = kingdomName + ' retreated in good order';
            // Duration
            const dur = fmtTime(B.battleTime);
            // Heroic highlight
            let heroicLine = '';
            const heroicActions = notable.filter(n => n.kind === 'heroic');
            if (heroicActions.length > 0) {
                const h = heroicActions[0];
                heroicLine = ' ' + h.unit + (h.action ? (': "' + h.action + '"') : '') + ' would be remembered in song.';
            }
            // Casualties
            const cas = be_state.aftermath || be_computeCasualties() || { player: { dead: [], wounded: [], routed: [] }, enemy: { dead: [], wounded: [], routed: [] } };
            const pDead = cas.player.dead.length, pWounded = cas.player.wounded.length;
            const eDead = cas.enemy.dead.length, eWounded = cas.enemy.wounded.length;
            const casualtiesLine = ' Casualties — ' + kingdomName + ': ' + pDead + ' dead, ' + pWounded + ' wounded. Enemy: ' + eDead + ' dead, ' + eWounded + ' wounded.';

            const narrative =
                'The Battle of ' + warName + ', ' + year + ' — ' + kingdomName + ' met the forces of ' + enemyName +
                ' upon ' + t + '. The vanguard deployed in ' + vanguardForm + ' formation. ' +
                'The turning point came when ' + turning + '. ' +
                outcomeLine + ' after ' + dur + '.' +
                heroicLine + '.' + casualtiesLine;
            return narrative;
        } catch(e) { err('generateNarrative', e); return 'A battle was fought.'; }
    }

    function be_saveNarrativeToChronicle(text) {
        try {
            if (typeof addLoreEntry === 'function') addLoreEntry(text);
            // Also store in our own history for landmarks
            const B = getB();
            const warName = B ? B.warName : 'Unknown';
            const landmark = {
                warName: warName,
                year: gameState.date ? gameState.date.year : 0,
                text: text,
                t: Date.now(),
            };
            be_battleHistory.push(landmark);
            if (be_battleHistory.length > 50) be_battleHistory.shift();
            try {
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem('cb_be_history_v1', JSON.stringify(be_battleHistory));
                }
            } catch(e) {}
        } catch(e) { err('saveNarrative', e); }
    }

    // Ghost morale effect for battles fought at the same site (heuristic — by war ID hash bucket)
    function be_applyGhostMorale() {
        try {
            const B = getB();
            if (!B) return;
            const h = be_hash(B.warId || '');
            const bucket = h % 8;
            let ghostsHere = 0;
            for (let i = 0; i < be_battleHistory.length; i++) {
                if (be_hash(be_battleHistory[i].warName || '') % 8 === bucket) ghostsHere++;
            }
            if (ghostsHere > 1) {
                be_state.ghostMorale = -5 * Math.min(ghostsHere - 1, 4);  // -5 to -20
                be_log('system', '[GHOST] The echoes of past battles here haunt your troops. (' + be_state.ghostMorale + ' morale)');
                for (let i = 0; i < B.playerUnits.length; i++) {
                    if (B.playerUnits[i].alive) B.playerUnits[i].morale = clamp(B.playerUnits[i].morale + be_state.ghostMorale, 0, 100);
                }
            }
        } catch(e) {}
    }

    // =================================================================
    // MODIFIER APPLICATION (per-tick composition)
    // =================================================================
    function be_applyAllModifiers(dt) {
        try {
            const B = getB();
            if (!B) return;
            const w = be_weatherMods();
            for (let i = 0; i < B.units.length; i++) {
                const u = B.units[i];
                if (!u.alive) continue;
                // Lazy-init base stats
                if (!u._beBase) {
                    u._beBase = { atk: u.atk, def: u.def, spd: u.spd };
                }
                u._beMods = u._beMods || {};

                // 1. Reset to base
                u.atk = u._beBase.atk;
                u.def = u._beBase.def;
                u.spd = u._beBase.spd;

                // 2. Apply formation modifiers (sets _beMods formation-specific flags)
                if (be_settings.formations) be_applyFormationModifiers(u);

                // 3. Apply weather modifiers
                if (be_settings.weather) {
                    // Ranged accuracy
                    if (u.range > 1) u._beMods.rangedAcc = w.rangedAcc;
                    // Cavalry charge
                    if (u.type === 'light_cavalry') u._beMods.cavChargeMult = (u._beMods.cavChargeMult || 1) * w.cavCharge;
                    // Movement
                    u.spd *= w.moveMult;
                    // Heavy infantry penalty (heat)
                    if (w.heavyInfPenalty && u.type === 'heavy_infantry') u.atk *= w.heavyInfPenalty;
                    // Fatigue multiplier
                    u._beMods.fatigueMult = (u._beMods.fatigueMult || 1) * w.fatigueMult;
                }

                // 4. Apply terrain modifiers
                if (be_settings.terrain) be_applyTerrainModifiers(u);

                // 5. Apply phase modifiers (multiplicative on top)
                if (be_settings.phases) be_applyPhaseModifiers(u);

                // 6. Apply heroic-state modifiers
                if (u._beMods.lastStand) u.def *= u._beMods.lastStand;
                if (u._beMods.berserker) {
                    u.atk *= 1.5;
                    u.fatigue = Math.min(100, u.fatigue + dt * 5);  // ignore fatigue
                    u._beMods.berserkerDur -= dt;
                    if (u._beMods.berserkerDur <= 0) {
                        u._beMods.berserker = 0;
                        u.fatigue = Math.max(0, u.fatigue - 30);  // crash after
                    }
                }
                if (u._beMods.desperateDef) { u.def *= 1.8; u.atk *= 0.5; }
                if (u._beMods.heroicCharge) {
                    u._beMods.cavChargeMult = (u._beMods.cavChargeMult || 1) * 2.0;
                    u._beMods.immuneToChargeMorale = true;
                }
                if (u._beMods.wallAssault) u.atk *= u._beMods.wallAssault;

                // 7. Formation-switch vulnerability window
                if (u._beFormSwitch && u._beFormSwitch > 0) {
                    u._beFormSwitch -= dt;
                    if (u._beFormSwitch <= 0) u._beFormSwitch = 0;
                }

                // 8. Immobile formation: clear any waypoint
                if (u._beMods.immobile && u.waypoint) {
                    u.waypoint = null;
                    u.order = 'idle';
                }

                // 9. Pre-battle morale penalty (routed last time)
                // (applied at battle start — see be_onBattleStart)

                // 10. Wounded squad flag — lower starting HP (applied at start, not here)
            }

            // Extra fatigue from weather/terrain — applied as a side-effect
            // (the engine's tw_moveToward already reduces fatigue; we add a small additional drain
            // for bad weather/marsh/etc. by directly decrementing fatigue for moving units)
            if (be_settings.weather) {
                for (let i = 0; i < B.units.length; i++) {
                    const u = B.units[i];
                    if (!u.alive) continue;
                    if (u.order === 'move' || u.inMeleeWith) {
                        const extra = ((u._beMods.fatigueMult || 1) - 1) * dt * 2.0;
                        if (extra > 0) u.fatigue = Math.max(0, u.fatigue - extra);
                    }
                }
            }
        } catch(e) { err('applyAllModifiers', e); }
    }

    // =================================================================
    // UI: STATUS BAR + PANELS
    // =================================================================
    function be_injectStatusUI() {
        try {
            const B = getB();
            if (!B) return;
            // Find the .tw-wrap container
            const wrap = document.querySelector('.tw-wrap');
            if (!wrap) return;
            if (document.getElementById('be-status-bar')) return;   // already injected
            const topbar = wrap.querySelector('.tw-topbar');
            if (!topbar) return;
            const statusBar = document.createElement('div');
            statusBar.id = 'be-status-bar';
            statusBar.className = 'be-status-bar';
            topbar.parentNode.insertBefore(statusBar, topbar.nextSibling);

            // Settings button
            const settingsBtn = document.createElement('button');
            settingsBtn.className = 'be-settings-btn';
            settingsBtn.textContent = '[GEAR] BE Settings';
            settingsBtn.title = 'Toggle Battle Enhancement subsystems';
            settingsBtn.onclick = be_toggleSettingsPanel;
            const center = wrap.querySelector('.tw-center');
            if (center) {
                center.style.position = 'relative';
                center.appendChild(settingsBtn);
            }
        } catch(e) { err('injectStatusUI', e); }
    }

    function be_updateStatusUI() {
        try {
            const bar = document.getElementById('be-status-bar');
            if (!bar || !be_state) return;
            const B = getB();
            if (!B) return;
            const w = be_weatherMods();
            const p = be_phaseMods();
            const personality = BE_PERSONALITIES[be_state.personality];
            const phaseClass = 'be-phase-' + be_state.phase;
            const navalTag = be_state.naval ? '<span class="be-status-sep">|</span><span class="be-status-item"><span class="be-icon">[SHP]</span><span class="be-label">Naval</span></span>' : '';
            const siegeTag = be_state.siege ? '<span class="be-status-sep">|</span><span class="be-status-item"><span class="be-icon">[CSTL]</span><span class="be-label">Siege Day ' + Math.floor(be_state.siege.day) + '</span></span>' : '';
            const ghostTag = be_state.ghostMorale ? '<span class="be-status-sep">|</span><span class="be-status-item"><span class="be-icon">[GHOST]</span><span class="be-value">' + be_state.ghostMorale + ' mor</span></span>' : '';
            bar.innerHTML =
                '<span class="be-status-item"><span class="be-icon">' + w.icon + '</span><span class="be-label">Weather:</span><span class="be-value">' + w.name + '</span></span>' +
                '<span class="be-status-sep">|</span>' +
                '<span class="be-status-item ' + phaseClass + '"><span class="be-icon">[HRG]</span><span class="be-label">Phase:</span><span class="be-value">' + p.name + '</span></span>' +
                '<span class="be-status-sep">|</span>' +
                '<span class="be-status-item"><span class="be-icon">[CHESS]</span><span class="be-label">Enemy:</span><span class="be-value">' + personality.name + '</span></span>' +
                navalTag + siegeTag + ghostTag;

            // Inject heroic + formation panels into left sidebar
            be_injectLeftPanels();
        } catch(e) { err('updateStatusUI', e); }
    }

    function be_injectLeftPanels() {
        try {
            const B = getB();
            if (!B) return;
            const left = document.getElementById('tw-left');
            if (!left) return;
            // Formation panel
            let formPanel = document.getElementById('be-formation-panel');
            if (!formPanel) {
                formPanel = document.createElement('div');
                formPanel.id = 'be-formation-panel';
                formPanel.className = 'be-formation-panel';
                left.appendChild(formPanel);
            }
            // Heroic panel
            let heroicPanel = document.getElementById('be-heroic-panel');
            if (!heroicPanel) {
                heroicPanel = document.createElement('div');
                heroicPanel.id = 'be-heroic-panel';
                heroicPanel.className = 'be-heroic-panel';
                left.appendChild(heroicPanel);
            }
            // Siege panel
            if (be_state.siege) {
                let siegePanel = document.getElementById('be-siege-panel');
                if (!siegePanel) {
                    siegePanel = document.createElement('div');
                    siegePanel.id = 'be-siege-panel';
                    siegePanel.className = 'be-siege-panel';
                    left.appendChild(siegePanel);
                }
                be_renderSiegePanel(siegePanel);
            }
            // Naval panel
            if (be_state.naval) {
                let navalPanel = document.getElementById('be-naval-panel');
                if (!navalPanel) {
                    navalPanel = document.createElement('div');
                    navalPanel.id = 'be-naval-panel';
                    navalPanel.className = 'be-naval-panel';
                    left.appendChild(navalPanel);
                }
                be_renderNavalPanel(navalPanel);
            }
            // Determine selected player unit
            const sel = B.units.filter(u => B.selected.has(u.id) && u.alive && u.owner === 'player');
            be_renderFormationPanel(formPanel, sel);
            be_renderHeroicPanel(heroicPanel, sel);
        } catch(e) { err('injectLeftPanels', e); }
    }

    function be_renderFormationPanel(panel, sel) {
        try {
            if (sel.length !== 1) {
                panel.innerHTML = '<div class="be-fp-title">[FORM] Formations</div><div style="color:var(--text-muted);font-size:0.8em;">Select a single unit to choose formation.</div>';
                return;
            }
            const u = sel[0];
            let html = '<div class="be-fp-title">[FORM] Formations (' + unitName(u) + ')</div><div class="be-formation-grid">';
            for (let i = 0; i < BE_FORM_ORDER.length; i++) {
                const fid = BE_FORM_ORDER[i];
                const f = BE_FORMATIONS[fid];
                const allowed = be_isFormationAllowed(u.type, fid);
                const active = u.formation === fid;
                html += '<button class="be-form-btn ' + (active ? 'active' : '') + '" ' + (allowed ? '' : 'disabled') +
                    ' onclick="window.be_setFormation(\'' + u.id + '\',\'' + fid + '\')" title="' + (f.desc || '') + '">' +
                    '<span class="be-form-icon">[' + fid.substring(0,4).toUpperCase() + ']</span>' + f.name +
                    '</button>';
            }
            html += '</div>';
            panel.innerHTML = html;
        } catch(e) { err('renderFormationPanel', e); }
    }

    function be_renderHeroicPanel(panel, sel) {
        try {
            const B = getB();
            const speechAvail = !be_state.heroic.speechGiven;
            let html = '<div class="be-hp-title">[HERO] Heroic Actions</div>';
            // Inspiring Speech — always available (once per battle)
            html += '<button class="be-heroic-btn" ' + (speechAvail ? '' : 'disabled') +
                ' onclick="window.be_giveSpeech()" title="Once per battle — all units +20 morale">' +
                '<span class="be-h-icon">[SPEAK]</span>Inspiring Speech' + (speechAvail ? '' : ' (used)') +
                '</button>';
            // If a single unit is selected, show unit-triggerable actions
            if (sel.length === 1) {
                const u = sel[0];
                // Last Stand — only if low HP
                const canLastStand = u.hp / u.maxHp < 0.50 && !be_hasHeroicFired(u.id, 'last_stand');
                html += '<button class="be-heroic-btn" ' + (canLastStand ? '' : 'disabled') +
                    ' onclick="window.be_triggerHeroic(\'last_stand\')" title="' + BE_HEROIC.last_stand.desc + '">' +
                    '<span class="be-h-icon">[SKULL]</span>Last Stand</button>';
                // Heroic Charge — cavalry, not yet used
                const canCharge = u.type === 'light_cavalry' && !be_hasHeroicFired(u.id, 'heroic_charge');
                html += '<button class="be-heroic-btn" ' + (canCharge ? '' : 'disabled') +
                    ' onclick="window.be_triggerHeroic(\'heroic_charge\')" title="' + BE_HEROIC.heroic_charge.desc + '">' +
                    '<span class="be-h-icon">[HORN]</span>Heroic Charge</button>';
                // Desperate Defense
                const canDesp = !be_hasHeroicFired(u.id, 'desperate_defense');
                html += '<button class="be-heroic-btn" ' + (canDesp ? '' : 'disabled') +
                    ' onclick="window.be_triggerHeroic(\'desperate_defense\')" title="' + BE_HEROIC.desperate_defense.desc + '">' +
                    '<span class="be-h-icon">[SHD]</span>Desperate Defense</button>';
            }
            panel.innerHTML = html;
        } catch(e) { err('renderHeroicPanel', e); }
    }

    function be_renderSiegePanel(panel) {
        try {
            const s = be_state.siege;
            let html = '<div class="be-sp-title">[CSTL] Siege Status</div>';
            html += '<div class="be-siege-row"><span>Day:</span><span>' + Math.floor(s.day) + '</span></div>';
            html += '<div class="be-siege-row"><span>Walls:</span><span>' + Math.round(s.wallsHp) + '/' + s.wallsMaxHp + '</span></div>';
            html += '<div class="be-siege-row"><span>Gates:</span><span>' + Math.round(s.gatesHp) + '/' + s.gatesMaxHp + '</span></div>';
            html += '<div class="be-siege-row"><span>Engines:</span><span>' + s.engines.filter(e => e.alive).length + '/' + s.engines.length + '</span></div>';
            html += '<button class="be-heroic-btn" style="background:rgba(60,40,20,0.5);border-color:#8a6a3a;color:#d4af37;" onclick="window.be_siegeNegotiate()">[FLAG] Negotiate Surrender</button>';
            html += '<button class="be-heroic-btn" style="background:rgba(80,30,30,0.5);border-color:#a04040;color:#e0a0a0;margin-top:3px;" onclick="window.be_siegeSally()">[HORN] Force Sortie (enemy)</button>';
            panel.innerHTML = html;
        } catch(e) { err('renderSiegePanel', e); }
    }

    function be_renderNavalPanel(panel) {
        try {
            const n = be_state.navalActions;
            let html = '<div class="be-np-title">[SHP] Naval Actions</div>';
            html += '<button class="be-naval-btn" ' + (n.ramsAvailable > 0 ? '' : 'disabled') + '>[RAM] Ram (' + n.ramsAvailable + ' left)</button>';
            html += '<button class="be-naval-btn" ' + (n.boardingAvailable > 0 ? '' : 'disabled') + '>[SWORD] Board (' + n.boardingAvailable + ' left)</button>';
            html += '<button class="be-naval-btn" ' + (n.fireShipsAvailable > 0 ? '' : 'disabled') + '>[FIRE] Fire Ship (' + n.fireShipsAvailable + ' left)</button>';
            html += '<div style="color:var(--text-muted);font-size:0.8em;margin-top:4px;">Select your ship then right-click an enemy ship to choose action.</div>';
            panel.innerHTML = html;
        } catch(e) { err('renderNavalPanel', e); }
    }

    // =================================================================
    // POPUPS
    // =================================================================
    function be_showPopup(text, kind) {
        try {
            const wrap = document.querySelector('.tw-wrap');
            if (!wrap) return;
            const center = wrap.querySelector('.tw-center');
            if (!center) return;
            const popup = document.createElement('div');
            popup.className = 'be-popup' + (kind === 'bad' ? ' be-popup-bad' : (kind === 'good' ? ' be-popup-good' : ''));
            popup.textContent = text;
            center.appendChild(popup);
            setTimeout(() => { try { popup.remove(); } catch(e){} }, 4000);
        } catch(e) {}
    }

    // =================================================================
    // SETTINGS PANEL
    // =================================================================
    function be_toggleSettingsPanel() {
        try {
            const existing = document.querySelector('.be-settings-modal');
            if (existing) { existing.remove(); return; }
            const center = document.querySelector('.tw-center');
            if (!center) return;
            const modal = document.createElement('div');
            modal.className = 'be-settings-modal';
            let html = '<div class="be-sm-title">BE Subsystems</div>';
            const labels = {
                weather:'Weather', formations:'Adv. Formations', phases:'Battle Phases',
                heroic:'Heroic Actions', terrain:'Terrain Enh.', aftermath:'Aftermath Report',
                naval:'Naval Battles', siege:'Siege Enh.', ai:'AI Enhancement', narrative:'Narrative'
            };
            Object.keys(be_settings).forEach(k => {
                html += '<label><input type="checkbox" ' + (be_settings[k] ? 'checked' : '') +
                    ' onchange="window.be_toggleSetting(\'' + k + '\', this.checked)"> ' + (labels[k] || k) + '</label>';
            });
            modal.innerHTML = html;
            center.appendChild(modal);
        } catch(e) { err('toggleSettings', e); }
    }

    // =================================================================
    // CANVAS OVERLAY (drawn after tw_loop's render)
    // =================================================================
    function be_renderOverlay() {
        try {
            const B = getB();
            if (!B || !B.ctx) return;
            const ctx = B.ctx;
            be_overlayFrame++;

            // Weather tint
            if (be_settings.weather && be_state.weather) {
                const w = BE_WEATHER[be_state.weather.current];
                if (w && w.tint) {
                    ctx.fillStyle = w.tint;
                    ctx.fillRect(0, 0, CW, CH);
                }
                // Weather particles
                if (be_state.weather.current === 'rain') be_drawRain(ctx);
                else if (be_state.weather.current === 'storm') { be_drawRain(ctx, 2); be_drawLightning(ctx); }
                else if (be_state.weather.current === 'snow') be_drawSnow(ctx);
                else if (be_state.weather.current === 'fog') be_drawFog(ctx);
                else if (be_state.weather.current === 'heat') be_drawHeat(ctx);
                // Lightning flash
                if (be_state.lightningFlash && be_state.lightningFlash > 0) {
                    ctx.fillStyle = 'rgba(255,255,255,' + (be_state.lightningFlash * 1.5) + ')';
                    ctx.fillRect(0, 0, CW, CH);
                    be_state.lightningFlash -= 0.016;
                    if (be_state.lightningFlash < 0) be_state.lightningFlash = 0;
                }
            }

            // Terrain enhancement overlays (marshes, roads, bridges, walls)
            be_drawTerrainEnh(ctx);

            // Siege engines
            if (be_settings.siege && be_state.siege) be_drawSiegeEngines(ctx);

            // Heroic-state visual indicators (above units)
            be_drawHeroicIndicators(ctx);

            // Phase-based border tint
            if (be_settings.phases) be_drawPhaseBorder(ctx);
        } catch(e) { err('renderOverlay', e); }
    }

    function be_drawRain(ctx, mult) {
        mult = mult || 1;
        ctx.strokeStyle = 'rgba(180,200,220,0.45)';
        ctx.lineWidth = 1;
        const n = 60 * mult;
        for (let i = 0; i < n; i++) {
            const x = (i * 53 + be_overlayFrame * 4 * mult) % CW;
            const y = (i * 31 + be_overlayFrame * 12 * mult) % CH;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - 2, y + 8);
            ctx.stroke();
        }
    }

    function be_drawSnow(ctx) {
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 50; i++) {
            const x = (i * 67 + Math.sin(be_overlayFrame * 0.02 + i) * 30 + be_overlayFrame * 0.5) % CW;
            const y = (i * 41 + be_overlayFrame * 1.5) % CH;
            ctx.beginPath();
            ctx.arc(x, y, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function be_drawFog(ctx) {
        ctx.fillStyle = 'rgba(220,220,220,0.18)';
        for (let i = 0; i < 8; i++) {
            const x = (i * 137 + be_overlayFrame * 0.3) % CW;
            const y = (i * 89 + Math.sin(be_overlayFrame * 0.01 + i) * 20) % CH;
            ctx.beginPath();
            ctx.arc(x, y, 80, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function be_drawHeat(ctx) {
        // Wavy heat distortion overlay (just a subtle orange tint pulse)
        const a = 0.05 + Math.sin(be_overlayFrame * 0.04) * 0.03;
        ctx.fillStyle = 'rgba(255,160,60,' + a + ')';
        ctx.fillRect(0, 0, CW, CH);
    }

    function be_drawLightning(ctx) {
        // Flicker effect when lightning is near
        if (be_state.lightningFlash && be_state.lightningFlash > 0.2) {
            ctx.strokeStyle = 'rgba(255,255,200,0.8)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            const x = (be_overlayFrame * 173) % CW;
            ctx.moveTo(x, 0);
            let y = 0;
            while (y < CH) {
                const dx = (Math.random() - 0.5) * 30;
                y += 20 + Math.random() * 20;
                ctx.lineTo(x + dx, y);
            }
            ctx.stroke();
        }
    }

    function be_drawTerrainEnh(ctx) {
        try {
            const B = getB();
            if (!B || !B.terrain) return;
            // Marshes
            if (B.terrain.marshes) {
                for (let i = 0; i < B.terrain.marshes.length; i++) {
                    const m = B.terrain.marshes[i];
                    ctx.fillStyle = 'rgba(80,80,60,0.5)';
                    ctx.beginPath();
                    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = 'rgba(120,120,80,0.4)';
                    ctx.beginPath();
                    ctx.arc(m.x - m.r * 0.3, m.y - m.r * 0.2, m.r * 0.6, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            // Roads
            if (B.terrain.roads) {
                for (let i = 0; i < B.terrain.roads.length; i++) {
                    const r = B.terrain.roads[i];
                    ctx.strokeStyle = 'rgba(168,144,112,0.6)';
                    ctx.lineWidth = 5;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    for (let k = 0; k < r.pts.length; k++) {
                        const p = r.pts[k];
                        if (k === 0) ctx.moveTo(p.x, p.y);
                        else ctx.lineTo(p.x, p.y);
                    }
                    ctx.stroke();
                    ctx.lineWidth = 1;
                }
            }
            // Bridges
            if (B.terrain.bridges) {
                for (let i = 0; i < B.terrain.bridges.length; i++) {
                    const b = B.terrain.bridges[i];
                    ctx.fillStyle = 'rgba(122,90,58,0.8)';
                    ctx.fillRect(b.x - 22, b.y - 6, 44, 12);
                    ctx.strokeStyle = 'rgba(60,40,20,0.9)';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(b.x - 22, b.y - 6, 44, 12);
                }
            }
            // Walls (siege)
            if (B.terrain.walls) {
                for (let i = 0; i < B.terrain.walls.length; i++) {
                    const w = B.terrain.walls[i];
                    ctx.fillStyle = 'rgba(102,102,102,0.95)';
                    ctx.fillRect(0, w.y1 - 5, CW, 10);
                    ctx.fillStyle = 'rgba(60,60,60,0.9)';
                    ctx.fillRect(0, w.y1 - 5, CW, 2);
                    // Crenellations
                    ctx.fillStyle = 'rgba(102,102,102,0.95)';
                    for (let x = 0; x < CW; x += 20) {
                        ctx.fillRect(x, w.y1 - 10, 10, 5);
                    }
                    // HP bar above walls
                    if (be_state.siege) {
                        const hpPct = be_state.siege.wallsHp / be_state.siege.wallsMaxHp;
                        ctx.fillStyle = 'rgba(0,0,0,0.6)';
                        ctx.fillRect(0, w.y1 - 18, CW, 4);
                        ctx.fillStyle = hpPct > 0.5 ? '#4a8' : (hpPct > 0.25 ? '#d4af37' : '#a44');
                        ctx.fillRect(0, w.y1 - 18, CW * hpPct, 4);
                    }
                }
            }
        } catch(e) {}
    }

    function be_drawSiegeEngines(ctx) {
        try {
            if (!be_state.siege) return;
            for (let i = 0; i < be_state.siege.engines.length; i++) {
                const e = be_state.siege.engines[i];
                if (!e.alive) continue;
                ctx.fillStyle = 'rgba(120,80,40,0.85)';
                ctx.fillRect(e.x - 12, e.y - 12, 24, 24);
                ctx.strokeStyle = 'rgba(60,40,20,0.9)';
                ctx.lineWidth = 1;
                ctx.strokeRect(e.x - 12, e.y - 12, 24, 24);
                ctx.fillStyle = '#ffe6a8';
                ctx.font = 'bold 12px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(e.icon, e.x, e.y + 4);
                // HP bar
                const hpPct = e.hp / e.maxHp;
                ctx.fillStyle = 'rgba(0,0,0,0.6)';
                ctx.fillRect(e.x - 12, e.y - 18, 24, 3);
                ctx.fillStyle = hpPct > 0.5 ? '#4a8' : (hpPct > 0.25 ? '#d4af37' : '#a44');
                ctx.fillRect(e.x - 12, e.y - 18, 24 * hpPct, 3);
            }
        } catch(e) {}
    }

    function be_drawHeroicIndicators(ctx) {
        try {
            const B = getB();
            if (!B) return;
            for (let i = 0; i < B.units.length; i++) {
                const u = B.units[i];
                if (!u.alive) continue;
                if (!u._beMods) continue;
                let glow = null;
                if (u._beMods.lastStand) glow = '#ffe080';
                else if (u._beMods.berserker) glow = '#ff6040';
                else if (u._beMods.heroicCharge) glow = '#80c0ff';
                else if (u._beMods.desperateDef) glow = '#80ff80';
                if (glow) {
                    ctx.strokeStyle = glow;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(u.x, u.y, u.radius + 8 + Math.sin(be_overlayFrame * 0.15) * 2, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.lineWidth = 1;
                }
            }
        } catch(e) {}
    }

    function be_drawPhaseBorder(ctx) {
        try {
            const phase = be_state.phase;
            let color = null;
            if (phase === 'climax') color = 'rgba(255,100,60,0.5)';
            else if (phase === 'turning') color = 'rgba(220,140,40,0.4)';
            else if (phase === 'endgame') color = 'rgba(160,160,160,0.4)';
            if (color) {
                ctx.strokeStyle = color;
                ctx.lineWidth = 4;
                ctx.strokeRect(2, 2, CW - 4, CH - 4);
                ctx.lineWidth = 1;
            }
        } catch(e) {}
    }

    // =================================================================
    // AFTERMATH REPORT (replaces standard outcome HTML)
    // =================================================================
    function be_renderAftermathReport() {
        try {
            const B = getB();
            if (!B || !B.outcomeHost) return;
            const cas = be_computeCasualties();
            be_state.aftermath = cas;
            const narrative = be_generateNarrative();
            be_state.narrative = narrative;
            be_saveNarrativeToChronicle(narrative);
            // Apply aftermath effects (wounded/dead in barracks)
            if (be_settings.aftermath) be_applyAftermath();

            // Capture list for ransom/recruit
            const captures = cas.enemy.captured || [];
            be_state.aftermath.captures = captures;

            const outcome = B.outcome || 'retreat';
            const outcomeClass = outcome;
            const label = outcome === 'victory' ? 'VICTORY' : (outcome === 'defeat' ? 'DEFEAT' : 'RETREAT');
            const war = gameData.wars[B.warId];
            const kingdomName = gameState.kingdomName || 'Your Realm';

            // Loot computation
            let goldLoot = 0, prestigeLoot = 0, prisoners = 0;
            if (outcome === 'victory') {
                goldLoot = 50 + cas.enemy.dead.length * 15 + captures.length * 25;
                prestigeLoot = 30 + Math.floor(cas.enemy.dead.length * 3);
                prisoners = captures.length;
                if (war) war.playerScore = (war.playerScore || 0) + 30;
            } else if (outcome === 'defeat') {
                goldLoot = -20;
                prestigeLoot = -15;
                if (war) war.enemyScore = (war.enemyScore || 0) + 30;
            } else {
                goldLoot = -5;
                prestigeLoot = -5;
                if (war) war.enemyScore = (war.enemyScore || 0) + 10;
            }
            // Apply loot
            if (typeof updatePlayerResource === 'function' && goldLoot !== 0) updatePlayerResource('gold', goldLoot, false);
            if (typeof updatePlayerResource === 'function' && prestigeLoot !== 0) updatePlayerResource('prestige', prestigeLoot, false);

            // Build forces table
            const pTotal = B.playerUnits.length, eTotal = B.enemyUnits.length;
            const pSurv = cas.player.survived.length, eSurv = cas.enemy.survived.length;

            let html = '<div class="tw-outcome be-outcome ' + outcomeClass + '">';
            html += '<h2 class="' + outcomeClass + '">[' + (outcome === 'victory' ? '[SWD]' : (outcome === 'defeat' ? '[SKULL]' : '[FLAG]')) + '] ' + label + '</h2>';
            html += '<div class="be-narrative">' + narrative + '</div>';

            html += '<div class="be-section"><div class="be-section-title">Forces</div>';
            html += '<table><tr><th>Side</th><th>Start</th><th>Survived</th><th>Dead</th><th>Wounded</th><th>Routed</th></tr>';
            html += '<tr><td>' + kingdomName + '</td><td>' + pTotal + '</td><td style="color:#8d8;">' + pSurv + '</td><td style="color:#a44;">' + cas.player.dead.length + '</td><td style="color:#d4af37;">' + cas.player.wounded.length + '</td><td style="color:#e08040;">' + cas.player.routed.length + '</td></tr>';
            html += '<tr><td>Enemy</td><td>' + eTotal + '</td><td style="color:#8d8;">' + eSurv + '</td><td style="color:#a44;">' + cas.enemy.dead.length + '</td><td style="color:#d4af37;">' + cas.enemy.wounded.length + '</td><td style="color:#e08040;">' + cas.enemy.routed.length + '</td></tr>';
            html += '</table></div>';

            // Casualty detail table
            html += '<div class="be-section"><div class="be-section-title">Casualty Detail</div>';
            html += '<table><tr><th>Unit</th><th>Side</th><th>Type</th><th>Fate</th></tr>';
            const allUnits = B.playerUnits.concat(B.enemyUnits);
            for (let i = 0; i < allUnits.length; i++) {
                const u = allUnits[i];
                const cls = be_classifyUnit(u);
                let rowClass = '';
                if (cls === 'dead') rowClass = 'be-dead';
                else if (cls === 'wounded') rowClass = 'be-wounded';
                else if (cls === 'routed') rowClass = 'be-routed';
                let utName = u.type;
                try { if (typeof UNIT_TYPES !== 'undefined' && UNIT_TYPES[u.type]) utName = UNIT_TYPES[u.type].name; } catch(e) {}
                html += '<tr class="' + rowClass + '"><td>' + unitName(u) + '</td><td>' + (u.owner === 'player' ? kingdomName : 'Enemy') + '</td><td>' + utName + '</td><td>' + cls + '</td></tr>';
            }
            html += '</table></div>';

            // Loot
            html += '<div class="be-section"><div class="be-section-title">Loot & Consequences</div>';
            html += '<div class="be-loot">';
            html += '<span class="be-loot-pill">[GOLD] ' + (goldLoot >= 0 ? '+' : '') + goldLoot + ' gold</span>';
            html += '<span class="be-loot-pill">[STAR] ' + (prestigeLoot >= 0 ? '+' : '') + prestigeLoot + ' prestige</span>';
            if (prisoners > 0) html += '<span class="be-loot-pill">[PRIS] ' + prisoners + ' prisoners</span>';
            if (be_state.siege && be_state.surrendered) html += '<span class="be-loot-pill">[FLAG] Garrison Surrendered</span>';
            if (be_state.naval) html += '<span class="be-loot-pill">[SHP] Naval Engagement</span>';
            html += '</div></div>';

            // Captured units — ransom/recruit/execute
            if (captures.length > 0) {
                html += '<div class="be-section"><div class="be-section-title">Captured Enemy Units</div><div class="be-captured">';
                for (let i = 0; i < captures.length; i++) {
                    const c = captures[i];
                    let utName = c.type;
                    try { if (typeof UNIT_TYPES !== 'undefined' && UNIT_TYPES[c.type]) utName = UNIT_TYPES[c.type].name; } catch(e) {}
                    html += '<div class="be-captured-row"><span>[PRIS] ' + unitName(c) + ' (' + utName + ')</span><span>' +
                        '<button onclick="window.be_ransomChoice(' + i + ',\'ransom\')">Ransom</button>' +
                        '<button onclick="window.be_ransomChoice(' + i + ',\'recruit\')">Recruit</button>' +
                        '<button onclick="window.be_ransomChoice(' + i + ',\'execute\')">Execute</button>' +
                        '</span></div>';
                }
                html += '</div></div>';
            }

            // Notable actions
            if (be_state.notableActions.length > 0) {
                html += '<div class="be-section"><div class="be-section-title">Notable Actions</div><div style="font-size:0.85em;">';
                for (let i = 0; i < be_state.notableActions.length; i++) {
                    const n = be_state.notableActions[i];
                    html += '<div style="padding:2px 0;">' + (i+1) + '. [' + n.kind.toUpperCase() + '] ' + n.action + (n.unit ? ' — ' + n.unit : '') + ' (' + n.side + ')</div>';
                }
                html += '</div></div>';
            }

            // Commander performance
            html += '<div class="be-section"><div class="be-section-title">Commander Performance</div>';
            html += '<div style="font-size:0.85em;">';
            html += '<div>[CHESS] Enemy Commander: <strong style="color:#e08080;">' + BE_PERSONALITIES[be_state.personality].name + '</strong> — ' + BE_PERSONALITIES[be_state.personality].desc + '</div>';
            const xpGained = outcome === 'victory' ? 25 : (outcome === 'defeat' ? 8 : 12);
            html += '<div>[STAR] Your Commander: +' + xpGained + ' XP from this engagement.</div>';
            html += '</div></div>';

            html += '<div class="be-actions"><button onclick="window.tw_endTacticalBattle()">Close Battle</button></div>';
            html += '</div>';

            B.outcomeHost.innerHTML = html;
            be_lastReportHTML = html;
        } catch(e) { err('renderAftermathReport', e); }
    }

    function be_viewReport() {
        try {
            if (!be_lastReportHTML) return;
            const B = getB();
            // If a battle is active, render to its outcome host; otherwise open a modal
            if (B && B.outcomeHost) {
                B.outcomeHost.innerHTML = be_lastReportHTML;
            } else {
                const overlay = document.createElement('div');
                overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;';
                overlay.innerHTML = '<div style="background:#1a1a1a;padding:20px;border-radius:6px;max-width:680px;max-height:80vh;overflow-y:auto;border:2px solid var(--accent-color);">' + be_lastReportHTML + '<div style="text-align:center;margin-top:14px;"><button onclick="this.parentNode.parentNode.parentNode.remove()" style="padding:8px 20px;background:var(--accent-color);color:#1a1a1a;border:none;border-radius:3px;cursor:pointer;font-family:var(--font-heading);">Close</button></div></div>';
                document.body.appendChild(overlay);
            }
        } catch(e) { err('viewReport', e); }
    }

    // =================================================================
    // BATTLE LIFECYCLE HOOKS
    // =================================================================
    function be_onBattleStart(warId) {
        try {
            const B = getB();
            if (!B) return;
            const war = gameData.wars[warId];
            be_state = {
                battleTime: 0,
                weather: null,
                phase: 'deployment',
                personality: 'balanced',
                heroic: null,
                siege: null,
                naval: false,
                navalActions: null,
                ghostMorale: 0,
                lightningFlash: 0,
                notableActions: [],
                log: [],
                surrendered: false,
                aftermath: null,
                narrative: '',
            };
            // Initialize subsystems (each guarded by settings)
            if (be_settings.weather) be_initWeather();
            if (be_settings.phases) be_state.phase = 'deployment';
            if (be_settings.heroic) be_initHeroic();
            if (be_settings.ai) be_initAI();
            if (be_settings.terrain) be_enhanceTerrain();
            if (be_settings.siege && war && be_isSiege(war)) be_setupSiege(war);
            if (be_settings.naval && war && !be_state.siege && be_isNavalBattle(war)) be_setupNaval(war);

            // Apply pre-battle morale penalties (routed last time, wounded flag, ghost morale)
            be_applyPreBattlePenalties();
            be_applyGhostMorale();

            be_injectStatusUI();
            be_log('system', '[BE] Advanced battle systems active.');
            be_log('system', '[BE] Subsystems: weather=' + (be_settings.weather?'ON':'OFF') +
                ', formations=' + (be_settings.formations?'ON':'OFF') +
                ', phases=' + (be_settings.phases?'ON':'OFF') +
                ', heroic=' + (be_settings.heroic?'ON':'OFF') +
                ', terrain=' + (be_settings.terrain?'ON':'OFF') +
                ', aftermath=' + (be_settings.aftermath?'ON':'OFF') +
                ', naval=' + (be_settings.naval?'ON':'OFF') +
                ', siege=' + (be_settings.siege?'ON':'OFF') +
                ', ai=' + (be_settings.ai?'ON':'OFF') +
                ', narrative=' + (be_settings.narrative?'ON':'OFF') + '.');
        } catch(e) { err('onBattleStart', e); }
    }

    function be_applyPreBattlePenalties() {
        try {
            const B = getB();
            if (!B) return;
            const barracks = gameState.barracks;
            if (!barracks || !barracks.squads) return;
            for (let i = 0; i < B.playerUnits.length; i++) {
                const u = B.playerUnits[i];
                const sqId = u.id.replace(/^p_/, '');
                const sq = barracks.squads.find(s => s.id === sqId);
                if (sq) {
                    if (sq.moralePenalty) {
                        u.morale = clamp(u.morale - 20, 0, 100);
                        be_log('system', unitName(u) + ' suffers -20 morale from previous rout.');
                        // Clear the flag
                        sq.moralePenalty = false;
                    }
                    if (sq.wounded) {
                        u.maxHp = Math.round(u.maxHp * 0.6);
                        u.hp = u.maxHp;
                        u._beWoundedStart = true;
                        be_log('system', unitName(u) + ' fights while wounded (-40% HP).');
                    }
                }
            }
        } catch(e) { err('preBattlePenalties', e); }
    }

    function be_onBattleEnd() {
        try {
            if (!be_state) return;
            const B = getB();
            if (!B) return;
            // Only generate narrative + aftermath if battle was realtime (not just deploy cancelled)
            if (B.phase === 'ended' && B.outcome) {
                if (be_settings.aftermath) {
                    be_renderAftermathReport();
                } else if (be_settings.narrative) {
                    const narrative = be_generateNarrative();
                    be_saveNarrativeToChronicle(narrative);
                }
            }
            // State cleanup is deferred — we leave be_state intact until next battle starts
            // so be_viewReport() can re-open the report
        } catch(e) { err('onBattleEnd', e); }
    }

    // =================================================================
    // MAIN LOOP
    // =================================================================
    function be_loop(now) {
        be_raf = requestAnimationFrame(be_loop);
        try {
            const B = getB();
            if (!B || !be_state) return;
            const dt = Math.min(0.05, (now - be_lastTime) / 1000);
            be_lastTime = now;
            be_state.battleTime = B.battleTime;

            if (B.phase === 'realtime' && !B.paused) {
                const sim = dt * B.speed;
                if (be_settings.weather) safe(() => be_weatherTick(sim), 'weatherTick');
                if (be_settings.phases) safe(() => be_phaseTick(sim), 'phaseTick');
                if (be_settings.formations || be_settings.weather || be_settings.terrain || be_settings.phases) {
                    safe(() => be_applyAllModifiers(sim), 'applyAllModifiers');
                }
                if (be_settings.heroic) safe(() => be_checkHeroicTriggers(sim), 'heroicTriggers');
                if (be_settings.ai) safe(() => be_aiTick(sim), 'aiTick');
                if (be_state.naval) safe(() => be_navalTick(sim), 'navalTick');
                if (be_state.siege) safe(() => be_siegeTick(sim), 'siegeTick');
            }
            // Render overlay every frame (so weather/phase visuals update even when paused)
            safe(() => be_renderOverlay(), 'renderOverlay');
            // UI updates throttled to ~7Hz
            be_uiTimer += dt;
            if (be_uiTimer > 0.14) {
                be_uiTimer = 0;
                safe(() => be_updateStatusUI(), 'updateStatusUI');
            }
        } catch(e) { err('loop', e); }
    }

    // =================================================================
    // HOOK INSTALLATION
    // =================================================================
    function be_installHooks() {
        // 1. initiateBattleSimulation — call be_onBattleStart 30ms after original
        const origInit = window.initiateBattleSimulation;
        if (origInit && !origInit._beWrapped) {
            const wrapped = function(warId) {
                const r = origInit.apply(this, arguments);
                setTimeout(() => safe(() => be_onBattleStart(warId), 'onBattleStart'), 30);
                return r;
            };
            wrapped._beWrapped = true;
            window.initiateBattleSimulation = wrapped;
        }

        // 2. tw_endTacticalBattle — call be_onBattleEnd BEFORE original cleanup
        const origEnd = window.tw_endTacticalBattle;
        if (origEnd && !origEnd._beWrapped) {
            const wrapped = function() {
                safe(() => be_onBattleEnd(), 'onBattleEnd');
                return origEnd.apply(this, arguments);
            };
            wrapped._beWrapped = true;
            window.tw_endTacticalBattle = wrapped;
        }

        // 3. tw_cycleFormation — extended formation list with type filtering
        const origCycle = window.tw_cycleFormation;
        if (origCycle && !origCycle._beWrapped) {
            const wrapped = function() {
                if (be_settings.formations && be_state) {
                    return be_cycleFormationEnhanced();
                }
                return origCycle.apply(this, arguments);
            };
            wrapped._beWrapped = true;
            window.tw_cycleFormation = wrapped;
        }

        // 4. Hook progressTime to recover wounded squads
        if (typeof progressTime === 'function' && !progressTime._beWrapped) {
            const origPT = progressTime;
            const wrapped = function() {
                const r = origPT.apply(this, arguments);
                safe(() => be_recoverWounded(), 'recoverWounded');
                return r;
            };
            wrapped._beWrapped = true;
            // Replace global progressTime (note: this works because progressTime is global)
            try {
                // Find and replace in the same scope (it may be re-assigned elsewhere)
                if (typeof window.progressTime === 'function') {
                    window.progressTime = wrapped;
                }
            } catch(e) {}
            // Also expose on window for safety
            try { window.progressTime = wrapped; } catch(e) {}
        }
    }

    // =================================================================
    // INIT
    // =================================================================
    function be_init() {
        be_injectCSS();
        be_installHooks();
        be_lastTime = performance.now();
        be_raf = requestAnimationFrame(be_loop);
        log('Advanced Battle Enhancements module loaded. Subsystems: weather, formations, phases, heroic, terrain, aftermath, naval, siege, AI, narrative.');
    }

    // Run init
    try {
        be_init();
    } catch(e) { err('init', e); }

    // =================================================================
    // PUBLIC API
    // =================================================================
    window.be_setFormation = be_setFormation;
    window.be_triggerHeroic = function(actionId) {
        try {
            const B = getB();
            if (!B) return false;
            // Use first selected player unit if action requires a unit
            const sel = B.units.filter(u => B.selected.has(u.id) && u.alive && u.owner === 'player');
            const u = sel.length > 0 ? sel[0] : null;
            return be_triggerHeroic(actionId, u);
        } catch(e) { err('triggerHeroic API', e); return false; }
    };
    window.be_giveSpeech = be_inspiringSpeech;
    window.be_siegeSally = be_siegeSally;
    window.be_siegeNegotiate = be_siegeNegotiate;
    window.be_navalRam = be_navalRam;
    window.be_navalBoard = be_navalBoard;
    window.be_navalFireShip = be_navalFireShip;
    window.be_ransomChoice = be_ransomChoice;
    window.be_toggleSetting = function(name, value) {
        if (name in be_settings) {
            be_settings[name] = !!value;
            log('Subsystem "' + name + '" ' + (be_settings[name] ? 'ENABLED' : 'DISABLED'));
        }
    };
    window.be_getSettings = function() { return Object.assign({}, be_settings); };
    window.be_getState = function() { return be_state; };
    window.be_viewReport = be_viewReport;
    window.be_getBattleHistory = function() { return be_battleHistory.slice(); };
})();
