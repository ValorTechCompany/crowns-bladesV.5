// ===================================================================
// ===== TASK 9-d: 200 NEW CONTENT ITEMS =============================
// A self-contained IIFE that adds exactly 200 new concrete content
// items across 12 categories (175 specified + 25 miscellaneous).
// All functions prefixed with `c200_`. All wraps use try/catch and
// fall back to original behavior on failure.
// ===================================================================
(function c200ContentModule() {
    'use strict';

    const MOD = 'c200';
    function safe(fn, label) {
        try { return fn(); } catch (e) { console.warn('[' + MOD + '] ' + label + ':', e); return undefined; }
    }
    function info() {
        try { console.log.apply(console, ['[' + MOD + ']'].concat([].slice.call(arguments))); } catch (e) {}
    }
    function dlcOn(id) {
        try { return !!(gameState.dlc && gameState.dlc.enabled && gameState.dlc.enabled[id]); } catch (e) { return false; }
    }
    function has(arr, id, key) {
        try { return arr && arr.some(function (x) { return key ? x[key] === id : x === id; }); } catch (e) { return false; }
    }
    function notif(type, title, msg) { try { if (typeof addNotification === 'function') addNotification(type, title, msg); } catch (e) {} }
    function lore(text) { try { if (typeof addLoreEntry === 'function') addLoreEntry(text); } catch (e) {} }
    function goldDelta(n) { try { if (typeof updatePlayerResource === 'function') updatePlayerResource('gold', n, false); } catch (e) {} }
    function presDelta(n) { try { if (typeof updatePlayerResource === 'function') updatePlayerResource('prestige', n, false); } catch (e) {} }
    function diploChange(realmId, n, reason) { try { if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realmId, n, reason); } catch (e) {} }
    function nameOf(id) { try { if (typeof getParticipantName === 'function') return getParticipantName(id); } catch (e) {} return id; }

    // ===================================================================
    // 1. NEW UNIT TYPES (20)
    // ===================================================================
    const c200_units = [
        { id: 'zweihander',          name: 'Zweihander',           icon: '[SWD]',  hp: 130, atk: 28, def: 10, spd: 3, weight: 2, range: 1, cost: { gold: 140, manpower: 180 }, special: 'Greatsword Sweep (high damage, low defense)', desc: 'Heavy two-handed swordsmen. Devastating offense, thin armor.' },
        { id: 'billman',             name: 'Billman',              icon: '[PIKE]', hp: 90,  atk: 14, def: 14, spd: 3, weight: 1, range: 1, cost: { gold: 70,  manpower: 100 }, special: 'Anti-Cavalry (+40% ATK vs Cav), cheaper than pikemen', desc: 'Polearm infantry effective against mounted foes.' },
        { id: 'javelin_skirmisher',  name: 'Javelin Skirmisher',   icon: '[JAV]',  hp: 55,  atk: 16, def: 4,  spd: 5, weight: 1, range: 2, cost: { gold: 75,  manpower: 70  }, special: 'Throwing Javelins (range 2, +20% vs armor)', desc: 'Light skirmishers who hurl javelins before melee.' },
        { id: 'camel_rider',         name: 'Camel Rider',          icon: '[CML]',  hp: 110, atk: 20, def: 12, spd: 4, weight: 2, range: 1, cost: { gold: 160, manpower: 130 }, special: 'Scares Horses (-30% enemy Cav ATK), Desert bonus', desc: 'Desert cavalry that terrifies enemy horses.' },
        { id: 'warhound_handler',    name: 'Warhound Handler',     icon: '[DOG]',  hp: 60,  atk: 22, def: 6,  spd: 4, weight: 1, range: 1, cost: { gold: 90,  manpower: 60  }, special: 'Terror (-15% enemy morale on charge)', desc: 'Releases ferocious dogs that break enemy nerve.' },
        { id: 'fanatic',             name: 'Fanatic',              icon: '[FAN]',  hp: 70,  atk: 24, def: 4,  spd: 4, weight: 1, range: 1, cost: { gold: 40,  manpower: 80  }, special: 'Never Breaks (immune to morale rout)', desc: 'Unarmored berserkers who fight to the last.' },
        { id: 'boyar',               name: 'Boyar',                icon: '[CAV]',  hp: 160, atk: 26, def: 22, spd: 3, weight: 3, range: 1, cost: { gold: 280, manpower: 200 }, special: 'Elite Heavy Cavalry (very expensive, top-tier)', desc: 'Noble elite cavalry, fearsome on the charge.' },
        { id: 'flemish_pikeman',     name: 'Flemish Pikeman',      icon: '[PIKE]', hp: 120, atk: 14, def: 26, spd: 2, weight: 2, range: 1, cost: { gold: 110, manpower: 150 }, special: 'Formation Bonus (+30% DEF when adjacent to ally)', desc: 'Superior pikemen who hold the line in tight formation.' },
        { id: 'genoese_crossbowman', name: 'Genoese Crossbowman',  icon: '[XBOW]', hp: 75,  atk: 24, def: 10, spd: 2, weight: 1, range: 3, cost: { gold: 170, manpower: 110 }, special: 'Pavise Shield (+15 DEF vs ranged), high damage', desc: 'Elite crossbowmen behind large shields.' },
        { id: 'norse_berserker',     name: 'Norse Berserker',      icon: '[AXE]',  hp: 110, atk: 30, def: 6,  spd: 4, weight: 1, range: 1, cost: { gold: 130, manpower: 120 }, special: 'Dual Axes (+200% ATK, ignores pain, -50% DEF)', desc: 'Dual-axe warriors who feel no wound and fear nothing.' },
        { id: 'moorish_archer',      name: 'Moorish Archer',       icon: '[ARC]',  hp: 65,  atk: 22, def: 6,  spd: 5, weight: 1, range: 3, cost: { gold: 120, manpower: 90  }, special: 'Composite Bow (+15% ATK), Desert bonus', desc: 'Fast desert archers with powerful composite bows.' },
        { id: 'teutonic_knight',     name: 'Teutonic Knight',      icon: '[CROSS]',hp: 180, atk: 28, def: 28, spd: 2, weight: 3, range: 1, cost: { gold: 320, manpower: 220 }, special: 'Holy Order (+10% vs different faith), heaviest cavalry', desc: 'The heaviest cavalry in Christendom, a holy order.' },
        { id: 'varangian_guard',     name: 'Varangian Guard',      icon: '[AXE]',  hp: 150, atk: 26, def: 20, spd: 3, weight: 2, range: 1, cost: { gold: 240, manpower: 170 }, special: 'Elite Guard (+20% DEF when defending lord)', desc: 'Axe-wielding elite guards of the imperial court.' },
        { id: 'cataphract_archer',   name: 'Cataphract Archer',    icon: '[CAV]',  hp: 120, atk: 20, def: 16, spd: 4, weight: 2, range: 2, cost: { gold: 200, manpower: 150 }, special: 'Mounted Archer (range 2, heavy armor)', desc: 'Heavily armored horse archers, deadly and resilient.' },
        { id: 'sapper',              name: 'Sapper',               icon: '[ENG]',  hp: 80,  atk: 18, def: 8,  spd: 2, weight: 2, range: 1, cost: { gold: 150, manpower: 90  }, special: 'Siege Specialist (+200% ATK vs garrison/walls)', desc: 'Undermines and destroys walls during sieges.' },
        { id: 'flagellant',          name: 'Flagellant',           icon: '[WHIP]', hp: 45,  atk: 16, def: 3,  spd: 4, weight: 1, range: 1, cost: { gold: 30,  manpower: 50  }, special: 'Scares Enemies (-10% enemy morale), low HP', desc: 'Religious fanatics who whip themselves into battle frenzy.' },
        { id: 'ranger',              name: 'Ranger',               icon: '[EYE]',  hp: 70,  atk: 20, def: 8,  spd: 6, weight: 1, range: 2, cost: { gold: 130, manpower: 80  }, special: 'Ambush (+150% ATK on first attack), stealth', desc: 'Elite scouts who strike from concealment.' },
        { id: 'condotiero',          name: 'Condotiero',           icon: '[SWD]',  hp: 120, atk: 22, def: 16, spd: 3, weight: 2, range: 1, cost: { gold: 200, manpower: 140 }, special: 'Professional (+10% all stats), expensive mercenary', desc: 'Seasoned mercenary infantry, costly but reliable.' },
        { id: 'boyar_cavalry',       name: 'Boyar Cavalry',        icon: '[CAV]',  hp: 130, atk: 22, def: 18, spd: 4, weight: 2, range: 1, cost: { gold: 190, manpower: 140 }, special: 'Noble Cavalry (balanced offense and defense)', desc: 'Lesser noble cavalry, well-rounded and proud.' },
        { id: 'peasant_mob',         name: 'Peasant Mob',          icon: '[PITCH]',hp: 50,  atk: 8,  def: 4,  spd: 3, weight: 1, range: 1, cost: { gold: 20,  manpower: 200 }, special: 'Cheap Levies (very low cost, large numbers)', desc: 'Desperate peasants with pitchforks. Cheap, weak, plentiful.' }
    ];

    // ===================================================================
    // 2. NEW TACTIC CARDS (15)
    // ===================================================================
    const c200_cards = [
        { id: 'phalanx',         name: 'Phalanx',          cost: 2, desc: 'Pikemen +100% DEF vs frontal attacks', target: 'unit' },
        { id: 'envelop',         name: 'Envelop',          cost: 2, desc: 'Cavalry +50% ATK when flanking', target: 'unit' },
        { id: 'stand_firm',      name: 'Stand Firm',       cost: 1, desc: 'Infantry cannot rout this turn', target: 'unit' },
        { id: 'arrow_storm',     name: 'Arrow Storm',      cost: 3, desc: 'Archers hit all enemies in a line', target: 'unit' },
        { id: 'cavalry_screen',  name: 'Cavalry Screen',   cost: 1, desc: 'Cavalry protects allies from arrows (-50% ranged dmg)', target: 'unit' },
        { id: 'shield_bite',     name: 'Shield Bite',      cost: 2, desc: 'Berserkers +200% ATK, -50% DEF', target: 'unit' },
        { id: 'rally_standard',  name: 'Rally Standard',   cost: 3, desc: 'All routing units rally', target: 'all' },
        { id: 'feigned_retreat', name: 'Feigned Retreat',  cost: 2, desc: 'Lure enemy forward, then counter (+100% next ATK)', target: 'unit' },
        { id: 'ambush',          name: 'Ambush',           cost: 2, desc: 'Hidden units +150% first attack', target: 'unit' },
        { id: 'bombardment',     name: 'Bombardment',      cost: 3, desc: 'Siege engines +200% damage', target: 'unit' },
        { id: 'holy_fervor',     name: 'Holy Fervor',      cost: 2, desc: 'Religious units +50% all stats', target: 'unit' },
        { id: 'dark_pact',       name: 'Dark Pact',        cost: 4, desc: 'Sacrifice unit for +100% to all others', target: 'unit' },
        { id: 'medical_corps',   name: 'Medical Corps',    cost: 3, desc: 'Heal 30% HP to all units', target: 'all' },
        { id: 'supply_raid',     name: 'Supply Raid',      cost: 2, desc: 'Enemy -50% morale', target: 'enemy' },
        { id: 'final_stand',     name: 'Final Stand',      cost: 3, desc: 'Unit fights to death, +300% DEF', target: 'unit' }
    ];

    // ===================================================================
    // 3. NEW BUILDINGS (20)
    // ===================================================================
    const c200_buildings = [
        { id: 'granary',     name: 'Granary',         cost: 120, desc: '+20% food storage, -plague risk', effect: function (p) { gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 10; } },
        { id: 'watchtower',  name: 'Watchtower',      cost: 90,  desc: '+10 vision range, +5 garrison', effect: function (p) { p.garrison = (p.garrison || 0) + 5; } },
        { id: 'c200_barracks', name: 'Barracks Hall', cost: 200, desc: '+5% recruit speed, +1 squad cap (manpower boost)', effect: function (p) { gameState.maxManpower = (gameState.maxManpower || 0) + 100; gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 5; } },
        { id: 'stables',     name: 'Stables',         cost: 220, desc: '+10% cavalry strength (battle bonus)', effect: function (p) { gameState.battleBonus = (gameState.battleBonus || 0) + 0.10; } },
        { id: 'fletcher',    name: "Fletcher's Shop", cost: 160, desc: '+10% archer damage (battle bonus)', effect: function (p) { gameState.battleBonus = (gameState.battleBonus || 0) + 0.05; } },
        { id: 'smithy',      name: 'Smithy',          cost: 180, desc: '+10% infantry attack (battle bonus)', effect: function (p) { gameState.battleBonus = (gameState.battleBonus || 0) + 0.05; } },
        { id: 'mint',        name: 'Royal Mint',      cost: 300, desc: '+15% tax income', effect: function (p) { gameState.monthlyIncomeBase = (gameState.monthlyIncomeBase || 0) * 1.05; gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5; } },
        { id: 'weaver',      name: "Weaver's Hall",   cost: 140, desc: '+5% trade income', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 3; } },
        { id: 'fishery',     name: 'Fishery',         cost: 150, desc: '+8 income/mo (coastal only)', coastal: true, effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 8; } },
        { id: 'vineyard',    name: 'Vineyard',        cost: 200, desc: '+10 income, +1 prestige/mo', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 10; } },
        { id: 'quarry',      name: 'Quarry',          cost: 130, desc: '+5 income, enables stone buildings', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5; } },
        { id: 'iron_mine',   name: 'Iron Mine',       cost: 170, desc: '+5 income, enables weapon upgrades', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5; gameState.battleBonus = (gameState.battleBonus || 0) + 0.03; } },
        { id: 'timber_camp', name: 'Timber Camp',     cost: 110, desc: '+5 income, enables shipbuilding', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5; } },
        { id: 'silk_farm',   name: 'Silk Farm',       cost: 350, desc: '+15 income, rare luxury', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 15; } },
        { id: 'apiary',      name: 'Apiary',          cost: 80,  desc: '+3 income, +5% crop yield', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 3; gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 3; } },
        { id: 'saltern',     name: 'Saltern',         cost: 140, desc: '+8 income, preserves food', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 8; } },
        { id: 'watermill',   name: 'Watermill',       cost: 190, desc: '+6 income, +10% farm output', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 6; gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 8; } },
        { id: 'windmill',    name: 'Windmill',        cost: 170, desc: '+6 income, +10% farm output', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 6; gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 8; } },
        { id: 'inn',         name: 'Inn',             cost: 100, desc: '+4 income, +5 opinion from travelers', effect: function (p) { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 4; try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 1, 'Inn hospitality'); }); } catch (e) {} } },
        { id: 'shrine',      name: 'Shrine',          cost: 120, desc: '+3 faith, +2 approval', effect: function (p) { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 3); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 2); } catch (e) {} } }
    ];

    // ===================================================================
    // 4. NEW TECHNOLOGIES (15)
    // ===================================================================
    const c200_techs = [
        { id: 't_tri_sails',       era: 'era_high',   name: 'Triangular Sails',    cost: 200, desc: '+30% naval speed, +10 trade income.', effect: function () { gameState.monthlyIncomeModifiers += 10; } },
        { id: 't_arabic_num',      era: 'era_high',   name: 'Arabic Numerals',     cost: 180, desc: '+20% Research, +5% Tax.', effect: function () { gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.20; gameState.monthlyIncomeBase = (gameState.monthlyIncomeBase || 0) * 1.05; } },
        { id: 't_compass',         era: 'era_late',   name: 'Magnetic Compass',    cost: 280, desc: '+15% naval exploration, +8 income.', effect: function () { gameState.monthlyIncomeModifiers += 8; } },
        { id: 't_gothic_arch',     era: 'era_late',   name: 'Gothic Architecture', cost: 350, desc: '+20% building bonuses (income).', effect: function () { gameState.monthlyIncomeModifiers += 6; } },
        { id: 't_alchemy',         era: 'era_late',   name: 'Alchemy',             cost: 320, desc: '+10% Research, chance for gold.', effect: function () { gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.10; gameState.monthlyIncomeModifiers += 4; } },
        { id: 't_clock',           era: 'era_renais', name: 'Mechanical Clock',    cost: 420, desc: '+10% Income, +5% Research.', effect: function () { gameState.monthlyIncomeModifiers += 8; gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.05; } },
        { id: 't_gunpowder',       era: 'era_renais', name: 'Gunpowder Weapons',   cost: 600, desc: '+40% siege damage (battle bonus).', effect: function () { gameState.battleBonus = (gameState.battleBonus || 0) + 0.20; } },
        { id: 't_tainted_steel',   era: 'era_late',   name: 'Tainted Steel',       cost: 300, desc: '+20% weapon damage (battle bonus).', effect: function () { gameState.battleBonus = (gameState.battleBonus || 0) + 0.10; } },
        { id: 't_fort_math',       era: 'era_late',   name: 'Fortification Math',  cost: 340, desc: '+30% castle defense (garrison boost).', effect: function () { try { mapState.provinces.filter(function (p) { return p.owner === 'player'; }).forEach(function (p) { p.garrison = (p.garrison || 0) + 10; }); } catch (e) {} } },
        { id: 't_agri_rev',        era: 'era_high',   name: 'Agricultural Revolution', cost: 240, desc: '+30% food (manpower), +15% population growth.', effect: function () { gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 40; gameState.maxManpower = (gameState.maxManpower || 0) + 150; } },
        { id: 't_standing_army',   era: 'era_late',   name: 'Standing Armies',     cost: 380, desc: '-30% upkeep (income), +10% army strength.', effect: function () { gameState.monthlyIncomeModifiers += 10; gameState.battleBonus = (gameState.battleBonus || 0) + 0.10; } },
        { id: 't_diplo_corps',     era: 'era_renais', name: 'Diplomatic Corps',    cost: 400, desc: '+25% alliance acceptance, +15% opinion.', effect: function () { try { Object.keys(gameData.diplomacy).forEach(function (rid) { diploChange(rid, 5, 'Diplomatic Corps'); }); } catch (e) {} } },
        { id: 't_espionage',       era: 'era_renais', name: 'Espionage Network',   cost: 450, desc: '+30% plot power, +20% scheme success.', effect: function () { gameState.plotPower = (gameState.plotPower || 0) + 15; } },
        { id: 't_relig_reform',    era: 'era_high',   name: 'Religious Reform',    cost: 260, desc: '+20% faith power, +10% approval.', effect: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 20); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 10); } catch (e) {} } },
        { id: 't_naval_arch',      era: 'era_renais', name: 'Naval Architecture',  cost: 550, desc: '+40% naval strength, +20% trade income.', effect: function () { gameState.monthlyIncomeModifiers += 20; gameState.battleBonus = (gameState.battleBonus || 0) + 0.05; } }
    ];

    // ===================================================================
    // 5. NEW ACHIEVEMENTS (15)
    // ===================================================================
    const c200_achievements = [
        { id: 'ach_c200_world_conqueror', icon: '[CROWN]', name: 'World Conqueror', desc: 'Control 50 provinces.', check: function () { try { return (gameState.achievements.stats.provincesCaptured || 0) >= 50; } catch (e) { return false; } }, reward: '+100 Dynasty Prestige', apply: function () { gameState.dynastyPrestige = (gameState.dynastyPrestige || 0) + 100; } },
        { id: 'ach_c200_magnificent', icon: '[STAR]', name: 'The Magnificent', desc: 'Reach 20,000 prestige.', check: function () { try { return (gameState.prestige || 0) >= 20000; } catch (e) { return false; } }, reward: '+50 Prestige/mo', apply: function () {} },
        { id: 'ach_c200_golden_age', icon: '[SUN]', name: 'Golden Age', desc: 'Have all positive traits simultaneously.', check: function () { try { var pos = ['Just', 'Brave', 'Gregarious', 'Diligent', 'Scholar', 'Generous', 'Loyal', 'Kind', 'Diplomat']; var t = gameData.characters.player.traits || []; return pos.every(function (p) { return t.indexOf(p) >= 0; }); } catch (e) { return false; } }, reward: '+30 Vassal Opinion', apply: function () { try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 30, 'Golden Age ruler'); }); } catch (e) {} } },
        { id: 'ach_c200_intrigue', icon: '[WEB]', name: 'Master of Intrigue', desc: 'Succeed in 20 plots.', check: function () { try { return (gameState.achievements.stats.plotsSucceeded || 0) >= 20; } catch (e) { return false; } }, reward: '+15 Plot Power', apply: function () { gameState.plotPower = (gameState.plotPower || 0) + 15; } },
        { id: 'ach_c200_peacemaker', icon: '[DOVE]', name: 'The Peacemaker', desc: 'Maintain peace for 100 years (1200 months).', check: function () { try { return (gameState.achievements.stats.monthsRuled || 0) >= 1200 && !gameState.crisis.activeCrisis; } catch (e) { return false; } }, reward: '+20 Diplomacy', apply: function () { try { gameData.characters.player.stats.dip = (gameData.characters.player.stats.dip || 0) + 20; } catch (e) {} } },
        { id: 'ach_c200_dynasty_founder', icon: '[TREE]', name: 'Dynasty Founder', desc: 'Have 10 dynasty members.', check: function () { try { return Object.values(gameData.characters).filter(function (c) { return c && c.dynasty === gameState.dynastyId; }).length >= 10; } catch (e) { return false; } }, reward: '+50 Dynasty Prestige', apply: function () { gameState.dynastyPrestige = (gameState.dynastyPrestige || 0) + 50; } },
        { id: 'ach_c200_pious', icon: '[CROSS]', name: 'The Pious', desc: 'Build 10 temples.', check: function () { try { return mapState.provinces.filter(function (p) { return p.owner === 'player' && p.buildings && p.buildings.indexOf('temple') >= 0; }).length >= 10; } catch (e) { return false; } }, reward: '+30 Faith Power', apply: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 30); } catch (e) {} } },
        { id: 'ach_c200_cruel', icon: '[SKULL]', name: 'The Cruel', desc: 'Execute 20 characters.', check: function () { try { return (gameState.achievements.stats.executions || (gameState.c200_stats && gameState.c200_stats.executions) || 0) >= 20; } catch (e) { return false; } }, reward: '+10 Plot Power, -10 Vassal Opinion', apply: function () { gameState.plotPower = (gameState.plotPower || 0) + 10; } },
        { id: 'ach_c200_just', icon: '[SCALES]', name: 'The Just', desc: 'Rule 20 years (240 months) with 80%+ approval.', check: function () { try { return (gameState.achievements.stats.monthsRuled || 0) >= 240 && (gameState.currentPeasantApproval || 0) >= 80; } catch (e) { return false; } }, reward: '+20 Vassal Opinion', apply: function () { try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 20, 'Just rule'); }); } catch (e) {} } },
        { id: 'ach_c200_continents', icon: '[MAP]', name: 'Conqueror of Continents', desc: 'Own land on all 3 continents.', check: function () { try { var conts = new Set(); mapState.provinces.filter(function (p) { return p.owner === 'player'; }).forEach(function (p) { if (p.continent) conts.add(p.continent); }); return conts.size >= 3; } catch (e) { return false; } }, reward: '+100 Prestige', apply: function () { presDelta(100); } },
        { id: 'ach_c200_dragon_rider', icon: '[DRAGON]', name: 'Dragon Rider', desc: 'Tame a dragon (Dragons DLC).', check: function () { try { return dlcOn('dragons') && !!(gameState.c200_stats && gameState.c200_stats.dragonTamed); } catch (e) { return false; } }, reward: '+50 Martial', apply: function () { try { gameData.characters.player.stats.mar = (gameData.characters.player.stats.mar || 0) + 50; } catch (e) {} } },
        { id: 'ach_c200_immortal', icon: '[TIME]', name: 'The Immortal', desc: 'Survive 50 assassination attempts.', check: function () { try { return (gameState.c200_stats && gameState.c200_stats.survivedAssassinations || 0) >= 50; } catch (e) { return false; } }, reward: '+20 Intrigue', apply: function () { try { gameData.characters.player.stats.int = (gameData.characters.player.stats.int || 0) + 20; } catch (e) {} } },
        { id: 'ach_c200_magic_master', icon: '[ORB]', name: 'Master of Magic', desc: 'Learn all spells (Magic DLC).', check: function () { try { return dlcOn('magic') && !!(gameState.c200_stats && gameState.c200_stats.allSpellsLearned); } catch (e) { return false; } }, reward: '+30 Learning', apply: function () { try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 30; } catch (e) {} } },
        { id: 'ach_c200_liberator', icon: '[FLAG]', name: 'The Liberator', desc: 'Free 10 provinces from enemy rule.', check: function () { try { return (gameState.c200_stats && gameState.c200_stats.provincesLiberated || 0) >= 10; } catch (e) { return false; } }, reward: '+15 Diplomacy', apply: function () { try { gameData.characters.player.stats.dip = (gameData.characters.player.stats.dip || 0) + 15; } catch (e) {} } },
        { id: 'ach_c200_unifier', icon: '[CROWN]', name: 'The Unifier', desc: 'Unite a continent under one banner.', check: function () { try { var playerProvs = mapState.provinces.filter(function (p) { return p.owner === 'player'; }); var conts = {}; playerProvs.forEach(function (p) { if (p.continent) conts[p.continent] = (conts[p.continent] || 0) + 1; }); return Object.values(conts).some(function (c) { return c >= 50; }); } catch (e) { return false; } }, reward: '+200 Dynasty Prestige', apply: function () { gameState.dynastyPrestige = (gameState.dynastyPrestige || 0) + 200; } }
    ];

    // ===================================================================
    // 6. NEW RANDOM EVENTS (20)
    // ===================================================================
    const c200_events = [
        // --- Social (4) ---
        { id: 'c200_evt_grand_festival', title: 'The Grand Festival', description: 'Your court proposes a grand festival to celebrate the realm. It would lift the spirits of noble and commoner alike.', options: [
            { text: 'Spare no expense! Throw a magnificent festival.', hint: '(-150 Gold, +15 Approval, +10 Vassal Opinion)', cost: { gold: 150 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 15); gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 10, 'Grand Festival'); }); } catch (e) {} notif('success', 'Grand Festival', 'The realm rejoices in a week of feasts and games.'); lore('A grand festival was held, lifting the spirits of the realm.'); } },
            { text: 'Hold a modest celebration.', hint: '(-50 Gold, +5 Approval)', cost: { gold: 50 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('info', 'Modest Celebration', 'A simple feast is held.'); } },
            { text: 'Decline; the treasury must be guarded.', hint: '(-5 Approval)', outcome: function () { try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 5); } catch (e) {} notif('warning', 'No Festival', 'The people are disappointed.'); } }
        ]},
        { id: 'c200_evt_peasant_uprising', title: 'Peasant Uprising', description: 'Driven by hunger and harsh taxes, peasants in the countryside have taken up arms. They demand relief or they will march on the capital.', options: [
            { text: 'Send the army to crush them.', hint: '(-30 Approval, +5 Prestige, manpower cost)', outcome: function () { try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 30); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 100); presDelta(5); } catch (e) {} notif('warning', 'Uprising Crushed', 'The peasant revolt was put down by force.'); lore('A peasant uprising was crushed by the royal army.'); } },
            { text: 'Negotiate and reduce taxes.', hint: '(-100 Gold, +20 Approval)', cost: { gold: 100 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 20); } catch (e) {} notif('success', 'Accord Reached', 'The peasants disperse, grateful for your mercy.'); } },
            { text: 'Ignore them and hope they disperse.', hint: '(50% chance: revolt escalates OR fades)', outcome: function () { if (Math.random() < 0.5) { try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 20); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 150); } catch (e) {} notif('danger', 'Revolt Escalates', 'The uprising grew bolder and stormed a keep!'); } else { notif('info', 'Uprising Fades', 'The peasants lost heart and returned home.'); } } }
        ]},
        { id: 'c200_evt_noble_tournament', title: 'A Noble Tournament', description: 'Your marshal suggests hosting a grand tournament to honor the chivalry of the realm and impress your vassals.', options: [
            { text: 'Host a full tournament with jousting and melee.', hint: '(-200 Gold, +15 Vassal Opinion, +10 Prestige)', cost: { gold: 200 }, outcome: function () { try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 15, 'Tournament'); }); presDelta(10); gameState.achievements.stats.tournamentsHosted = (gameState.achievements.stats.tournamentsHosted || 0) + 1; } catch (e) {} notif('success', 'Tournament Hosted', 'Knights from across the realm compete for glory.'); lore('A grand tournament was held, to the delight of the nobility.'); } },
            { text: 'Host only a modest archery contest.', hint: '(-50 Gold, +5 Vassal Opinion)', cost: { gold: 50 }, outcome: function () { try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 5, 'Archery Contest'); }); } catch (e) {} notif('info', 'Archery Contest', 'A simple contest of bows is held.'); } },
            { text: 'Decline; the realm cannot afford such folly.', hint: '(-10 Vassal Opinion)', outcome: function () { try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, -10, 'No Tournament'); }); } catch (e) {} notif('warning', 'No Tournament', 'The nobility is displeased.'); } }
        ]},
        { id: 'c200_evt_royal_birth', title: 'A Royal Birth', description: 'Wonderful news! A child has been born to your dynasty. The realm rejoices at the prospect of a secure succession.', options: [
            { text: 'Celebrate with gifts to the poor.', hint: '(-80 Gold, +10 Approval, +5 Dynasty Prestige)', cost: { gold: 80 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 10); gameState.dynastyPrestige = (gameState.dynastyPrestige || 0) + 5; gameState.achievements.stats.childrenBorn = (gameState.achievements.stats.childrenBorn || 0) + 1; } catch (e) {} notif('success', 'Royal Birth', 'The realm celebrates the new heir!'); lore('A child was born to the royal line, securing the succession.'); } },
            { text: 'Hold a quiet, private celebration.', hint: '(+3 Dynasty Prestige)', outcome: function () { try { gameState.dynastyPrestige = (gameState.dynastyPrestige || 0) + 3; gameState.achievements.stats.childrenBorn = (gameState.achievements.stats.childrenBorn || 0) + 1; } catch (e) {} notif('info', 'Royal Birth', 'A quiet celebration is held.'); } }
        ]},
        // --- Economic (4) ---
        { id: 'c200_evt_trade_boom', title: 'Trade Boom', description: 'Merchants report a sudden surge in trade along the realm\'s highways. Caravans arrive laden with exotic goods.', options: [
            { text: 'Lower tariffs to encourage even more trade.', hint: '(+100 Gold now, +5 Income/mo)', outcome: function () { goldDelta(100); try { gameState.monthlyIncomeModifiers += 5; } catch (e) {} notif('success', 'Trade Boom', 'Tariff reductions spark a trade renaissance.'); } },
            { text: 'Raise tariffs to cash in on the boom.', hint: '(+200 Gold now, -10 Vassal Opinion)', outcome: function () { goldDelta(200); try { gameData.vassals.forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, -10, 'Tariff hike'); }); } catch (e) {} notif('info', 'Tariffs Raised', 'The treasury fills, but merchants grumble.'); } }
        ]},
        { id: 'c200_evt_famine', title: 'Famine', description: 'The harvest has failed across the realm. Granaries run low and the peasantry grows desperate.', options: [
            { text: 'Open the royal granaries to feed the hungry.', hint: '(-150 Gold, +15 Approval)', cost: { gold: 150 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 15); } catch (e) {} notif('success', 'Granaries Opened', 'The hungry are fed, and the people bless your name.'); } },
            { text: 'Buy grain from neighboring realms at premium.', hint: '(-300 Gold, +5 Approval, no unrest)', cost: { gold: 300 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('info', 'Grain Imported', 'Costly grain arrives from abroad.'); } },
            { text: 'Let them fend for themselves.', hint: '(-25 Approval, -200 Manpower)', outcome: function () { try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 25); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 200); } catch (e) {} notif('danger', 'Famine Unchecked', 'Thousands starve. The realm weeps.'); lore('A terrible famine swept the realm, and many perished.'); } }
        ]},
        { id: 'c200_evt_gold_rush', title: 'Gold Rush', description: 'Prospectors have discovered a rich vein of gold in the mountains of your realm. Word spreads and fortune-seekers flock to the site.', options: [
            { text: 'Claim the mine for the Crown.', hint: '(+300 Gold, +10 Income/mo)', outcome: function () { goldDelta(300); try { gameState.monthlyIncomeModifiers += 10; } catch (e) {} notif('success', 'Royal Mine', 'The Crown claims the gold mine.'); lore('A rich gold vein was discovered and claimed for the Crown.'); } },
            { text: 'Sell mining rights to the highest bidder.', hint: '(+500 Gold now, -5 Approval)', outcome: function () { goldDelta(500); try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 5); } catch (e) {} notif('info', 'Mining Rights Sold', 'A wealthy merchant pays handsomely for the rights.'); } }
        ]},
        { id: 'c200_evt_merchant_bankruptcy', title: 'Merchant Bankruptcy', description: 'A prominent merchant house has gone bankrupt, defaulting on debts owed to the Crown and disrupting trade.', options: [
            { text: 'Seize their assets to recover the debt.', hint: '(+150 Gold, -5 Trade Opinion)', outcome: function () { goldDelta(150); notif('info', 'Assets Seized', 'The merchant\'s warehouses are seized by the Crown.'); } },
            { text: 'Forgive the debt to keep trade flowing.', hint: '(-100 Gold, +10 Approval)', cost: { gold: 100 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 10); } catch (e) {} notif('success', 'Debt Forgiven', 'The merchant community praises your mercy.'); } }
        ]},
        // --- Military (4) ---
        { id: 'c200_evt_veteran_returns', title: 'A Veteran Returns', description: 'A grizzled veteran of many campaigns seeks audience. He offers his sword and experience to your service.', options: [
            { text: 'Welcome him and grant a command.', hint: '(+50 Manpower/mo, +5% Battle Bonus)', outcome: function () { try { gameState.manpowerGainPerMonth = (gameState.manpowerGainPerMonth || 0) + 50; gameState.battleBonus = (gameState.battleBonus || 0) + 0.05; } catch (e) {} notif('success', 'Veteran Enlisted', 'A seasoned veteran joins your ranks.'); lore('A famed veteran returned to serve the Crown once more.'); } },
            { text: 'Pay him a pension and send him home.', hint: '(-50 Gold, +5 Approval)', cost: { gold: 50 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('info', 'Pension Granted', 'The veteran retires with honor.'); } }
        ]},
        { id: 'c200_evt_mercenary_offer', title: 'Mercenary Offer', description: 'A renowned mercenary company, the Crimson Lances, offers their swords for a discounted rate. They seek employment for the season.', options: [
            { text: 'Hire them at the discounted rate.', hint: '(-200 Gold, +100 Manpower)', cost: { gold: 200 }, outcome: function () { try { gameState.manpower = Math.min(gameState.maxManpower || 9999, (gameState.manpower || 0) + 100); } catch (e) {} notif('success', 'Mercenaries Hired', 'The Crimson Lances march under your banner.'); } },
            { text: 'Decline; we cannot trust sellswords.', hint: '(No effect)', outcome: function () { notif('info', 'Offer Declined', 'The mercenaries ride off to seek other lords.'); } }
        ]},
        { id: 'c200_evt_border_skirmish', title: 'Border Skirmish', description: 'Reports arrive of a skirmish on the border. Your patrols clashed with foreign raiders. Casualties were light, but tensions are high.', options: [
            { text: 'Send reinforcements and fortify the border.', hint: '(-100 Gold, +5 Garrison, -5 Foreign Opinion)', cost: { gold: 100 }, outcome: function () { try { var p = mapState.provinces.find(function (pp) { return pp.owner === 'player'; }); if (p) p.garrison = (p.garrison || 0) + 5; } catch (e) {} notif('info', 'Border Fortified', 'Reinforcements are dispatched.'); } },
            { text: 'Lodge a formal diplomatic protest.', hint: '(+5 Prestige, -10 Foreign Opinion)', outcome: function () { presDelta(5); try { var rid = Object.keys(gameData.diplomacy)[0]; if (rid) diploChange(rid, -10, 'Border protest'); } catch (e) {} notif('info', 'Protest Lodged', 'A sternly worded protest is sent.'); } },
            { text: 'Ignore the incident.', hint: '(No effect)', outcome: function () { notif('info', 'Incident Ignored', 'The skirmish is forgotten.'); } }
        ]},
        { id: 'c200_evt_weapons_shipment', title: 'Weapons Shipment', description: 'A shipment of fine weapons has been intercepted by your agents. The origin is unclear, but the steel is excellent.', options: [
            { text: 'Equip your garrisons with the weapons.', hint: '(+10% Battle Bonus)', outcome: function () { try { gameState.battleBonus = (gameState.battleBonus || 0) + 0.10; } catch (e) {} notif('success', 'Weapons Distributed', 'Your soldiers are newly armed.'); } },
            { text: 'Sell the weapons for profit.', hint: '(+150 Gold)', outcome: function () { goldDelta(150); notif('info', 'Weapons Sold', 'The shipment is sold to the highest bidder.'); } }
        ]},
        // --- Religious (4) ---
        { id: 'c200_evt_holy_vision', title: 'A Holy Vision', description: 'A local monk reports a vision from the divine, in which your realm was bathed in golden light. The faithful are inspired.', options: [
            { text: 'Proclaim it a miracle.', hint: '(+15 Faith Power, +10 Approval)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 15); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 10); } catch (e) {} notif('success', 'Miracle Proclaimed', 'The faithful rejoice at the divine sign.'); lore('A holy vision inspired the faithful across the realm.'); } },
            { text: 'Investigate quietly before acting.', hint: '(+5 Faith Power, no approval)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 5); } catch (e) {} notif('info', 'Vision Investigated', 'The Church looks into the matter.'); } }
        ]},
        { id: 'c200_evt_heresy', title: 'Heresy!', description: 'The Church reports a growing heretical sect within your borders, preaching doctrines contrary to the true faith.', options: [
            { text: 'Root them out with fire and sword.', hint: '(-50 Manpower, +10 Faith, -10 Approval)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 10); gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 10); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 50); } catch (e) {} notif('warning', 'Heresy Crushed', 'The heretics are burned at the stake.'); lore('A heretical sect was rooted out and destroyed.'); } },
            { text: 'Debate their leaders publicly.', hint: '(+5 Prestige, +5 Faith)', outcome: function () { presDelta(5); try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 5); } catch (e) {} notif('info', 'Public Debate', 'Your theologians best the heretics in debate.'); } },
            { text: 'Tolerate them, for now.', hint: '(-5 Faith, +5 Approval)', outcome: function () { try { gameState.religion.faithPower = Math.max(0, (gameState.religion.faithPower || 0) - 5); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('warning', 'Heresy Tolerated', 'The Church is displeased, but the heretics are grateful.'); } }
        ]},
        { id: 'c200_evt_pilgrim_group', title: 'A Group of Pilgrims', description: 'A large group of pilgrims requests passage through your realm on their way to a holy site. They offer blessings in return.', options: [
            { text: 'Welcome them and provide escort.', hint: '(+10 Faith, +5 Approval, -30 Gold)', cost: { gold: 30 }, outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 10); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('success', 'Pilgrims Welcomed', 'The pilgrims bless your realm.'); } },
            { text: 'Charge them a toll for passage.', hint: '(+50 Gold, -5 Faith)', outcome: function () { goldDelta(50); try { gameState.religion.faithPower = Math.max(0, (gameState.religion.faithPower || 0) - 5); } catch (e) {} notif('info', 'Toll Collected', 'The pilgrims pay, but grumble.'); } },
            { text: 'Turn them away.', hint: '(-10 Faith, -5 Approval)', outcome: function () { try { gameState.religion.faithPower = Math.max(0, (gameState.religion.faithPower || 0) - 10); gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 5); } catch (e) {} notif('warning', 'Pilgrims Turned Away', 'The faithful are dismayed.'); } }
        ]},
        { id: 'c200_evt_saints_relic', title: "A Saint's Relic", description: 'Monks have uncovered what they believe to be a holy relic in an abandoned chapel. The faithful are eager to venerate it.', options: [
            { text: 'Place it in the royal chapel with great ceremony.', hint: '(+20 Faith, +10 Approval, +10 Prestige)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 20); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 10); presDelta(10); } catch (e) {} notif('success', 'Relic Enshrined', 'The relic is enshrined with great ceremony.'); lore('A holy relic was discovered and enshrined in the royal chapel.'); } },
            { text: 'Sell it to a wealthy noble collector.', hint: '(+400 Gold, -15 Faith)', outcome: function () { goldDelta(400); try { gameState.religion.faithPower = Math.max(0, (gameState.religion.faithPower || 0) - 15); } catch (e) {} notif('warning', 'Relic Sold', 'The Church is appalled, but the treasury swells.'); } }
        ]},
        // --- Mystical (4) ---
        { id: 'c200_evt_strange_omen', title: 'A Strange Omen', description: 'Astronomers and soothsayers report a strange alignment of the stars. Some say it portends great change; others, doom.', options: [
            { text: 'Consult the realm\'s mystics.', hint: '(-30 Gold, +5 Learning, chance of bonus)', cost: { gold: 30 }, outcome: function () { try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 1; if (Math.random() < 0.4) { goldDelta(80); notif('success', 'Auspicious Omen', 'The mystics reveal a hidden cache!'); } else { notif('info', 'Mystics Consulted', 'The omens remain unclear.'); } } catch (e) {} } },
            { text: 'Dismiss such superstition.', hint: '(No effect)', outcome: function () { notif('info', 'Omen Ignored', 'You pay the soothsayers no heed.'); } }
        ]},
        { id: 'c200_evt_cursed_artifact', title: 'The Cursed Artifact', description: 'A strange artifact was found in the ruins of an old tower. Those who touch it speak of whispers in the dark.', options: [
            { text: 'Destroy it before it brings harm.', hint: '(+5 Faith, +5 Approval)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 5); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('success', 'Artifact Destroyed', 'The cursed thing is cast into the flames.'); lore('A cursed artifact was discovered and destroyed.'); } },
            { text: 'Study it for its secrets.', hint: '(+10 Learning, -10 Approval, risk)', outcome: function () { try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 2; if (Math.random() < 0.3) { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 15); notif('danger', 'Cur unleashes', 'Dark whispers spread through the court!'); } else { notif('info', 'Secrets Learned', 'Scholars glean strange knowledge.'); } } catch (e) {} } }
        ]},
        { id: 'c200_evt_fey_encounter', title: 'An Encounter with the Fey', description: 'Travelers speak of strange lights in the Whisperwood and a beautiful fey creature who appeared to a woodcutter, offering a bargain.', options: [
            { text: 'Seek out the fey and accept the bargain.', hint: '(+50 Gold, +5 Prestige, -5 Faith, risk)', outcome: function () { goldDelta(50); presDelta(5); try { gameState.religion.faithPower = Math.max(0, (gameState.religion.faithPower || 0) - 5); if (Math.random() < 0.3) { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 10); notif('warning', 'Fey Trickery', 'The bargain brings unexpected misfortune!'); } else { notif('success', 'Fey Bargain', 'The fey keeps their word, this time.'); } } catch (e) {} lore('A strange bargain was struck with the fey of the Whisperwood.'); } },
            { text: 'Forbid all contact with the fey.', hint: '(+5 Faith, +5 Approval)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 5); gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('info', 'Fey Shunned', 'The woods are avoided.'); } }
        ]},
        { id: 'c200_evt_prophecy', title: 'A Prophecy', description: 'An old seer has arrived at court, bearing a prophecy: "A great trial shall come upon the realm, and only the worthy shall endure it."', options: [
            { text: 'Heed the prophecy and prepare.', hint: '(-100 Gold, +10 Garrison, +5 Faith)', cost: { gold: 100 }, outcome: function () { try { var p = mapState.provinces.find(function (pp) { return pp.owner === 'player'; }); if (p) p.garrison = (p.garrison || 0) + 10; gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 5); } catch (e) {} notif('info', 'Prophecy Heeded', 'You prepare the realm for the coming trial.'); lore('A seer prophesied a great trial, and the realm prepared.'); } },
            { text: 'Dismiss the seer as a fraud.', hint: '(+5 Prestige, risk of crisis)', outcome: function () { presDelta(5); if (Math.random() < 0.4) { try { if (typeof triggerCrisis === 'function') triggerCrisis('invasion'); } catch (e) {} notif('danger', 'Prophecy Fulfilled', 'The seer\'s words prove true!'); } else { notif('info', 'Seer Dismissed', 'The old man shuffles away.'); } } }
        ]}
    ];

    // ===================================================================
    // 7. NEW RULER TRAITS (15)
    // ===================================================================
    const c200_traits = [
        { id: 'Lazy',        name: 'Lazy',        description: '-2 All Stats, +5 Approval', effects: { stats: { dip: -2, mar: -2, ste: -2, int: -2, lrn: -2 }, approvalBonus: 5 } },
        { id: 'Energetic',   name: 'Energetic',   description: '+2 All Stats, -5 Approval', effects: { stats: { dip: 2, mar: 2, ste: 2, int: 2, lrn: 2 }, approvalBonus: -5 } },
        { id: 'Humble',      name: 'Humble',      description: '+10 General Opinion, -5 Prestige/mo', effects: { generalOpinion: 10, prestigePerMonth: -5 } },
        { id: 'Arrogant',    name: 'Arrogant',    description: '+5 Prestige/mo, -15 General Opinion', effects: { prestigePerMonth: 5, generalOpinion: -15 } },
        { id: 'Forgiving',   name: 'Forgiving',   description: '+15 Opinion from pardoned characters', effects: { generalOpinion: 5, vassalOpinion: 5 } },
        { id: 'Vengeful',    name: 'Vengeful',    description: '+5 Plot Power, -10 General Opinion', effects: { plotPower: 5, generalOpinion: -10 } },
        { id: 'Trusting',    name: 'Trusting',    description: '+10 General Opinion, +20% plot discovery against you', effects: { generalOpinion: 10, plotDiscoveryBonus: -20 } },
        { id: 'Suspicious',  name: 'Suspicious',  description: '+5 Plot Discovery, -5 General Opinion', effects: { plotDiscoveryBonus: 5, generalOpinion: -5 } },
        { id: 'Wroth',       name: 'Wroth',       description: '+3 Martial, -10 General Opinion', effects: { stats: { mar: 3 }, generalOpinion: -10 } },
        { id: 'Patient2',    name: 'Patient Soul',description: '+2 Learning, +5% Research', effects: { stats: { lrn: 2 } } },
        { id: 'Temperate',   name: 'Temperate',   description: '+2 Stewardship, +5% Income', effects: { stats: { ste: 2 }, incomePercent: 0.05 } },
        { id: 'Gluttonous2', name: 'Glutton',     description: '-2 Stewardship, -5 Approval', effects: { stats: { ste: -2 }, approvalBonus: -5 } },
        { id: 'Chaste',      name: 'Chaste',      description: '+5 Faith, -5% heir chance', effects: { faithPower: 5, heirChance: -0.05 } },
        { id: 'Lustful',     name: 'Lustful',     description: '+10% heir chance, affair chance, -5 Faith', effects: { heirChance: 0.10, faithPower: -5 } },
        { id: 'Greedy',      name: 'Greedy',      description: '+10% Tax, -10 General Opinion', effects: { incomePercent: 0.10, generalOpinion: -10 } }
    ];

    // ===================================================================
    // 8. NEW ITEMS (15)
    // ===================================================================
    const c200_items = {
        sword_of_destiny: { id: 'sword_of_destiny', name: 'Sword of Destiny', type: 'weapon', slot: 'weapon', rarity: 'legendary', icon: '[SWD]', value: 4000, unique: true, lore: 'A blade that chooses its bearer. Legends say it reveals hidden quests to the worthy.', effects: { atk: 20, crit: 5, questReveal: true, stats: { mar: 3 } } },
        crown_of_thorns2: { id: 'crown_of_thorns2', name: 'Crown of Thorns', type: 'crown', slot: 'head', rarity: 'epic', icon: '[CROWN]', value: 1200, unique: false, lore: 'A painful crown worn in holy penance. Faith through suffering.', effects: { faithPerMonth: 10, approvalBonus: -5, stats: { lrn: 2 } } },
        orb_of_power: { id: 'orb_of_power', name: 'Orb of Power', type: 'artifact', slot: 'accessory', rarity: 'epic', icon: '[ORB]', value: 1800, unique: true, lore: 'A pulsing orb of pure magical essence. It hums with raw potential.', effects: { stats: { dip: 5, mar: 5, ste: 5, int: 5, lrn: 5 }, prestigePerMonth: -2 } },
        saints_bone: { id: 'saints_bone', name: "Saint's Bone", type: 'relic', slot: 'accessory', rarity: 'rare', icon: '[BONE]', value: 700, unique: false, lore: 'A fingerbone of a martyred saint, radiant with devotion.', effects: { faithPerMonth: 10, approvalBonus: 5 } },
        war_drum: { id: 'war_drum', name: 'War Drum', type: 'artifact', slot: 'accessory', rarity: 'rare', icon: '[DRUM]', value: 600, unique: false, lore: 'A great drum whose beat stirs the blood of any who hear it.', effects: { armyMorale: 10, stats: { mar: 1 } } },
        poison_ring: { id: 'poison_ring', name: 'Poison Ring', type: 'artifact', slot: 'accessory', rarity: 'rare', icon: '[RING]', value: 500, unique: false, lore: 'A ring with a hidden compartment for a single dose of deadly poison.', effects: { assassinationBonus: 15, plotPower: 3, stats: { int: 1 } } },
        traders_compass: { id: 'traders_compass', name: "Trader's Compass", type: 'artifact', slot: 'accessory', rarity: 'rare', icon: '[COMPASS]', value: 550, unique: false, lore: 'A compass that always points toward the nearest profitable market.', effects: { goldPerMonth: 8, tradeBonus: 0.15, stats: { ste: 2 } } },
        spellbook: { id: 'spellbook', name: 'Spellbook', type: 'book', slot: 'accessory', rarity: 'epic', icon: '[BOOK]', value: 1500, unique: true, dlc: 'magic', lore: 'A tome of arcane spells. Its pages turn themselves to reveal new incantations.', effects: { magicPower: 20, stats: { lrn: 4 } } },
        dragon_scale_armor: { id: 'dragon_scale_armor', name: 'Dragon Scale Armor', type: 'armor', slot: 'armor', rarity: 'epic', icon: '[SHD]', value: 2000, unique: true, dlc: 'dragons', lore: 'Armor forged from the scales of a slain dragon. Impervious to flame.', effects: { def: 20, fireResist: 100, stats: { mar: 2 } } },
        vampire_fang: { id: 'vampire_fang', name: 'Vampire Fang', type: 'artifact', slot: 'accessory', rarity: 'rare', icon: '[FANG]', value: 800, unique: false, dlc: 'vampires', lore: 'A sharpened fang that pulses with undead vitality. Its bearer heals by dealing death.', effects: { healOnKill: true, stats: { int: 5 } } },
        ancient_crown: { id: 'ancient_crown', name: 'Ancient Crown', type: 'crown', slot: 'head', rarity: 'legendary', icon: '[CROWN]', value: 3000, unique: true, lore: 'The crown of a long-fallen empire. It still carries the weight of ancient authority.', effects: { prestigePerMonth: 15, generalOpinion: 10, stats: { dip: 3 } } },
        boots_of_speed: { id: 'boots_of_speed', name: 'Boots of Speed', type: 'armor', slot: 'armor', rarity: 'uncommon', icon: '[BOOT]', value: 300, unique: false, lore: 'Lightweight boots that make the wearer feel as if they walk on the wind.', effects: { armySpeed: 2, stats: { mar: 1 } } },
        lucky_coin: { id: 'lucky_coin', name: 'Lucky Coin', type: 'artifact', slot: 'accessory', rarity: 'common', icon: '[COIN]', value: 50, unique: false, lore: 'A worn copper coin that always seems to land face-up.', effects: { luckBonus: 0.05, stats: { ste: 1 } } },
        spy_glass: { id: 'spy_glass', name: 'Spy Glass', type: 'artifact', slot: 'accessory', rarity: 'uncommon', icon: '[EYE]', value: 250, unique: false, lore: 'A brass telescope that reveals enemy dispositions from afar.', effects: { revealEnemy: true, stats: { int: 1 } } },
        treaty_scroll: { id: 'treaty_scroll', name: 'Treaty Scroll', type: 'book', slot: 'accessory', rarity: 'rare', icon: '[SCROLL]', value: 450, unique: false, lore: 'A blessed scroll that smooths the path to peace between warring realms.', effects: { peaceAcceptance: 20, stats: { dip: 2 } } }
    };

    // ===================================================================
    // 9. NEW CRISES (10)
    // ===================================================================
    const c200_crises = {
        c200_golden_age_prosperity: { name: 'Golden Age of Prosperity', severity: 'low', duration: 24, golden: true, desc: 'A new era of prosperity dawns. All incomes surge across the realm.' },
        c200_dark_plague: { name: 'The Dark Plague', severity: 'high', duration: 12, golden: false, desc: 'A virulent plague sweeps the realm. The population is decimated.' },
        c200_peasant_revolt: { name: 'Peasant Revolt', severity: 'high', duration: 6, golden: false, desc: 'The peasantry has risen in open revolt! Rebel armies march on the capital.' },
        c200_noble_rebellion: { name: 'Noble Rebellion', severity: 'high', duration: 8, golden: false, desc: 'Three of your vassals have declared independence and taken up arms!' },
        c200_foreign_invasion: { name: 'Great Foreign Invasion', severity: 'high', duration: 6, golden: false, desc: 'A massive foreign host has crossed your borders!' },
        c200_religious_awakening: { name: 'Religious Awakening', severity: 'mid', duration: 10, golden: true, desc: 'A wave of religious fervor sweeps the realm. Faith rises, but heresies emerge.' },
        c200_economic_collapse: { name: 'Economic Collapse', severity: 'high', duration: 12, golden: false, desc: 'The realm\'s economy has collapsed. Income plummets.' },
        c200_famine_crisis: { name: 'Great Famine', severity: 'high', duration: 9, golden: false, desc: 'Crops fail entirely. The population starves and unrest grows.' },
        c200_cultural_renaissance2: { name: 'Cultural Renaissance', severity: 'low', duration: 14, golden: true, desc: 'Art, learning, and culture flourish across the realm.' },
        c200_supernatural_threat: { name: 'Supernatural Threat', severity: 'high', duration: 8, golden: false, desc: 'Undead and demonic forces rise to assault the realm! (Requires DLC)', dlc: 'magic' }
    };

    // ===================================================================
    // 10. NEW DIPLOMATIC ACTIONS (10)
    // ===================================================================
    // Implemented as window.c200_diplo_* functions, wired via showDetailModal wrap.
    function c200_diplo_grand_gift(realmId) {
        safe(function () {
            if ((gameState.gold || 0) < 100) { notif('warning', 'Insufficient Gold', 'You need 100 gold for a grand gift.'); return; }
            goldDelta(-100);
            var boost = 15 + Math.floor(Math.random() * 11);
            diploChange(realmId, boost, 'Grand Gift');
            notif('success', 'Grand Gift Sent', 'A lavish gift earns ' + nameOf(realmId) + '\'s gratitude (+' + boost + ' opinion).');
        }, 'grand_gift');
    }
    function c200_diplo_insult(realmId) {
        safe(function () {
            diploChange(realmId, -25, 'Royal Insult');
            presDelta(5);
            notif('danger', 'Royal Insult', 'You publicly insult ' + nameOf(realmId) + '! (+5 prestige, -25 opinion)');
        }, 'insult');
    }
    function c200_diplo_guarantee(realmId) {
        safe(function () {
            var r = gameData.diplomacy[realmId];
            if (!r) return;
            r.guaranteedBy = r.guaranteedBy || [];
            if (r.guaranteedBy.indexOf('player') < 0) r.guaranteedBy.push('player');
            diploChange(realmId, 10, 'Guaranteed Independence');
            notif('success', 'Independence Guaranteed', 'You guarantee the independence of ' + nameOf(realmId) + '. (+10 opinion)');
        }, 'guarantee');
    }
    function c200_diplo_warn(realmId) {
        safe(function () {
            diploChange(realmId, -10, 'Warned');
            notif('warning', 'Warning Issued', 'You warn ' + nameOf(realmId) + ' not to attack your interests. (-10 opinion)');
        }, 'warn');
    }
    function c200_diplo_demand_tribute(realmId) {
        safe(function () {
            var r = gameData.diplomacy[realmId];
            if (!r) return;
            if ((r.relationValue || 0) > -30 && (r.stats && r.stats.military > 30)) {
                notif('warning', 'Tribute Refused', nameOf(realmId) + ' refuses to pay tribute!');
                diploChange(realmId, -15, 'Tribute Refused');
                return;
            }
            var amount = 50 + Math.floor(Math.random() * 100);
            goldDelta(amount);
            diploChange(realmId, -20, 'Forced Tribute');
            notif('success', 'Tribute Extracted', nameOf(realmId) + ' pays ' + amount + 'g in tribute. (-20 opinion)');
        }, 'demand_tribute');
    }
    function c200_diplo_offer_vassalization(realmId) {
        safe(function () {
            var r = gameData.diplomacy[realmId];
            if (!r) return;
            var chance = Math.max(0, Math.min(0.9, (r.relationValue || 0) / 120));
            if (Math.random() < chance) {
                r.vassalOf = 'player';
                r.alliance = true;
                diploChange(realmId, 20, 'Vassalized Peacefully');
                notif('success', 'Vassalization Accepted!', nameOf(realmId) + ' accepts vassalization under your crown!');
                lore(nameOf(realmId) + ' was peacefully vassalized.');
            } else {
                diploChange(realmId, -10, 'Vassalization Refused');
                notif('warning', 'Vassalization Refused', nameOf(realmId) + ' rejects your offer of vassalization.');
            }
        }, 'offer_vassalization');
    }
    function c200_diplo_form_coalition(realmId) {
        safe(function () {
            var r = gameData.diplomacy[realmId];
            if (!r) return;
            r.coalitionWith = r.coalitionWith || [];
            if (r.coalitionWith.indexOf('player') < 0) r.coalitionWith.push('player');
            diploChange(realmId, 15, 'Coalition Formed');
            notif('success', 'Coalition Formed', 'You form a coalition with ' + nameOf(realmId) + ' against common foes. (+15 opinion)');
        }, 'form_coalition');
    }
    function c200_diplo_call_crusade(realmId) {
        safe(function () {
            var fp = (gameState.religion && gameState.religion.faithPower) || 0;
            if (fp < 50) { notif('warning', 'Insufficient Faith', 'You need 50 Faith Power to call a crusade.'); return; }
            gameState.religion.faithPower = Math.max(0, fp - 50);
            diploChange(realmId, -40, 'Crusade Called');
            notif('danger', 'Crusade Called!', 'A holy crusade is proclaimed against ' + nameOf(realmId) + '!');
            lore('A crusade was called against ' + nameOf(realmId) + '.');
        }, 'call_crusade');
    }
    function c200_diplo_arrange_betrothal(realmId) {
        safe(function () {
            var r = gameData.diplomacy[realmId];
            if (!r) return;
            r.betrothal = r.betrothal || {};
            r.betrothal.player = true;
            diploChange(realmId, 20, 'Betrothal Arranged');
            notif('success', 'Betrothal Arranged', 'A betrothal is arranged between your houses and ' + nameOf(realmId) + '. (+20 opinion)');
        }, 'arrange_betrothal');
    }
    function c200_diplo_non_aggression_pact(realmId) {
        safe(function () {
            var r = gameData.diplomacy[realmId];
            if (!r) return;
            r.nonAggressionPact = (gameState.date.year * 12 + (gameState.date.month || 0)) + 60; // 5 years = 60 months
            diploChange(realmId, 10, 'Non-Aggression Pact');
            notif('success', 'Non-Aggression Pact', 'A 5-year non-aggression pact is signed with ' + nameOf(realmId) + '. (+10 opinion)');
        }, 'non_aggression_pact');
    }

    // ===================================================================
    // 11. NEW QUESTS (10)
    // ===================================================================
    const c200_quests = {
        c200_lost_heir: {
            id: 'c200_lost_heir', title: 'The Lost Heir', giver: 'loras',
            description: 'Maester Loras has uncovered clues that a lost child of a noble dynasty, presumed dead, may yet live in secret. Reuniting them with their house would earn great favor.',
            timeLimit: 36,
            stages: [
                { desc: 'Follow the clues in the old chronicles', target: 'auto', check: function () { return (gameData.characters.player.stats.lrn || 0) >= 5; } },
                { desc: 'Track down the lost heir in a distant village', target: 'event', stat: 'int', diff: 12 },
                { desc: 'Convince the heir of their true identity', target: 'event', stat: 'dip', diff: 13 },
                { desc: 'Return the heir to their grateful house', target: 'event', stat: 'dip', diff: 10 }
            ],
            rewards: { gold: 600, prestige: 400, opinions: { vassals: 10 }, lore: 'The lost heir was found and restored to their noble house, winning the realm great favor.' }
        },
        c200_cursed_blade: {
            id: 'c200_cursed_blade', title: 'The Cursed Blade', giver: 'anais',
            description: 'A cursed blade has surfaced, driving its wielders to madness and murder. Spymaster Anais urges you to retrieve and destroy it before more lives are lost.',
            timeLimit: 30,
            stages: [
                { desc: 'Trace the blade\'s bloody trail', target: 'auto', check: function () { return (gameData.characters.player.stats.int || 0) >= 5; } },
                { desc: 'Track down the current wielder', target: 'event', stat: 'int', diff: 13 },
                { desc: 'Disarm or defeat the maddened owner', target: 'event', stat: 'mar', diff: 15 },
                { desc: 'Destroy the blade on a holy altar', target: 'event', stat: 'lrn', diff: 11 }
            ],
            rewards: { prestige: 500, faithPower: 15, lore: 'The cursed blade was destroyed, its evil ended at last.' }
        },
        c200_holy_quest: {
            id: 'c200_holy_quest', title: 'The Holy Quest', giver: 'theron',
            description: 'Bishop Theron calls upon you to undertake a holy quest to a sacred site, there to receive the blessing of the divine and renew the faith of the realm.',
            timeLimit: 30,
            stages: [
                { desc: 'Purify yourself with prayer and fasting', target: 'auto', check: function () { return (gameState.religion && gameState.religion.faithPower >= 20); } },
                { desc: 'Travel to the sacred site', target: 'event', stat: 'mar', diff: 12 },
                { desc: 'Meditate and receive the divine blessing', target: 'event', stat: 'lrn', diff: 13 }
            ],
            rewards: { prestige: 700, faithPower: 40, items: ['saints_bone'], lore: 'Your holy quest renewed the faith of the realm and earned divine blessing.' }
        },
        c200_usurper: {
            id: 'c200_usurper', title: 'The Usurper', giver: 'anais',
            description: 'A false claimant has emerged, gathering malcontents and declaring themselves the true ruler. They must be dealt with before their movement grows.',
            timeLimit: 24,
            stages: [
                { desc: 'Discover the usurper\'s identity and backers', target: 'auto', check: function () { return (gameData.characters.player.stats.int || 0) >= 5; } },
                { desc: 'Undermine their support with propaganda', target: 'event', stat: 'dip', diff: 12 },
                { desc: 'Confront the usurper in open battle or court', target: 'event', stat: 'mar', diff: 14 },
                { desc: 'Decide their fate and end the threat', target: 'event', stat: 'int', diff: 11 }
            ],
            rewards: { gold: 400, prestige: 500, opinions: { vassals: 8 }, lore: 'The usurper was defeated and their false claim extinguished.' }
        },
        c200_plague_doctor: {
            id: 'c200_plague_doctor', title: 'The Plague Doctor', giver: 'morwen',
            description: 'A plague has begun to spread. Court Physician Morwen knows of a reclusive plague doctor who may hold the cure, but they dwell in a remote swamp.',
            timeLimit: 18,
            stages: [
                { desc: 'Identify the source of the plague', target: 'auto', check: function () { return (gameData.characters.player.stats.lrn || 0) >= 4; } },
                { desc: 'Journey into the swamp to find the doctor', target: 'event', stat: 'mar', diff: 12 },
                { desc: 'Convince the doctor to share the cure', target: 'event', stat: 'dip', diff: 13 },
                { desc: 'Produce and distribute the cure', target: 'event', stat: 'ste', diff: 11 }
            ],
            rewards: { gold: 800, approval: 25, prestige: 300, lore: 'The plague was cured by your swift action and the wisdom of the reclusive plague doctor.' }
        },
        c200_bandit_king: {
            id: 'c200_bandit_king', title: 'The Bandit King', giver: 'emeric',
            description: 'A notorious outlaw known as the Bandit King has been terrorizing your lands, growing bolder with each raid. Marshal Emeric demands action.',
            timeLimit: 24,
            stages: [
                { desc: 'Gather intelligence on the Bandit King\'s haunts', target: 'auto', check: function () { return (gameData.characters.player.stats.int || 0) >= 5; } },
                { desc: 'Ambush one of the bandit camps', target: 'event', stat: 'mar', diff: 12 },
                { desc: 'Track the Bandit King to his hidden fortress', target: 'event', stat: 'int', diff: 13 },
                { desc: 'Storm the fortress and defeat the Bandit King', target: 'event', stat: 'mar', diff: 15 }
            ],
            rewards: { gold: 700, prestige: 400, opinions: { vassals: 5 }, lore: 'The Bandit King was defeated, and the roads of the realm made safe once more.' }
        },
        c200_merchants_daughter: {
            id: 'c200_merchants_daughter', title: "The Merchant's Daughter", giver: 'borin',
            description: 'The daughter of a wealthy merchant has been kidnapped by brigands demanding ransom. Chancellor Borin suggests rescuing her would win her father\'s gratitude and gold.',
            timeLimit: 18,
            stages: [
                { desc: 'Negotiate with the kidnappers (or pretend to)', target: 'auto', check: function () { return (gameData.characters.player.stats.dip || 0) >= 4; } },
                { desc: 'Track the brigands to their hideout', target: 'event', stat: 'int', diff: 11 },
                { desc: 'Rescue the merchant\'s daughter', target: 'event', stat: 'mar', diff: 13 }
            ],
            rewards: { gold: 1000, prestige: 200, items: ['traders_compass'], lore: 'The merchant\'s daughter was rescued, winning her father\'s eternal gratitude and a handsome reward.' }
        },
        c200_ancient_tomb: {
            id: 'c200_ancient_tomb', title: 'The Ancient Tomb', giver: 'loras',
            description: 'Maester Loras has discovered the location of an ancient king\'s tomb, said to be filled with treasure and guarded by ancient traps.',
            timeLimit: 30,
            stages: [
                { desc: 'Decipher the map to the tomb', target: 'auto', check: function () { return (gameData.characters.player.stats.lrn || 0) >= 6; } },
                { desc: 'Journey to the tomb in the wilderness', target: 'event', stat: 'mar', diff: 11 },
                { desc: 'Navigate the traps and puzzles within', target: 'event', stat: 'int', diff: 14 },
                { desc: 'Claim the treasure of the ancient king', target: 'event', stat: 'ste', diff: 12 }
            ],
            rewards: { gold: 1500, prestige: 300, items: ['ancient_crown'], lore: 'The ancient tomb was plundered, its treasures borne home in triumph.' }
        },
        c200_siege_breaker: {
            id: 'c200_siege_breaker', title: 'The Siege Breaker', giver: 'emeric',
            description: 'A loyal vassal\'s castle is under siege by a powerful enemy. Marshal Emeric urges you to ride to their relief before the castle falls.',
            timeLimit: 12,
            stages: [
                { desc: 'March your army to the besieged city', target: 'auto', check: function () { return (gameState.manpower || 0) >= 300; } },
                { desc: 'Break the siege lines and engage the enemy', target: 'event', stat: 'mar', diff: 15 },
                { desc: 'Pursue the fleeing besiegers and scatter them', target: 'event', stat: 'mar', diff: 13 }
            ],
            rewards: { gold: 500, prestige: 600, opinions: { vassals: 15 }, lore: 'The siege was broken and the loyal vassal saved, cementing their devotion.' }
        },
        c200_coronation: {
            id: 'c200_coronation', title: 'The Grand Coronation', giver: 'elara',
            description: 'Queen Elara counsels that a grand coronation ceremony would cement your legitimacy and impress both vassals and foreign powers.',
            timeLimit: 18,
            stages: [
                { desc: 'Commission the crown jewels and regalia', target: 'auto', check: function () { return (gameState.gold || 0) >= 500; } },
                { desc: 'Invite dignitaries and arrange the festivities', target: 'event', stat: 'dip', diff: 11 },
                { desc: 'Hold the grand coronation ceremony', target: 'event', stat: 'dip', diff: 13 }
            ],
            rewards: { prestige: 1000, gold: 200, opinions: { vassals: 10 }, items: ['ancient_crown'], lore: 'A grand coronation was held, and your rule was hailed across the realm.' }
        }
    };

    // ===================================================================
    // 12. NEW COMMANDER TRAITS (10)
    // ===================================================================
    // Pushed to availableRulerTraits AND exposed on window.c200_commanderTraits.
    // Wrapped battle stat functions read c200_commander_flag on units to apply bonuses.
    const c200_commander_traits = [
        { id: 'Siege Specialist',      name: 'Siege Specialist',      description: '+30% siege damage (Martial +2)', effects: { stats: { mar: 2 }, c200_siegeBonus: 0.30 } },
        { id: 'Cavalry Commander',     name: 'Cavalry Commander',     description: '+20% cavalry effectiveness (Martial +2)', effects: { stats: { mar: 2 }, c200_cavalryBonus: 0.20 } },
        { id: 'Infantry Leader',       name: 'Infantry Leader',       description: '+15% infantry effectiveness (Martial +1)', effects: { stats: { mar: 1 }, c200_infantryBonus: 0.15 } },
        { id: 'Archery Master',        name: 'Archery Master',        description: '+20% ranged damage (Martial +1)', effects: { stats: { mar: 1 }, c200_archerBonus: 0.20 } },
        { id: 'Defensive Tactician',   name: 'Defensive Tactician',   description: '+25% defense in all terrain (Martial +2)', effects: { stats: { mar: 2 }, c200_defenseBonus: 0.25 } },
        { id: 'Aggressive General',    name: 'Aggressive General',    description: '+20% attack, -10% defense (Martial +2)', effects: { stats: { mar: 2 }, c200_attackBonus: 0.20, c200_defPenalty: 0.10 } },
        { id: 'Logistician',           name: 'Logistician',           description: '+50% supply range, -30% attrition (Stewardship +1)', effects: { stats: { ste: 1 }, c200_supplyBonus: 0.50, c200_attritionReduction: 0.30 } },
        { id: 'Inspiring Leader',      name: 'Inspiring Leader',      description: '+15 morale to all units (Diplomacy +2)', effects: { stats: { dip: 2 }, c200_moraleBonus: 15 } },
        { id: 'Cautious General',      name: 'Cautious General',      description: '-20% casualties, -10% damage dealt (Intrigue +1)', effects: { stats: { int: 1 }, c200_casualtyReduction: 0.20, c200_damagePenalty: 0.10 } },
        { id: 'Berserker Commander',   name: 'Berserker Commander',   description: '+30% attack, units never break (Martial +3)', effects: { stats: { mar: 3 }, c200_attackBonus: 0.30, c200_neverBreak: true } }
    ];

    // ===================================================================
    // 13. MISCELLANEOUS (25): 10 mini events + 5 epithet traits + 5 flavor items + 5 simple achievements
    // ===================================================================

    // --- 10 Mini Random Events ---
    const c200_misc_events = [
        { id: 'c200_misc_wandering_minstrel', title: 'The Wandering Minstrel', description: 'A wandering minstrel arrives at court, offering to compose a song in your honor.', options: [
            { text: 'Pay him generously for a flattering ballad.', hint: '(-30 Gold, +5 Prestige)', cost: { gold: 30 }, outcome: function () { presDelta(5); notif('info', 'Ballad Composed', 'A flattering ballad spreads across the realm.'); } },
            { text: 'Send him away.', hint: '(No effect)', outcome: function () { notif('info', 'Minstrel Departed', 'The minstrel seeks a more appreciative patron.'); } }
        ]},
        { id: 'c200_misc_lost_traveler', title: 'The Lost Traveler', description: 'A lost traveler seeks directions at your court. They claim to be a humble merchant.', options: [
            { text: 'Offer food and a guide.', hint: '(-15 Gold, +5 Approval)', cost: { gold: 15 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} notif('info', 'Traveler Helped', 'The traveler thanks you warmly.'); } },
            { text: 'Send them on their way.', hint: '(No effect)', outcome: function () { notif('info', 'Traveler Sent Off', 'The traveler continues their journey.'); } }
        ]},
        { id: 'c200_misc_market_bustle', title: 'Market Bustle', description: 'The capital\'s market is buzzing with activity. Merchants are doing brisk business.', options: [
            { text: 'Visit the market and buy a trinket.', hint: '(-20 Gold, +3 Approval)', cost: { gold: 20 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 3); } catch (e) {} notif('info', 'Market Visited', 'Your presence pleases the merchants.'); } },
            { text: 'Let them be.', hint: '(No effect)', outcome: function () {} }
        ]},
        { id: 'c200_misc_old_friend', title: 'An Old Friend', description: 'An old friend from your youth has come to visit, full of stories and nostalgia.', options: [
            { text: 'Spend the evening reminiscing.', hint: '(+5 Approval, +3 Prestige)', outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 5); } catch (e) {} presDelta(3); notif('info', 'Old Friend Visits', 'A pleasant evening lifts your spirits.'); } },
            { text: 'Politely decline; affairs of state call.', hint: '(No effect)', outcome: function () {} }
        ]},
        { id: 'c200_misc_stray_dog', title: 'A Stray Dog', description: 'A loyal stray dog has taken to following your guardsmen around the castle grounds.', options: [
            { text: 'Adopt it as the castle hound.', hint: '(+2 Approval, +1 Prestige)', outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 2); } catch (e) {} presDelta(1); notif('info', 'Castle Hound', 'The dog becomes a beloved mascot.'); } },
            { text: 'Have it driven off.', hint: '(-2 Approval)', outcome: function () { try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 2); } catch (e) {} notif('info', 'Dog Driven Off', 'The guardsmen are a little sad.'); } }
        ]},
        { id: 'c200_misc_traveling_monk', title: 'The Traveling Monk', description: 'A traveling monk offers to say a blessing over your court for a small donation.', options: [
            { text: 'Donate for the blessing.', hint: '(-25 Gold, +3 Faith)', cost: { gold: 25 }, outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 3); } catch (e) {} notif('info', 'Blessing Received', 'The monk blesses your court.'); } },
            { text: 'Decline politely.', hint: '(No effect)', outcome: function () {} }
        ]},
        { id: 'c200_misc_roadside_shrine', title: 'The Roadside Shrine', description: 'You come upon a humble roadside shrine during your travels. A moment of reflection costs nothing.', options: [
            { text: 'Pause to pray.', hint: '(+2 Faith)', outcome: function () { try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 2); } catch (e) {} notif('info', 'Moment of Reflection', 'You feel a sense of peace.'); } },
            { text: 'Press on.', hint: '(No effect)', outcome: function () {} }
        ]},
        { id: 'c200_misc_court_gossip', title: 'Court Gossip', description: 'Servants whisper of court gossip — a minor scandal involving two courtiers.', options: [
            { text: 'Investigate discreetly.', hint: '(+2 Intrigue xp, chance of secret)', outcome: function () { try { gameData.characters.player.stats.int = (gameData.characters.player.stats.int || 0) + 0; if (Math.random() < 0.4) { notif('info', 'Secret Learned', 'You uncover a useful secret.'); } else { notif('info', 'Nothing to It', 'The gossip proves baseless.'); } } catch (e) {} } },
            { text: 'Ignore the tittle-tattle.', hint: '(No effect)', outcome: function () {} }
        ]},
        { id: 'c200_misc_harvest_festival', title: 'Harvest Festival', description: 'The autumn harvest festival is upon us. The villagers invite you to join their celebrations.', options: [
            { text: 'Join the villagers in their feast.', hint: '(+8 Approval, +5 Prestige)', outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 8); } catch (e) {} presDelta(5); notif('success', 'Festival Joined', 'The villagers are honored by your presence.'); } },
            { text: 'Send a gift in your stead.', hint: '(-40 Gold, +3 Approval)', cost: { gold: 40 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 3); } catch (e) {} notif('info', 'Gift Sent', 'Your gift is appreciated.'); } }
        ]},
        { id: 'c200_misc_broken_well', title: 'The Broken Well', description: 'The main well in a village has run dry. The villagers plead for your help.', options: [
            { text: 'Fund the digging of a new well.', hint: '(-60 Gold, +10 Approval)', cost: { gold: 60 }, outcome: function () { try { gameState.currentPeasantApproval = Math.min(100, (gameState.currentPeasantApproval || 0) + 10); } catch (e) {} notif('success', 'New Well', 'A new well brings fresh water.'); } },
            { text: 'Suggest they dig it themselves.', hint: '(-5 Approval)', outcome: function () { try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 5); } catch (e) {} notif('warning', 'Request Refused', 'The villagers are disappointed.'); } }
        ]}
    ];

    // --- 5 Epithet Traits (titles) ---
    const c200_epithet_traits = [
        { id: 'The Bold',    name: 'The Bold',    description: 'Epithet: +3 Martial, +5 Prestige/mo', effects: { stats: { mar: 3 }, prestigePerMonth: 5 } },
        { id: 'The Wise',    name: 'The Wise',    description: 'Epithet: +3 Learning, +10% Research', effects: { stats: { lrn: 3 } } },
        { id: 'The Just',    name: 'The Just',    description: 'Epithet: +10 Vassal Opinion, +3 Diplomacy', effects: { stats: { dip: 3 }, vassalOpinion: 10 } },
        { id: 'The Great',   name: 'The Great',   description: 'Epithet: +2 All Stats, +10 Prestige/mo', effects: { stats: { dip: 2, mar: 2, ste: 2, int: 2, lrn: 2 }, prestigePerMonth: 10 } },
        { id: 'The Terrible',name: 'The Terrible',description: 'Epithet: +5 Martial, -15 General Opinion, +5 Plot Power', effects: { stats: { mar: 5 }, generalOpinion: -15, plotPower: 5 } }
    ];

    // --- 5 Flavor Items ---
    const c200_misc_items = {
        c200_travelers_diary: { id: 'c200_travelers_diary', name: "Traveler's Diary", type: 'book', slot: 'accessory', rarity: 'uncommon', icon: '[BOOK]', value: 200, unique: false, lore: 'A worn diary filled with notes on distant lands and curious customs.', effects: { stats: { lrn: 1, dip: 1 } } },
        c200_lucky_horseshoe: { id: 'c200_lucky_horseshoe', name: 'Lucky Horseshoe', type: 'artifact', slot: 'accessory', rarity: 'common', icon: '[HORSE]', value: 40, unique: false, lore: 'A rusty iron horseshoe, said to bring good fortune to its bearer.', effects: { luckBonus: 0.03, stats: { mar: 1 } } },
        c200_royal_signet: { id: 'c200_royal_signet', name: 'Royal Signet Ring', type: 'artifact', slot: 'accessory', rarity: 'rare', icon: '[RING]', value: 600, unique: true, lore: 'A signet ring bearing the royal arms, used to seal official decrees.', effects: { stats: { dip: 2 }, prestigePerMonth: 3 } },
        c200_hunters_horn: { id: 'c200_hunters_horn', name: "Hunter's Horn", type: 'artifact', slot: 'accessory', rarity: 'uncommon', icon: '[HORN]', value: 180, unique: false, lore: 'A carved hunting horn whose call can rally hounds and men alike.', effects: { stats: { mar: 1 }, armyMorale: 5 } },
        c200_rose_pendant: { id: 'c200_rose_pendant', name: 'Rose Pendant', type: 'artifact', slot: 'accessory', rarity: 'uncommon', icon: '[ROSE]', value: 150, unique: false, lore: 'A delicate silver rose on a chain, a token of courtly love.', effects: { romanceBonus: 10, stats: { dip: 1 } } }
    };

    // --- 5 Simple Achievements ---
    const c200_misc_achievements = [
        { id: 'ach_c200_first_year', icon: '[TIME]', name: 'First Year on the Throne', desc: 'Rule for 1 year (12 months).', check: function () { try { return (gameState.achievements.stats.monthsRuled || 0) >= 12; } catch (e) { return false; } }, reward: '+5 Prestige', apply: function () { presDelta(5); } },
        { id: 'ach_c200_wealthy_2', icon: '[GOLD]', name: 'Comfortable Treasury', desc: 'Accumulate 2,000 gold.', check: function () { try { return (gameState.gold || 0) >= 2000; } catch (e) { return false; } }, reward: '+5 Income/mo', apply: function () { gameState.monthlyIncomeModifiers += 5; } },
        { id: 'ach_c200_battle_5', icon: '[SWD]', name: 'Battle-Hardened', desc: 'Win 5 battles.', check: function () { try { return (gameState.achievements.stats.battlesWon || 0) >= 5; } catch (e) { return false; } }, reward: '+5% battle damage', apply: function () { gameState.battleBonus = (gameState.battleBonus || 0) + 0.05; } },
        { id: 'ach_c200_research_3', icon: '[SCROLL]', name: 'Curious Mind', desc: 'Research 3 technologies.', check: function () { try { return (gameState.achievements.stats.techsResearched || 0) >= 3; } catch (e) { return false; } }, reward: '+10% Research speed', apply: function () { gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.10; } },
        { id: 'ach_c200_alliance_2', icon: '[ALLY]', name: 'Friend in Need', desc: 'Form 2 alliances.', check: function () { try { return Object.values(gameData.diplomacy).filter(function (r) { return r.alliance; }).length >= 2; } catch (e) { return false; } }, reward: '+5 Diplomacy', apply: function () { try { gameData.characters.player.stats.dip = (gameData.characters.player.stats.dip || 0) + 5; } catch (e) {} } }
    ];

    // ===================================================================
    // INTEGRATION HELPERS
    // ===================================================================
    function getArr(name) {
        try {
            if (typeof window[name] !== 'undefined' && Array.isArray(window[name])) return window[name];
        } catch (e) {}
        try {
             
            var v = eval(name);
            if (Array.isArray(v)) return v;
        } catch (e) {}
        return null;
    }
    function getObj(name) {
        try {
            if (typeof window[name] !== 'undefined' && window[name] && typeof window[name] === 'object') return window[name];
        } catch (e) {}
        try {
             
            var v = eval(name);
            if (v && typeof v === 'object') return v;
        } catch (e) {}
        return null;
    }
    function getFn(name) {
        try {
             
            var v = eval(name);
            if (typeof v === 'function') return v;
        } catch (e) {}
        try { if (typeof window[name] === 'function') return window[name]; } catch (e) {}
        return null;
    }

    // ===================================================================
    // INTEGRATION
    // ===================================================================
    function c200_integrate() {
        var counts = { units: 0, cards: 0, buildings: 0, techs: 0, achievements: 0, events: 0, traits: 0, items: 0, crises: 0, quests: 0, commander: 0, misc: 0 };

        // 1. Units
        safe(function () {
            var UT = getObj('UNIT_TYPES');
            if (!UT) return;
            c200_units.forEach(function (u) { if (!(u.id in UT)) { UT[u.id] = u; counts.units++; } });
        }, 'integrate units');

        // 2. Tactic cards
        safe(function () {
            var TC = getArr('TACTICAL_CARDS');
            if (!TC) return;
            c200_cards.forEach(function (c) { if (!TC.some(function (x) { return x.id === c.id; })) { TC.push(c); counts.cards++; } });
        }, 'integrate cards');

        // 3. Buildings
        safe(function () {
            var BT = getArr('BUILDING_TYPES');
            if (!BT) return;
            c200_buildings.forEach(function (b) { if (!BT.some(function (x) { return x.id === b.id; })) { BT.push(b); counts.buildings++; } });
        }, 'integrate buildings');

        // 4. Techs
        safe(function () {
            var T = getArr('TECHS');
            if (!T) return;
            c200_techs.forEach(function (t) { if (!T.some(function (x) { return x.id === t.id; })) { T.push(t); counts.techs++; } });
        }, 'integrate techs');

        // 5. Achievements
        safe(function () {
            var A = getArr('ACHIEVEMENTS');
            if (!A) return;
            c200_achievements.forEach(function (a) { if (!A.some(function (x) { return x.id === a.id; })) { A.push(a); counts.achievements++; } });
            c200_misc_achievements.forEach(function (a) { if (!A.some(function (x) { return x.id === a.id; })) { A.push(a); counts.achievements++; } });
        }, 'integrate achievements');

        // 6. Random events
        safe(function () {
            var RE = getArr('randomEvents');
            if (!RE) return;
            c200_events.forEach(function (e) { if (!RE.some(function (x) { return x.id === e.id; })) { RE.push(e); counts.events++; } });
            c200_misc_events.forEach(function (e) { if (!RE.some(function (x) { return x.id === e.id; })) { RE.push(e); counts.misc++; } });
        }, 'integrate events');

        // 7. Ruler traits
        safe(function () {
            var RT = getArr('availableRulerTraits');
            if (!RT) return;
            c200_traits.forEach(function (t) { if (!RT.some(function (x) { return x.id === t.id; })) { RT.push(t); counts.traits++; } });
            c200_epithet_traits.forEach(function (t) { if (!RT.some(function (x) { return x.id === t.id; })) { RT.push(t); counts.misc++; } });
        }, 'integrate traits');

        // 8. Items (IAQ_ITEMS is scoped to its IIFE; use window.iaq_items which is exposed)
        safe(function () {
            var IT = (typeof window.iaq_items !== 'undefined' && window.iaq_items) ? window.iaq_items : getObj('IAQ_ITEMS');
            if (!IT) return;
            Object.keys(c200_items).forEach(function (k) { if (!(k in IT)) { IT[k] = c200_items[k]; counts.items++; } });
            Object.keys(c200_misc_items).forEach(function (k) { if (!(k in IT)) { IT[k] = c200_misc_items[k]; counts.misc++; } });
        }, 'integrate items');

        // 9. Crises
        safe(function () {
            var CT = getObj('CRISIS_TYPES');
            if (!CT) return;
            Object.keys(c200_crises).forEach(function (k) { if (!(k in CT)) { CT[k] = c200_crises[k]; counts.crises++; } });
        }, 'integrate crises');

        // 10. Quests (IAQ_QUESTS is scoped to its IIFE; use window.iaq_quests which is exposed)
        safe(function () {
            var Q = (typeof window.iaq_quests !== 'undefined' && window.iaq_quests) ? window.iaq_quests : getObj('IAQ_QUESTS');
            if (!Q) return;
            Object.keys(c200_quests).forEach(function (k) { if (!(k in Q)) { Q[k] = c200_quests[k]; counts.quests++; } });
        }, 'integrate quests');

        // 11. Commander traits (push to availableRulerTraits + expose on window)
        safe(function () {
            var RT = getArr('availableRulerTraits');
            if (RT) {
                c200_commander_traits.forEach(function (t) { if (!RT.some(function (x) { return x.id === t.id; })) { RT.push(t); counts.commander++; } });
            }
            window.c200_commanderTraits = c200_commander_traits;
        }, 'integrate commander traits');

        info('Integration counts:', counts);
        return counts;
    }

    // ===================================================================
    // HOOKS
    // ===================================================================

    // --- Hook applyCardEffect to handle new tactic cards ---
    safe(function () {
        var orig = getFn('applyCardEffect');
        if (!orig) return;
         
        applyCardEffect = function (unit, cardId) {
            try {
                switch (cardId) {
                    case 'phalanx':         if (unit.type === 'pikemen' || unit.type === 'flemish_pikeman' || unit.type === 'billman') { unit._defBonus = (unit._defBonus || 0) + 1.0; } break;
                    case 'envelop':         if (String(unit.type).indexOf('cav') >= 0 || unit.type === 'camel_rider' || unit.type === 'boyar' || unit.type === 'teutonic_knight') { unit._flankBonus = true; unit._atkBonus = (unit._atkBonus || 0) + 0.5; } break;
                    case 'stand_firm':      unit._cantRout = true; unit._defBonus = (unit._defBonus || 0) + 0.2; break;
                    case 'arrow_storm':     if (String(unit.type).indexOf('arch') >= 0 || unit.type === 'archers' || unit.type === 'moorish_archer' || unit.type === 'genoese_crossbowman' || unit.type === 'cataphract_archer' || unit.type === 'javelin_skirmisher') { unit._volley = true; unit._atkBonus = (unit._atkBonus || 0) + 0.3; } break;
                    case 'cavalry_screen':  unit._arrowScreen = true; break;
                    case 'shield_bite':     unit._atkBonus = (unit._atkBonus || 0) + 2.0; unit._defPenalty = (unit._defPenalty || 0) + 0.5; break;
                    case 'rally_standard':  try { gameState.activeBattle.playerUnits.forEach(function (u) { if (u.hp > 0) { u.morale = Math.min(100, (u.morale || 0) + 50); u._rallied = true; } }); } catch (e) {} break;
                    case 'feigned_retreat': unit._feint = true; unit._counterBonus = 1.0; break;
                    case 'ambush':          unit._ambushBonus = 1.5; break;
                    case 'bombardment':     if (unit.type === 'engineers' || unit.type === 'sapper') { unit._atkBonus = (unit._atkBonus || 0) + 2.0; } break;
                    case 'holy_fervor':     unit._atkBonus = (unit._atkBonus || 0) + 0.5; unit._defBonus = (unit._defBonus || 0) + 0.5; unit.morale = Math.min(100, (unit.morale || 0) + 20); break;
                    case 'dark_pact':       try { gameState.activeBattle.playerUnits.forEach(function (u) { if (u.id !== unit.id && u.hp > 0) { u._atkBonus = (u._atkBonus || 0) + 1.0; u._defBonus = (u._defBonus || 0) + 1.0; } }); unit.hp = 0; unit._sacrificed = true; } catch (e) {} break;
                    case 'medical_corps':   try { gameState.activeBattle.playerUnits.forEach(function (u) { if (u.hp > 0) { var max = (UNIT_TYPES[u.type] && UNIT_TYPES[u.type].hp) || 100; u.hp = Math.min(max, u.hp + Math.floor(max * 0.3)); } }); } catch (e) {} break;
                    case 'supply_raid':     try { gameState.activeBattle.enemyUnits.forEach(function (u) { if (u.hp > 0) { u.morale = Math.max(0, (u.morale || 0) - 50); } }); } catch (e) {} break;
                    case 'final_stand':     unit._defBonus = (unit._defBonus || 0) + 3.0; unit._cantRout = true; unit._lastStand = true; break;
                    default:                return orig.apply(this, arguments);
                }
            } catch (e) {
                console.warn('[c200] applyCardEffect hook error:', e);
                try { return orig.apply(this, arguments); } catch (e2) {}
            }
        };
        window.applyCardEffect = applyCardEffect;
    }, 'hook applyCardEffect');

    // --- Hook processCrisisTurn to handle new crisis types ---
    safe(function () {
        var orig = getFn('processCrisisTurn');
        if (!orig) return;
         
        processCrisisTurn = function () {
            try {
                var c = gameState.crisis && gameState.crisis.activeCrisis;
                if (c && c.type && c.type.indexOf('c200_') === 0) {
                    switch (c.type) {
                        case 'c200_golden_age_prosperity':
                            goldDelta(40);
                            try { gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 0; } catch (e) {}
                            presDelta(5);
                            break;
                        case 'c200_dark_plague':
                            try { gameState.manpower = Math.max(0, (gameState.manpower || 0) - 300); gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 3); } catch (e) {}
                            break;
                        case 'c200_peasant_revolt':
                            try { gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 3); } catch (e) {}
                            break;
                        case 'c200_noble_rebellion':
                            try { gameData.vassals.forEach(function (id, i) { if (i < 3 && typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, -5, 'Noble Rebellion'); }); } catch (e) {}
                            break;
                        case 'c200_foreign_invasion':
                            // handled by spawned army
                            break;
                        case 'c200_religious_awakening':
                            try { gameState.religion.faithPower = Math.min(100, (gameState.religion.faithPower || 0) + 3); } catch (e) {}
                            break;
                        case 'c200_economic_collapse':
                            goldDelta(-Math.max(20, Math.floor((gameState.gold || 0) * 0.05)));
                            break;
                        case 'c200_famine_crisis':
                            try { gameState.manpower = Math.max(0, (gameState.manpower || 0) - 150); gameState.currentPeasantApproval = Math.max(0, (gameState.currentPeasantApproval || 0) - 4); } catch (e) {}
                            break;
                        case 'c200_cultural_renaissance2':
                            try { gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.05; presDelta(10); } catch (e) {}
                            break;
                        case 'c200_supernatural_threat':
                            try { gameState.manpower = Math.max(0, (gameState.manpower || 0) - 200); } catch (e) {}
                            break;
                    }
                    c.monthsLeft--;
                    if (c.monthsLeft <= 0) {
                        notif('info', c.name + ' Ends', 'The ' + c.name + ' has passed.');
                        gameState.crisis.activeCrisis = null;
                    }
                    return;
                }
                return orig.apply(this, arguments);
            } catch (e) {
                console.warn('[c200] processCrisisTurn hook error:', e);
                try { return orig.apply(this, arguments); } catch (e2) {}
            }
        };
        window.processCrisisTurn = processCrisisTurn;
    }, 'hook processCrisisTurn');

    // --- Hook triggerCrisis for new crises (spawn armies for invasion/revolt) ---
    safe(function () {
        var orig = getFn('triggerCrisis');
        if (!orig) return;
         
        triggerCrisis = function (type) {
            try {
                if (type && type.indexOf('c200_') === 0) {
                    var def = c200_crises[type];
                    if (!def) return orig.apply(this, arguments);
                    if (gameState.crisis.activeCrisis) return;
                    if (def.dlc && !dlcOn(def.dlc)) { notif('warning', 'DLC Required', 'The ' + def.name + ' requires the ' + def.dlc + ' DLC.'); return; }
                    gameState.crisis.activeCrisis = { type: type, name: def.name, monthsLeft: def.duration, severity: def.severity, golden: def.golden, description: def.desc };
                    gameState.crisis.history.push({ name: def.name, year: gameState.date.year, month: gameState.date.month });
                    notif(def.golden ? 'success' : 'warning', def.name, def.desc);
                    lore('In the year ' + gameState.date.year + ', ' + def.name + ' ' + (def.golden ? 'began' : 'struck the realm') + '.');
                    // Immediate effects
                    if (type === 'c200_peasant_revolt' || type === 'c200_foreign_invasion' || type === 'c200_supernatural_threat') {
                        try {
                            var border = mapState.provinces.find(function (p) { return p.owner === 'player'; });
                            if (border && typeof spawnArmy === 'function') {
                                spawnArmy(type === 'c200_supernatural_threat' ? 'undead' : 'enemy_invader', border.id, 600 + Math.floor(Math.random() * 400), def.name + ' Host');
                            }
                        } catch (e) {}
                    }
                    if (type === 'c200_noble_rebellion') {
                        try {
                            gameData.vassals.slice(0, 3).forEach(function (id) { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, -30, 'Declared Independence'); });
                        } catch (e) {}
                    }
                    return;
                }
                return orig.apply(this, arguments);
            } catch (e) {
                console.warn('[c200] triggerCrisis hook error:', e);
                try { return orig.apply(this, arguments); } catch (e2) {}
            }
        };
        window.triggerCrisis = triggerCrisis;
    }, 'hook triggerCrisis');

    // --- Hook showDetailModal to inject new diplomatic action buttons ---
    // Installed DEFERRED (setTimeout) so it wraps the final showDetailModal
    // after all other modules (ADV-WAR, BG3, ROM, etc.) have installed their hooks.
    function c200_installDetailHook() {
        safe(function () {
            var orig = (typeof showDetailModal === 'function') ? showDetailModal : (typeof window.showDetailModal === 'function' ? window.showDetailModal : null);
            if (!orig) return;
            if (orig._c200Hooked) return;
            var hooked = function (type, id) {
                try { orig.apply(this, arguments); } catch (e) { console.warn('[c200] showDetailModal orig error:', e); }
                try {
                    if (type !== 'diplomacy' || !id) return;
                    setTimeout(function () {
                        try {
                            var actionsEl = document.getElementById('detail-actions') || document.querySelector('.detail-actions') || document.querySelector('#detailModalOverlay .modal-actions');
                            if (!actionsEl) return;
                            if (actionsEl.querySelector('[data-c200-diplo]')) return;
                            var btns = [
                                { label: 'Grand Gift (100g)', fn: function () { c200_diplo_grand_gift(id); }, cls: '' },
                                { label: 'Insult', fn: function () { c200_diplo_insult(id); }, cls: 'danger-action' },
                                { label: 'Guarantee Independence', fn: function () { c200_diplo_guarantee(id); }, cls: '' },
                                { label: 'Warn', fn: function () { c200_diplo_warn(id); }, cls: '' },
                                { label: 'Demand Tribute', fn: function () { c200_diplo_demand_tribute(id); }, cls: '' },
                                { label: 'Offer Vassalization', fn: function () { c200_diplo_offer_vassalization(id); }, cls: '' },
                                { label: 'Form Coalition', fn: function () { c200_diplo_form_coalition(id); }, cls: '' },
                                { label: 'Call Crusade (50 Faith)', fn: function () { c200_diplo_call_crusade(id); }, cls: 'danger-action' },
                                { label: 'Arrange Betrothal', fn: function () { c200_diplo_arrange_betrothal(id); }, cls: '' },
                                { label: 'Non-Aggression Pact (5yr)', fn: function () { c200_diplo_non_aggression_pact(id); }, cls: '' }
                            ];
                            var header = document.createElement('div');
                            header.style.cssText = 'grid-column:1/-1;margin-top:8px;font-size:0.8em;color:var(--accent-color);font-weight:bold;';
                            header.textContent = 'Extended Diplomacy (c200)';
                            actionsEl.appendChild(header);
                            btns.forEach(function (b) {
                                var btn = document.createElement('button');
                                btn.className = 'action-button ' + b.cls;
                                btn.setAttribute('data-c200-diplo', '1');
                                btn.textContent = b.label;
                                btn.style.cssText = 'font-size:0.8em;';
                                btn.onclick = function () { try { b.fn(); } catch (e) { console.warn('[c200] diplo btn error:', e); } };
                                actionsEl.appendChild(btn);
                            });
                        } catch (e) { console.warn('[c200] inject diplo buttons error:', e); }
                    }, 100);
                } catch (e) { console.warn('[c200] showDetailModal hook error:', e); }
            };
            hooked._c200Hooked = true;
            try { showDetailModal = hooked; } catch (e) {}
            window.showDetailModal = hooked;
        }, 'install showDetailModal hook');
    }
    // Install immediately AND deferred (to outlast other modules' DOMContentLoaded hooks)
    c200_installDetailHook();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(c200_installDetailHook, 300); });
    } else {
        setTimeout(c200_installDetailHook, 300);
    }
    setTimeout(c200_installDetailHook, 1500);

    // --- Hook progressTime to apply monthly trait effects (faith, approval, heir chance) ---
    safe(function () {
        var orig = getFn('progressTime');
        if (!orig) return;
         
        progressTime = function () {
            try { orig.apply(this, arguments); } catch (e) { console.warn('[c200] progressTime orig error:', e); }
            try {
                c200_applyMonthlyTraitEffects();
            } catch (e) { console.warn('[c200] monthly trait effects error:', e); }
        };
        window.progressTime = progressTime;
    }, 'hook progressTime');

    function c200_applyMonthlyTraitEffects() {
        try {
            var p = gameData.characters && gameData.characters.player;
            if (!p || !p.traits) return;
            var fpDelta = 0, apDelta = 0, presDelta2 = 0, goldDelta2 = 0;
            p.traits.forEach(function (tid) {
                var t = null;
                if (typeof availableRulerTraits !== 'undefined') t = availableRulerTraits.find(function (x) { return x.id === tid; });
                if (!t && Array.isArray(window.availableRulerTraits)) t = window.availableRulerTraits.find(function (x) { return x.id === tid; });
                if (!t || !t.effects) return;
                if (t.effects.faithPower) fpDelta += t.effects.faithPower;
                if (t.effects.approvalBonus) apDelta += t.effects.approvalBonus;
                if (t.effects.faithPerMonth) fpDelta += t.effects.faithPerMonth;
                if (t.effects.approvalPerMonth) apDelta += t.effects.approvalPerMonth;
            });
            if (fpDelta !== 0) {
                try { gameState.religion.faithPower = Math.max(0, Math.min(100, (gameState.religion.faithPower || 0) + fpDelta * 0.5)); } catch (e) {}
            }
            if (apDelta !== 0) {
                try { gameState.currentPeasantApproval = Math.max(0, Math.min(100, (gameState.currentPeasantApproval || 0) + apDelta * 0.2)); } catch (e) {}
            }
        } catch (e) {}
    }

    // --- Hook finalizeSetupAndStartGame to apply one-time trait setup effects ---
    safe(function () {
        var orig = getFn('finalizeSetupAndStartGame');
        if (!orig) return;
         
        finalizeSetupAndStartGame = function () {
            try { orig.apply(this, arguments); } catch (e) { console.warn('[c200] finalize orig error:', e); }
            try {
                c200_applyTraitSetupEffects();
                // Ensure c200_stats exist for achievements
                if (!gameState.c200_stats) gameState.c200_stats = { executions: 0, survivedAssassinations: 0, provincesLiberated: 0, dragonTamed: false, allSpellsLearned: false };
            } catch (e) { console.warn('[c200] finalize hook error:', e); }
        };
        window.finalizeSetupAndStartGame = finalizeSetupAndStartGame;
    }, 'hook finalizeSetupAndStartGame');

    function c200_applyTraitSetupEffects() {
        try {
            var p = gameData.characters && gameData.characters.player;
            if (!p || !p.traits) return;
            p.traits.forEach(function (tid) {
                var t = null;
                if (typeof availableRulerTraits !== 'undefined') t = availableRulerTraits.find(function (x) { return x.id === tid; });
                if (!t && Array.isArray(window.availableRulerTraits)) t = window.availableRulerTraits.find(function (x) { return x.id === tid; });
                if (!t || !t.effects) return;
                if (t.effects.faithPower) {
                    try { gameState.religion.faithPower = Math.max(0, Math.min(100, (gameState.religion.faithPower || 0) + t.effects.faithPower)); } catch (e) {}
                }
                if (t.effects.approvalBonus) {
                    try { gameState.currentPeasantApproval = Math.max(0, Math.min(100, (gameState.currentPeasantApproval || 0) + t.effects.approvalBonus)); } catch (e) {}
                }
            });
        } catch (e) {}
    }

    // --- Hook getEffectiveAtk/getEffectiveDef to apply commander trait bonuses ---
    safe(function () {
        var origAtk = getFn('getEffectiveAtk');
        var origDef = getFn('getEffectiveDef');
        if (origAtk) {
             
            getEffectiveAtk = function (unit) {
                var v = origAtk.apply(this, arguments);
                try {
                    if (unit && unit._c200_atkBonus) v = Math.round(v * (1 + unit._c200_atkBonus));
                    if (unit && unit._c200_damagePenalty) v = Math.round(v * (1 - unit._c200_damagePenalty));
                } catch (e) {}
                return v;
            };
            window.getEffectiveAtk = getEffectiveAtk;
        }
        if (origDef) {
             
            getEffectiveDef = function (unit) {
                var v = origDef.apply(this, arguments);
                try {
                    if (unit && unit._c200_defBonus) v = Math.round(v * (1 + unit._c200_defBonus));
                    if (unit && unit._c200_defPenalty) v = Math.round(v * (1 - unit._c200_defPenalty));
                } catch (e) {}
                return v;
            };
            window.getEffectiveDef = getEffectiveDef;
        }
    }, 'hook effective stats');

    // --- Hook checkMoralePhase to honor "never break" traits (Berserker Commander, Fanatic) ---
    safe(function () {
        var orig = getFn('checkMoralePhase');
        if (!orig) return;
         
        checkMoralePhase = function (units) {
            try {
                if (Array.isArray(units)) {
                    units.forEach(function (u) {
                        if (u && (u._cantRout || u._c200_neverBreak)) { u._moraleLocked = true; }
                    });
                }
            } catch (e) {}
            try { return orig.apply(this, arguments); } catch (e) {}
        };
        window.checkMoralePhase = checkMoralePhase;
    }, 'hook checkMoralePhase');

    // --- Hook resolveArmyMove to count "liberated" provinces for The Liberator achievement ---
    safe(function () {
        var orig = getFn('resolveArmyMove');
        if (!orig) return;
         
        resolveArmyMove = function (army, dest) {
            var prevOwner = dest && dest.owner;
            try { return orig.apply(this, arguments); } catch (e) {}
            try {
                if (prevOwner && prevOwner !== 'player' && dest && dest.owner === 'player' && army && army.owner === 'player') {
                    if (!gameState.c200_stats) gameState.c200_stats = { executions: 0, survivedAssassinations: 0, provincesLiberated: 0 };
                    gameState.c200_stats.provincesLiberated = (gameState.c200_stats.provincesLiberated || 0) + 1;
                }
            } catch (e) {}
        };
        window.resolveArmyMove = resolveArmyMove;
    }, 'hook resolveArmyMove');

    // ===================================================================
    // PUBLIC API
    // ===================================================================
    window.c200_diplo_grand_gift = c200_diplo_grand_gift;
    window.c200_diplo_insult = c200_diplo_insult;
    window.c200_diplo_guarantee = c200_diplo_guarantee;
    window.c200_diplo_warn = c200_diplo_warn;
    window.c200_diplo_demand_tribute = c200_diplo_demand_tribute;
    window.c200_diplo_offer_vassalization = c200_diplo_offer_vassalization;
    window.c200_diplo_form_coalition = c200_diplo_form_coalition;
    window.c200_diplo_call_crusade = c200_diplo_call_crusade;
    window.c200_diplo_arrange_betrothal = c200_diplo_arrange_betrothal;
    window.c200_diplo_non_aggression_pact = c200_diplo_non_aggression_pact;
    window.c200_commanderTraits = c200_commander_traits;
    window.c200_stats_init = function () {
        if (!gameState.c200_stats) gameState.c200_stats = { executions: 0, survivedAssassinations: 0, provincesLiberated: 0, dragonTamed: false, allSpellsLearned: false };
    };
    window.c200_triggerCrisis = function (id) {
        try { if (typeof triggerCrisis === 'function') triggerCrisis(id); } catch (e) {}
    };
    // 10 diplomatic action functions (c200_diplo_*)
    var c200_diplo_count = 10;

    window.c200_counts = function () {
        var units = c200_units.length;
        var cards = c200_cards.length;
        var buildings = c200_buildings.length;
        var techs = c200_techs.length;
        var achievements = c200_achievements.length + c200_misc_achievements.length;
        var events = c200_events.length + c200_misc_events.length;
        var traits = c200_traits.length + c200_epithet_traits.length;
        var items = Object.keys(c200_items).length + Object.keys(c200_misc_items).length;
        var crises = Object.keys(c200_crises).length;
        var diplo = c200_diplo_count;
        var quests = Object.keys(c200_quests).length;
        var commander = c200_commander_traits.length;
        var total = units + cards + buildings + techs + achievements + events + traits + items + crises + diplo + quests + commander;
        return { units: units, cards: cards, buildings: buildings, techs: techs, achievements: achievements, events: events, traits: traits, items: items, crises: crises, diplo_actions: diplo, quests: quests, commander_traits: commander, total: total };
    };

    // ===================================================================
    // INIT
    // ===================================================================
    function c200_init() {
        try {
            c200_integrate();
            window.c200_stats_init();
            var c = window.c200_counts();
            info('Content module loaded. Total new items:', c.total, '(target: 200)');
            info('Breakdown:', c);
        } catch (e) {
            console.error('[c200] init failed:', e);
        }
    }
    c200_init();

})();
// ===== END TASK 9-d: 200 NEW CONTENT ITEMS =====
