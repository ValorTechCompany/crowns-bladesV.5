// ===== TASK 12-a: WORLD BUILDER TOOL =====
// ===================================================================
// A creative mode where the user can design their own world from scratch:
// place kingdoms, create noble houses, build castles, station troops,
// define terrain, and set up the starting situation.
//
// Single self-contained IIFE. All functions prefixed `wb_`.
// Hooks into generateRealmMap, setupMainGameUI, polish_showMainMenu.
// Injects CSS + HTML overlays. Stores custom world in wb_state and
// localStorage. "Play This World" applies the design to the live game.
// ===================================================================
(function () {
    'use strict';
    if (window.__wb_installed) return;
    window.__wb_installed = true;

    const WB_VERSION = '1.0.0';
    const WB_LOG = '[WORLD-BUILDER]';
    const LS_KEY = 'cb_world_builder_v1';

    // ---------- tiny helpers ----------
    function log() { try { console.log.apply(console, [WB_LOG].concat(Array.prototype.slice.call(arguments))); } catch (e) {} }
    function err(ctx, e) { try { console.error(WB_LOG, ctx, e); } catch (x) {} }
    function $(sel, root) { try { return (root || document).querySelector(sel); } catch (e) { return null; } }
    function $$(sel, root) { try { return Array.from((root || document).querySelectorAll(sel)); } catch (e) { return []; } }
    function el(tag, cls, html) {
        const e = document.createElement(tag || 'div');
        if (cls) e.className = cls;
        if (html != null) e.innerHTML = html;
        return e;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    function uid(p) { return (p || 'wb_') + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function rand(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }

    // ---------- safe accessors for the live game state ----------
    function getMapState() { try { return typeof mapState !== 'undefined' ? mapState : null; } catch (e) { return null; } }
    function getGameData() { try { return typeof gameData !== 'undefined' ? gameData : null; } catch (e) { return null; } }
    function getGameState() { try { return typeof gameState !== 'undefined' ? gameState : null; } catch (e) { return null; } }
    function getSetupState() { try { return typeof setupState !== 'undefined' ? setupState : null; } catch (e) { return null; } }
    function getMapCols() {
        try {
            // Prefer MAP2_COLS (ap2 module's 20x15 grid) if defined
            if (typeof MAP2_COLS !== 'undefined') return MAP2_COLS;
            if (typeof MAP_COLS !== 'undefined') return MAP_COLS;
        } catch (e) {}
        // Derive from provinces
        try {
            const ms = getMapState();
            if (ms && ms.provinces && ms.provinces.length) {
                return Math.max.apply(null, ms.provinces.map(p => p.col)) + 1;
            }
        } catch (e) {}
        return 8;
    }
    function getMapRows() {
        try {
            if (typeof MAP2_ROWS !== 'undefined') return MAP2_ROWS;
            if (typeof MAP_ROWS !== 'undefined') return MAP_ROWS;
        } catch (e) {}
        try {
            const ms = getMapState();
            if (ms && ms.provinces && ms.provinces.length) {
                return Math.max.apply(null, ms.provinces.map(p => p.row)) + 1;
            }
        } catch (e) {}
        return 6;
    }
    function getTerrainTypes() { try { return (typeof TERRAIN_TYPES !== 'undefined') ? TERRAIN_TYPES : null; } catch (e) { return null; } }
    function getRealmColors() { try { return (typeof REALM_COLORS !== 'undefined') ? REALM_COLORS : null; } catch (e) { return null; } }
    function getBuildingTypes() { try { return (typeof BUILDING_TYPES !== 'undefined') ? BUILDING_TYPES : []; } catch (e) { return []; } }
    function getUnitTypes() { try { return (typeof UNIT_TYPES !== 'undefined') ? UNIT_TYPES : {}; } catch (e) { return {}; } }
    function safeAddNotif(type, title, msg) { try { if (typeof addNotification === 'function') addNotification(type, title, msg); } catch (e) {} }
    function safeRenderMap() { try { if (typeof renderRealmMap === 'function') renderRealmMap(); } catch (e) {} }

    // ---------- World Builder state ----------
    const wb_state = {
        // tool state
        tool: 'terrain',            // terrain | settlement | river | trade | properties | castle | building | unit | character | kingdom_paint | select
        brushSize: 1,               // 1 | 3 | 5
        terrainPalette: 'plains',
        settlementType: 'village',
        castleType: 'stone_keep',
        buildingType: 'market',
        specialStructure: 'great_wall',
        unitType: 'heavy_infantry',
        unitCount: 15,
        unitName: '',
        selectedKingdomForPaint: null,  // kingdom id; when set + tool=='kingdom_paint', clicking assigns provinces
        characterPreset: 'commander',
        housePreset: 'great',
        kingdomPreset: 'minor',

        // history (undo/redo)
        history: [],
        historyIndex: -1,

        // custom content
        customKingdoms: {},          // id -> { id, name, color, gov, culture, religion, rulerId, gold, prestige, manpower, banner, provinces[], capitalId, faithId }
        customHouses: {},            // id -> { id, name, dynasty, motto, lore, banner, headId, provinces[], traits[], stats, relationType, relationTargetId }
        customArmies: [],            // { id, owner, provinceId, name, type, strength, commanderId, banner }
        customCharacters: {},        // id -> { id, name, title, portraitSeed, stats, traits, court, relations, description }
        customRelations: { diplo: [], chars: [], wars: [] },
        rivers: [],                  // [provinceId, ...]
        tradeRoutes: [],             // [{from, to}, ...]
        specialStructures: [],       // [{type, provinceId, ...}]
        provinceMeta: {},            // provinceId -> { population, development, resources, culture, religion, stability, prosperity, tradeValue, settlementType, isCapital, coastal, faithId, customName, buildings, castleType }

        // current scenario
        scenarioName: 'My Custom World',
        hasCustomWorld: false,

        // overlay state
        overlayVisible: false,
        activePanel: 'map',          // map | kingdoms | houses | buildings | units | characters | relations | scenarios | saveLoad
        selectedProvinceId: null,
        tradeRouteStart: null,
        isDragging: false,
    };

    // ---------- extended terrain palette (includes WB-only types) ----------
    const WB_TERRAIN = {
        plains:        { name: 'Plains',         color: '#5a7a3a', defMod: 0,    income: 8 },
        forest:        { name: 'Forest',         color: '#3a5a3a', defMod: 0.15, income: 5 },
        hills:         { name: 'Hills',          color: '#7a6a4a', defMod: 0.25, income: 4 },
        mountains:     { name: 'Mountains',      color: '#6a6a7a', defMod: 0.40, income: 2 },
        coast:         { name: 'Coast',          color: '#3a5a7a', defMod: 0.05, income: 10 },
        desert:        { name: 'Desert',         color: '#a08a5a', defMod: -0.10, income: 3 },
        swamp:         { name: 'Swamp',          color: '#4a4a2a', defMod: 0.20, income: 2 },
        sea:           { name: 'Sea',            color: '#1f3a5f', defMod: 0.50, income: 0 },
        river_crossing:{ name: 'River Crossing', color: '#3a6a8a', defMod: 0.10, income: 6 },
        mountain_pass: { name: 'Mountain Pass',  color: '#8a7a8a', defMod: 0.30, income: 3 },
    };
    const WB_TERRAIN_ORDER = ['plains','forest','hills','mountains','coast','desert','swamp','sea','river_crossing','mountain_pass'];

    const WB_SETTLEMENTS = {
        village:    { name: 'Village',    icon: '🏘', garrison: 5,  dev: 1, income: 2 },
        town:       { name: 'Town',       icon: '🏠', garrison: 15, dev: 3, income: 6 },
        city:       { name: 'City',       icon: '🏰', garrison: 30, dev: 5, income: 12 },
        capital:    { name: 'Capital',    icon: '👑', garrison: 50, dev: 7, income: 18 },
        fortress:   { name: 'Fortress',   icon: '🛡', garrison: 80, dev: 3, income: 4 },
        port:       { name: 'Port',       icon: '⚓', garrison: 10, dev: 4, income: 10 },
        monastery:  { name: 'Monastery',  icon: '⛪', garrison: 8,  dev: 2, income: 5 },
    };

    const WB_CASTLES = {
        motte_bailey:    { name: 'Motte & Bailey',    garrison: 30,  defense: 0.10, cost: 100,  icon: '🛡' },
        stone_keep:      { name: 'Stone Keep',        garrison: 60,  defense: 0.25, cost: 250,  icon: '🏰' },
        concentric:      { name: 'Concentric Castle', garrison: 120, defense: 0.45, cost: 500,  icon: '🏯' },
        star_fort:       { name: 'Star Fort',         garrison: 200, defense: 0.60, cost: 800,  icon: '✦' },
    };

    const WB_SPECIAL_STRUCTURES = {
        great_wall:  { name: 'Great Wall',   icon: '🧱', desc: 'Defensive line across provinces (+30% def)' },
        royal_road:  { name: 'Royal Road',   icon: '🛣', desc: 'Connects provinces, +movement' },
        trade_post:  { name: 'Trade Post',   icon: '💰', desc: 'Economic hub (+8 income)' },
        temple:      { name: 'Temple',       icon: '⛩', desc: 'Religious center (+5 faith)' },
        university:  { name: 'University',   icon: '📜', desc: 'Research hub (+0.3x research)' },
        port_hub:    { name: 'Port Hub',     icon: '⛴', desc: 'Naval hub (+10 income if coastal)' },
    };

    const WB_KINGDOM_PRESETS = {
        great_empire:     { name: 'Great Empire',          gov: 'Empire',     minProvs: 10, gold: 2000, prestige: 800, manpower: 8000, culture: 'Imperial',  religion: 'Sunfire' },
        minor_kingdom:    { name: 'Minor Kingdom',         gov: 'Kingdom',    minProvs: 4,  gold: 600,  prestige: 200, manpower: 2500, culture: 'Feudal',    religion: 'Sunfire' },
        city_state:       { name: 'City State',            gov: 'Republic',   minProvs: 1,  gold: 1000, prestige: 150, manpower: 1000, culture: 'Urban',     religion: 'Sunfire' },
        tribal_confed:    { name: 'Tribal Confederation',  gov: 'Tribal',     minProvs: 4,  gold: 300,  prestige: 100, manpower: 4000, culture: 'Tribal',    religion: 'Ancestor' },
        religious_state:  { name: 'Religious State',       gov: 'Theocracy',  minProvs: 1,  gold: 500,  prestige: 400, manpower: 1200, culture: 'Clergy',    religion: 'Sunfire' },
        mercenary_state:  { name: 'Mercenary State',       gov: 'Republic',   minProvs: 1,  gold: 1500, prestige: 100, manpower: 3000, culture: 'Cosmo',     religion: 'Secular' },
        pirate_haven:     { name: 'Pirate Haven',          gov: 'Tribal',     minProvs: 1,  gold: 800,  prestige: 50,  manpower: 1500, culture: 'Coastal',   religion: 'Secular' },
    };

    const WB_HOUSE_PRESETS = {
        great:       { name: 'Great House',      minProvs: 3, stats: { dip: 7, mar: 7, ste: 7, int: 6, lrn: 6 }, traitPool: ['Just','Brave','Diligent','Gregarious'] },
        minor:       { name: 'Minor House',      minProvs: 1, stats: { dip: 4, mar: 4, ste: 5, int: 4, lrn: 4 }, traitPool: ['Loyal','Administrator'] },
        fallen:      { name: 'Fallen House',     minProvs: 1, stats: { dip: 5, mar: 5, ste: 3, int: 6, lrn: 5 }, traitPool: ['Proud','Cynical'], note: 'Once great, now reduced — claims on lost land.' },
        upstart:     { name: 'Upstart House',    minProvs: 1, stats: { dip: 5, mar: 6, ste: 5, int: 5, lrn: 4 }, traitPool: ['Ambitious','Brave'], note: 'Newly risen and ambitious.' },
        religious:   { name: 'Religious House',  minProvs: 1, stats: { dip: 5, mar: 3, ste: 5, int: 5, lrn: 8 }, traitPool: ['Zealous','Scholar'], note: 'Pious, holds temple lands.' },
    };

    const WB_CHARACTER_PRESETS = {
        commander:    { name: 'Great Commander',    title: 'Marshal',    stats: { dip: 4, mar: 9, ste: 5, int: 4, lrn: 3 }, traitPool: ['Brave','Aggressive Commander','Cautious'] },
        advisor:      { name: 'Scheming Advisor',   title: 'Chancellor', stats: { dip: 6, mar: 3, ste: 5, int: 9, lrn: 5 }, traitPool: ['Deceitful','Spymaster','Patient'] },
        priest:       { name: 'Pious Priest',       title: 'Bishop',     stats: { dip: 5, mar: 2, ste: 5, int: 5, lrn: 9 }, traitPool: ['Zealous','Scholar','Kind'] },
        merchant:     { name: 'Wealthy Merchant',   title: 'Guildmaster',stats: { dip: 6, mar: 3, ste: 9, int: 6, lrn: 5 }, traitPool: ['Diligent','Administrator','Gregarious'] },
        claimant:     { name: 'Claimant',           title: 'Pretender',  stats: { dip: 6, mar: 6, ste: 5, int: 6, lrn: 5 }, traitPool: ['Ambitious','Proud','Brave'], note: 'Holds a claim on a title.' },
    };

    const WB_UNIT_PRESETS = {
        garrison:      { name: 'Garrison',     composition: [{ type: 'heavy_infantry', count: 20 }, { type: 'archers', count: 10 }] },
        field_army:    { name: 'Field Army',   composition: [{ type: 'heavy_infantry', count: 15 }, { type: 'archers', count: 10 }, { type: 'light_cavalry', count: 10 }, { type: 'pikemen', count: 10 }] },
        raiding_party: { name: 'Raiding Party',composition: [{ type: 'light_cavalry', count: 25 }, { type: 'scouts', count: 10 }] },
        royal_guard:   { name: 'Royal Guard',  composition: [{ type: 'heavy_infantry', count: 30 }, { type: 'pikemen', count: 15 }] },
    };

    const WB_SCENARIOS = {
        shattered:    { name: 'The Shattered Realm',  desc: 'A fallen empire, 20+ small kingdoms fighting over the ruins.' },
        two_empires:  { name: 'The Two Empires',      desc: 'Two massive empires divided by a sea, Cold War situation.' },
        holy_land:    { name: 'The Holy Land',        desc: 'Religious states competing for sacred territory.' },
        wild_frontier:{ name: 'The Wild Frontier',    desc: 'One civilized kingdom vs. tribal confederations.' },
        merchant_wars:{ name: 'The Merchant Wars',    desc: 'City-states competing for trade dominance.' },
        empty:        { name: 'Empty World',          desc: 'Blank canvas, build everything yourself.' },
    };

    const WB_GOV_TYPES = ['Kingdom','Empire','Republic','Theocracy','Tribal','Confederation','Duchy','Principality'];
    const WB_CULTURES = ['Imperial','Feudal','Urban','Tribal','Clergy','Cosmo','Coastal','Highland','Desert','Forest'];
    const WB_RELIGIONS = ['Sunfire','Old Gods','Ancestor','Secular','Mystic','Crone','Prophet','Sea Goddess'];
    const WB_RELATION_TYPES = ['Ally','Rival','At War','Tributary','Vassal','Truce','Neutral'];
    const WB_CHAR_RELATIONS = ['Family','Rival','Friend','Lover','Vassal','Liege','Mentor'];
    const WB_COLOR_PALETTE = ['#d4af37','#b03030','#31708f','#8a4a8a','#2f8a5a','#c97030','#5a8a3a','#7a3a3a','#3a5a8a','#6a3a6a','#8a8a3a','#4a8a8a','#a04a70','#5a7a8a','#9a6a3a','#4a6a4a'];

    // ===================================================================
    // =========================== CSS INJECTION =========================
    // ===================================================================
    function wb_injectCSS() {
        if (document.getElementById('wb-styles')) return;
        const css = `
#wb-overlay {
    position: fixed; inset: 0; z-index: 999950;
    background: linear-gradient(180deg, #15161f 0%, #1c1c2a 100%);
    color: var(--text-color, #e0d8c8);
    font-family: var(--font-main, Georgia, serif);
    display: none; flex-direction: column;
    user-select: none;
}
#wb-overlay.wb-visible { display: flex; }
#wb-overlay * { box-sizing: border-box; }

#wb-topbar {
    display: flex; align-items: center; gap: 12px;
    padding: 8px 14px;
    background: linear-gradient(180deg, #2f2a35 0%, #1f1c28 100%);
    border-bottom: 2px solid #d4af37;
    box-shadow: 0 4px 18px rgba(0,0,0,0.6);
    flex-shrink: 0;
}
#wb-topbar .wb-title {
    font-family: 'Trajan Pro', 'Cinzel', Georgia, serif;
    font-size: 1.15rem; font-weight: bold; color: #d4af37;
    text-shadow: 0 0 8px rgba(212,175,55,0.5);
    letter-spacing: 1px;
}
#wb-topbar .wb-scenario-name {
    font-size: 0.85rem; color: #9a9aaa; font-style: italic;
}
#wb-topbar .wb-spacer { flex: 1; }
#wb-topbar .wb-tb-btn {
    padding: 5px 12px; font-family: var(--font-main); font-size: 0.85rem;
    background: #2a2530; color: #e0d8c8; border: 1px solid #4a4a5a;
    border-radius: 3px; cursor: pointer; transition: all 0.15s;
}
#wb-topbar .wb-tb-btn:hover { background: #3a3545; border-color: #d4af37; color: #d4af37; }
#wb-topbar .wb-tb-btn.wb-primary { background: linear-gradient(180deg, #d4af37, #a8861c); color: #1a1a25; border-color: #d4af37; font-weight: bold; }
#wb-topbar .wb-tb-btn.wb-primary:hover { background: linear-gradient(180deg, #e5c04a, #b8961c); }
#wb-topbar .wb-tb-btn.wb-danger { background: #5a2030; color: #fff; border-color: #8a3050; }
#wb-topbar .wb-tb-btn.wb-danger:hover { background: #7a3050; }
#wb-topbar .wb-tb-btn:disabled { opacity: 0.4; cursor: not-allowed; }

#wb-body {
    flex: 1; display: flex; min-height: 0;
}

#wb-sidebar {
    width: 220px; flex-shrink: 0;
    background: #1f1c28; border-right: 1px solid #3a3545;
    display: flex; flex-direction: column;
    overflow-y: auto;
}
#wb-sidebar .wb-side-section {
    padding: 10px 12px; border-bottom: 1px solid #2f2a35;
}
#wb-sidebar .wb-side-section h4 {
    margin: 0 0 6px 0; font-size: 0.78rem; color: #d4af37;
    text-transform: uppercase; letter-spacing: 1px;
}
#wb-sidebar .wb-side-section label {
    display: block; font-size: 0.78rem; color: #9a9aaa; margin-bottom: 3px; margin-top: 6px;
}
#wb-sidebar select, #wb-sidebar input[type="text"], #wb-sidebar input[type="number"] {
    width: 100%; padding: 4px 6px; font-size: 0.85rem;
    background: #15161f; color: #e0d8c8; border: 1px solid #3a3545; border-radius: 2px;
    font-family: var(--font-main);
}
#wb-sidebar .wb-tool-grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 4px;
}
#wb-sidebar .wb-tool-btn {
    padding: 6px 4px; font-size: 0.75rem; background: #2a2530; color: #c0b8a8;
    border: 1px solid #3a3545; border-radius: 2px; cursor: pointer; text-align: center;
    transition: all 0.12s;
}
#wb-sidebar .wb-tool-btn:hover { background: #3a3545; }
#wb-sidebar .wb-tool-btn.wb-active {
    background: linear-gradient(180deg, #d4af37, #a8861c); color: #1a1a25; border-color: #d4af37; font-weight: bold;
}
#wb-sidebar .wb-brush-row { display: flex; gap: 4px; }
#wb-sidebar .wb-brush-btn {
    flex: 1; padding: 6px; font-size: 0.78rem; background: #2a2530; color: #c0b8a8;
    border: 1px solid #3a3545; border-radius: 2px; cursor: pointer;
}
#wb-sidebar .wb-brush-btn.wb-active {
    background: linear-gradient(180deg, #d4af37, #a8861c); color: #1a1a25; border-color: #d4af37; font-weight: bold;
}
#wb-sidebar .wb-terrain-grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 3px;
}
#wb-sidebar .wb-terrain-swatch {
    height: 30px; border: 2px solid transparent; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    font-size: 0.7rem; color: #fff; text-shadow: 0 0 4px #000;
    border-radius: 2px;
}
#wb-sidebar .wb-terrain-swatch:hover { border-color: #fff; }
#wb-sidebar .wb-terrain-swatch.wb-active { border-color: #d4af37; box-shadow: 0 0 6px rgba(212,175,55,0.7); }

#wb-canvas-wrap {
    flex: 1; min-width: 0; padding: 12px;
    display: flex; flex-direction: column; align-items: center;
    background: #15161f;
    overflow: auto;
}
#wb-canvas {
    background: #0a0b13; border: 2px solid #4a4a5a; border-radius: 4px;
    cursor: crosshair; image-rendering: pixelated;
    box-shadow: 0 0 40px rgba(0,0,0,0.8);
}
#wb-canvas.wb-dragging { cursor: grabbing; }
#wb-canvas-info {
    margin-top: 6px; font-size: 0.78rem; color: #9a9aaa; min-height: 1.2em;
    text-align: center;
}
#wb-canvas-info .wb-coord { color: #d4af37; }

#wb-rightbar {
    width: 320px; flex-shrink: 0;
    background: #1f1c28; border-left: 1px solid #3a3545;
    display: flex; flex-direction: column;
    overflow-y: auto;
}
#wb-rightbar .wb-rb-section {
    padding: 10px 12px; border-bottom: 1px solid #2f2a35;
}
#wb-rightbar .wb-rb-section h4 {
    margin: 0 0 8px 0; font-size: 0.85rem; color: #d4af37;
    text-transform: uppercase; letter-spacing: 1px;
}
#wb-rightbar .wb-field { margin-bottom: 6px; }
#wb-rightbar .wb-field label {
    display: block; font-size: 0.72rem; color: #9a9aaa; margin-bottom: 2px;
    text-transform: uppercase; letter-spacing: 0.5px;
}
#wb-rightbar .wb-field input, #wb-rightbar .wb-field select, #wb-rightbar .wb-field textarea {
    width: 100%; padding: 4px 6px; font-size: 0.85rem;
    background: #15161f; color: #e0d8c8; border: 1px solid #3a3545; border-radius: 2px;
    font-family: var(--font-main);
}
#wb-rightbar .wb-field textarea { resize: vertical; min-height: 50px; }
#wb-rightbar .wb-btn {
    padding: 5px 10px; font-size: 0.8rem; background: #2a2530; color: #e0d8c8;
    border: 1px solid #4a4a5a; border-radius: 2px; cursor: pointer; margin-right: 4px; margin-top: 4px;
}
#wb-rightbar .wb-btn:hover { background: #3a3545; border-color: #d4af37; color: #d4af37; }
#wb-rightbar .wb-btn.wb-primary { background: linear-gradient(180deg, #d4af37, #a8861c); color: #1a1a25; border-color: #d4af37; font-weight: bold; }
#wb-rightbar .wb-btn.wb-danger { background: #5a2030; color: #fff; border-color: #8a3050; }
#wb-rightbar .wb-color-row { display: flex; flex-wrap: wrap; gap: 4px; }
#wb-rightbar .wb-color-swatch {
    width: 24px; height: 24px; border: 2px solid transparent; cursor: pointer; border-radius: 50%;
}
#wb-rightbar .wb-color-swatch.wb-active { border-color: #fff; box-shadow: 0 0 6px rgba(255,255,255,0.7); }

#wb-bottombar {
    display: flex; flex-wrap: wrap; gap: 2px; padding: 6px 10px;
    background: #1f1c28; border-top: 2px solid #d4af37;
    flex-shrink: 0; overflow-x: auto;
}
#wb-bottombar .wb-panel-btn {
    padding: 6px 14px; font-size: 0.82rem; background: #2a2530; color: #c0b8a8;
    border: 1px solid #3a3545; border-radius: 3px 3px 0 0; cursor: pointer;
    font-family: var(--font-main); transition: all 0.12s; white-space: nowrap;
}
#wb-bottombar .wb-panel-btn:hover { background: #3a3545; color: #e0d8c8; }
#wb-bottombar .wb-panel-btn.wb-active {
    background: linear-gradient(180deg, #d4af37, #a8861c); color: #1a1a25; border-color: #d4af37; font-weight: bold;
}

/* Floating "Play This World" footer button */
#wb-play-footer {
    position: absolute; bottom: 60px; right: 20px; z-index: 999960;
    padding: 12px 28px; font-size: 1.05rem; font-family: 'Trajan Pro','Cinzel',Georgia,serif;
    background: linear-gradient(180deg, #d4af37, #a8861c); color: #1a1a25;
    border: 2px solid #f0d060; border-radius: 4px; cursor: pointer; font-weight: bold;
    box-shadow: 0 6px 24px rgba(212,175,55,0.5), 0 0 0 1px rgba(0,0,0,0.5);
    text-shadow: 0 1px 0 rgba(255,255,255,0.3);
    letter-spacing: 1px; transition: all 0.15s;
}
#wb-play-footer:hover { transform: translateY(-2px); box-shadow: 0 10px 30px rgba(212,175,55,0.7); }
#wb-play-footer:disabled { opacity: 0.4; cursor: not-allowed; transform: none; box-shadow: none; }

/* Right-panel switcher */
#wb-panel-content {
    flex: 1; overflow-y: auto; padding: 10px 14px;
}
#wb-panel-content .wb-empty {
    color: #9a9aaa; font-style: italic; text-align: center; padding: 30px 10px; font-size: 0.9rem;
}
#wb-panel-content .wb-card {
    background: #2a2530; border: 1px solid #3a3545; border-radius: 3px; padding: 8px 10px; margin-bottom: 6px;
    cursor: pointer; transition: all 0.12s;
}
#wb-panel-content .wb-card:hover { border-color: #d4af37; background: #322c3c; }
#wb-panel-content .wb-card.wb-selected { border-color: #d4af37; box-shadow: 0 0 6px rgba(212,175,55,0.5); }
#wb-panel-content .wb-card h5 {
    margin: 0 0 4px 0; color: #d4af37; font-size: 0.92rem;
}
#wb-panel-content .wb-card .wb-card-sub { font-size: 0.75rem; color: #9a9aaa; }
#wb-panel-content .wb-card .wb-card-actions { margin-top: 4px; }
#wb-panel-content .wb-mini-btn {
    padding: 2px 6px; font-size: 0.7rem; background: #15161f; color: #c0b8a8;
    border: 1px solid #3a3545; border-radius: 2px; cursor: pointer; margin-right: 3px;
}
#wb-panel-content .wb-mini-btn:hover { border-color: #d4af37; color: #d4af37; }
#wb-panel-content .wb-mini-btn.wb-danger:hover { border-color: #c04050; color: #c04050; }
#wb-panel-content .wb-preset-grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px;
}
#wb-panel-content .wb-preset-card {
    padding: 8px; background: #2a2530; border: 1px solid #3a3545; border-radius: 3px;
    cursor: pointer; text-align: center; transition: all 0.12s;
}
#wb-panel-content .wb-preset-card:hover { background: #3a3545; border-color: #d4af37; transform: translateY(-1px); }
#wb-panel-content .wb-preset-card .wb-preset-name { color: #d4af37; font-weight: bold; font-size: 0.85rem; }
#wb-panel-content .wb-preset-card .wb-preset-desc { font-size: 0.7rem; color: #9a9aaa; margin-top: 3px; line-height: 1.3; }

#wb-rightbar .wb-list {
    max-height: 250px; overflow-y: auto; border: 1px solid #2f2a35; border-radius: 2px; padding: 4px;
    background: #15161f;
}
#wb-rightbar .wb-list-item {
    padding: 4px 6px; font-size: 0.8rem; color: #c0b8a8; cursor: pointer; border-radius: 2px;
    display: flex; align-items: center; gap: 6px;
}
#wb-rightbar .wb-list-item:hover { background: #2a2530; color: #d4af37; }
#wb-rightbar .wb-list-item.wb-selected { background: #3a3050; color: #d4af37; }
#wb-rightbar .wb-list-item .wb-color-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }

/* Main menu button (added to polish main menu) */
#wb-menu-btn {
    background: linear-gradient(180deg, #5a2030 0%, #3a1020 100%);
    color: #f0d060; border-color: #8a3050;
}
#wb-menu-btn:hover { background: linear-gradient(180deg, #7a3050 0%, #5a2030 100%); color: #fff; }
#wb-menu-btn .polish-btn-marker { color: #f0d060; }

/* Play World realm picker modal */
#wb-play-modal {
    position: fixed; inset: 0; z-index: 999970;
    background: rgba(0,0,0,0.75); display: none; align-items: center; justify-content: center;
}
#wb-play-modal.wb-visible { display: flex; }
#wb-play-modal .wb-play-content {
    background: #1f1c28; border: 2px solid #d4af37; border-radius: 4px;
    padding: 24px 30px; max-width: 500px; width: 90%;
    box-shadow: 0 0 60px rgba(212,175,55,0.4);
}
#wb-play-modal h2 {
    margin: 0 0 6px 0; color: #d4af37; font-family: 'Trajan Pro','Cinzel',Georgia,serif;
    text-align: center; letter-spacing: 1px;
}
#wb-play-modal .wb-play-sub { text-align: center; color: #9a9aaa; margin-bottom: 18px; font-size: 0.88rem; }
#wb-play-modal .wb-realm-list { max-height: 300px; overflow-y: auto; margin-bottom: 16px; }
#wb-play-modal .wb-realm-row {
    padding: 10px 12px; margin: 4px 0; background: #2a2530; border: 1px solid #3a3545; border-radius: 3px;
    cursor: pointer; display: flex; align-items: center; gap: 10px;
}
#wb-play-modal .wb-realm-row:hover { border-color: #d4af37; background: #322c3c; }
#wb-play-modal .wb-realm-row.wb-selected { border-color: #d4af37; background: #3a3050; }
#wb-play-modal .wb-realm-color { width: 18px; height: 18px; border-radius: 50%; flex-shrink: 0; border: 1px solid #000; }
#wb-play-modal .wb-realm-info { flex: 1; }
#wb-play-modal .wb-realm-name { color: #d4af37; font-weight: bold; }
#wb-play-modal .wb-realm-stats { font-size: 0.75rem; color: #9a9aaa; }
#wb-play-modal .wb-play-actions { display: flex; gap: 8px; justify-content: flex-end; }
#wb-play-modal .wb-play-actions .wb-btn { padding: 8px 18px; font-size: 0.9rem; }

/* Generic notification toast (independent of polish) */
#wb-toast {
    position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
    background: #2a2530; color: #f0d060; padding: 10px 22px;
    border: 1px solid #d4af37; border-radius: 3px; z-index: 999980;
    font-size: 0.88rem; box-shadow: 0 4px 20px rgba(0,0,0,0.7);
    opacity: 0; transition: opacity 0.25s, transform 0.25s;
    pointer-events: none;
}
#wb-toast.wb-visible { opacity: 1; transform: translateX(-50%) translateY(-4px); }
`;
        const style = document.createElement('style');
        style.id = 'wb-styles';
        style.textContent = css;
        document.head.appendChild(style);
    }

    // ===================================================================
    // =========================== HTML INJECTION ========================
    // ===================================================================
    function wb_injectHTML() {
        if (document.getElementById('wb-overlay')) return;

        const overlay = el('div', null, `
            <div id="wb-topbar">
                <span class="wb-title">⚔ WORLD BUILDER</span>
                <span class="wb-scenario-name" id="wb-scen-name">— My Custom World —</span>
                <span class="wb-spacer"></span>
                <button class="wb-tb-btn" id="wb-btn-undo" title="Undo (Ctrl+Z)">↶ Undo</button>
                <button class="wb-tb-btn" id="wb-btn-redo" title="Redo (Ctrl+Y)">↷ Redo</button>
                <button class="wb-tb-btn" id="wb-btn-clear">Clear Map</button>
                <button class="wb-tb-btn" id="wb-btn-save">Save World</button>
                <button class="wb-tb-btn" id="wb-btn-load">Load World</button>
                <button class="wb-tb-btn wb-primary" id="wb-btn-play">▶ Play This World</button>
                <button class="wb-tb-btn wb-danger" id="wb-btn-close">✕ Exit</button>
            </div>
            <div id="wb-body">
                <div id="wb-sidebar"></div>
                <div id="wb-canvas-wrap">
                    <canvas id="wb-canvas" width="1000" height="750"></canvas>
                    <div id="wb-canvas-info">Click a province to begin editing. Drag to paint with brush.</div>
                </div>
                <div id="wb-rightbar">
                    <div id="wb-panel-content"></div>
                </div>
            </div>
            <div id="wb-bottombar">
                <button class="wb-panel-btn wb-active" data-panel="map">🗺 Map</button>
                <button class="wb-panel-btn" data-panel="kingdoms">👑 Kingdoms</button>
                <button class="wb-panel-btn" data-panel="houses">⚜ Houses</button>
                <button class="wb-panel-btn" data-panel="buildings">🏰 Buildings</button>
                <button class="wb-panel-btn" data-panel="units">⚔ Units</button>
                <button class="wb-panel-btn" data-panel="characters">👤 Characters</button>
                <button class="wb-panel-btn" data-panel="relations">🤝 Relations</button>
                <button class="wb-panel-btn" data-panel="scenarios">📜 Scenarios</button>
                <button class="wb-panel-btn" data-panel="saveLoad">💾 Save/Load</button>
            </div>
        `);
        overlay.id = 'wb-overlay';
        document.body.appendChild(overlay);

        // Play realm-picker modal
        const playModal = el('div', null, `
            <div class="wb-play-content">
                <h2>▶ Play This World</h2>
                <div class="wb-play-sub">Choose which realm you will rule</div>
                <div class="wb-realm-list" id="wb-play-realm-list"></div>
                <div class="wb-play-actions">
                    <button class="wb-btn" id="wb-play-cancel">Cancel</button>
                    <button class="wb-btn wb-primary" id="wb-play-confirm" disabled>Begin Reign</button>
                </div>
            </div>
        `);
        playModal.id = 'wb-play-modal';
        document.body.appendChild(playModal);

        // Toast
        const toast = el('div');
        toast.id = 'wb-toast';
        document.body.appendChild(toast);
    }

    // ---------- main-menu button injection ----------
    function wb_injectMainMenuButton() {
        try {
            const menu = document.getElementById('polish-main-menu');
            if (!menu) return;
            const btnContainer = menu.querySelector('.polish-menu-buttons');
            if (!btnContainer) return;
            if (document.getElementById('wb-menu-btn')) return;
            const btn = el('button', 'polish-menu-btn', '<span class="polish-btn-marker">◆</span>World Builder');
            btn.id = 'wb-menu-btn';
            btn.addEventListener('click', () => {
                try {
                    // Hide main menu WITHOUT removing polish-overlay-active (which would
                    // reveal the kingdom-create modal). We just remove the visible class.
                    const menu = document.getElementById('polish-main-menu');
                    if (menu) menu.classList.remove('polish-visible');
                } catch (e) {}
                wb_openOverlay();
            });
            // Insert after Sandbox, before Multiplayer
            const sandbox = document.getElementById('polish-btn-sandbox');
            if (sandbox && sandbox.parentElement === btnContainer) {
                btnContainer.insertBefore(btn, sandbox.nextSibling);
            } else {
                btnContainer.appendChild(btn);
            }
            log('Main-menu World Builder button injected');
        } catch (e) { err('injectMainMenuButton', e); }
    }

    // ---------- in-game tab injection ----------
    function wb_injectInGameTab() {
        try {
            if (document.getElementById('worldbuilder-tab-btn')) return;
            const nav = document.querySelector('.main-tabs ul');
            if (!nav) return;
            const li = el('li', null, `<button class="tab-button" id="worldbuilder-tab-btn" data-tab="worldbuilder">World Builder <span class="new-badge">NEW</span></button>`);
            nav.appendChild(li);

            const contentContainer = document.querySelector('.main-tab-content');
            if (!contentContainer) return;
            const content = el('div', 'tab-content', `
                <h2>🌍 World Builder</h2>
                <p style="color: var(--text-muted); font-size: 0.9em; margin-bottom: 14px;">
                    Design your own world — paint terrain, place kingdoms, raise castles, station troops, and craft noble houses. When you're done, click "Play This World" to begin your reign in the realm you forged.
                </p>
                <div style="display:flex; gap:12px; flex-wrap:wrap;">
                    <button class="action-button" id="wb-open-ingame-btn" style="padding:10px 24px; font-size:1rem;">⚡ Open World Builder</button>
                    <button class="action-button" id="wb-quick-play-btn" style="padding:10px 24px; font-size:1rem;">▶ Quick-Play Current Custom World</button>
                </div>
                <div id="wb-ingame-status" style="margin-top:14px; color: var(--accent-hover);"></div>
                <div style="margin-top:24px; padding:12px; background: var(--panel-bg); border-left:3px solid var(--accent-color);">
                    <h4 style="margin:0 0 6px 0;">World Builder Status</h4>
                    <div id="wb-ingame-summary" style="font-size:0.85em; color: var(--text-muted);">No custom world loaded. Open the builder to create one.</div>
                </div>
            `);
            content.id = 'worldbuilder-content';
            contentContainer.appendChild(content);

            // Wire up tab button — independent of uiElements cache
            const btn = document.getElementById('worldbuilder-tab-btn');
            btn.addEventListener('click', () => {
                try {
                    document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
                    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                    btn.classList.add('active');
                    content.classList.add('active');
                    wb_refreshInGameSummary();
                } catch (e) { err('tab click', e); }
            });
            // Wire open button
            const openBtn = document.getElementById('wb-open-ingame-btn');
            if (openBtn) openBtn.addEventListener('click', () => wb_openOverlay());
            const qpBtn = document.getElementById('wb-quick-play-btn');
            if (qpBtn) qpBtn.addEventListener('click', () => {
                if (!wb_state.hasCustomWorld) {
                    wb_setStatus('ingame', 'No custom world loaded yet — open the builder first.');
                    return;
                }
                wb_openPlayModal();
            });
            log('In-game World Builder tab injected');
        } catch (e) { err('injectInGameTab', e); }
    }

    function wb_setStatus(which, msg) {
        try {
            if (which === 'ingame') {
                const el2 = document.getElementById('wb-ingame-status');
                if (el2) el2.textContent = msg;
            }
        } catch (e) {}
    }

    function wb_refreshInGameSummary() {
        try {
            const sum = document.getElementById('wb-ingame-summary');
            if (!sum) return;
            if (!wb_state.hasCustomWorld) {
                sum.innerHTML = 'No custom world loaded. Open the builder to create one.';
                return;
            }
            const kCount = Object.keys(wb_state.customKingdoms).length;
            const hCount = Object.keys(wb_state.customHouses).length;
            const cCount = Object.keys(wb_state.customCharacters).length;
            const aCount = wb_state.customArmies.length;
            sum.innerHTML = `Custom world <strong>“${esc(wb_state.scenarioName)}”</strong> ready — ${kCount} kingdom(s), ${hCount} house(s), ${cCount} character(s), ${aCount} armies.`;
        } catch (e) {}
    }

    // ===================================================================
    // ===================== CANVAS MAP EDITOR ===========================
    // ===================================================================
    function wb_getCanvas() { return document.getElementById('wb-canvas'); }

    // Convert a live mapState.provinces array (or WB-generated fallback) into
    // a working province grid for the editor. If mapState is empty, build one.
    function wb_getProvinces() {
        const ms = getMapState();
        if (ms && ms.provinces && ms.provinces.length) {
            return ms.provinces;
        }
        // Build a default 8x6 grid
        const cols = getMapCols(), rows = getMapRows();
        const out = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                out.push({
                    id: `p_${c}_${r}`, col: c, row: r, terrain: 'plains', owner: 'neutral',
                    name: `Plains ${c}-${r}`, dev: 1, fort: 0, garrison: 0
                });
            }
        }
        return out;
    }

    function wb_getProvinceById(id) {
        const provs = wb_getProvinces();
        return provs.find(p => p.id === id);
    }

    function wb_getTerrainColor(t) {
        const wb = WB_TERRAIN[t];
        if (wb) return wb.color;
        const gt = getTerrainTypes();
        if (gt && gt[t]) return gt[t].color;
        return '#222';
    }

    function wb_renderCanvas() {
        try {
            const canvas = wb_getCanvas();
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            const provs = wb_getProvinces();
            const cols = getMapCols(), rows = getMapRows();
            const cw = canvas.width / cols, ch = canvas.height / rows;
            // Background
            ctx.fillStyle = '#0a0b13';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            // Provinces
            provs.forEach(p => {
                const x = p.col * cw, y = p.row * ch;
                ctx.fillStyle = wb_getTerrainColor(p.terrain);
                ctx.fillRect(x, y, cw, ch);
                // Owner border
                const kc = wb_getKingdomColor(p.owner);
                ctx.strokeStyle = kc || '#3a3a4a';
                ctx.lineWidth = (p.id === wb_state.selectedProvinceId) ? 4 : 2;
                ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
                // Settlement marker
                const meta = wb_state.provinceMeta[p.id];
                if (meta && meta.settlementType) {
                    const s = WB_SETTLEMENTS[meta.settlementType];
                    if (s) {
                        ctx.font = '14px sans-serif';
                        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                        ctx.fillText(s.icon, x + cw / 2, y + ch / 2 - 4);
                    }
                }
                // Castle marker
                if (meta && meta.castleType) {
                    const cas = WB_CASTLES[meta.castleType];
                    if (cas) {
                        ctx.font = '12px sans-serif';
                        ctx.textAlign = 'right'; ctx.textBaseline = 'top';
                        ctx.fillText(cas.icon, x + cw - 4, y + 2);
                    }
                }
                // River overlay
                if (wb_state.rivers.includes(p.id)) {
                    ctx.strokeStyle = 'rgba(80,160,220,0.7)';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(x + 4, y + ch / 2);
                    ctx.lineTo(x + cw - 4, y + ch / 2);
                    ctx.stroke();
                }
                // Special structure icon
                const ss = wb_state.specialStructures.find(s => s.provinceId === p.id);
                if (ss) {
                    const def = WB_SPECIAL_STRUCTURES[ss.type];
                    if (def) {
                        ctx.font = '11px sans-serif';
                        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
                        ctx.fillText(def.icon, x + 4, y + 2);
                    }
                }
                // Trade route endpoints
                const isTradeEnd = wb_state.tradeRoutes.some(r => r.from === p.id || r.to === p.id);
                if (isTradeEnd) {
                    ctx.fillStyle = '#f0c840';
                    ctx.beginPath();
                    ctx.arc(x + cw / 2, y + ch - 6, 3, 0, Math.PI * 2);
                    ctx.fill();
                }
                // Province name (small)
                ctx.fillStyle = 'rgba(255,255,255,0.7)';
                ctx.font = '8px sans-serif';
                ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
                ctx.fillText(p.name || p.id, x + 3, y + ch - 2);
                // Selected highlight
                if (p.id === wb_state.selectedProvinceId) {
                    ctx.strokeStyle = '#fff';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
                }
            });
            // Trade route lines
            wb_state.tradeRoutes.forEach(r => {
                const pf = wb_getProvinceById(r.from);
                const pt = wb_getProvinceById(r.to);
                if (!pf || !pt) return;
                ctx.strokeStyle = 'rgba(240,200,64,0.6)';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 3]);
                ctx.beginPath();
                ctx.moveTo(pf.col * cw + cw / 2, pf.row * ch + ch / 2);
                ctx.lineTo(pt.col * cw + cw / 2, pt.row * ch + ch / 2);
                ctx.stroke();
                ctx.setLineDash([]);
            });
            // Armies
            wb_state.customArmies.forEach(a => {
                const p = wb_getProvinceById(a.provinceId);
                if (!p) return;
                const cx = p.col * cw + cw / 2, cy = p.row * ch + ch / 2 + 8;
                ctx.fillStyle = wb_getKingdomColor(a.owner) || '#fff';
                ctx.beginPath();
                ctx.arc(cx, cy, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
                ctx.stroke();
                ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(String(a.strength), cx, cy);
            });
        } catch (e) { err('renderCanvas', e); }
    }

    function wb_getKingdomColor(ownerId) {
        if (ownerId === 'player') return '#d4af37';
        if (ownerId === 'neutral' || !ownerId) return '#3a3a4a';
        const k = wb_state.customKingdoms[ownerId];
        if (k) return k.color;
        const rc = getRealmColors();
        if (rc && rc[ownerId]) return rc[ownerId];
        return null;
    }

    function wb_getProvinceAtPixel(x, y) {
        const canvas = wb_getCanvas();
        if (!canvas) return null;
        const cols = getMapCols(), rows = getMapRows();
        const cw = canvas.width / cols, ch = canvas.height / rows;
        const col = Math.floor(x / cw), row = Math.floor(y / ch);
        if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
        const id = `p_${col}_${row}`;
        return wb_getProvinceById(id);
    }

    function wb_canvasToPixel(evt) {
        const canvas = wb_getCanvas();
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const x = (evt.clientX - rect.left) * (canvas.width / rect.width);
        const y = (evt.clientY - rect.top) * (canvas.height / rect.height);
        return { x, y };
    }

    function wb_getBrushProvinceIds(centerProvince) {
        if (!centerProvince) return [];
        const size = wb_state.brushSize;
        if (size === 1) return [centerProvince.id];
        const half = Math.floor(size / 2);
        const out = [];
        for (let dr = -half; dr <= half; dr++) {
            for (let dc = -half; dc <= half; dc++) {
                const id = `p_${centerProvince.col + dc}_${centerProvince.row + dr}`;
                const p = wb_getProvinceById(id);
                if (p) out.push(p.id);
            }
        }
        return out;
    }

    // Apply current tool to clicked province(s)
    function wb_applyTool(centerProvince) {
        if (!centerProvince) return;
        const tool = wb_state.tool;
        try {
            if (tool === 'terrain') {
                const ids = wb_getBrushProvinceIds(centerProvince);
                wb_pushHistory();
                ids.forEach(id => {
                    const p = wb_getProvinceById(id);
                    if (p) {
                        p.terrain = wb_state.terrainPalette;
                        // Auto-rename if default name
                        if (/^(Plains|Forest|Hills|Mountains|Coast|Desert|Swamp|Sea|River|Mountain)/.test(p.name || '')) {
                            const t = WB_TERRAIN[p.terrain];
                            p.name = `${t ? t.name : p.terrain} ${p.col}-${p.row}`;
                        }
                    }
                });
            } else if (tool === 'settlement') {
                wb_pushHistory();
                wb_state.provinceMeta[centerProvince.id] = wb_state.provinceMeta[centerProvince.id] || {};
                const meta = wb_state.provinceMeta[centerProvince.id];
                meta.settlementType = wb_state.settlementType;
                const s = WB_SETTLEMENTS[wb_state.settlementType];
                if (s) {
                    if (wb_state.settlementType === 'capital') meta.isCapital = true;
                    // Auto-increase dev/garrison
                    centerProvince.dev = s.dev;
                    centerProvince.garrison = s.garrison;
                    if (wb_state.settlementType === 'port' || centerProvince.terrain === 'coast') meta.coastal = true;
                }
                wb_toast(`Settlement "${s ? s.name : wb_state.settlementType}" placed at ${centerProvince.name}`);
            } else if (tool === 'river') {
                wb_pushHistory();
                if (!wb_state.rivers.includes(centerProvince.id)) {
                    wb_state.rivers.push(centerProvince.id);
                    wb_toast(`River added at ${centerProvince.name}`);
                } else {
                    wb_state.rivers = wb_state.rivers.filter(r => r !== centerProvince.id);
                    wb_toast(`River removed at ${centerProvince.name}`);
                }
            } else if (tool === 'trade') {
                if (!wb_state.tradeRouteStart) {
                    wb_state.tradeRouteStart = centerProvince.id;
                    wb_toast(`Trade route start: ${centerProvince.name}. Click another province to connect.`);
                } else {
                    if (wb_state.tradeRouteStart !== centerProvince.id) {
                        wb_pushHistory();
                        wb_state.tradeRoutes.push({ from: wb_state.tradeRouteStart, to: centerProvince.id });
                        wb_toast(`Trade route: ${wb_getProvinceById(wb_state.tradeRouteStart).name} ↔ ${centerProvince.name}`);
                    }
                    wb_state.tradeRouteStart = null;
                }
            } else if (tool === 'kingdom_paint') {
                if (!wb_state.selectedKingdomForPaint) {
                    wb_toast('Select a kingdom in the Kingdoms panel first');
                    return;
                }
                wb_pushHistory();
                centerProvince.owner = wb_state.selectedKingdomForPaint;
                const k = wb_state.customKingdoms[wb_state.selectedKingdomForPaint];
                if (k) {
                    if (!k.provinces.includes(centerProvince.id)) k.provinces.push(centerProvince.id);
                    if (!k.capitalId) k.capitalId = centerProvince.id;
                    // Give the province a sensible garrison
                    if (!centerProvince.garrison || centerProvince.garrison < 10) centerProvince.garrison = 15;
                    wb_toast(`${centerProvince.name} now belongs to ${k.name}`);
                }
            } else if (tool === 'castle') {
                wb_pushHistory();
                wb_state.provinceMeta[centerProvince.id] = wb_state.provinceMeta[centerProvince.id] || {};
                wb_state.provinceMeta[centerProvince.id].castleType = wb_state.castleType;
                const cas = WB_CASTLES[wb_state.castleType];
                if (cas) {
                    centerProvince.fort = clamp(Math.ceil(cas.defense * 10), 1, 3);
                    centerProvince.garrison = Math.max(centerProvince.garrison || 0, cas.garrison);
                }
                wb_toast(`${cas ? cas.name : 'Castle'} placed at ${centerProvince.name}`);
            } else if (tool === 'building') {
                wb_pushHistory();
                wb_state.provinceMeta[centerProvince.id] = wb_state.provinceMeta[centerProvince.id] || {};
                if (!wb_state.provinceMeta[centerProvince.id].buildings) wb_state.provinceMeta[centerProvince.id].buildings = [];
                if (!wb_state.provinceMeta[centerProvince.id].buildings.includes(wb_state.buildingType)) {
                    wb_state.provinceMeta[centerProvince.id].buildings.push(wb_state.buildingType);
                    wb_toast(`Building added at ${centerProvince.name}`);
                }
            } else if (tool === 'special') {
                wb_pushHistory();
                const existing = wb_state.specialStructures.findIndex(s => s.provinceId === centerProvince.id && s.type === wb_state.specialStructure);
                if (existing >= 0) {
                    wb_state.specialStructures.splice(existing, 1);
                    wb_toast(`Special structure removed at ${centerProvince.name}`);
                } else {
                    wb_state.specialStructures.push({ type: wb_state.specialStructure, provinceId: centerProvince.id });
                    const def = WB_SPECIAL_STRUCTURES[wb_state.specialStructure];
                    wb_toast(`${def ? def.name : 'Structure'} placed at ${centerProvince.name}`);
                }
            } else if (tool === 'unit') {
                wb_pushHistory();
                const owner = wb_state.selectedKingdomForPaint || 'player';
                // If a preset is pending, place the full composition
                if (wb_state.unitPresetPending && WB_UNIT_PRESETS[wb_state.unitPresetPending]) {
                    const preset = WB_UNIT_PRESETS[wb_state.unitPresetPending];
                    let totalStr = 0;
                    preset.composition.forEach(c => {
                        const ut = getUnitTypes()[c.type];
                        totalStr += (ut ? ut.hp : 100) * c.count / 15;
                    });
                    totalStr = Math.max(50, Math.round(totalStr));
                    wb_state.customArmies.push({
                        id: uid('wb_army_'),
                        owner: owner,
                        provinceId: centerProvince.id,
                        name: `${preset.name} of ${centerProvince.name}`,
                        type: preset.composition[0].type,
                        strength: totalStr,
                        commanderId: null,
                        banner: null,
                        composition: preset.composition,
                    });
                    wb_toast(`${preset.name} stationed at ${centerProvince.name} (${totalStr} troops)`);
                    wb_state.unitPresetPending = null;
                } else {
                    const existing = wb_state.customArmies.find(a => a.provinceId === centerProvince.id && a.owner === owner);
                    if (existing) {
                        existing.strength += wb_state.unitCount;
                        existing.type = wb_state.unitType;
                        wb_toast(`Reinforced army at ${centerProvince.name} (+${wb_state.unitCount})`);
                    } else {
                        wb_state.customArmies.push({
                            id: uid('wb_army_'),
                            owner: owner,
                            provinceId: centerProvince.id,
                            name: wb_state.unitName || ('Host of ' + centerProvince.name),
                            type: wb_state.unitType,
                            strength: wb_state.unitCount,
                            commanderId: null,
                            banner: null,
                        });
                        wb_toast(`Army stationed at ${centerProvince.name}`);
                    }
                }
            } else if (tool === 'select' || tool === 'properties') {
                wb_state.selectedProvinceId = centerProvince.id;
                wb_renderRightBar();
            }
            wb_state.selectedProvinceId = centerProvince.id;
            wb_renderCanvas();
            wb_renderRightBar();
        } catch (e) { err('applyTool', e); }
    }

    // ===================================================================
    // ====================== HISTORY (UNDO/REDO) ========================
    // ===================================================================
    function wb_snapshotState() {
        try {
            const ms = getMapState();
            return JSON.stringify({
                provinces: ms && ms.provinces ? ms.provinces.map(p => Object.assign({}, p)) : [],
                provinceMeta: JSON.parse(JSON.stringify(wb_state.provinceMeta)),
                rivers: wb_state.rivers.slice(),
                tradeRoutes: JSON.parse(JSON.stringify(wb_state.tradeRoutes)),
                specialStructures: JSON.parse(JSON.stringify(wb_state.specialStructures)),
                customArmies: JSON.parse(JSON.stringify(wb_state.customArmies)),
                customKingdoms: JSON.parse(JSON.stringify(wb_state.customKingdoms)),
                customHouses: JSON.parse(JSON.stringify(wb_state.customHouses)),
                customCharacters: JSON.parse(JSON.stringify(wb_state.customCharacters)),
                customRelations: JSON.parse(JSON.stringify(wb_state.customRelations)),
            });
        } catch (e) { err('snapshotState', e); return '{}'; }
    }

    function wb_pushHistory() {
        try {
            // Truncate any redo tail
            wb_state.history = wb_state.history.slice(0, wb_state.historyIndex + 1);
            wb_state.history.push(wb_snapshotState());
            if (wb_state.history.length > 60) wb_state.history.shift();
            wb_state.historyIndex = wb_state.history.length - 1;
        } catch (e) { err('pushHistory', e); }
    }

    function wb_restoreSnapshot(snap) {
        try {
            const s = JSON.parse(snap);
            const ms = getMapState();
            if (ms) {
                ms.provinces = s.provinces || [];
                ms.armies = ms.armies || [];
            }
            wb_state.provinceMeta = s.provinceMeta || {};
            wb_state.rivers = s.rivers || [];
            wb_state.tradeRoutes = s.tradeRoutes || [];
            wb_state.specialStructures = s.specialStructures || [];
            wb_state.customArmies = s.customArmies || [];
            wb_state.customKingdoms = s.customKingdoms || {};
            wb_state.customHouses = s.customHouses || {};
            wb_state.customCharacters = s.customCharacters || {};
            wb_state.customRelations = s.customRelations || { diplo: [], chars: [], wars: [] };
            wb_renderCanvas();
            wb_renderRightBar();
            wb_refreshInGameSummary();
        } catch (e) { err('restoreSnapshot', e); }
    }

    function wb_undo() {
        try {
            if (wb_state.historyIndex <= 0) { wb_toast('Nothing to undo'); return; }
            wb_state.historyIndex--;
            wb_restoreSnapshot(wb_state.history[wb_state.historyIndex]);
            wb_toast('Undo');
        } catch (e) { err('undo', e); }
    }

    function wb_redo() {
        try {
            if (wb_state.historyIndex >= wb_state.history.length - 1) { wb_toast('Nothing to redo'); return; }
            wb_state.historyIndex++;
            wb_restoreSnapshot(wb_state.history[wb_state.historyIndex]);
            wb_toast('Redo');
        } catch (e) { err('redo', e); }
    }

    // ===================================================================
    // ========================= SIDEBAR (TOOL PALETTE) ==================
    // ===================================================================
    function wb_renderSidebar() {
        try {
            const sidebar = document.getElementById('wb-sidebar');
            if (!sidebar) return;
            const tools = [
                { id: 'terrain',       label: 'Terrain',       icon: '🗺' },
                { id: 'settlement',    label: 'Settlement',    icon: '🏘' },
                { id: 'kingdom_paint', label: 'Kingdom',       icon: '👑' },
                { id: 'castle',        label: 'Castle',        icon: '🏰' },
                { id: 'building',      label: 'Building',      icon: '🏠' },
                { id: 'special',       label: 'Special',       icon: '✨' },
                { id: 'unit',          label: 'Units',         icon: '⚔' },
                { id: 'river',         label: 'River',         icon: '🌊' },
                { id: 'trade',         label: 'Trade Route',   icon: '💰' },
                { id: 'properties',    label: 'Properties',    icon: '⚙' },
            ];
            let html = `
                <div class="wb-side-section">
                    <h4>Tools</h4>
                    <div class="wb-tool-grid">
                        ${tools.map(t => `<button class="wb-tool-btn ${wb_state.tool === t.id ? 'wb-active' : ''}" data-tool="${t.id}">${t.icon} ${t.label}</button>`).join('')}
                    </div>
                </div>
                <div class="wb-side-section">
                    <h4>Brush Size</h4>
                    <div class="wb-brush-row">
                        ${[1,3,5].map(b => `<button class="wb-brush-btn ${wb_state.brushSize === b ? 'wb-active' : ''}" data-brush="${b}">${b}×${b}</button>`).join('')}
                    </div>
                </div>
            `;
            // Tool-specific palette
            if (wb_state.tool === 'terrain') {
                html += `<div class="wb-side-section">
                    <h4>Terrain Palette</h4>
                    <div class="wb-terrain-grid">
                        ${WB_TERRAIN_ORDER.map(t => {
                            const def = WB_TERRAIN[t];
                            return `<div class="wb-terrain-swatch ${wb_state.terrainPalette === t ? 'wb-active' : ''}" data-terrain="${t}" style="background:${def.color}" title="${def.name}">${def.name.split(' ')[0]}</div>`;
                        }).join('')}
                    </div>
                </div>`;
            } else if (wb_state.tool === 'settlement') {
                html += `<div class="wb-side-section">
                    <h4>Settlement Type</h4>
                    <select id="wb-settlement-select">
                        ${Object.keys(WB_SETTLEMENTS).map(k => `<option value="${k}" ${wb_state.settlementType === k ? 'selected' : ''}>${WB_SETTLEMENTS[k].icon} ${WB_SETTLEMENTS[k].name}</option>`).join('')}
                    </select>
                </div>`;
            } else if (wb_state.tool === 'castle') {
                html += `<div class="wb-side-section">
                    <h4>Castle Type</h4>
                    <select id="wb-castle-select">
                        ${Object.keys(WB_CASTLES).map(k => `<option value="${k}" ${wb_state.castleType === k ? 'selected' : ''}>${WB_CASTLES[k].icon} ${WB_CASTLES[k].name} (+${WB_CASTLES[k].garrison} gar, +${Math.round(WB_CASTLES[k].defense*100)}% def)</option>`).join('')}
                    </select>
                </div>`;
            } else if (wb_state.tool === 'building') {
                const bts = getBuildingTypes();
                html += `<div class="wb-side-section">
                    <h4>Building</h4>
                    <select id="wb-building-select">
                        ${bts.map(b => `<option value="${b.id}" ${wb_state.buildingType === b.id ? 'selected' : ''}>${b.name} (${b.cost}g)</option>`).join('')}
                    </select>
                </div>`;
            } else if (wb_state.tool === 'special') {
                html += `<div class="wb-side-section">
                    <h4>Special Structure</h4>
                    <select id="wb-special-select">
                        ${Object.keys(WB_SPECIAL_STRUCTURES).map(k => `<option value="${k}" ${wb_state.specialStructure === k ? 'selected' : ''}>${WB_SPECIAL_STRUCTURES[k].icon} ${WB_SPECIAL_STRUCTURES[k].name}</option>`).join('')}
                    </select>
                    <div style="font-size:0.72rem; color:#9a9aaa; margin-top:6px;">${WB_SPECIAL_STRUCTURES[wb_state.specialStructure] ? WB_SPECIAL_STRUCTURES[wb_state.specialStructure].desc : ''}</div>
                </div>`;
            } else if (wb_state.tool === 'unit') {
                const uts = getUnitTypes();
                html += `<div class="wb-side-section">
                    <h4>Unit Type</h4>
                    <select id="wb-unit-select">
                        ${Object.keys(uts).map(k => `<option value="${k}" ${wb_state.unitType === k ? 'selected' : ''}>${uts[k].icon} ${uts[k].name}</option>`).join('')}
                    </select>
                    <label>Count</label>
                    <input type="number" id="wb-unit-count" min="1" max="999" value="${wb_state.unitCount}">
                    <label>Army Name</label>
                    <input type="text" id="wb-unit-name" value="${esc(wb_state.unitName || '')}" placeholder="Host of ...">
                    <label>Owner Kingdom</label>
                    <select id="wb-unit-owner">
                        <option value="">— Player —</option>
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}" ${wb_state.selectedKingdomForPaint === k ? 'selected' : ''}>${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                    </select>
                </div>`;
            } else if (wb_state.tool === 'kingdom_paint') {
                html += `<div class="wb-side-section">
                    <h4>Active Kingdom</h4>
                    <select id="wb-active-kingdom">
                        <option value="">— None selected —</option>
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}" ${wb_state.selectedKingdomForPaint === k ? 'selected' : ''}>${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                    </select>
                    <div style="font-size:0.72rem; color:#9a9aaa; margin-top:6px;">Click provinces on the map to assign them to this kingdom. Create new kingdoms in the <strong>Kingdoms</strong> panel.</div>
                </div>`;
            } else if (wb_state.tool === 'properties' || wb_state.tool === 'river' || wb_state.tool === 'trade') {
                html += `<div class="wb-side-section">
                    <h4>${wb_state.tool === 'river' ? 'River Tool' : wb_state.tool === 'trade' ? 'Trade Route Tool' : 'Properties Tool'}</h4>
                    <div style="font-size:0.78rem; color:#9a9aaa; line-height:1.4;">
                        ${wb_state.tool === 'river' ? 'Click provinces to toggle rivers. Rivers affect trade and defense.' : ''}
                        ${wb_state.tool === 'trade' ? 'Click a province to start a route, then click another to connect them.' : ''}
                        ${wb_state.tool === 'properties' ? 'Click a province to view and edit its properties in the right panel.' : ''}
                    </div>
                </div>`;
            }

            // Always show: kingdom quick-list
            const kingdomKeys = Object.keys(wb_state.customKingdoms);
            if (kingdomKeys.length) {
                html += `<div class="wb-side-section">
                    <h4>Quick Kingdoms</h4>
                    <div class="wb-list">
                        ${kingdomKeys.map(k => {
                            const kd = wb_state.customKingdoms[k];
                            return `<div class="wb-list-item ${wb_state.selectedKingdomForPaint === k ? 'wb-selected' : ''}" data-quick-kingdom="${k}">
                                <div class="wb-color-dot" style="background:${kd.color}"></div>
                                <span>${esc(kd.name)}</span>
                                <span style="margin-left:auto; font-size:0.7rem; color:#7a7a8a;">${kd.provinces.length}p</span>
                            </div>`;
                        }).join('')}
                    </div>
                </div>`;
            }

            sidebar.innerHTML = html;

            // Wire up
            sidebar.querySelectorAll('.wb-tool-btn').forEach(b => {
                b.addEventListener('click', () => { wb_state.tool = b.dataset.tool; wb_renderSidebar(); wb_renderCanvas(); });
            });
            sidebar.querySelectorAll('.wb-brush-btn').forEach(b => {
                b.addEventListener('click', () => { wb_state.brushSize = parseInt(b.dataset.brush, 10); wb_renderSidebar(); });
            });
            sidebar.querySelectorAll('.wb-terrain-swatch').forEach(b => {
                b.addEventListener('click', () => { wb_state.terrainPalette = b.dataset.terrain; wb_renderSidebar(); });
            });
            const ss = document.getElementById('wb-settlement-select'); if (ss) ss.addEventListener('change', e => { wb_state.settlementType = e.target.value; });
            const cs = document.getElementById('wb-castle-select'); if (cs) cs.addEventListener('change', e => { wb_state.castleType = e.target.value; });
            const bs = document.getElementById('wb-building-select'); if (bs) bs.addEventListener('change', e => { wb_state.buildingType = e.target.value; });
            const sp = document.getElementById('wb-special-select'); if (sp) sp.addEventListener('change', e => { wb_state.specialStructure = e.target.value; wb_renderSidebar(); });
            const us = document.getElementById('wb-unit-select'); if (us) us.addEventListener('change', e => { wb_state.unitType = e.target.value; });
            const uc = document.getElementById('wb-unit-count'); if (uc) uc.addEventListener('change', e => { wb_state.unitCount = clamp(parseInt(e.target.value, 10) || 1, 1, 999); });
            const un = document.getElementById('wb-unit-name'); if (un) un.addEventListener('change', e => { wb_state.unitName = e.target.value; });
            const uo = document.getElementById('wb-unit-owner'); if (uo) uo.addEventListener('change', e => { wb_state.selectedKingdomForPaint = e.target.value || null; wb_renderSidebar(); });
            const ak = document.getElementById('wb-active-kingdom'); if (ak) ak.addEventListener('change', e => { wb_state.selectedKingdomForPaint = e.target.value || null; wb_renderSidebar(); });
            sidebar.querySelectorAll('[data-quick-kingdom]').forEach(item => {
                item.addEventListener('click', () => {
                    wb_state.selectedKingdomForPaint = item.dataset.quickKingdom;
                    wb_state.tool = 'kingdom_paint';
                    wb_renderSidebar();
                });
            });
        } catch (e) { err('renderSidebar', e); }
    }

    // ===================================================================
    // ====================== RIGHT BAR / PANEL CONTENT ==================
    // ===================================================================
    function wb_renderRightBar() {
        try {
            const pc = document.getElementById('wb-panel-content');
            if (!pc) return;
            const panel = wb_state.activePanel;
            if (panel === 'map') wb_renderMapPanel(pc);
            else if (panel === 'kingdoms') wb_renderKingdomsPanel(pc);
            else if (panel === 'houses') wb_renderHousesPanel(pc);
            else if (panel === 'buildings') wb_renderBuildingsPanel(pc);
            else if (panel === 'units') wb_renderUnitsPanel(pc);
            else if (panel === 'characters') wb_renderCharactersPanel(pc);
            else if (panel === 'relations') wb_renderRelationsPanel(pc);
            else if (panel === 'scenarios') wb_renderScenariosPanel(pc);
            else if (panel === 'saveLoad') wb_renderSaveLoadPanel(pc);
        } catch (e) { err('renderRightBar', e); }
    }

    // ---------- MAP PANEL ----------
    function wb_renderMapPanel(pc) {
        const selId = wb_state.selectedProvinceId;
        const p = selId ? wb_getProvinceById(selId) : null;
        const meta = selId ? (wb_state.provinceMeta[selId] || {}) : {};
        let html = `<h4>Province Properties</h4>`;
        if (!p) {
            html += `<div class="wb-empty">Click a province on the map to edit its properties.</div>`;
        } else {
            html += `
                <div class="wb-field">
                    <label>Province Name</label>
                    <input type="text" id="wb-p-name" value="${esc(p.name || '')}">
                </div>
                <div class="wb-field">
                    <label>Terrain</label>
                    <select id="wb-p-terrain">
                        ${WB_TERRAIN_ORDER.map(t => `<option value="${t}" ${p.terrain === t ? 'selected' : ''}>${WB_TERRAIN[t].name}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field">
                    <label>Owner Kingdom</label>
                    <select id="wb-p-owner">
                        <option value="neutral" ${p.owner === 'neutral' ? 'selected' : ''}>— Neutral —</option>
                        <option value="player" ${p.owner === 'player' ? 'selected' : ''}>— Player —</option>
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}" ${p.owner === k ? 'selected' : ''}>${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field">
                    <label>Development (1-10)</label>
                    <input type="number" id="wb-p-dev" min="1" max="10" value="${p.dev || 1}">
                </div>
                <div class="wb-field">
                    <label>Garrison</label>
                    <input type="number" id="wb-p-garrison" min="0" max="9999" value="${p.garrison || 0}">
                </div>
                <div class="wb-field">
                    <label>Fort Level (0-3)</label>
                    <input type="number" id="wb-p-fort" min="0" max="3" value="${p.fort || 0}">
                </div>
                <div class="wb-field">
                    <label>Population (optional)</label>
                    <input type="number" id="wb-p-pop" min="0" value="${meta.population || ''}" placeholder="e.g. 5000">
                </div>
                <div class="wb-field">
                    <label>Culture</label>
                    <input type="text" id="wb-p-culture" value="${esc(meta.culture || '')}" placeholder="e.g. Feudal">
                </div>
                <div class="wb-field">
                    <label>Religion</label>
                    <select id="wb-p-religion">
                        <option value="">— Default —</option>
                        ${WB_RELIGIONS.map(r => `<option value="${r}" ${meta.religion === r ? 'selected' : ''}>${r}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field">
                    <label>Resources (comma-separated)</label>
                    <input type="text" id="wb-p-resources" value="${esc(meta.resources || '')}" placeholder="Iron, Wood, Fish">
                </div>
                <div class="wb-field">
                    <label>Stability (0-100)</label>
                    <input type="number" id="wb-p-stability" min="0" max="100" value="${meta.stability != null ? meta.stability : ''}" placeholder="50">
                </div>
                <div class="wb-field">
                    <label>Settlement Type</label>
                    <select id="wb-p-settlement">
                        <option value="">— None —</option>
                        ${Object.keys(WB_SETTLEMENTS).map(k => `<option value="${k}" ${meta.settlementType === k ? 'selected' : ''}>${WB_SETTLEMENTS[k].icon} ${WB_SETTLEMENTS[k].name}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field">
                    <label>Is Capital</label>
                    <select id="wb-p-capital">
                        <option value="0" ${!meta.isCapital ? 'selected' : ''}>No</option>
                        <option value="1" ${meta.isCapital ? 'selected' : ''}>Yes</option>
                    </select>
                </div>
                <div class="wb-field">
                    <label>Coastal</label>
                    <select id="wb-p-coastal">
                        <option value="0" ${!meta.coastal ? 'selected' : ''}>No</option>
                        <option value="1" ${meta.coastal ? 'selected' : ''}>Yes</option>
                    </select>
                </div>
                <div style="margin-top:10px;">
                    <button class="wb-btn wb-primary" id="wb-p-save">Save Changes</button>
                    <button class="wb-btn" id="wb-p-clearmeta">Clear Meta</button>
                </div>
            `;
        }
        pc.innerHTML = html;

        // Wire
        const saveBtn = document.getElementById('wb-p-save');
        if (saveBtn) saveBtn.addEventListener('click', () => {
            if (!p) return;
            wb_pushHistory();
            p.name = document.getElementById('wb-p-name').value || p.name;
            p.terrain = document.getElementById('wb-p-terrain').value;
            p.owner = document.getElementById('wb-p-owner').value;
            p.dev = clamp(parseInt(document.getElementById('wb-p-dev').value, 10) || 1, 1, 10);
            p.garrison = clamp(parseInt(document.getElementById('wb-p-garrison').value, 10) || 0, 0, 9999);
            p.fort = clamp(parseInt(document.getElementById('wb-p-fort').value, 10) || 0, 0, 3);
            // Save meta
            const meta = wb_state.provinceMeta[p.id] || {};
            meta.population = parseInt(document.getElementById('wb-p-pop').value, 10) || null;
            meta.culture = document.getElementById('wb-p-culture').value || null;
            meta.religion = document.getElementById('wb-p-religion').value || null;
            meta.resources = document.getElementById('wb-p-resources').value || null;
            meta.stability = parseInt(document.getElementById('wb-p-stability').value, 10) || null;
            meta.settlementType = document.getElementById('wb-p-settlement').value || null;
            meta.isCapital = document.getElementById('wb-p-capital').value === '1';
            meta.coastal = document.getElementById('wb-p-coastal').value === '1';
            wb_state.provinceMeta[p.id] = meta;
            // Update kingdom provinces list
            if (p.owner !== 'player' && p.owner !== 'neutral') {
                Object.keys(wb_state.customKingdoms).forEach(k => {
                    const kd = wb_state.customKingdoms[k];
                    if (k === p.owner) {
                        if (!kd.provinces.includes(p.id)) kd.provinces.push(p.id);
                    } else {
                        kd.provinces = kd.provinces.filter(pid => pid !== p.id);
                    }
                });
            }
            wb_renderCanvas();
            wb_renderSidebar();
            wb_renderRightBar();
            wb_toast(`Saved ${p.name}`);
        });
        const clearBtn = document.getElementById('wb-p-clearmeta');
        if (clearBtn) clearBtn.addEventListener('click', () => {
            if (!p) return;
            wb_pushHistory();
            delete wb_state.provinceMeta[p.id];
            wb_renderCanvas();
            wb_renderRightBar();
            wb_toast('Cleared province meta');
        });
    }

    // ---------- KINGDOMS PANEL ----------
    function wb_renderKingdomsPanel(pc) {
        let html = `<h4>Kingdoms</h4>
            <div class="wb-preset-grid">
                ${Object.keys(WB_KINGDOM_PRESETS).map(k => {
                    const p = WB_KINGDOM_PRESETS[k];
                    return `<div class="wb-preset-card" data-preset="${k}">
                        <div class="wb-preset-name">${p.name}</div>
                        <div class="wb-preset-desc">${p.gov} · ${p.minProvs}+ provinces</div>
                    </div>`;
                }).join('')}
            </div>
            <button class="wb-btn wb-primary" id="wb-k-new">+ Create New Kingdom</button>
            <hr style="border-color:#3a3545; margin:10px 0;">
        `;
        const ks = Object.keys(wb_state.customKingdoms);
        if (!ks.length) {
            html += `<div class="wb-empty">No kingdoms yet. Use a preset or click "Create New Kingdom".</div>`;
        } else {
            ks.forEach(k => {
                const kd = wb_state.customKingdoms[k];
                html += `<div class="wb-card ${wb_state.selectedKingdomForPaint === k ? 'wb-selected' : ''}" data-kingdom-card="${k}">
                    <h5><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${kd.color};margin-right:6px;border:1px solid #000;"></span>${esc(kd.name)}</h5>
                    <div class="wb-card-sub">${kd.gov} · ${kd.provinces.length} provinces · 💰${kd.gold} ⚜${kd.prestige} ⚔${kd.manpower}</div>
                    <div class="wb-card-sub">Culture: ${esc(kd.culture||'—')} · Religion: ${esc(kd.religion||'—')}</div>
                    <div class="wb-card-actions">
                        <button class="wb-mini-btn" data-km-action="paint" data-km-id="${k}">Paint</button>
                        <button class="wb-mini-btn" data-km-action="edit" data-km-id="${k}">Edit</button>
                        <button class="wb-mini-btn wb-danger" data-km-action="delete" data-km-id="${k}">Delete</button>
                    </div>
                </div>`;
            });
        }
        pc.innerHTML = html;

        // Wire presets
        pc.querySelectorAll('[data-preset]').forEach(card => {
            card.addEventListener('click', () => wb_createKingdomFromPreset(card.dataset.preset));
        });
        const newBtn = document.getElementById('wb-k-new');
        if (newBtn) newBtn.addEventListener('click', () => wb_createKingdomFromPreset('minor_kingdom', true));
        // Wire cards
        pc.querySelectorAll('[data-kingdom-card]').forEach(card => {
            card.addEventListener('click', e => {
                if (e.target.dataset.kmAction) return;
                wb_state.selectedKingdomForPaint = card.dataset.kingdomCard;
                wb_renderSidebar();
                wb_renderRightBar();
            });
        });
        pc.querySelectorAll('[data-km-action]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.kmId;
                const action = btn.dataset.kmAction;
                if (action === 'paint') {
                    wb_state.selectedKingdomForPaint = id;
                    wb_state.tool = 'kingdom_paint';
                    wb_renderSidebar();
                    wb_toast(`Paint mode: click provinces to assign to ${wb_state.customKingdoms[id].name}`);
                } else if (action === 'edit') {
                    wb_openKingdomEditor(id);
                } else if (action === 'delete') {
                    if (confirm(`Delete kingdom "${wb_state.customKingdoms[id].name}"? Its provinces will become neutral.`)) {
                        wb_pushHistory();
                        const ms = getMapState();
                        if (ms) ms.provinces.forEach(p => { if (p.owner === id) p.owner = 'neutral'; });
                        wb_state.customArmies = wb_state.customArmies.filter(a => a.owner !== id);
                        delete wb_state.customKingdoms[id];
                        if (wb_state.selectedKingdomForPaint === id) wb_state.selectedKingdomForPaint = null;
                        wb_renderCanvas();
                        wb_renderSidebar();
                        wb_renderRightBar();
                        wb_toast('Kingdom deleted');
                    }
                }
            });
        });
    }

    function wb_createKingdomFromPreset(presetId, isCustom) {
        try {
            const preset = WB_KINGDOM_PRESETS[presetId] || WB_KINGDOM_PRESETS.minor_kingdom;
            const id = uid('wb_k_');
            const nameBase = isCustom ? 'New Kingdom' : preset.name;
            const usedNames = Object.values(wb_state.customKingdoms).map(k => k.name);
            let name = nameBase;
            let n = 2;
            while (usedNames.includes(name)) { name = nameBase + ' ' + n++; }
            const color = WB_COLOR_PALETTE[Object.keys(wb_state.customKingdoms).length % WB_COLOR_PALETTE.length];
            const k = {
                id, name, color, gov: preset.gov, culture: preset.culture, religion: preset.religion,
                rulerId: null, gold: preset.gold, prestige: preset.prestige, manpower: preset.manpower,
                banner: null, provinces: [], capitalId: null, faithId: preset.religion,
                motto: '', lore: '',
            };
            wb_state.customKingdoms[id] = k;
            wb_state.selectedKingdomForPaint = id;
            wb_state.tool = 'kingdom_paint';
            wb_pushHistory();
            wb_renderSidebar();
            wb_renderRightBar();
            wb_toast(`Created "${name}" — paint provinces on the map to assign territory`);
        } catch (e) { err('createKingdomFromPreset', e); }
    }

    function wb_openKingdomEditor(id) {
        try {
            const k = wb_state.customKingdoms[id];
            if (!k) return;
            const pc = document.getElementById('wb-panel-content');
            pc.innerHTML = `
                <h4>Edit Kingdom</h4>
                <div class="wb-field"><label>Name</label><input type="text" id="wb-ke-name" value="${esc(k.name)}"></div>
                <div class="wb-field"><label>Government</label>
                    <select id="wb-ke-gov">${WB_GOV_TYPES.map(g => `<option value="${g}" ${k.gov === g ? 'selected' : ''}>${g}</option>`).join('')}</select>
                </div>
                <div class="wb-field"><label>Culture</label>
                    <select id="wb-ke-culture">${WB_CULTURES.map(c => `<option value="${c}" ${k.culture === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
                </div>
                <div class="wb-field"><label>Religion</label>
                    <select id="wb-ke-religion">${WB_RELIGIONS.map(r => `<option value="${r}" ${k.religion === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
                </div>
                <div class="wb-field"><label>Starting Gold</label><input type="number" id="wb-ke-gold" value="${k.gold}"></div>
                <div class="wb-field"><label>Starting Prestige</label><input type="number" id="wb-ke-prestige" value="${k.prestige}"></div>
                <div class="wb-field"><label>Starting Manpower</label><input type="number" id="wb-ke-manpower" value="${k.manpower}"></div>
                <div class="wb-field"><label>Motto</label><input type="text" id="wb-ke-motto" value="${esc(k.motto || '')}" placeholder="Hear me roar"></div>
                <div class="wb-field"><label>Lore</label><textarea id="wb-ke-lore" placeholder="A short history...">${esc(k.lore || '')}</textarea></div>
                <div class="wb-field"><label>Color</label>
                    <div class="wb-color-row">
                        ${WB_COLOR_PALETTE.map(c => `<div class="wb-color-swatch ${k.color === c ? 'wb-active' : ''}" data-color="${c}" style="background:${c}"></div>`).join('')}
                    </div>
                </div>
                <div class="wb-field"><label>Ruler</label>
                    <select id="wb-ke-ruler">
                        <option value="">— Auto-generate —</option>
                        ${Object.keys(wb_state.customCharacters).map(c => `<option value="${c}" ${k.rulerId === c ? 'selected' : ''}>${esc(wb_state.customCharacters[c].name)} (${esc(wb_state.customCharacters[c].title||'')})</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field"><label>Banner</label>
                    <select id="wb-ke-banner">
                        <option value="">— Default —</option>
                        <option value="banner_lion" ${k.banner === 'banner_lion' ? 'selected' : ''}>Lion</option>
                        <option value="banner_wolf" ${k.banner === 'banner_wolf' ? 'selected' : ''}>Wolf</option>
                        <option value="banner_eagle" ${k.banner === 'banner_eagle' ? 'selected' : ''}>Eagle</option>
                        <option value="banner_dragon" ${k.banner === 'banner_dragon' ? 'selected' : ''}>Dragon</option>
                        <option value="banner_stag" ${k.banner === 'banner_stag' ? 'selected' : ''}>Stag</option>
                        <option value="banner_rose" ${k.banner === 'banner_rose' ? 'selected' : ''}>Rose</option>
                    </select>
                </div>
                <div class="wb-field"><label>Provinces (${k.provinces.length})</label>
                    <div class="wb-list" style="max-height:120px;">
                        ${k.provinces.length ? k.provinces.map(pid => {
                            const p = wb_getProvinceById(pid);
                            return `<div class="wb-list-item"><span>${p ? esc(p.name) : pid}</span></div>`;
                        }).join('') : '<div style="padding:4px;font-size:0.78rem;color:#7a7a8a;">No provinces. Use Paint mode to assign.</div>'}
                    </div>
                </div>
                <div style="margin-top:10px;">
                    <button class="wb-btn wb-primary" id="wb-ke-save">Save</button>
                    <button class="wb-btn" id="wb-ke-cancel">Cancel</button>
                </div>
            `;
            document.getElementById('wb-ke-save').addEventListener('click', () => {
                wb_pushHistory();
                k.name = document.getElementById('wb-ke-name').value || k.name;
                k.gov = document.getElementById('wb-ke-gov').value;
                k.culture = document.getElementById('wb-ke-culture').value;
                k.religion = document.getElementById('wb-ke-religion').value;
                k.faithId = k.religion;
                k.gold = parseInt(document.getElementById('wb-ke-gold').value, 10) || 0;
                k.prestige = parseInt(document.getElementById('wb-ke-prestige').value, 10) || 0;
                k.manpower = parseInt(document.getElementById('wb-ke-manpower').value, 10) || 0;
                k.motto = document.getElementById('wb-ke-motto').value;
                k.lore = document.getElementById('wb-ke-lore').value;
                k.rulerId = document.getElementById('wb-ke-ruler').value || null;
                k.banner = document.getElementById('wb-ke-banner').value || null;
                pc.querySelectorAll('.wb-color-swatch.wb-active').forEach(s => { k.color = s.dataset.color; });
                wb_renderCanvas();
                wb_renderSidebar();
                wb_renderRightBar();
                wb_toast(`Saved "${k.name}"`);
            });
            document.getElementById('wb-ke-cancel').addEventListener('click', () => wb_renderRightBar());
            pc.querySelectorAll('.wb-color-swatch').forEach(s => {
                s.addEventListener('click', () => {
                    pc.querySelectorAll('.wb-color-swatch').forEach(o => o.classList.remove('wb-active'));
                    s.classList.add('wb-active');
                });
            });
        } catch (e) { err('openKingdomEditor', e); }
    }

    // ---------- HOUSES PANEL ----------
    function wb_renderHousesPanel(pc) {
        let html = `<h4>Noble Houses</h4>
            <div class="wb-preset-grid">
                ${Object.keys(WB_HOUSE_PRESETS).map(k => {
                    const p = WB_HOUSE_PRESETS[k];
                    return `<div class="wb-preset-card" data-hpreset="${k}">
                        <div class="wb-preset-name">${p.name}</div>
                        <div class="wb-preset-desc">${p.minProvs}+ province(s)</div>
                    </div>`;
                }).join('')}
            </div>
            <button class="wb-btn wb-primary" id="wb-h-new">+ Create New House</button>
            <hr style="border-color:#3a3545; margin:10px 0;">
        `;
        const hs = Object.keys(wb_state.customHouses);
        if (!hs.length) {
            html += `<div class="wb-empty">No houses yet.</div>`;
        } else {
            hs.forEach(h => {
                const hd = wb_state.customHouses[h];
                html += `<div class="wb-card" data-house-card="${h}">
                    <h5>⚜ ${esc(hd.name)} <span style="color:#9a9aaa; font-weight:normal; font-size:0.85em;">of ${esc(hd.dynasty||'—')}</span></h5>
                    <div class="wb-card-sub">${hd.motto ? '"' + esc(hd.motto) + '"' : '(no motto)'}</div>
                    <div class="wb-card-sub">${hd.provinces.length} province(s) · Traits: ${hd.traits.length ? hd.traits.join(', ') : '—'}</div>
                    <div class="wb-card-actions">
                        <button class="wb-mini-btn" data-hm-action="edit" data-hm-id="${h}">Edit</button>
                        <button class="wb-mini-btn wb-danger" data-hm-action="delete" data-hm-id="${h}">Delete</button>
                    </div>
                </div>`;
            });
        }
        pc.innerHTML = html;

        pc.querySelectorAll('[data-hpreset]').forEach(card => {
            card.addEventListener('click', () => wb_createHouseFromPreset(card.dataset.hpreset));
        });
        const newBtn = document.getElementById('wb-h-new');
        if (newBtn) newBtn.addEventListener('click', () => wb_createHouseFromPreset('minor', true));
        pc.querySelectorAll('[data-hm-action]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.hmId;
                const action = btn.dataset.hmAction;
                if (action === 'edit') wb_openHouseEditor(id);
                else if (action === 'delete') {
                    if (confirm(`Delete house "${wb_state.customHouses[id].name}"?`)) {
                        wb_pushHistory();
                        delete wb_state.customHouses[id];
                        wb_renderRightBar();
                        wb_toast('House deleted');
                    }
                }
            });
        });
    }

    function wb_createHouseFromPreset(presetId, isCustom) {
        try {
            const preset = WB_HOUSE_PRESETS[presetId] || WB_HOUSE_PRESETS.minor;
            const id = uid('wb_h_');
            const nameBase = isCustom ? 'New House' : preset.name;
            const usedNames = Object.values(wb_state.customHouses).map(h => h.name);
            let name = nameBase;
            let n = 2;
            while (usedNames.includes(name)) { name = nameBase + ' ' + n++; }
            const h = {
                id, name, dynasty: name, motto: preset.note || '',
                lore: '', banner: null, headId: null, provinces: [],
                traits: preset.traitPool.slice(0, 1), stats: Object.assign({}, preset.stats),
                relationType: 'Neutral', relationTargetId: null,
            };
            wb_state.customHouses[id] = h;
            wb_pushHistory();
            wb_openHouseEditor(id);
            wb_toast(`Created house "${name}"`);
        } catch (e) { err('createHouseFromPreset', e); }
    }

    function wb_openHouseEditor(id) {
        try {
            const h = wb_state.customHouses[id];
            if (!h) return;
            const pc = document.getElementById('wb-panel-content');
            pc.innerHTML = `
                <h4>Edit Noble House</h4>
                <div class="wb-field"><label>House Name</label><input type="text" id="wb-he-name" value="${esc(h.name)}"></div>
                <div class="wb-field"><label>Dynasty</label><input type="text" id="wb-he-dynasty" value="${esc(h.dynasty||'')}"></div>
                <div class="wb-field"><label>Motto</label><input type="text" id="wb-he-motto" value="${esc(h.motto||'')}" placeholder="Winter is coming"></div>
                <div class="wb-field"><label>Lore</label><textarea id="wb-he-lore" placeholder="A short history...">${esc(h.lore||'')}</textarea></div>
                <div class="wb-field"><label>Banner</label>
                    <select id="wb-he-banner">
                        <option value="">— Default —</option>
                        ${['banner_lion','banner_wolf','banner_eagle','banner_dragon','banner_stag','banner_rose','banner_bear','banner_falcon'].map(b => `<option value="${b}" ${h.banner === b ? 'selected' : ''}>${b.replace('banner_','').replace(/^\w/,c=>c.toUpperCase())}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field"><label>Head of House</label>
                    <select id="wb-he-head">
                        <option value="">— Auto —</option>
                        ${Object.keys(wb_state.customCharacters).map(c => `<option value="${c}" ${h.headId === c ? 'selected' : ''}>${esc(wb_state.customCharacters[c].name)}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field"><label>Traits (comma-separated)</label>
                    <input type="text" id="wb-he-traits" value="${esc(h.traits.join(', '))}">
                </div>
                <div class="wb-field">
                    <label>Stats</label>
                    <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr 1fr; gap:4px;">
                        ${['dip','mar','ste','int','lrn'].map(s => `<div><div style="font-size:0.65rem; color:#9a9aaa; text-align:center;">${s.toUpperCase()}</div><input type="number" id="wb-he-stat-${s}" min="0" max="20" value="${h.stats[s]||0}" style="text-align:center; padding:2px;"></div>`).join('')}
                    </div>
                </div>
                <div class="wb-field"><label>Provinces</label>
                    <input type="text" id="wb-he-provs" value="${esc(h.provinces.join(', '))}" placeholder="p_0_0, p_1_2">
                    <div style="font-size:0.7rem; color:#9a9aaa; margin-top:2px;">Comma-separated province IDs</div>
                </div>
                <div class="wb-field"><label>Relation to Other House</label>
                    <select id="wb-he-reltype">
                        ${['Neutral','Ally','Rival','Vassal'].map(r => `<option value="${r}" ${h.relationType === r ? 'selected' : ''}>${r}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field"><label>Relation Target</label>
                    <select id="wb-he-reltarget">
                        <option value="">— None —</option>
                        ${Object.keys(wb_state.customHouses).filter(k => k !== id).map(k => `<option value="${k}" ${h.relationTargetId === k ? 'selected' : ''}>${esc(wb_state.customHouses[k].name)}</option>`).join('')}
                    </select>
                </div>
                <div style="margin-top:10px;">
                    <button class="wb-btn wb-primary" id="wb-he-save">Save</button>
                    <button class="wb-btn" id="wb-he-cancel">Cancel</button>
                </div>
            `;
            document.getElementById('wb-he-save').addEventListener('click', () => {
                wb_pushHistory();
                h.name = document.getElementById('wb-he-name').value || h.name;
                h.dynasty = document.getElementById('wb-he-dynasty').value;
                h.motto = document.getElementById('wb-he-motto').value;
                h.lore = document.getElementById('wb-he-lore').value;
                h.banner = document.getElementById('wb-he-banner').value || null;
                h.headId = document.getElementById('wb-he-head').value || null;
                h.traits = document.getElementById('wb-he-traits').value.split(',').map(t => t.trim()).filter(Boolean);
                ['dip','mar','ste','int','lrn'].forEach(s => {
                    h.stats[s] = clamp(parseInt(document.getElementById('wb-he-stat-'+s).value, 10) || 0, 0, 20);
                });
                h.provinces = document.getElementById('wb-he-provs').value.split(',').map(s => s.trim()).filter(Boolean);
                h.relationType = document.getElementById('wb-he-reltype').value;
                h.relationTargetId = document.getElementById('wb-he-reltarget').value || null;
                wb_renderRightBar();
                wb_toast(`Saved "${h.name}"`);
            });
            document.getElementById('wb-he-cancel').addEventListener('click', () => wb_renderRightBar());
        } catch (e) { err('openHouseEditor', e); }
    }

    // ---------- BUILDINGS PANEL ----------
    function wb_renderBuildingsPanel(pc) {
        const bts = getBuildingTypes();
        let html = `<h4>Buildings & Castles</h4>
            <div style="font-size:0.78rem; color:#9a9aaa; margin-bottom:8px;">
                Select a tool below, then click a province on the map to place. Switch tools in the left sidebar.
            </div>
            <div class="wb-field"><label>Castle Type (Castle tool)</label>
                <select id="wb-bp-castle">
                    ${Object.keys(WB_CASTLES).map(k => `<option value="${k}" ${wb_state.castleType === k ? 'selected' : ''}>${WB_CASTLES[k].icon} ${WB_CASTLES[k].name} (+${WB_CASTLES[k].garrison} gar, +${Math.round(WB_CASTLES[k].defense*100)}% def, ${WB_CASTLES[k].cost}g)</option>`).join('')}
                </select>
            </div>
            <div class="wb-field"><label>Building (Building tool)</label>
                <select id="wb-bp-building">
                    ${bts.map(b => `<option value="${b.id}" ${wb_state.buildingType === b.id ? 'selected' : ''}>${b.name} (${b.cost}g) — ${b.desc}</option>`).join('')}
                </select>
            </div>
            <div class="wb-field"><label>Special Structure</label>
                <select id="wb-bp-special">
                    ${Object.keys(WB_SPECIAL_STRUCTURES).map(k => `<option value="${k}" ${wb_state.specialStructure === k ? 'selected' : ''}>${WB_SPECIAL_STRUCTURES[k].icon} ${WB_SPECIAL_STRUCTURES[k].name} — ${WB_SPECIAL_STRUCTURES[k].desc}</option>`).join('')}
                </select>
            </div>
            <div style="margin-top:10px;">
                <button class="wb-btn" id="wb-bp-castle-tool">Use Castle Tool</button>
                <button class="wb-btn" id="wb-bp-build-tool">Use Building Tool</button>
                <button class="wb-btn" id="wb-bp-spec-tool">Use Special Tool</button>
            </div>
            <hr style="border-color:#3a3545; margin:12px 0;">
            <h4>Placed Special Structures</h4>
        `;
        if (!wb_state.specialStructures.length) {
            html += `<div class="wb-empty">No special structures placed yet.</div>`;
        } else {
            wb_state.specialStructures.forEach((s, i) => {
                const def = WB_SPECIAL_STRUCTURES[s.type];
                const p = wb_getProvinceById(s.provinceId);
                html += `<div class="wb-card">
                    <h5>${def ? def.icon : ''} ${def ? def.name : s.type}</h5>
                    <div class="wb-card-sub">at ${p ? esc(p.name) : s.provinceId}</div>
                    <div class="wb-card-actions"><button class="wb-mini-btn wb-danger" data-rm-spec="${i}">Remove</button></div>
                </div>`;
            });
        }
        pc.innerHTML = html;
        const cs = document.getElementById('wb-bp-castle'); if (cs) cs.addEventListener('change', e => { wb_state.castleType = e.target.value; wb_renderSidebar(); });
        const bs = document.getElementById('wb-bp-building'); if (bs) bs.addEventListener('change', e => { wb_state.buildingType = e.target.value; wb_renderSidebar(); });
        const ss = document.getElementById('wb-bp-special'); if (ss) ss.addEventListener('change', e => { wb_state.specialStructure = e.target.value; wb_renderSidebar(); });
        const ct = document.getElementById('wb-bp-castle-tool'); if (ct) ct.addEventListener('click', () => { wb_state.tool = 'castle'; wb_renderSidebar(); });
        const bt = document.getElementById('wb-bp-build-tool'); if (bt) bt.addEventListener('click', () => { wb_state.tool = 'building'; wb_renderSidebar(); });
        const st = document.getElementById('wb-bp-spec-tool'); if (st) st.addEventListener('click', () => { wb_state.tool = 'special'; wb_renderSidebar(); });
        pc.querySelectorAll('[data-rm-spec]').forEach(btn => {
            btn.addEventListener('click', () => {
                wb_pushHistory();
                wb_state.specialStructures.splice(parseInt(btn.dataset.rmSpec, 10), 1);
                wb_renderCanvas();
                wb_renderRightBar();
            });
        });
    }

    // ---------- UNITS PANEL ----------
    function wb_renderUnitsPanel(pc) {
        let html = `<h4>Armies & Units</h4>
            <div class="wb-preset-grid">
                ${Object.keys(WB_UNIT_PRESETS).map(k => {
                    const p = WB_UNIT_PRESETS[k];
                    return `<div class="wb-preset-card" data-upreset="${k}">
                        <div class="wb-preset-name">${p.name}</div>
                        <div class="wb-preset-desc">${p.composition.length} squad type(s)</div>
                    </div>`;
                }).join('')}
            </div>
            <div style="font-size:0.75rem; color:#9a9aaa; margin:6px 0;">Click a preset, then click a province to station that force.</div>
            <hr style="border-color:#3a3545; margin:10px 0;">
            <h4>Stationed Armies</h4>
        `;
        if (!wb_state.customArmies.length) {
            html += `<div class="wb-empty">No armies stationed. Use the Units tool in the sidebar to place troops, or click a preset above then click a province.</div>`;
        } else {
            wb_state.customArmies.forEach((a, i) => {
                const p = wb_getProvinceById(a.provinceId);
                const uts = getUnitTypes();
                const ut = uts[a.type];
                const owner = a.owner === 'player' ? 'Player' : (wb_state.customKingdoms[a.owner] ? wb_state.customKingdoms[a.owner].name : a.owner);
                html += `<div class="wb-card" data-army-idx="${i}">
                    <h5>${ut ? ut.icon : '⚔'} ${esc(a.name)}</h5>
                    <div class="wb-card-sub">${ut ? ut.name : a.type} · ${a.strength} troops · Owner: ${esc(owner)}</div>
                    <div class="wb-card-sub">at ${p ? esc(p.name) : a.provinceId}</div>
                    <div class="wb-card-actions">
                        <button class="wb-mini-btn" data-am-action="reinforce" data-am-idx="${i}">+50</button>
                        <button class="wb-mini-btn wb-danger" data-am-action="disband" data-am-idx="${i}">Disband</button>
                    </div>
                </div>`;
            });
        }
        pc.innerHTML = html;

        pc.querySelectorAll('[data-upreset]').forEach(card => {
            card.addEventListener('click', () => {
                const preset = WB_UNIT_PRESETS[card.dataset.upreset];
                if (!preset) return;
                wb_state.unitPresetPending = card.dataset.upreset;
                wb_toast(`Preset "${preset.name}" ready — click a province on the map to station it`);
                wb_state.tool = 'unit';
                wb_renderSidebar();
            });
        });
        pc.querySelectorAll('[data-am-action]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.amIdx, 10);
                const a = wb_state.customArmies[idx];
                if (!a) return;
                if (btn.dataset.amAction === 'reinforce') {
                    wb_pushHistory();
                    a.strength += 50;
                    wb_renderCanvas();
                    wb_renderRightBar();
                    wb_toast(`+50 troops to ${a.name}`);
                } else if (btn.dataset.amAction === 'disband') {
                    if (confirm(`Disband "${a.name}"?`)) {
                        wb_pushHistory();
                        wb_state.customArmies.splice(idx, 1);
                        wb_renderCanvas();
                        wb_renderRightBar();
                        wb_toast('Army disbanded');
                    }
                }
            });
        });
    }

    // ---------- CHARACTERS PANEL ----------
    function wb_renderCharactersPanel(pc) {
        let html = `<h4>Characters</h4>
            <div class="wb-preset-grid">
                ${Object.keys(WB_CHARACTER_PRESETS).map(k => {
                    const p = WB_CHARACTER_PRESETS[k];
                    return `<div class="wb-preset-card" data-cpreset="${k}">
                        <div class="wb-preset-name">${p.name}</div>
                        <div class="wb-preset-desc">${p.title}</div>
                    </div>`;
                }).join('')}
            </div>
            <button class="wb-btn wb-primary" id="wb-c-new">+ Create New Character</button>
            <hr style="border-color:#3a3545; margin:10px 0;">
        `;
        const cs = Object.keys(wb_state.customCharacters);
        if (!cs.length) {
            html += `<div class="wb-empty">No custom characters. Use a preset or click "Create New Character".</div>`;
        } else {
            cs.forEach(c => {
                const cd = wb_state.customCharacters[c];
                html += `<div class="wb-card" data-char-card="${c}">
                    <h5>${esc(cd.name)} <span style="color:#9a9aaa;font-weight:normal;font-size:0.85em;">${esc(cd.title||'')}</span></h5>
                    <div class="wb-card-sub">DIP${cd.stats.dip} MAR${cd.stats.mar} STE${cd.stats.ste} INT${cd.stats.int} LRN${cd.stats.lrn}</div>
                    <div class="wb-card-sub">Traits: ${cd.traits.length ? cd.traits.join(', ') : '—'}</div>
                    <div class="wb-card-actions">
                        <button class="wb-mini-btn" data-cm-action="edit" data-cm-id="${c}">Edit</button>
                        <button class="wb-mini-btn wb-danger" data-cm-action="delete" data-cm-id="${c}">Delete</button>
                    </div>
                </div>`;
            });
        }
        pc.innerHTML = html;

        pc.querySelectorAll('[data-cpreset]').forEach(card => {
            card.addEventListener('click', () => wb_createCharacterFromPreset(card.dataset.cpreset));
        });
        const newBtn = document.getElementById('wb-c-new');
        if (newBtn) newBtn.addEventListener('click', () => wb_createCharacterFromPreset('commander', true));
        pc.querySelectorAll('[data-cm-action]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const id = btn.dataset.cmId;
                const action = btn.dataset.cmAction;
                if (action === 'edit') wb_openCharacterEditor(id);
                else if (action === 'delete') {
                    if (confirm(`Delete character "${wb_state.customCharacters[id].name}"?`)) {
                        wb_pushHistory();
                        delete wb_state.customCharacters[id];
                        wb_renderRightBar();
                        wb_toast('Character deleted');
                    }
                }
            });
        });
    }

    function wb_createCharacterFromPreset(presetId, isCustom) {
        try {
            const preset = WB_CHARACTER_PRESETS[presetId] || WB_CHARACTER_PRESETS.commander;
            const id = uid('wb_c_');
            const names = ['Aldric','Bryn','Cassius','Darian','Elena','Finn','Gareth','Helena','Ivor','Jora','Kael','Lyra','Mira','Nestor','Orla','Percy','Quinn','Rhea','Sten','Thora','Ulric','Vera','Wren','Xander','Yseult','Zara'];
            const name = isCustom ? 'New Character' : pick(names);
            const traits = preset.traitPool.slice();
            const c = {
                id, name, title: preset.title,
                portraitSeed: name.slice(0, 2).toUpperCase(),
                stats: Object.assign({}, preset.stats),
                traits: traits.slice(0, 2),
                court: null, relations: [],
                description: preset.note || '',
                age: rand(25, 55),
            };
            wb_state.customCharacters[id] = c;
            wb_pushHistory();
            wb_openCharacterEditor(id);
            wb_toast(`Created character "${c.name}"`);
        } catch (e) { err('createCharacterFromPreset', e); }
    }

    function wb_openCharacterEditor(id) {
        try {
            const c = wb_state.customCharacters[id];
            if (!c) return;
            const pc = document.getElementById('wb-panel-content');
            pc.innerHTML = `
                <h4>Edit Character</h4>
                <div class="wb-field"><label>Name</label><input type="text" id="wb-ce-name" value="${esc(c.name)}"></div>
                <div class="wb-field"><label>Title</label><input type="text" id="wb-ce-title" value="${esc(c.title||'')}" placeholder="Duke, Marshal, etc."></div>
                <div class="wb-field"><label>Portrait Seed (2 letters)</label><input type="text" id="wb-ce-seed" value="${esc(c.portraitSeed||'')}" maxlength="3"></div>
                <div class="wb-field"><label>Age</label><input type="number" id="wb-ce-age" min="0" max="120" value="${c.age||30}"></div>
                <div class="wb-field">
                    <label>Stats (0-20)</label>
                    <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr 1fr; gap:4px;">
                        ${[['dip','DIP'],['mar','MAR'],['ste','STE'],['int','INT'],['lrn','LRN']].map(([k,l]) => `<div><div style="font-size:0.65rem; color:#9a9aaa; text-align:center;">${l}</div><input type="number" id="wb-ce-stat-${k}" min="0" max="20" value="${c.stats[k]||0}" style="text-align:center; padding:2px;"></div>`).join('')}
                    </div>
                </div>
                <div class="wb-field"><label>Traits (comma-separated)</label><input type="text" id="wb-ce-traits" value="${esc(c.traits.join(', '))}"></div>
                <div class="wb-field"><label>Court (kingdom ID or 'wanderer')</label>
                    <select id="wb-ce-court">
                        <option value="wanderer" ${!c.court || c.court === 'wanderer' ? 'selected' : ''}>Wanderer</option>
                        <option value="player" ${c.court === 'player' ? 'selected' : ''}>Player's Court</option>
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}" ${c.court === k ? 'selected' : ''}>${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                    </select>
                </div>
                <div class="wb-field"><label>Description</label><textarea id="wb-ce-desc" placeholder="Background lore...">${esc(c.description||'')}</textarea></div>
                <div style="margin-top:10px;">
                    <button class="wb-btn wb-primary" id="wb-ce-save">Save</button>
                    <button class="wb-btn" id="wb-ce-cancel">Cancel</button>
                </div>
            `;
            document.getElementById('wb-ce-save').addEventListener('click', () => {
                wb_pushHistory();
                c.name = document.getElementById('wb-ce-name').value || c.name;
                c.title = document.getElementById('wb-ce-title').value;
                c.portraitSeed = document.getElementById('wb-ce-seed').value || c.name.slice(0,2).toUpperCase();
                c.age = clamp(parseInt(document.getElementById('wb-ce-age').value, 10) || 30, 0, 120);
                ['dip','mar','ste','int','lrn'].forEach(s => {
                    c.stats[s] = clamp(parseInt(document.getElementById('wb-ce-stat-'+s).value, 10) || 0, 0, 20);
                });
                c.traits = document.getElementById('wb-ce-traits').value.split(',').map(t => t.trim()).filter(Boolean);
                c.court = document.getElementById('wb-ce-court').value;
                c.description = document.getElementById('wb-ce-desc').value;
                wb_renderRightBar();
                wb_toast(`Saved "${c.name}"`);
            });
            document.getElementById('wb-ce-cancel').addEventListener('click', () => wb_renderRightBar());
        } catch (e) { err('openCharacterEditor', e); }
    }

    // ---------- RELATIONS PANEL ----------
    function wb_renderRelationsPanel(pc) {
        let html = `<h4>Relationships</h4>
            <div style="font-size:0.78rem; color:#9a9aaa; margin-bottom:8px;">
                Define diplomatic relations between kingdoms, character relationships, and ongoing wars.
            </div>
            <h5 style="color:#d4af37; margin:10px 0 4px 0;">Diplomatic Relations</h5>
        `;
        const kIds = Object.keys(wb_state.customKingdoms);
        if (kIds.length < 2) {
            html += `<div class="wb-empty">Need at least 2 kingdoms to define relations.</div>`;
        } else {
            html += `<div class="wb-preset-grid" style="grid-template-columns:1fr;">
                <button class="wb-btn wb-primary" id="wb-rel-new-diplo">+ Add Diplomatic Relation</button>
            </div>`;
            if (wb_state.customRelations.diplo.length) {
                wb_state.customRelations.diplo.forEach((r, i) => {
                    const a = wb_state.customKingdoms[r.from];
                    const b = wb_state.customKingdoms[r.to];
                    html += `<div class="wb-card">
                        <h5>${a ? esc(a.name) : r.from} ↔ ${b ? esc(b.name) : r.to}</h5>
                        <div class="wb-card-sub">${r.type} · Opinion: ${r.opinion||0}</div>
                        <div class="wb-card-actions"><button class="wb-mini-btn wb-danger" data-rm-rel="diplo" data-rm-idx="${i}">Remove</button></div>
                    </div>`;
                });
            }
        }
        html += `<h5 style="color:#d4af37; margin:14px 0 4px 0;">Character Relationships</h5>`;
        const cIds = Object.keys(wb_state.customCharacters);
        if (cIds.length < 2) {
            html += `<div class="wb-empty">Need at least 2 characters to define relationships.</div>`;
        } else {
            html += `<button class="wb-btn wb-primary" id="wb-rel-new-char">+ Add Character Relation</button>`;
            if (wb_state.customRelations.chars.length) {
                wb_state.customRelations.chars.forEach((r, i) => {
                    const a = wb_state.customCharacters[r.from];
                    const b = wb_state.customCharacters[r.to];
                    html += `<div class="wb-card">
                        <h5>${a ? esc(a.name) : r.from} — ${b ? esc(b.name) : r.to}</h5>
                        <div class="wb-card-sub">${r.type} · Opinion: ${r.opinion||0}</div>
                        <div class="wb-card-actions"><button class="wb-mini-btn wb-danger" data-rm-rel="chars" data-rm-idx="${i}">Remove</button></div>
                    </div>`;
                });
            }
        }
        html += `<h5 style="color:#d4af37; margin:14px 0 4px 0;">Ongoing Wars</h5>`;
        html += `<button class="wb-btn wb-primary" id="wb-rel-new-war">+ Create War</button>`;
        if (wb_state.customRelations.wars.length) {
            wb_state.customRelations.wars.forEach((w, i) => {
                const a = wb_state.customKingdoms[w.attacker];
                const b = wb_state.customKingdoms[w.defender];
                html += `<div class="wb-card">
                    <h5>${w.name || 'War'}</h5>
                    <div class="wb-card-sub">${a ? esc(a.name) : w.attacker} vs ${b ? esc(b.name) : w.defender}</div>
                    <div class="wb-card-sub">CB: ${w.cb||'Conquest'} · War Score: ${w.warScore||0}</div>
                    <div class="wb-card-actions"><button class="wb-mini-btn wb-danger" data-rm-rel="wars" data-rm-idx="${i}">End War</button></div>
                </div>`;
            });
        }
        pc.innerHTML = html;

        const newDiplo = document.getElementById('wb-rel-new-diplo');
        if (newDiplo) newDiplo.addEventListener('click', () => wb_openRelEditor('diplo'));
        const newChar = document.getElementById('wb-rel-new-char');
        if (newChar) newChar.addEventListener('click', () => wb_openRelEditor('chars'));
        const newWar = document.getElementById('wb-rel-new-war');
        if (newWar) newWar.addEventListener('click', () => wb_openRelEditor('wars'));
        pc.querySelectorAll('[data-rm-rel]').forEach(btn => {
            btn.addEventListener('click', () => {
                wb_pushHistory();
                const cat = btn.dataset.rmRel;
                const idx = parseInt(btn.dataset.rmIdx, 10);
                wb_state.customRelations[cat].splice(idx, 1);
                wb_renderRightBar();
            });
        });
    }

    function wb_openRelEditor(kind) {
        try {
            const pc = document.getElementById('wb-panel-content');
            let html = `<h4>${kind === 'diplo' ? 'Diplomatic Relation' : kind === 'chars' ? 'Character Relation' : 'War'}</h4>`;
            if (kind === 'wars') {
                html += `
                    <div class="wb-field"><label>War Name</label><input type="text" id="wb-rl-name" value="War of the Roses"></div>
                    <div class="wb-field"><label>Attacker</label><select id="wb-rl-from">
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}">${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                        <option value="player">Player</option>
                    </select></div>
                    <div class="wb-field"><label>Defender</label><select id="wb-rl-to">
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}">${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                        <option value="player">Player</option>
                    </select></div>
                    <div class="wb-field"><label>Casus Belli</label><select id="wb-rl-type">
                        <option>Conquest</option><option>Claim Throne</option><option>Holy War</option><option>Independence</option><option>Border Dispute</option><option>Raid</option>
                    </select></div>
                    <div class="wb-field"><label>War Score (-100 to 100)</label><input type="number" id="wb-rl-op" value="0" min="-100" max="100"></div>
                `;
            } else if (kind === 'diplo') {
                html += `
                    <div class="wb-field"><label>Kingdom A</label><select id="wb-rl-from">
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}">${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                        <option value="player">Player</option>
                    </select></div>
                    <div class="wb-field"><label>Kingdom B</label><select id="wb-rl-to">
                        ${Object.keys(wb_state.customKingdoms).map(k => `<option value="${k}">${esc(wb_state.customKingdoms[k].name)}</option>`).join('')}
                        <option value="player">Player</option>
                    </select></div>
                    <div class="wb-field"><label>Relation Type</label><select id="wb-rl-type">
                        ${WB_RELATION_TYPES.map(r => `<option>${r}</option>`).join('')}
                    </select></div>
                    <div class="wb-field"><label>Opinion (-100 to 100)</label><input type="number" id="wb-rl-op" value="0" min="-100" max="100"></div>
                `;
            } else {
                html += `
                    <div class="wb-field"><label>Character A</label><select id="wb-rl-from">
                        ${Object.keys(wb_state.customCharacters).map(k => `<option value="${k}">${esc(wb_state.customCharacters[k].name)}</option>`).join('')}
                    </select></div>
                    <div class="wb-field"><label>Character B</label><select id="wb-rl-to">
                        ${Object.keys(wb_state.customCharacters).map(k => `<option value="${k}">${esc(wb_state.customCharacters[k].name)}</option>`).join('')}
                    </select></div>
                    <div class="wb-field"><label>Relation Type</label><select id="wb-rl-type">
                        ${WB_CHAR_RELATIONS.map(r => `<option>${r}</option>`).join('')}
                    </select></div>
                    <div class="wb-field"><label>Opinion (-100 to 100)</label><input type="number" id="wb-rl-op" value="0" min="-100" max="100"></div>
                `;
            }
            html += `<div style="margin-top:10px;">
                <button class="wb-btn wb-primary" id="wb-rl-save">Save</button>
                <button class="wb-btn" id="wb-rl-cancel">Cancel</button>
            </div>`;
            pc.innerHTML = html;
            document.getElementById('wb-rl-save').addEventListener('click', () => {
                wb_pushHistory();
                const r = {
                    from: document.getElementById('wb-rl-from').value,
                    to: document.getElementById('wb-rl-to').value,
                    type: document.getElementById('wb-rl-type').value,
                    opinion: clamp(parseInt(document.getElementById('wb-rl-op').value, 10) || 0, -100, 100),
                };
                if (kind === 'wars') r.name = document.getElementById('wb-rl-name').value;
                if (kind === 'wars') { r.attacker = r.from; r.defender = r.to; r.cb = r.type; r.warScore = r.opinion; }
                wb_state.customRelations[kind].push(r);
                wb_renderRightBar();
                wb_toast('Relation added');
            });
            document.getElementById('wb-rl-cancel').addEventListener('click', () => wb_renderRightBar());
        } catch (e) { err('openRelEditor', e); }
    }

    // ---------- SCENARIOS PANEL ----------
    function wb_renderScenariosPanel(pc) {
        let html = `<h4>Scenario Presets</h4>
            <div style="font-size:0.78rem; color:#9a9aaa; margin-bottom:8px;">
                Loading a scenario will REPLACE your current world. Save first if you want to keep it.
            </div>
            <div class="wb-preset-grid">
                ${Object.keys(WB_SCENARIOS).map(k => {
                    const s = WB_SCENARIOS[k];
                    return `<div class="wb-preset-card" data-scen="${k}">
                        <div class="wb-preset-name">${s.name}</div>
                        <div class="wb-preset-desc">${s.desc}</div>
                    </div>`;
                }).join('')}
            </div>
            <hr style="border-color:#3a3545; margin:12px 0;">
            <h4>Scenario Name</h4>
            <div class="wb-field">
                <input type="text" id="wb-scen-name-input" value="${esc(wb_state.scenarioName)}">
                <button class="wb-btn wb-primary" id="wb-scen-name-save" style="margin-top:6px;">Save Name</button>
            </div>
        `;
        pc.innerHTML = html;
        pc.querySelectorAll('[data-scen]').forEach(card => {
            card.addEventListener('click', () => {
                if (confirm(`Load scenario "${WB_SCENARIOS[card.dataset.scen].name}"? This will replace your current world.`)) {
                    wb_loadScenario(card.dataset.scen);
                }
            });
        });
        const sn = document.getElementById('wb-scen-name-save');
        if (sn) sn.addEventListener('click', () => {
            wb_state.scenarioName = document.getElementById('wb-scen-name-input').value || 'My Custom World';
            wb_updateScenarioName();
            wb_toast('Scenario name saved');
        });
    }

    function wb_loadScenario(scenId) {
        try {
            const scen = WB_SCENARIOS[scenId];
            if (!scen) return;
            // Reset everything
            wb_state.customKingdoms = {};
            wb_state.customHouses = {};
            wb_state.customArmies = [];
            wb_state.customCharacters = {};
            wb_state.customRelations = { diplo: [], chars: [], wars: [] };
            wb_state.rivers = [];
            wb_state.tradeRoutes = [];
            wb_state.specialStructures = [];
            wb_state.provinceMeta = {};
            wb_state.history = [];
            wb_state.historyIndex = -1;
            wb_state.selectedProvinceId = null;
            wb_state.selectedKingdomForPaint = null;
            wb_state.scenarioName = scen.name;

            // Reset province owners & terrain
            const ms = getMapState();
            if (ms) {
                ms.provinces = ms.provinces || [];
                if (ms.provinces.length === 0 && typeof generateRealmMap === 'function') {
                    try { generateRealmMap(); } catch (e) {}
                }
                ms.provinces.forEach(p => {
                    p.owner = 'neutral';
                    p.garrison = 5;
                    p.fort = 0;
                    p.dev = 1;
                    // Terrain: mostly plains
                    p.terrain = 'plains';
                    p.name = `Plains ${p.col}-${p.row}`;
                });
                ms.armies = [];
            }

            const cols = getMapCols(), rows = getMapRows();
            const provs = wb_getProvinces();

            if (scenId === 'empty') {
                // Just reset everything
            } else if (scenId === 'shattered') {
                // 20+ small kingdoms across the map
                const numK = Math.min(20, cols * rows);
                for (let i = 0; i < numK; i++) {
                    const target = provs[i];
                    if (!target) break;
                    const id = uid('wb_k_');
                    const kingdomNames = ['Eldoria','Valdoria','Nordmark','Suderland','Aethelgard','Brennland','Caspiar','Drakewald','Eastmarch','Fjordhaven','Gilead','Harad','Isengard','Jorvik','Karthmere','Lionesse','Mardrigal','Norwich','Orlais','Pellam'];
                    const name = kingdomNames[i % kingdomNames.length];
                    wb_state.customKingdoms[id] = {
                        id, name, color: WB_COLOR_PALETTE[i % WB_COLOR_PALETTE.length],
                        gov: pick(WB_GOV_TYPES), culture: pick(WB_CULTURES), religion: pick(WB_RELIGIONS),
                        rulerId: null, gold: rand(200, 800), prestige: rand(50, 300), manpower: rand(800, 3000),
                        banner: null, provinces: [target.id], capitalId: target.id, faithId: 'Sunfire',
                        motto: '', lore: 'A small realm in the shattered age.',
                    };
                    target.owner = id;
                    target.garrison = rand(10, 40);
                    target.dev = rand(1, 4);
                    wb_state.provinceMeta[target.id] = { settlementType: 'village', coastal: target.row === 0 || target.row === rows - 1 };
                }
            } else if (scenId === 'two_empires') {
                // Two large empires split by sea (middle row)
                // Make middle row sea
                provs.forEach(p => {
                    if (p.row === Math.floor(rows / 2)) {
                        p.terrain = 'sea';
                        p.name = `Sea ${p.col}-${p.row}`;
                    }
                });
                // Empire 1: top half
                const id1 = uid('wb_k_');
                wb_state.customKingdoms[id1] = {
                    id: id1, name: 'Empire of the Sun', color: '#d4af37',
                    gov: 'Empire', culture: 'Imperial', religion: 'Sunfire',
                    rulerId: null, gold: 5000, prestige: 2000, manpower: 20000,
                    banner: 'banner_lion', provinces: [], capitalId: null, faithId: 'Sunfire',
                    motto: 'Sun Eternal', lore: 'The dominant empire of the north.',
                };
                provs.forEach(p => {
                    if (p.row < Math.floor(rows / 2)) {
                        p.owner = id1;
                        p.garrison = 30;
                        p.dev = 4;
                        wb_state.customKingdoms[id1].provinces.push(p.id);
                        if (!wb_state.customKingdoms[id1].capitalId) {
                            wb_state.customKingdoms[id1].capitalId = p.id;
                            wb_state.provinceMeta[p.id] = { settlementType: 'capital', isCapital: true };
                            p.name = 'Solara';
                        }
                    }
                });
                // Empire 2: bottom half
                const id2 = uid('wb_k_');
                wb_state.customKingdoms[id2] = {
                    id: id2, name: 'Empire of the Moon', color: '#31708f',
                    gov: 'Empire', culture: 'Imperial', religion: 'Mystic',
                    rulerId: null, gold: 5000, prestige: 2000, manpower: 20000,
                    banner: 'banner_dragon', provinces: [], capitalId: null, faithId: 'Mystic',
                    motto: 'Moon Ascendant', lore: 'The dominant empire of the south.',
                };
                provs.forEach(p => {
                    if (p.row > Math.floor(rows / 2)) {
                        p.owner = id2;
                        p.garrison = 30;
                        p.dev = 4;
                        wb_state.customKingdoms[id2].provinces.push(p.id);
                        if (!wb_state.customKingdoms[id2].capitalId) {
                            wb_state.customKingdoms[id2].capitalId = p.id;
                            wb_state.provinceMeta[p.id] = { settlementType: 'capital', isCapital: true };
                            p.name = 'Lunara';
                        }
                    }
                });
                // Add cold-war relation
                wb_state.customRelations.diplo.push({ from: id1, to: id2, type: 'Rival', opinion: -60 });
            } else if (scenId === 'holy_land') {
                // 3-4 religious states competing for sacred center
                const center = provs.find(p => p.col === Math.floor(cols/2) && p.row === Math.floor(rows/2));
                if (center) {
                    center.name = 'Holy City';
                    center.terrain = 'plains';
                    center.dev = 8;
                    wb_state.provinceMeta[center.id] = { settlementType: 'capital', isCapital: true, religion: 'Sunfire' };
                }
                const stateNames = ['Sunfire Papacy','Old Gods Covenant','Mystic Conclave','Prophet Caliphate'];
                const colors = ['#d4af37','#2f8a5a','#8a4a8a','#c97030'];
                const faiths = ['Sunfire','Old Gods','Mystic','Prophet'];
                for (let i = 0; i < 4; i++) {
                    const id = uid('wb_k_');
                    const startCol = i < 2 ? 0 : cols - 2;
                    const startRow = i % 2 === 0 ? 0 : rows - 2;
                    const provinces = [];
                    for (let dc = 0; dc < 2; dc++) {
                        for (let dr = 0; dr < 2; dr++) {
                            const p = provs.find(pp => pp.col === startCol + dc && pp.row === startRow + dr);
                            if (p) {
                                p.owner = id;
                                p.garrison = 40;
                                p.dev = 3;
                                provinces.push(p.id);
                            }
                        }
                    }
                    wb_state.customKingdoms[id] = {
                        id, name: stateNames[i], color: colors[i],
                        gov: 'Theocracy', culture: 'Clergy', religion: faiths[i],
                        rulerId: null, gold: 800, prestige: 500, manpower: 2000,
                        banner: null, provinces, capitalId: provinces[0], faithId: faiths[i],
                        motto: 'Faith Above All', lore: 'A religious state seeking to claim the holy city.',
                    };
                    wb_state.provinceMeta[provinces[0]] = wb_state.provinceMeta[provinces[0]] || {};
                    wb_state.provinceMeta[provinces[0]].settlementType = 'city';
                }
            } else if (scenId === 'wild_frontier') {
                // Civilized kingdom on one side, tribal confederations on the other
                const id1 = uid('wb_k_');
                wb_state.customKingdoms[id1] = {
                    id: id1, name: 'Kingdom of Aldor', color: '#d4af37',
                    gov: 'Kingdom', culture: 'Feudal', religion: 'Sunfire',
                    rulerId: null, gold: 1500, prestige: 600, manpower: 5000,
                    banner: 'banner_lion', provinces: [], capitalId: null, faithId: 'Sunfire',
                    motto: 'Order and Law', lore: 'The lone civilized realm.',
                };
                provs.forEach(p => {
                    if (p.col < Math.ceil(cols / 2)) {
                        p.owner = id1;
                        p.garrison = 25;
                        p.dev = 4;
                        wb_state.customKingdoms[id1].provinces.push(p.id);
                        if (!wb_state.customKingdoms[id1].capitalId) {
                            wb_state.customKingdoms[id1].capitalId = p.id;
                            wb_state.provinceMeta[p.id] = { settlementType: 'capital', isCapital: true };
                            p.name = 'Aldoria';
                        }
                    }
                });
                // Tribal confederations on the right
                for (let i = 0; i < 3; i++) {
                    const id = uid('wb_k_');
                    const provs2 = provs.filter(p => p.col >= Math.ceil(cols / 2) && (p.row >= i * 2) && (p.row < (i+1) * 2));
                    if (!provs2.length) continue;
                    provs2.forEach(p => {
                        p.owner = id;
                        p.garrison = 20;
                        p.dev = 2;
                        p.terrain = 'forest';
                    });
                    wb_state.customKingdoms[id] = {
                        id, name: `Clan ${'ABCDE'[i]}`, color: WB_COLOR_PALETTE[(i+3) % WB_COLOR_PALETTE.length],
                        gov: 'Tribal', culture: 'Tribal', religion: 'Ancestor',
                        rulerId: null, gold: 200, prestige: 100, manpower: 3000,
                        banner: null, provinces: provs2.map(p=>p.id), capitalId: provs2[0].id, faithId: 'Ancestor',
                        motto: 'Strength in Blood', lore: 'A fierce tribal clan.',
                    };
                    wb_state.provinceMeta[provs2[0].id] = { settlementType: 'village' };
                    wb_state.customRelations.diplo.push({ from: id1, to: id, type: 'Rival', opinion: -40 });
                }
            } else if (scenId === 'merchant_wars') {
                // 5 city-states along the coast
                for (let i = 0; i < 5; i++) {
                    const id = uid('wb_k_');
                    const target = provs.find(p => p.col === Math.floor(i * cols / 5) && p.row === 0);
                    if (!target) continue;
                    target.terrain = 'coast';
                    target.name = `${['Golden','Silver','Copper','Iron','Crystal'][i]}port`;
                    target.owner = id;
                    target.garrison = 30;
                    target.dev = 7;
                    wb_state.provinceMeta[target.id] = { settlementType: 'city', coastal: true };
                    wb_state.customKingdoms[id] = {
                        id, name: target.name + ' Republic', color: WB_COLOR_PALETTE[i % WB_COLOR_PALETTE.length],
                        gov: 'Republic', culture: 'Urban', religion: 'Secular',
                        rulerId: null, gold: 2000, prestige: 200, manpower: 1000,
                        banner: null, provinces: [target.id], capitalId: target.id, faithId: 'Secular',
                        motto: 'Profit Above All', lore: 'A wealthy merchant republic.',
                    };
                    // Add trade routes between cities
                    if (i > 0) {
                        const prev = provs.find(p => p.col === Math.floor((i-1) * cols / 5) && p.row === 0);
                        if (prev) wb_state.tradeRoutes.push({ from: prev.id, to: target.id });
                    }
                }
                // All rivals
                const ids = Object.keys(wb_state.customKingdoms);
                for (let i = 0; i < ids.length; i++) {
                    for (let j = i+1; j < ids.length; j++) {
                        wb_state.customRelations.diplo.push({ from: ids[i], to: ids[j], type: 'Rival', opinion: -20 });
                    }
                }
            }
            wb_state.hasCustomWorld = true;
            wb_pushHistory();
            wb_updateScenarioName();
            wb_renderCanvas();
            wb_renderSidebar();
            wb_renderRightBar();
            wb_refreshInGameSummary();
            wb_toast(`Loaded scenario: ${scen.name}`);
        } catch (e) { err('loadScenario', e); }
    }

    // ---------- SAVE/LOAD PANEL ----------
    function wb_renderSaveLoadPanel(pc) {
        pc.innerHTML = `
            <h4>Save / Load World</h4>
            <div style="font-size:0.78rem; color:#9a9aaa; margin-bottom:10px;">
                Save your custom world as a scenario file. Load it later or share with friends.
            </div>
            <button class="wb-btn wb-primary" id="wb-sl-save" style="width:100%; margin-bottom:6px;">💾 Save World to File</button>
            <button class="wb-btn" id="wb-sl-load" style="width:100%; margin-bottom:6px;">📂 Load World from File</button>
            <button class="wb-btn" id="wb-sl-local" style="width:100%; margin-bottom:6px;">💾 Save to Browser Storage</button>
            <button class="wb-btn" id="wb-sl-loadlocal" style="width:100%; margin-bottom:6px;">📂 Load from Browser Storage</button>
            <button class="wb-btn" id="wb-sl-clearlocal" style="width:100%; margin-bottom:14px;">🗑 Clear Browser Storage</button>
            <hr style="border-color:#3a3545; margin:10px 0;">
            <h4>Statistics</h4>
            <div style="font-size:0.82rem; color:#c0b8a8;">
                <div>Kingdoms: <strong>${Object.keys(wb_state.customKingdoms).length}</strong></div>
                <div>Houses: <strong>${Object.keys(wb_state.customHouses).length}</strong></div>
                <div>Characters: <strong>${Object.keys(wb_state.customCharacters).length}</strong></div>
                <div>Armies: <strong>${wb_state.customArmies.length}</strong></div>
                <div>Trade Routes: <strong>${wb_state.tradeRoutes.length}</strong></div>
                <div>Rivers: <strong>${wb_state.rivers.length}</strong></div>
                <div>Special Structures: <strong>${wb_state.specialStructures.length}</strong></div>
                <div>Provinces with Meta: <strong>${Object.keys(wb_state.provinceMeta).length}</strong></div>
            </div>
            <input type="file" id="wb-sl-file" accept=".json" style="display:none;">
        `;
        document.getElementById('wb-sl-save').addEventListener('click', wb_saveToFile);
        document.getElementById('wb-sl-load').addEventListener('click', () => {
            document.getElementById('wb-sl-file').click();
        });
        document.getElementById('wb-sl-file').addEventListener('change', e => {
            const file = e.target.files[0]; if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => { try { wb_loadFromJSON(JSON.parse(ev.target.result)); } catch (err2) { wb_toast('Load failed: ' + err2.message); } };
            reader.readAsText(file);
            e.target.value = '';
        });
        document.getElementById('wb-sl-local').addEventListener('click', wb_saveToLocal);
        document.getElementById('wb-sl-loadlocal').addEventListener('click', wb_loadFromLocal);
        document.getElementById('wb-sl-clearlocal').addEventListener('click', () => {
            if (confirm('Clear saved world from browser storage?')) {
                try { localStorage.removeItem(LS_KEY); wb_toast('Browser storage cleared'); } catch (e) { wb_toast('Failed to clear'); }
            }
        });
    }

    // ---------- SAVE/LOAD IMPLEMENTATION ----------
    function wb_serializeWorld() {
        try {
            const ms = getMapState();
            return {
                type: 'crowns_and_blades_world',
                version: 1,
                scenarioName: wb_state.scenarioName,
                savedAt: new Date().toISOString(),
                mapState: { provinces: ms && ms.provinces ? ms.provinces : [], armyIdCounter: ms ? ms.armyIdCounter : 1 },
                provinceMeta: wb_state.provinceMeta,
                rivers: wb_state.rivers,
                tradeRoutes: wb_state.tradeRoutes,
                specialStructures: wb_state.specialStructures,
                customKingdoms: wb_state.customKingdoms,
                customHouses: wb_state.customHouses,
                customArmies: wb_state.customArmies,
                customCharacters: wb_state.customCharacters,
                customRelations: wb_state.customRelations,
            };
        } catch (e) { err('serializeWorld', e); return null; }
    }

    function wb_saveToFile() {
        try {
            const data = wb_serializeWorld();
            if (!data) { wb_toast('Save failed'); return; }
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const safe = (wb_state.scenarioName || 'world').replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase();
            a.href = url; a.download = `cb_world_${safe}.json`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            URL.revokeObjectURL(url);
            wb_toast('World saved to file');
        } catch (e) { err('saveToFile', e); wb_toast('Save failed'); }
    }

    function wb_saveToLocal() {
        try {
            const data = wb_serializeWorld();
            if (!data) { wb_toast('Save failed'); return; }
            localStorage.setItem(LS_KEY, JSON.stringify(data));
            wb_toast('World saved to browser storage');
        } catch (e) { err('saveToLocal', e); wb_toast('Save failed (storage full?)'); }
    }

    function wb_loadFromJSON(data) {
        try {
            if (!data || data.type !== 'crowns_and_blades_world') {
                wb_toast('Not a valid world file');
                return;
            }
            wb_state.scenarioName = data.scenarioName || 'Loaded World';
            wb_state.provinceMeta = data.provinceMeta || {};
            wb_state.rivers = data.rivers || [];
            wb_state.tradeRoutes = data.tradeRoutes || [];
            wb_state.specialStructures = data.specialStructures || [];
            wb_state.customKingdoms = data.customKingdoms || {};
            wb_state.customHouses = data.customHouses || {};
            wb_state.customArmies = data.customArmies || [];
            wb_state.customCharacters = data.customCharacters || {};
            wb_state.customRelations = data.customRelations || { diplo: [], chars: [], wars: [] };
            wb_state.hasCustomWorld = true;
            const ms = getMapState();
            if (ms && data.mapState && data.mapState.provinces) {
                ms.provinces = data.mapState.provinces;
                if (data.mapState.armyIdCounter) ms.armyIdCounter = data.mapState.armyIdCounter;
            }
            wb_state.history = [];
            wb_state.historyIndex = -1;
            wb_pushHistory();
            wb_updateScenarioName();
            wb_renderCanvas();
            wb_renderSidebar();
            wb_renderRightBar();
            wb_refreshInGameSummary();
            wb_toast(`Loaded world: ${wb_state.scenarioName}`);
        } catch (e) { err('loadFromJSON', e); wb_toast('Load failed'); }
    }

    function wb_loadFromLocal() {
        try {
            const raw = localStorage.getItem(LS_KEY);
            if (!raw) { wb_toast('No saved world in browser storage'); return; }
            wb_loadFromJSON(JSON.parse(raw));
        } catch (e) { err('loadFromLocal', e); wb_toast('Load failed'); }
    }

    function wb_updateScenarioName() {
        try {
            const el2 = document.getElementById('wb-scen-name');
            if (el2) el2.textContent = '— ' + wb_state.scenarioName + ' —';
        } catch (e) {}
    }

    // ===================================================================
    // ====================== PLAY THIS WORLD ============================
    // ===================================================================
    function wb_openPlayModal() {
        try {
            const modal = document.getElementById('wb-play-modal');
            if (!modal) return;
            const list = document.getElementById('wb-play-realm-list');
            const realms = [{ id: 'player', name: 'Player Realm (default)', color: '#d4af37', stats: 'Custom starting realm' }];
            Object.keys(wb_state.customKingdoms).forEach(k => {
                const kd = wb_state.customKingdoms[k];
                realms.push({ id: k, name: kd.name, color: kd.color, stats: `${kd.gov} · ${kd.provinces.length} provinces · 💰${kd.gold}` });
            });
            list.innerHTML = realms.map((r, i) => `
                <div class="wb-realm-row ${i === 0 ? 'wb-selected' : ''}" data-realm="${r.id}">
                    <div class="wb-realm-color" style="background:${r.color}"></div>
                    <div class="wb-realm-info">
                        <div class="wb-realm-name">${esc(r.name)}</div>
                        <div class="wb-realm-stats">${esc(r.stats)}</div>
                    </div>
                </div>
            `).join('');
            let chosen = realms[0].id;
            list.querySelectorAll('.wb-realm-row').forEach(row => {
                row.addEventListener('click', () => {
                    list.querySelectorAll('.wb-realm-row').forEach(r => r.classList.remove('wb-selected'));
                    row.classList.add('wb-selected');
                    chosen = row.dataset.realm;
                    document.getElementById('wb-play-confirm').disabled = false;
                });
            });
            const confirmBtn = document.getElementById('wb-play-confirm');
            confirmBtn.disabled = false;
            // Wire confirm
            const newConfirm = confirmBtn.cloneNode(true);
            confirmBtn.parentNode.replaceChild(newConfirm, confirmBtn);
            newConfirm.addEventListener('click', () => wb_applyWorldAndPlay(chosen));
            document.getElementById('wb-play-cancel').onclick = () => modal.classList.remove('wb-visible');
            modal.classList.add('wb-visible');
        } catch (e) { err('openPlayModal', e); }
    }

    function wb_applyWorldAndPlay(chosenRealmId) {
        try {
            // Apply the world to the live game state
            const ms = getMapState();
            const gd = getGameData();
            const gs = getGameState();
            const ss = getSetupState();
            if (!ms || !gd || !gs) { wb_toast('Game state not ready'); return; }

            // 1. Replace mapState.provinces with our designed ones (already in ms.provinces)
            // 2. Replace mapState.armies with our customArmies
            ms.armies = wb_state.customArmies.map(a => ({
                id: a.id || uid('army_'),
                owner: a.owner,
                provinceId: a.provinceId,
                strength: a.strength,
                type: 'Custom Host',
                name: a.name,
                movesLeft: 1
            }));
            ms.armyIdCounter = ms.armyIdCounter || (ms.armies.length + 1);

            // 3. Add custom kingdoms to gameData.diplomacy
            Object.keys(wb_state.customKingdoms).forEach(k => {
                const kd = wb_state.customKingdoms[k];
                gd.diplomacy[k] = {
                    id: k, name: kd.name, type: kd.gov + ' State',
                    relationValue: 0, status: 'Neutral', opinionClass: 'neutral',
                    stats: { military: Math.min(10, Math.floor(kd.manpower / 1000)), economy: Math.min(10, Math.floor(kd.gold / 200)), stability: 5 },
                    aiPersonality: kd.gov === 'Tribal' ? 'Aggressive' : kd.gov === 'Republic' ? 'Mercantile' : 'Cautious',
                    customColor: kd.color,
                    culture: kd.culture, religion: kd.religion,
                    gold: kd.gold, prestige: kd.prestige, manpower: kd.manpower,
                    banner: kd.banner,
                };
                // Mark provinces with custom kingdom ownership already done via ms.provinces
            });

            // 4. Add custom characters to gameData.characters
            Object.keys(wb_state.customCharacters).forEach(c => {
                const cd = wb_state.customCharacters[c];
                gd.characters[c] = {
                    id: c, name: cd.name, title: cd.title || 'Courtier',
                    portraitSeed: cd.portraitSeed || cd.name.slice(0,2).toUpperCase(),
                    opinion: 0, stats: cd.stats, traits: cd.traits || [],
                    description: cd.description || '', relations: cd.relations || [],
                    history: [], dynasty: null, hidden: false, court: cd.court || null, age: cd.age,
                };
            });

            // 5. Apply diplomatic relations
            wb_state.customRelations.diplo.forEach(r => {
                if (r.from === 'player' || r.to === 'player') {
                    const other = r.from === 'player' ? r.to : r.from;
                    if (gd.diplomacy[other]) {
                        gd.diplomacy[other].relationValue = r.opinion;
                        if (r.type === 'Ally') { gd.diplomacy[other].alliance = true; gd.diplomacy[other].status = 'Ally'; gd.diplomacy[other].opinionClass = 'positive'; }
                        else if (r.type === 'Rival') { gd.diplomacy[other].status = 'Rival'; gd.diplomacy[other].opinionClass = 'negative'; }
                        else if (r.type === 'At War') { gd.diplomacy[other].atWar = true; gd.diplomacy[other].status = 'At War'; gd.diplomacy[other].opinionClass = 'negative'; }
                        else if (r.type === 'Vassal') { gd.diplomacy[other].status = 'Vassal'; gd.diplomacy[other].opinionClass = 'neutral'; }
                        else if (r.type === 'Tributary') { gd.diplomacy[other].status = 'Tributary'; gd.diplomacy[other].opinionClass = 'neutral'; }
                    }
                }
            });

            // 6. Apply character relations
            wb_state.customRelations.chars.forEach(r => {
                if (gd.characters[r.from] && gd.characters[r.to]) {
                    gd.characters[r.from].relations = gd.characters[r.from].relations || [];
                    gd.characters[r.from].relations.push(`${r.type}: ${gd.characters[r.to].name} (${r.opinion})`);
                    gd.characters[r.to].relations = gd.characters[r.to].relations || [];
                    gd.characters[r.to].relations.push(`${r.type}: ${gd.characters[r.from].name} (${r.opinion})`);
                }
            });

            // 7. Apply ongoing wars
            wb_state.customRelations.wars.forEach(w => {
                if (!gd.wars) gd.wars = {};
                const wid = uid('war_');
                gd.wars[wid] = {
                    id: wid, name: w.name || 'War',
                    attacker: w.attacker, defender: w.defender,
                    warScore: w.warScore || 0, cb: w.cb || 'Conquest',
                    monthsActive: 0,
                };
            });

            // 8. If player chose a custom kingdom, swap player ownership
            if (chosenRealmId && chosenRealmId !== 'player' && wb_state.customKingdoms[chosenRealmId]) {
                const kd = wb_state.customKingdoms[chosenRealmId];
                // Swap: player provinces <-> chosen kingdom provinces
                ms.provinces.forEach(p => {
                    if (p.owner === 'player') p.owner = chosenRealmId;
                    else if (p.owner === chosenRealmId) p.owner = 'player';
                });
                ms.armies.forEach(a => {
                    if (a.owner === 'player') a.owner = chosenRealmId;
                    else if (a.owner === chosenRealmId) a.owner = 'player';
                });
                // Apply kingdom resources to player
                if (gs) {
                    gs.gold = kd.gold;
                    gs.prestige = kd.prestige;
                    gs.manpower = kd.manpower;
                    gs.maxManpower = Math.max(kd.manpower * 2, 25000);
                }
                if (ss) {
                    ss.kingdomName = kd.name;
                    if (kd.rulerId && gd.characters[kd.rulerId]) {
                        ss.rulerName = gd.characters[kd.rulerId].name;
                    }
                }
                // Remove the chosen kingdom from diplomacy (since player now rules it)
                delete gd.diplomacy[chosenRealmId];
            }

            // 9. Apply extended province meta (buildings, special structures)
            wb_state.specialStructures.forEach(s => {
                const p = ms.provinces.find(pp => pp.id === s.provinceId);
                if (p) {
                    if (!p.buildings) p.buildings = [];
                    p.buildings.push('wb_' + s.type);
                }
            });

            // 10. Set hasCustomWorld flag — generateRealmMap hook will respect this
            wb_state.hasCustomWorld = true;

            // 11. Close modals + overlay
            const playModal = document.getElementById('wb-play-modal');
            if (playModal) playModal.classList.remove('wb-visible');
            wb_closeOverlay();

            // 12. Start the game
            // If setupState isn't complete, run the normal setup flow but skip map generation
            if (ss && !ss.setupComplete) {
                // Auto-fill setupState with defaults
                ss.kingdomName = ss.kingdomName || 'Custom Realm';
                ss.dynastyName = ss.dynastyName || 'Custom';
                ss.rulerName = ss.rulerName || 'The Ruler';
                ss.rulerEpithet = ss.rulerEpithet || 'the Builder';
                ss.rulerStats = ss.rulerStats || { dip: 5, mar: 5, ste: 5, int: 5, lrn: 5 };
                ss.rulerTraits = ss.rulerTraits || [];
                ss.selectedFocus = ss.selectedFocus || { id: 'military', name: 'Military Supremacy', description: 'Focus on a strong standing army and defense.', benefit: { retinues: 300, manpowerGain: 25 }, benefitText: '+300 Retinues, +25 Manpower/m' };
                ss.setupComplete = true;
                // Create player character if not exists
                if (!gd.characters.player) {
                    gd.characters.player = {
                        id: 'player', name: ss.rulerName, title: 'Ruler',
                        portraitSeed: ss.rulerName.slice(0,2).toUpperCase(),
                        opinion: 0, stats: ss.rulerStats, traits: ss.rulerTraits,
                        description: 'The ruler of a custom realm.', relations: [], history: [],
                        dynasty: ss.dynastyName, hidden: false,
                    };
                }
                // Hide any creator modals
                try {
                    if (typeof closeModal === 'function') { closeModal('kingdomCreateModal'); closeModal('rulerCreateModal'); }
                    const km = document.getElementById('kingdom-create-modal'); if (km) km.style.display = 'none';
                    const rm = document.getElementById('ruler-create-modal'); if (rm) rm.style.display = 'none';
                } catch (e) {}
                // Show game UI + run setup
                try {
                    const gui = document.getElementById('game-ui');
                    if (gui) gui.style.display = 'flex';
                    if (typeof setupMainGameUI === 'function') setupMainGameUI();
                    else if (typeof window.setupMainGameUI === 'function') window.setupMainGameUI();
                } catch (e) { err('applyWorldAndPlay setup', e); }
            } else {
                // Already in game — refresh UI
                try {
                    safeRenderMap();
                    if (typeof updateMapSidebar === 'function') updateMapSidebar();
                    if (typeof populateAllUI === 'function') populateAllUI();
                    if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
                    safeAddNotif('success', 'World Loaded', `Your custom world "${wb_state.scenarioName}" is now live!`);
                } catch (e) { err('applyWorldAndPlay refresh', e); }
            }

            log('World applied and game started. Player realm:', chosenRealmId);
            safeAddNotif('success', 'World Builder', `Custom world "${wb_state.scenarioName}" is now live!`);
        } catch (e) { err('applyWorldAndPlay', e); wb_toast('Failed to start game: ' + e.message); }
    }

    // ===================================================================
    // ===================== OVERLAY OPEN/CLOSE ==========================
    // ===================================================================
    function wb_openOverlay() {
        try {
            wb_injectHTML();
            const overlay = document.getElementById('wb-overlay');
            if (!overlay) return;
            // Ensure mapState has provinces
            const ms = getMapState();
            if (ms && (!ms.provinces || !ms.provinces.length)) {
                if (typeof generateRealmMap === 'function') {
                    try { generateRealmMap(); } catch (e) {}
                }
            }
            overlay.classList.add('wb-visible');
            wb_state.overlayVisible = true;
            wb_updateScenarioName();
            wb_renderSidebar();
            wb_renderCanvas();
            wb_renderRightBar();
            wb_wireOverlay();
            log('World Builder overlay opened');
        } catch (e) { err('openOverlay', e); }
    }

    function wb_closeOverlay() {
        try {
            const overlay = document.getElementById('wb-overlay');
            if (overlay) overlay.classList.remove('wb-visible');
            wb_state.overlayVisible = false;
        } catch (e) { err('closeOverlay', e); }
    }

    function wb_wireOverlay() {
        try {
            // Topbar
            const undoBtn = document.getElementById('wb-btn-undo');
            if (undoBtn && !undoBtn._wbWired) { undoBtn._wbWired = true; undoBtn.addEventListener('click', wb_undo); }
            const redoBtn = document.getElementById('wb-btn-redo');
            if (redoBtn && !redoBtn._wbWired) { redoBtn._wbWired = true; redoBtn.addEventListener('click', wb_redo); }
            const clearBtn = document.getElementById('wb-btn-clear');
            if (clearBtn && !clearBtn._wbWired) { clearBtn._wbWired = true; clearBtn.addEventListener('click', () => {
                if (confirm('Clear ALL custom content? This cannot be undone (except via undo).')) {
                    wb_loadScenario('empty');
                }
            }); }
            const saveBtn = document.getElementById('wb-btn-save');
            if (saveBtn && !saveBtn._wbWired) { saveBtn._wbWired = true; saveBtn.addEventListener('click', wb_saveToFile); }
            const loadBtn = document.getElementById('wb-btn-load');
            if (loadBtn && !loadBtn._wbWired) {
                loadBtn._wbWired = true;
                loadBtn.addEventListener('click', () => {
                    const input = el('input');
                    input.type = 'file'; input.accept = '.json';
                    input.addEventListener('change', e => {
                        const file = e.target.files[0]; if (!file) return;
                        const reader = new FileReader();
                        reader.onload = ev => { try { wb_loadFromJSON(JSON.parse(ev.target.result)); } catch (err2) { wb_toast('Load failed: ' + err2.message); } };
                        reader.readAsText(file);
                    });
                    input.click();
                });
            }
            const playBtn = document.getElementById('wb-btn-play');
            if (playBtn && !playBtn._wbWired) { playBtn._wbWired = true; playBtn.addEventListener('click', () => {
                if (!wb_state.hasCustomWorld && Object.keys(wb_state.customKingdoms).length === 0) {
                    wb_toast('Design something first — try a scenario preset');
                    return;
                }
                wb_state.hasCustomWorld = true;
                wb_openPlayModal();
            }); }
            const closeBtn = document.getElementById('wb-btn-close');
            if (closeBtn && !closeBtn._wbWired) { closeBtn._wbWired = true; closeBtn.addEventListener('click', wb_closeOverlay); }

            // Bottom bar panel switcher
            document.querySelectorAll('.wb-panel-btn').forEach(btn => {
                if (btn._wbWired) return;
                btn._wbWired = true;
                btn.addEventListener('click', () => {
                    document.querySelectorAll('.wb-panel-btn').forEach(b => b.classList.remove('wb-active'));
                    btn.classList.add('wb-active');
                    wb_state.activePanel = btn.dataset.panel;
                    wb_renderRightBar();
                });
            });

            // Canvas interaction
            const canvas = wb_getCanvas();
            if (canvas && !canvas._wbWired) {
                canvas._wbWired = true;
                canvas.addEventListener('mousedown', e => {
                    wb_state.isDragging = true;
                    canvas.classList.add('wb-dragging');
                    const { x, y } = wb_canvasToPixel(e);
                    const p = wb_getProvinceAtPixel(x, y);
                    if (p) wb_applyTool(p);
                });
                canvas.addEventListener('mousemove', e => {
                    const { x, y } = wb_canvasToPixel(e);
                    const p = wb_getProvinceAtPixel(x, y);
                    const info = document.getElementById('wb-canvas-info');
                    if (info && p) {
                        info.innerHTML = `<span class="wb-coord">${p.name}</span> (${p.col},${p.row}) · terrain: ${p.terrain} · owner: ${p.owner}`;
                    }
                    // Drag-paint only for terrain tool
                    if (wb_state.isDragging && wb_state.tool === 'terrain' && p) {
                        // Throttle: only apply if province changed
                        if (p.id !== wb_state._lastDragId) {
                            wb_state._lastDragId = p.id;
                            wb_applyTool(p);
                        }
                    }
                });
                canvas.addEventListener('mouseup', () => {
                    wb_state.isDragging = false;
                    wb_state._lastDragId = null;
                    canvas.classList.remove('wb-dragging');
                });
                canvas.addEventListener('mouseleave', () => {
                    wb_state.isDragging = false;
                    wb_state._lastDragId = null;
                    canvas.classList.remove('wb-dragging');
                });
                // Right-click clears selection / trade route start
                canvas.addEventListener('contextmenu', e => {
                    e.preventDefault();
                    if (wb_state.tradeRouteStart) {
                        wb_state.tradeRouteStart = null;
                        wb_toast('Trade route cancelled');
                    } else {
                        wb_state.selectedProvinceId = null;
                        wb_renderCanvas();
                        wb_renderRightBar();
                    }
                });
            }

            // Keyboard shortcuts
            if (!document._wbKeyWired) {
                document._wbKeyWired = true;
                document.addEventListener('keydown', e => {
                    if (!wb_state.overlayVisible) return;
                    if (e.ctrlKey || e.metaKey) {
                        if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); wb_undo(); }
                        else if (e.key === 'y' || e.key === 'Y') { e.preventDefault(); wb_redo(); }
                    }
                    if (e.key === 'Escape') {
                        const playModal = document.getElementById('wb-play-modal');
                        if (playModal && playModal.classList.contains('wb-visible')) {
                            playModal.classList.remove('wb-visible');
                        } else {
                            wb_closeOverlay();
                        }
                    }
                });
            }
        } catch (e) { err('wireOverlay', e); }
    }

    // ===================================================================
    // ============================ TOAST ================================
    // ===================================================================
    let wb_toastTimer = null;
    function wb_toast(msg) {
        try {
            const t = document.getElementById('wb-toast');
            if (!t) { log('(toast)', msg); return; }
            t.textContent = msg;
            t.classList.add('wb-visible');
            if (wb_toastTimer) clearTimeout(wb_toastTimer);
            wb_toastTimer = setTimeout(() => t.classList.remove('wb-visible'), 2400);
        } catch (e) {}
    }

    // ===================================================================
    // =========================== HOOKS =================================
    // ===================================================================

    // Hook generateRealmMap: if we have a custom world, don't overwrite it
    function wb_hookGenerateRealmMap() {
        try {
            if (typeof generateRealmMap !== 'function') return;
            if (generateRealmMap._wbWrapped) return;
            const orig = generateRealmMap;
            const wrapped = function () {
                if (wb_state.hasCustomWorld) {
                    // Don't regenerate — keep our custom world
                    log('generateRealmMap skipped — custom world is active');
                    return;
                }
                return orig.apply(this, arguments);
            };
            wrapped._wbWrapped = true;
            wrapped._wbOrig = orig;
            try { Object.defineProperty(window, 'generateRealmMap', { value: wrapped, writable: true, configurable: true }); }
            catch (e) { window.generateRealmMap = wrapped; }
            log('generateRealmMap hooked');
        } catch (e) { err('hookGenerateRealmMap', e); }
    }

    // Hook setupMainGameUI: inject our tab + re-render map if custom world
    function wb_hookSetupMainGameUI() {
        try {
            if (typeof setupMainGameUI !== 'function') return;
            if (setupMainGameUI._wbWrapped) return;
            const orig = setupMainGameUI;
            const wrapped = function () {
                let r;
                try { r = orig.apply(this, arguments); }
                catch (e) { err('setupMainGameUI orig', e); }
                try {
                    wb_injectInGameTab();
                    if (wb_state.hasCustomWorld) {
                        safeRenderMap();
                        if (typeof updateMapSidebar === 'function') updateMapSidebar();
                    }
                    wb_refreshInGameSummary();
                } catch (e) { err('setupMainGameUI post', e); }
                return r;
            };
            wrapped._wbWrapped = true;
            wrapped._wbOrig = orig;
            window.setupMainGameUI = wrapped;
            log('setupMainGameUI hooked');
        } catch (e) { err('hookSetupMainGameUI', e); }
    }

    // Hook polish_showMainMenu: inject our button when menu shows
    function wb_hookPolishMenu() {
        try {
            // Try injecting immediately (menu should exist by now)
            wb_injectMainMenuButton();
            // Also re-inject after any delay in case menu wasn't ready
            setTimeout(wb_injectMainMenuButton, 100);
            setTimeout(wb_injectMainMenuButton, 1000);
            // Also hook polish_showMainMenu if it exists
            if (typeof polish_showMainMenu === 'function' && !polish_showMainMenu._wbWrapped) {
                const orig = polish_showMainMenu;
                const wrapped = function () {
                    const r = orig.apply(this, arguments);
                    setTimeout(wb_injectMainMenuButton, 50);
                    return r;
                };
                wrapped._wbWrapped = true;
                wrapped._wbOrig = orig;
                window.polish_showMainMenu = wrapped;
            }
            log('Polish menu hooked for World Builder button');
        } catch (e) { err('hookPolishMenu', e); }
    }

    // Hook buildSaveObject: include WB data
    function wb_hookBuildSave() {
        try {
            if (typeof buildSaveObject !== 'function') return;
            if (buildSaveObject._wbWrapped) return;
            const orig = buildSaveObject;
            const wrapped = function () {
                const obj = orig.apply(this, arguments);
                try {
                    obj.worldBuilder = wb_serializeWorld();
                } catch (e) { err('buildSave inject', e); }
                return obj;
            };
            wrapped._wbWrapped = true;
            wrapped._wbOrig = orig;
            try { Object.defineProperty(window, 'buildSaveObject', { value: wrapped, writable: true, configurable: true }); }
            catch (e) { window.buildSaveObject = wrapped; }
            log('buildSaveObject hooked');
        } catch (e) { err('hookBuildSave', e); }
    }

    // Hook applySaveObject: restore WB data
    function wb_hookApplySave() {
        try {
            if (typeof applySaveObject !== 'function') return;
            if (applySaveObject._wbWrapped) return;
            const orig = applySaveObject;
            const wrapped = function (obj) {
                const r = orig.apply(this, arguments);
                try {
                    if (obj && obj.worldBuilder) {
                        wb_loadFromJSON(obj.worldBuilder);
                    }
                } catch (e) { err('applySave restore', e); }
                return r;
            };
            wrapped._wbWrapped = true;
            wrapped._wbOrig = orig;
            try { Object.defineProperty(window, 'applySaveObject', { value: wrapped, writable: true, configurable: true }); }
            catch (e) { window.applySaveObject = wrapped; }
            log('applySaveObject hooked');
        } catch (e) { err('hookApplySave', e); }
    }

    // ===================================================================
    // ============================ INIT =================================
    // ===================================================================
    function wb_init() {
        try {
            wb_injectCSS();
            wb_injectHTML();
            // Install hooks
            wb_hookGenerateRealmMap();
            wb_hookSetupMainGameUI();
            wb_hookPolishMenu();
            wb_hookBuildSave();
            wb_hookApplySave();
            // Late re-hook (other modules overwrite these on DOMContentLoaded)
            setTimeout(() => {
                try {
                    wb_hookBuildSave();
                    wb_hookApplySave();
                } catch (e) { err('late re-hook', e); }
            }, 2200);
            log('World Builder module loaded v' + WB_VERSION);
        } catch (e) { err('init', e); }
    }

    // ---------- public API ----------
    window.wb_open = wb_openOverlay;
    window.wb_close = wb_closeOverlay;
    window.wb_save = wb_saveToFile;
    window.wb_load = wb_loadFromJSON;
    window.wb_play = wb_openPlayModal;
    window.wb_loadScenario = wb_loadScenario;
    window.wb_getState = () => ({
        hasCustomWorld: wb_state.hasCustomWorld,
        scenarioName: wb_state.scenarioName,
        kingdomCount: Object.keys(wb_state.customKingdoms).length,
        houseCount: Object.keys(wb_state.customHouses).length,
        charCount: Object.keys(wb_state.customCharacters).length,
        armyCount: wb_state.customArmies.length,
    });
    window.__wb = {
        version: WB_VERSION,
        open: wb_openOverlay,
        close: wb_closeOverlay,
        save: wb_saveToFile,
        load: wb_loadFromJSON,
        play: wb_openPlayModal,
        loadScenario: wb_loadScenario,
        getState: window.wb_getState,
        toast: wb_toast,
    };

    // Run init synchronously (we're at the end of the <script> block)
    wb_init();
})();
// ===== END TASK 12-a: WORLD BUILDER TOOL =====
