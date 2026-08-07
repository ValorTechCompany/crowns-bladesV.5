// ============================================================================
// TASK 12-d: META-SYSTEMS & CONTENT (Great Projects, Chronicle, Observer,
//            Character Switching, Espionage, 100 Content Items)
// Single IIFE. Prefix: meta_. All hooks try/catch wrapped.
// ============================================================================
(function () {
    'use strict';
    if (window.__meta_installed) return;
    window.__meta_installed = true;

    const META_VERSION = '1.0.0';
    const LOG  = (...a) => console.log('[META]', ...a);
    const WARN = (...a) => console.warn('[META]', ...a);
    const safe = (fn, label) => { try { return fn(); } catch (e) { WARN((label || 'error') + ':', e); return undefined; } };

    // Local month name fallback (real game uses its own MONTH_NAMES)
    const META_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    function meta_monthName(m) {
        try {
            if (typeof MONTH_NAMES !== 'undefined' && Array.isArray(MONTH_NAMES) && MONTH_NAMES[m]) return MONTH_NAMES[m];
            if (typeof window.MONTH_NAMES !== 'undefined' && Array.isArray(window.MONTH_NAMES) && window.MONTH_NAMES[m]) return window.MONTH_NAMES[m];
        } catch (e) {}
        return META_MONTHS[m] || ('M' + (m + 1));
    }
    function meta_dateStr(d) {
        d = d || (typeof gameState !== 'undefined' && gameState.date) || { year: 100, month: 0, day: 1 };
        return meta_monthName(d.month) + ' ' + d.year;
    }
    function meta_yearStr() {
        try { return gameState.date.year; } catch (e) { return 100; }
    }
    function meta_realmName() {
        try { return (typeof setupState !== 'undefined' && setupState.kingdomName) || 'the Realm'; }
        catch (e) { return 'the Realm'; }
    }
    function meta_rulerName() {
        try {
            const p = (typeof gameData !== 'undefined' && gameData.characters && gameData.characters.player) || null;
            if (!p) return 'the Ruler';
            return (p.title ? p.title + ' ' : '') + (p.name || 'Ruler') + (p.epithet ? ' the ' + p.epithet : '');
        } catch (e) { return 'the Ruler'; }
    }
    function meta_notif(type, title, msg) {
        try { if (typeof addNotification === 'function') addNotification(type, title, msg); }
        catch (e) { try { console.log('[META notif]', type, title, msg); } catch (e2) {} }
    }
    function meta_lore(text) {
        try { if (typeof addLoreEntry === 'function') addLoreEntry(text); } catch (e) {}
    }
    function meta_updateRes(res, amt, ui) {
        try { if (typeof updatePlayerResource === 'function') updatePlayerResource(res, amt, ui); }
        catch (e) {}
    }
    function meta_getGold() { try { return gameState.gold || 0; } catch (e) { return 0; } }
    function meta_spendGold(amt) {
        try {
            if (gameState.gold < amt) return false;
            gameState.gold -= amt;
            if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
            return true;
        } catch (e) { return false; }
    }
    function meta_spendPrestige(amt) {
        try {
            if ((gameState.prestige || 0) < amt) return false;
            gameState.prestige -= amt;
            if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
            return true;
        } catch (e) { return false; }
    }
    function meta_showModal(key) { try { if (typeof showModal === 'function') showModal(key); } catch (e) {} }
    function meta_closeModal(key) { try { if (typeof closeModal === 'function') closeModal(key); } catch (e) {} }
    function meta_displayEvent(event, critical) {
        try { if (typeof displayEvent === 'function') displayEvent(event, critical); }
        catch (e) { try { meta_notif('info', event.title || 'Event', event.description || ''); } catch (e2) {} }
    }
    function meta_populateAllUI() { try { if (typeof populateAllUI === 'function') populateAllUI(); } catch (e) {} }
    function meta_randomId(prefix) {
        return (prefix || 'meta_') + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
    }
    function meta_pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function meta_chance(pct) { return Math.random() * 100 < pct; }
    function meta_clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function meta_escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    // ========================================================================
    // SECTION 0: STATE INITIALIZATION
    // ========================================================================
    function meta_initState() {
        safe(() => {
            if (typeof gameState === 'undefined') return;
            if (!gameState.meta) gameState.meta = { version: META_VERSION };

            // Great Projects
            if (!gameState.greatProjects) gameState.greatProjects = {
                active: [],          // [{ uid, defId, name, progress, totalMonths, monthsElapsed, monthlyCost, rushed, fundedThisMonth }]
                completed: [],       // [{ defId, name, yearCompleted, rushed }]
            };

            // World Chronicle
            if (!gameState.chronicle) gameState.chronicle = {
                entries: [],         // [{ id, year, month, category, text, importance }]
                eras: [],            // [{ name, startYear, endYear, summary }]
                rulers: [],          // [{ name, dynasty, startYear, endYear, accomplishments: [] }]
                wars: [],            // [{ name, startYear, endYear, belligerents: [], outcome, battles: [] }]
                disasters: [],       // [{ type, year, description, severity }]
                triumphs: [],        // [{ type, year, description }]
                currentEra: null,
            };

            // Observer Mode
            if (!gameState.observer) gameState.observer = {
                enabled: false,
                speed: 'monthly',     // 'monthly' | 'quarterly' | 'yearly'
                intervalId: null,
                watchingRealmId: null,
                history: [],          // [{ year, month, observation }]
            };

            // Character Switching
            if (!gameState.characterSwitch) gameState.characterSwitch = {
                history: [],          // [{ fromCharId, toCharId, year, reason }]
                oldRealmsAI: [],      // [{ realmId, charId }]
            };

            // Espionage
            if (!gameState.espionage) gameState.espionage = {
                networks: {},         // { targetRealmId: { strength: 0-100, established: year, lastGrowth: month } }
                agents: {},           // { agentId: { name, type, targetRealm, status, loyalty, skill, recruited: year } }
                operations: [],       // [{ uid, type, target, status, progress, result, started: year }]
                counterintel: { spymaster: null, capturedSpies: [], effectiveness: 30, lastSweep: 0 },
                knownIntel: {},       // { realmId: { armySize, gold, plans, lastUpdated } }
            };

            // Court Positions
            if (!gameState.courtPositions) gameState.courtPositions = {
                filled: {},           // { positionId: charId }
            };

            // Military Traditions
            if (!gameState.militaryTraditions) gameState.militaryTraditions = {
                unitExperience: {},   // { unitId: xp }
                regimentalHistories: [], // [{ regimentId, name, battles, honors: [], standards: [] }]
                capturedStandards: [],   // [{ fromRealm, year, regiment }]
                warGames: { lastHeld: null, bonus: 0 },
                mutinyRisk: 0,
                deserterCount: 0,
                officerRivalries: [],    // [{ a, b, intensity }]
                academyBuilt: false,
                battleHonors: [],        // [{ name, year, regiment, deed }]
            };

            // World / Legacy
            if (!gameState.worldLegacy) gameState.worldLegacy = {
                ruins: [],                // [{ id, name, location, discovered, year, treasure, claimed }]
                lostKingdoms: [],         // [{ name, yearFallen, claimantId, restored: false }]
                historicalClaims: [],     // [{ provinceId, claimantRealm, strength }]
                legends: [],              // [{ title, year, text, culture }]
                renamedProvinces: [],     // [{ oldName, newName, year, byRealm }]
                culturalBlending: {},     // { provinceId: { cultures: [], blend: 0-100 } }
                goldenAgeCycles: [],      // [{ type: 'golden'|'dark', startYear, endYear, modifier }]
                legacyScore: 0,
                currentEra: 'Iron Age',
            };

            // Dynasty relics tracked (subset of IAQ items for legacy tracking)
            if (!gameState.dynastyRelics) gameState.dynastyRelics = {
                owned: [],                // [relicId]
                legacies: [],             // [{ type, character, year, text }]
            };
        }, 'init state');
    }

    // ========================================================================
    // SECTION 1: GREAT PROJECTS
    // ========================================================================
    const META_GREAT_PROJECTS = {
        grand_capital: {
            id: 'grand_capital', name: 'Grand Capital', icon: '[CITY]', dlc: null,
            desc: 'Transforms your capital into a magnificent city — a wonder of the age that draws merchants, scholars, and pilgrims from across the known world.',
            totalGold: 3000, monthlyCost: 40, monthsTotal: 120,
            effects: { incomeMult: 0.50, prestigePerMonth: 20, approval: 10 },
            effectText: '+50% income, +20 prestige/mo, +10 approval',
        },
        great_wall: {
            id: 'great_wall', name: 'Great Wall', icon: '[WALL]', dlc: null,
            desc: 'A colossal wall of stone and iron spanning your borders, garrisoned by ten thousand men. No barbarian horde shall pass unbidden.',
            totalGold: 2500, monthlyCost: 35, monthsTotal: 96,
            effects: { borderDefenseMult: 0.30 },
            effectText: '+30% defense on border provinces',
        },
        royal_road: {
            id: 'royal_road', name: 'Royal Road Network', icon: '[ROAD]', dlc: null,
            desc: 'Paved highways connecting every province of your realm. Armies march swiftly; merchants grow rich; news travels at the speed of a galloping horse.',
            totalGold: 2200, monthlyCost: 30, monthsTotal: 84,
            effects: { armyMovementMult: 0.30, tradeMult: 0.20 },
            effectText: '+30% army movement, +20% trade',
        },
        grand_cathedral: {
            id: 'grand_cathedral', name: 'Grand Cathedral', icon: '[CHURCH]', dlc: null,
            desc: 'A soaring cathedral of stained glass and golden spires, where the faithful gather and the high priests crown kings.',
            totalGold: 2800, monthlyCost: 35, monthsTotal: 108,
            effects: { faithPower: 30, approval: 15, prestigePerMonth: 10 },
            effectText: '+30 Faith Power, +15 approval, +10 prestige/mo',
        },
        royal_university: {
            id: 'royal_university', name: 'Royal University', icon: '[BOOK]', dlc: null,
            desc: 'A great university where scholars debate theology, mathematics, and the natural sciences. The brightest minds of the realm gather here.',
            totalGold: 2400, monthlyCost: 32, monthsTotal: 90,
            effects: { researchMult: 0.50, rulerLearning: 5 },
            effectText: '+50% research, +5 Learning to ruler',
        },
        grand_harbor: {
            id: 'grand_harbor', name: 'Grand Harbor', icon: '[SHIP]', dlc: null,
            desc: 'A vast harbor with stone quays, fortified arsenals, and drydocks capable of building the great war-galleons of legend.',
            totalGold: 2600, monthlyCost: 35, monthsTotal: 96,
            effects: { tradeMult: 0.40, enablesNaval: true },
            effectText: '+40% trade, enables naval units',
        },
        royal_palace: {
            id: 'royal_palace', name: 'Royal Palace', icon: '[PALACE]', dlc: null,
            desc: 'A palace of a thousand rooms, hung with tapestries and lit by a thousand candles. Even emperors will feel envy upon entering its halls.',
            totalGold: 3200, monthlyCost: 45, monthsTotal: 132,
            effects: { prestigePerMonth: 30, vassalOpinion: 15 },
            effectText: '+30 prestige/mo, +15 vassal opinion',
        },
        dragon_roost: {
            id: 'dragon_roost', name: 'Dragon Roost Tower', icon: '[DRGN]', dlc: 'dragons',
            desc: 'A soaring tower built to attract and house dragons. If the ancient beasts still live, they may come — and they may bond with your line.',
            totalGold: 4000, monthlyCost: 60, monthsTotal: 180,
            effects: { dragonBond: true },
            effectText: 'Attracts dragons (if Dragons DLC enabled)',
        },
        mage_spire: {
            id: 'mage_spire', name: 'Mage Spire', icon: '[ORB]', dlc: 'magic',
            desc: 'A tower of pale stone that hums with arcane power, where mages study the secret arts and craft enchanted artifacts for the Crown.',
            totalGold: 3800, monthlyCost: 55, monthsTotal: 168,
            effects: { magicEnabled: true },
            effectText: 'Magic research unlocked (if Magic DLC enabled)',
        },
        colossal_statue: {
            id: 'colossal_statue', name: 'Colossal Statue', icon: '[STATUE]', dlc: null,
            desc: 'A titanic statue of bronze and gold, raised in your own likeness at the harbor mouth. Sailors will use it as a landmark for ten thousand years.',
            totalGold: 2000, monthlyCost: 28, monthsTotal: 72,
            effects: { dynastyPrestige: 20, generalOpinion: 10 },
            effectText: '+20 dynasty prestige, +10 opinion all',
        },
        underground_vaults: {
            id: 'underground_vaults', name: 'Underground Vaults', icon: '[VAULT]', dlc: null,
            desc: 'Vast subterranean vaults carved from living rock, guarded by traps and oath-bound sentinels. No thief has ever breached them.',
            totalGold: 1800, monthlyCost: 25, monthsTotal: 60,
            effects: { goldStorageMult: 0.50, plotDefense: 5 },
            effectText: '+50% gold storage, +5 plot defense',
        },
        aqueduct: {
            id: 'aqueduct', name: 'Aqueduct System', icon: '[WATER]', dlc: null,
            desc: 'Arched aqueducts carrying fresh water from distant hills into every square and fountain of your capital. Disease retreats; the populace thrives.',
            totalGold: 1600, monthlyCost: 22, monthsTotal: 60,
            effects: { popGrowthMult: 0.15, incomeMult: 0.10 },
            effectText: '+15% population growth, +10% income',
        },
    };

    function meta_projectAvailable(defId) {
        const def = META_GREAT_PROJECTS[defId];
        if (!def) return false;
        if (def.dlc) {
            try { if (typeof window.dlc_isEnabled === 'function' && !window.dlc_isEnabled(def.dlc)) return false; }
            catch (e) { return false; }
        }
        // already completed or active?
        try {
            if (gameState.greatProjects.completed.some(p => p.defId === defId)) return false;
            if (gameState.greatProjects.active.some(p => p.defId === defId)) return false;
        } catch (e) {}
        return true;
    }

    function meta_startProject(defId, rushed) {
        if (!meta_projectAvailable(defId)) {
            meta_notif('warning', 'Project Unavailable', 'That Great Project is already underway or completed.');
            return false;
        }
        const def = META_GREAT_PROJECTS[defId];
        // Upfront cost: 10% of total
        const upfront = Math.round(def.totalGold * 0.10);
        if (!meta_spendGold(upfront)) {
            meta_notif('danger', 'Insufficient Gold', `You need at least ${upfront} gold to break ground on the ${def.name}.`);
            return false;
        }
        const rushedFlag = !!rushed;
        const monthlyCost = rushedFlag ? def.monthlyCost * 2 : def.monthlyCost;
        const totalMonths = rushedFlag ? Math.round(def.monthsTotal * 0.7) : def.monthsTotal;
        const project = {
            uid: meta_randomId('gp_'),
            defId: defId,
            name: def.name,
            icon: def.icon,
            progress: 0,
            totalMonths: totalMonths,
            monthsElapsed: 0,
            monthlyCost: monthlyCost,
            rushed: rushedFlag,
            fundedThisMonth: false,
            waste: 0,
            started: meta_yearStr(),
        };
        gameState.greatProjects.active.push(project);
        meta_notif('success', 'Great Project Begun', `Construction has begun on the ${def.name}. Estimated completion: ${totalMonths} months. Monthly cost: ${monthlyCost}g.`);
        meta_lore(`In the year ${meta_yearStr()}, the Crown broke ground on the ${def.name}, a project to shape the realm for generations.`);
        meta_chronicleAdd('triumph', `The ${def.name} was commissioned in ${meta_yearStr()}, a great work meant to endure for ages.`);
        meta_renderProjectsPanel();
        return true;
    }

    function meta_processProjects() {
        safe(() => {
            if (!gameState.greatProjects || !gameState.greatProjects.active.length) return;
            const stillActive = [];
            gameState.greatProjects.active.forEach(project => {
                const def = META_GREAT_PROJECTS[project.defId];
                if (!def) return;
                project.fundedThisMonth = false;
                // Try to deduct monthly cost
                if (gameState.gold >= project.monthlyCost) {
                    gameState.gold -= project.monthlyCost;
                    project.fundedThisMonth = true;
                    project.progress += 100 / project.totalMonths;
                    project.monthsElapsed++;
                    // Rushed: chance of waste
                    if (project.rushed && meta_chance(15)) {
                        project.waste += 5;
                        project.progress -= 5; // some progress lost
                        if (meta_chance(20)) {
                            meta_notif('warning', 'Construction Waste', `Corrupt overseers have skimmed from the ${project.name}. ${project.waste}% of funds wasted so far.`);
                        }
                    }
                    if (project.progress >= 100 || project.monthsElapsed >= project.totalMonths) {
                        meta_completeProject(project);
                        return;
                    }
                    stillActive.push(project);
                } else {
                    // Unfunded — no progress, possible delay event
                    meta_notif('warning', 'Project Stalled', `The treasury cannot fund the ${project.name} this month. Construction has stalled.`);
                    stillActive.push(project);
                }
            });
            gameState.greatProjects.active = stillActive;
            if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
            meta_renderProjectsPanel();
        }, 'process projects');
    }

    function meta_completeProject(project) {
        safe(() => {
            const def = META_GREAT_PROJECTS[project.defId];
            if (!def) return;
            const year = meta_yearStr();
            // Apply effects
            const e = def.effects || {};
            if (e.incomeMult) gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + Math.round(15 * e.incomeMult);
            if (e.prestigePerMonth) gameState.monthlyExpensesModifiers = (gameState.monthlyExpensesModifiers || 0); // placeholder for prestige tracking
            if (e.prestigePerMonth) meta_updateRes('prestige', e.prestigePerMonth, false);
            if (e.approval) gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) + e.approval, 0, 100);
            if (e.faithPower) gameState.religion.faithPower = meta_clamp((gameState.religion.faithPower || 0) + e.faithPower, 0, 100);
            if (e.researchMult) gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + e.researchMult;
            if (e.rulerLearning) try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + e.rulerLearning; } catch (er) {}
            if (e.tradeMult) gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + Math.round(10 * e.tradeMult);
            if (e.dynastyPrestige) meta_updateRes('dynastyPrestige', e.dynastyPrestige, false);
            if (e.vassalOpinion) {
                try {
                    if (Array.isArray(gameData.vassals)) gameData.vassals.forEach(id => {
                        try { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, e.vassalOpinion, `${def.name} completed`); } catch (er) {}
                    });
                } catch (er) {}
            }
            if (e.generalOpinion) {
                try {
                    Object.keys(gameData.characters).forEach(id => {
                        if (id === 'player') return;
                        const c = gameData.characters[id];
                        if (c && c.opinion !== null && typeof c.opinion === 'number') {
                            try { if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, e.generalOpinion, `${def.name} completed`); } catch (er) {}
                        }
                    });
                } catch (er) {}
            }
            if (e.goldStorageMult) gameState.meta = gameState.meta || {};
            if (e.plotDefense) gameState.plotPower = (gameState.plotPower || 0) + e.plotDefense;
            if (e.dragonBond) gameState.meta.dragonBond = true;
            if (e.magicEnabled) gameState.meta.magicEnabled = true;
            if (e.enablesNaval) gameState.meta.navalEnabled = true;
            if (e.popGrowthMult) gameState.meta.popGrowthMult = (gameState.meta.popGrowthMult || 0) + e.popGrowthMult;
            if (e.borderDefenseMult) gameState.meta.borderDefenseMult = (gameState.meta.borderDefenseMult || 0) + e.borderDefenseMult;
            if (e.armyMovementMult) gameState.meta.armyMovementMult = (gameState.meta.armyMovementMult || 0) + e.armyMovementMult;

            gameState.greatProjects.completed.push({
                defId: project.defId, name: project.name, yearCompleted: year, rushed: project.rushed,
            });

            // Celebration event
            meta_notif('success', 'Great Project Completed!', `After ${project.monthsElapsed} months of labor, the ${def.name} is complete! ${def.effectText}`);
            meta_lore(`In the year ${year}, the ${def.name} was completed — a wonder of the realm. ${def.effectText}.`);
            meta_chronicleAdd('triumph', `The ${def.name} was completed in the year ${year}, fulfilling a vision begun in ${project.started}. Its effects: ${def.effectText}.`);
            // Stat tracking
            try {
                if (gameState.achievements && gameState.achievements.stats) {
                    gameState.achievements.stats.greatProjectsBuilt = (gameState.achievements.stats.greatProjectsBuilt || 0) + 1;
                }
            } catch (er) {}
            // Trigger celebration event
            safe(() => {
                if (typeof displayEvent === 'function') {
                    displayEvent({
                        id: 'meta_project_celebration_' + project.defId,
                        title: 'Celebration: ' + def.name,
                        description: `The realm erupts in celebration as the ${def.name} is unveiled. Bards sing your praises; the people feast in the streets. How will you mark this occasion?`,
                        options: [
                            { text: 'Hold a grand festival for the smallfolk.', hint: '(-100 Gold, +10 Approval, +5 Prestige)', cost: { gold: 100 }, outcome: () => {
                                gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) + 10, 0, 100);
                                meta_updateRes('prestige', 5, false);
                                meta_notif('success', 'Grand Festival', 'The smallfolk cheer your name.');
                            } },
                            { text: 'Invite foreign dignitaries to admire it.', hint: '(-50 Gold, +15 Prestige, +5 opinion all)', cost: { gold: 50 }, outcome: () => {
                                meta_updateRes('prestige', 15, false);
                                try { Object.keys(gameData.characters).forEach(id => {
                                    if (id === 'player') return;
                                    if (typeof updateCharacterOpinion === 'function') updateCharacterOpinion(id, 5, 'Admiration of the ' + def.name);
                                }); } catch (er) {}
                                meta_notif('info', 'Dignitaries Arrive', 'Foreign envoys marvel at your achievement.');
                            } },
                            { text: 'Quietly enjoy the accomplishment.', hint: '(+10 Prestige, no cost)', cost: {}, outcome: () => {
                                meta_updateRes('prestige', 10, false);
                            } },
                        ],
                    });
                }
            }, 'celebration event');
        }, 'complete project');
    }

    function meta_cancelProject(uid) {
        safe(() => {
            const idx = gameState.greatProjects.active.findIndex(p => p.uid === uid);
            if (idx < 0) return;
            const p = gameState.greatProjects.active[idx];
            gameState.greatProjects.active.splice(idx, 1);
            meta_notif('warning', 'Project Abandoned', `The ${p.name} has been abandoned. Half of its materials are salvaged.`);
            // Salvage some gold
            const salvage = Math.round(p.monthlyCost * 3);
            gameState.gold += salvage;
            meta_lore(`The ${p.name} was abandoned in ${meta_yearStr()} — a monument to ambition unfulfilled.`);
            meta_chronicleAdd('disaster', `The ${p.name} was abandoned in ${meta_yearStr()} — a venture that promised glory but delivered only ruin.`);
            meta_renderProjectsPanel();
        }, 'cancel project');
    }

    function meta_rushProject(uid) {
        safe(() => {
            const p = gameState.greatProjects.active.find(x => x.uid === uid);
            if (!p) return;
            if (p.rushed) { meta_notif('info', 'Already Rushed', 'This project is already being rushed.'); return; }
            p.rushed = true;
            p.monthlyCost *= 2;
            p.totalMonths = Math.round(p.totalMonths * 0.7);
            meta_notif('warning', 'Project Rushed', `The ${p.name} is now being rushed. Monthly cost doubled to ${p.monthlyCost}g, but completion is months sooner. Watch for corruption.`);
            meta_renderProjectsPanel();
        }, 'rush project');
    }

    function meta_renderProjectsPanel() {
        safe(() => {
            const box = document.getElementById('meta-projects-panel');
            if (!box) return;
            let html = '<h3 style="margin-top:18px;">Great Projects <span class="new-badge">NEW</span></h3>';
            html += '<p style="color: var(--text-muted); font-size: 0.88em;">Massive multi-decade construction projects that transform your realm. Each requires gold upfront + monthly funding. Rushing doubles cost and risks corruption, but completes the project sooner.</p>';

            // Active
            if (gameState.greatProjects.active.length > 0) {
                html += '<h4>Active Projects</h4><div class="meta-project-list">';
                gameState.greatProjects.active.forEach(p => {
                    const pct = meta_clamp(p.progress, 0, 100);
                    html += `<div class="meta-project-card meta-project-active">
                        <div class="meta-project-header"><span class="meta-project-icon">${p.icon}</span> <strong>${meta_escapeHtml(p.name)}</strong> ${p.rushed ? '<span class="meta-tag meta-tag-rushed">RUSHED</span>' : ''}</div>
                        <div class="meta-project-progress"><div class="meta-project-progress-bar" style="width:${pct}%"></div></div>
                        <div class="meta-project-stats">Progress: ${pct.toFixed(1)}% &nbsp;|&nbsp; Months: ${p.monthsElapsed}/${p.totalMonths} &nbsp;|&nbsp; Cost: ${p.monthlyCost}g/mo ${p.waste > 0 ? `&nbsp;|&nbsp; Waste: ${p.waste}%` : ''}</div>
                        <div class="meta-project-actions">
                            <button class="action-button" onclick="meta_rushProject('${p.uid}')">Rush (2x Cost)</button>
                            <button class="action-button danger-button" onclick="meta_cancelProject('${p.uid}')">Abandon</button>
                        </div>
                    </div>`;
                });
                html += '</div>';
            }

            // Available
            const available = Object.keys(META_GREAT_PROJECTS).filter(meta_projectAvailable);
            if (available.length > 0) {
                html += '<h4>Available Projects</h4><div class="meta-project-list">';
                available.forEach(id => {
                    const def = META_GREAT_PROJECTS[id];
                    const upfront = Math.round(def.totalGold * 0.10);
                    html += `<div class="meta-project-card">
                        <div class="meta-project-header"><span class="meta-project-icon">${def.icon}</span> <strong>${def.name}</strong>${def.dlc ? ` <span class="meta-tag meta-tag-dlc">${def.dlc.toUpperCase()} DLC</span>` : ''}</div>
                        <div class="meta-project-desc">${def.desc}</div>
                        <div class="meta-project-meta">Upfront: ${upfront}g &nbsp;|&nbsp; Monthly: ${def.monthlyCost}g &nbsp;|&nbsp; Duration: ${def.monthsTotal}mo</div>
                        <div class="meta-project-effect">Effect: ${def.effectText}</div>
                        <div class="meta-project-actions">
                            <button class="action-button" onclick="meta_startProject('${id}', false)">Begin (${upfront}g)</button>
                            <button class="action-button" onclick="meta_startProject('${id}', true)">Rush Begin (${upfront}g, 2x monthly)</button>
                        </div>
                    </div>`;
                });
                html += '</div>';
            }

            // Completed
            if (gameState.greatProjects.completed.length > 0) {
                html += '<h4>Completed Wonders</h4><div class="meta-project-list">';
                gameState.greatProjects.completed.forEach(p => {
                    html += `<div class="meta-project-card meta-project-completed">
                        <div class="meta-project-header"><span class="meta-project-icon">★</span> <strong>${meta_escapeHtml(p.name)}</strong> <span class="meta-tag meta-tag-done">COMPLETE ${p.yearCompleted}</span></div>
                    </div>`;
                });
                html += '</div>';
            }

            box.innerHTML = html;
        }, 'render projects panel');
    }

    // ========================================================================
    // SECTION 2: WORLD CHRONICLE
    // ========================================================================
    function meta_chronicleAdd(category, text, importance) {
        safe(() => {
            if (!gameState.chronicle) gameState.chronicle = { entries: [], eras: [], rulers: [], wars: [], disasters: [], triumphs: [] };
            const entry = {
                id: meta_randomId('ch_'),
                year: meta_yearStr(),
                month: (gameState.date && gameState.date.month) || 0,
                category: category,
                text: text,
                importance: importance || 1,
            };
            gameState.chronicle.entries.push(entry);
            // Categorize
            if (category === 'ruler') gameState.chronicle.rulers.push(entry);
            else if (category === 'war') gameState.chronicle.wars.push(entry);
            else if (category === 'disaster') gameState.chronicle.disasters.push(entry);
            else if (category === 'triumph') gameState.chronicle.triumphs.push(entry);
            // Update legacy score
            gameState.worldLegacy.legacyScore = (gameState.worldLegacy.legacyScore || 0) + (importance || 1);
            // Re-render if visible
            meta_renderChroniclePanel();
        }, 'chronicle add');
    }

    function meta_chronicleRulerStart(name) {
        meta_chronicleAdd('ruler', `In the year ${meta_yearStr()}, ${name || meta_rulerName()} ascended to the throne of ${meta_realmName()}.`, 5);
        meta_lore(`${name || meta_rulerName()} ascended to the throne in ${meta_yearStr()}.`);
    }

    function meta_chronicleRulerEnd(name, summary) {
        meta_chronicleAdd('ruler', `In the year ${meta_yearStr()}, the reign of ${name || meta_rulerName()} came to an end. ${summary || 'Their deeds are remembered in the chronicles.'}`, 5);
    }

    function meta_chronicleWar(name, belligerents, outcome) {
        meta_chronicleAdd('war', `The ${name || 'War'} (${meta_yearStr()}) was fought between ${belligerents || 'rival realms'}. ${outcome || 'Its outcome is recorded in the chronicles.'}`, 4);
    }

    function meta_chronicleDisaster(type, description, severity) {
        meta_chronicleAdd('disaster', `The ${type || 'Disaster'} of ${meta_yearStr()} ${description || 'struck the realm.'} ${severity ? 'Severity: ' + severity + '.' : ''}`, 4);
    }

    function meta_chronicleTriumph(type, description) {
        meta_chronicleAdd('triumph', `${type || 'Triumph'}: ${description || 'The realm rejoices.'} (${meta_yearStr()})`, 4);
    }

    function meta_chronicleLegacySummary() {
        safe(() => {
            const ch = gameState.chronicle;
            if (!ch) return;
            const summary = {
                totalEntries: ch.entries.length,
                rulers: ch.rulers.length,
                wars: ch.wars.length,
                disasters: ch.disasters.length,
                triumphs: ch.triumphs.length,
                legacyScore: gameState.worldLegacy ? gameState.worldLegacy.legacyScore : 0,
                dynastyPrestige: gameState.dynastyPrestige || 0,
                greatProjects: gameState.greatProjects ? gameState.greatProjects.completed.length : 0,
            };
            return summary;
        }, 'legacy summary');
        return null;
    }

    function meta_exportChronicle() {
        safe(() => {
            const ch = gameState.chronicle;
            if (!ch) return;
            let text = `=== CHRONICLE OF ${meta_realmName().toUpperCase()} ===\n\n`;
            text += `Compiled in the year ${meta_yearStr()}.\n`;
            text += `Total Entries: ${ch.entries.length} | Rulers: ${ch.rulers.length} | Wars: ${ch.wars.length} | Disasters: ${ch.disasters.length} | Triumphs: ${ch.triumphs.length}\n\n`;
            text += `--- ENTRIES (chronological) ---\n\n`;
            // Sort by year, then month
            const sorted = ch.entries.slice().sort((a, b) => (a.year - b.year) || (a.month - b.month));
            sorted.forEach(e => {
                text += `[${meta_monthName(e.month)} ${e.year}] (${e.category.toUpperCase()}) ${e.text}\n\n`;
            });
            const summary = meta_chronicleLegacySummary();
            if (summary) {
                text += `\n--- LEGACY SUMMARY ---\n`;
                text += `Legacy Score: ${summary.legacyScore}\n`;
                text += `Dynasty Prestige: ${summary.dynastyPrestige}\n`;
                text += `Great Projects Completed: ${summary.greatProjects}\n`;
            }
            // Download
            const blob = new Blob([text], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `chronicle_${meta_realmName().replace(/\s/g,'_')}_${meta_yearStr()}.txt`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            URL.revokeObjectURL(url);
            meta_notif('success', 'Chronicle Exported', 'The chronicle has been saved as a text file.');
        }, 'export chronicle');
    }

    function meta_renderChroniclePanel() {
        safe(() => {
            const box = document.getElementById('meta-chronicle-panel');
            if (!box) return;
            const ch = gameState.chronicle;
            if (!ch) return;
            const filter = box.dataset.filter || 'all';
            let entries = ch.entries;
            if (filter !== 'all') entries = entries.filter(e => e.category === filter);
            // Sort newest first
            const sorted = entries.slice().sort((a, b) => (b.year - a.year) || (b.month - a.month));

            let html = '<div class="meta-chronicle-toolbar">';
            html += '<button class="action-button meta-ch-filter" data-f="all"' + (filter==='all'?' style="font-weight:bold"':'') + '>All</button>';
            html += '<button class="action-button meta-ch-filter" data-f="ruler"' + (filter==='ruler'?' style="font-weight:bold"':'') + '>Rulers</button>';
            html += '<button class="action-button meta-ch-filter" data-f="war"' + (filter==='war'?' style="font-weight:bold"':'') + '>Wars</button>';
            html += '<button class="action-button meta-ch-filter" data-f="disaster"' + (filter==='disaster'?' style="font-weight:bold"':'') + '>Disasters</button>';
            html += '<button class="action-button meta-ch-filter" data-f="triumph"' + (filter==='triumph'?' style="font-weight:bold"':'') + '>Triumphs</button>';
            html += '<button class="action-button" onclick="meta_exportChronicle()">Export as Text</button>';
            html += '</div>';
            html += `<div class="meta-chronicle-stats">Entries: <strong>${ch.entries.length}</strong> &nbsp;|&nbsp; Legacy Score: <strong>${(gameState.worldLegacy && gameState.worldLegacy.legacyScore) || 0}</strong></div>`;
            html += '<div class="meta-chronicle-list scrollable-list" style="max-height:400px;">';
            if (sorted.length === 0) {
                html += '<p style="color: var(--text-muted); font-style: italic;">No chronicle entries yet. The history of your realm is yet to be written.</p>';
            }
            sorted.slice(0, 200).forEach(e => {
                const catColor = { ruler:'#d4af37', war:'#c43838', disaster:'#7a4a4a', triumph:'#3a8a5a', default:'#8a8a8a' }[e.category] || '#8a8a8a';
                html += `<div class="meta-chronicle-entry meta-cat-${e.category}">
                    <span class="meta-chronicle-date" style="color:${catColor}">[${meta_monthName(e.month)} ${e.year}]</span>
                    <span class="meta-chronicle-cat" style="color:${catColor}">(${e.category})</span>
                    <span class="meta-chronicle-text">${meta_escapeHtml(e.text)}</span>
                </div>`;
            });
            html += '</div>';
            box.innerHTML = html;
            // Wire filters
            box.querySelectorAll('.meta-ch-filter').forEach(btn => {
                btn.addEventListener('click', () => {
                    box.dataset.filter = btn.dataset.f;
                    meta_renderChroniclePanel();
                });
            });
        }, 'render chronicle panel');
    }

    // ========================================================================
    // SECTION 3: OBSERVER MODE
    // ========================================================================
    function meta_startObserver(speed) {
        safe(() => {
            if (!gameState.observer) gameState.observer = { enabled: false, speed: 'monthly', intervalId: null, watchingRealmId: null, history: [] };
            gameState.observer.enabled = true;
            gameState.observer.speed = speed || 'monthly';
            const interval = gameState.observer.speed === 'monthly' ? 1500 : (gameState.observer.speed === 'quarterly' ? 4000 : 8000);
            if (gameState.observer.intervalId) clearInterval(gameState.observer.intervalId);
            gameState.observer.intervalId = setInterval(() => {
                safe(() => {
                    if (typeof progressTime === 'function') progressTime();
                    // Periodically record observations
                    if (meta_chance(10)) {
                        const obs = meta_pick([
                            'A border skirmish flared between rival realms.',
                            'A noble house celebrated a grand wedding.',
                            'A harsh winter gripped the northern provinces.',
                            'A new religious movement gained followers.',
                            'An old king passed; a young heir ascended.',
                            'Merchants reported a bountiful trading season.',
                            'A plague rumor swept through the countryside.',
                            'A great tournament was held in the capital.',
                            'Diplomats exchanged sharp words at the border.',
                            'A bandit uprising was crushed by local levies.',
                        ]);
                        gameState.observer.history.push({ year: meta_yearStr(), month: gameState.date.month, observation: obs });
                    }
                }, 'observer tick');
            }, interval);
            meta_notif('info', 'Observer Mode Active', `The world now unfolds without your hand. Speed: ${gameState.observer.speed}. Click any realm to inspect; or "Take Control" to enter play.`);
            meta_chronicleAdd('triumph', `In the year ${meta_yearStr()}, the chroniclers of the world began their long watch — recording all that transpired, sovereign and unseen.`);
        }, 'start observer');
    }

    function meta_stopObserver() {
        safe(() => {
            if (!gameState.observer) return;
            if (gameState.observer.intervalId) clearInterval(gameState.observer.intervalId);
            gameState.observer.enabled = false;
            gameState.observer.intervalId = null;
            meta_notif('info', 'Observer Mode Ended', 'You have resumed direct control of your realm.');
        }, 'stop observer');
    }

    function meta_observerSetSpeed(speed) {
        safe(() => {
            if (!gameState.observer || !gameState.observer.enabled) {
                meta_startObserver(speed);
                return;
            }
            meta_stopObserver();
            meta_startObserver(speed);
        }, 'observer set speed');
    }

    function meta_openObserverPanel() {
        safe(() => {
            // Build modal-like overlay
            let m = document.getElementById('meta-observer-modal');
            if (!m) {
                m = document.createElement('div');
                m.id = 'meta-observer-modal';
                m.className = 'meta-modal-overlay';
                m.innerHTML = `
                    <div class="meta-modal">
                        <div class="meta-modal-header">
                            <h3>Observer / Chronicle Mode</h3>
                            <button class="meta-modal-close" onclick="document.getElementById('meta-observer-modal').style.display='none'">×</button>
                        </div>
                        <div class="meta-modal-body">
                            <p style="color: var(--text-muted);">Step back from the throne and watch the world evolve on its own. All realms play themselves; the chronicle records everything. You may take control of any realm at any time.</p>
                            <div id="meta-observer-content"></div>
                        </div>
                    </div>`;
                document.body.appendChild(m);
            }
            const content = m.querySelector('#meta-observer-content');
            const obs = gameState.observer || {};
            let html = '';
            if (obs.enabled) {
                html += `<p><strong>Observer Mode: ACTIVE</strong> (Speed: ${obs.speed})</p>`;
                html += '<div style="margin: 10px 0;">';
                html += '<button class="action-button" onclick="meta_observerSetSpeed(\'monthly\')">Monthly</button> ';
                html += '<button class="action-button" onclick="meta_observerSetSpeed(\'quarterly\')">Quarterly</button> ';
                html += '<button class="action-button" onclick="meta_observerSetSpeed(\'yearly\')">Yearly</button> ';
                html += '<button class="action-button danger-button" onclick="meta_stopObserver()">Stop Observing</button>';
                html += '</div>';
            } else {
                html += '<p><strong>Observer Mode: Inactive</strong></p>';
                html += '<div style="margin: 10px 0;">';
                html += '<button class="action-button" onclick="meta_startObserver(\'monthly\')">Start (Monthly)</button> ';
                html += '<button class="action-button" onclick="meta_startObserver(\'quarterly\')">Start (Quarterly)</button> ';
                html += '<button class="action-button" onclick="meta_startObserver(\'yearly\')">Start (Yearly)</button>';
                html += '</div>';
            }
            // Recent observations
            const hist = (obs.history || []).slice(-20).reverse();
            if (hist.length > 0) {
                html += '<h4 style="margin-top:18px;">Recent Observations</h4><div class="scrollable-list" style="max-height:300px;">';
                hist.forEach(h => {
                    html += `<div class="meta-chronicle-entry"><span class="meta-chronicle-date">[${meta_monthName(h.month)} ${h.year}]</span> <span>${meta_escapeHtml(h.observation)}</span></div>`;
                });
                html += '</div>';
            }
            content.innerHTML = html;
            m.style.display = 'flex';
        }, 'open observer panel');
    }

    // ========================================================================
    // SECTION 4: CHARACTER SWITCHING
    // ========================================================================
    function meta_openSwitchMenu() {
        safe(() => {
            let m = document.getElementById('meta-switch-modal');
            if (!m) {
                m = document.createElement('div');
                m.id = 'meta-switch-modal';
                m.className = 'meta-modal-overlay';
                m.innerHTML = `
                    <div class="meta-modal">
                        <div class="meta-modal-header">
                            <h3>Switch Character</h3>
                            <button class="meta-modal-close" onclick="document.getElementById('meta-switch-modal').style.display='none'">×</button>
                        </div>
                        <div class="meta-modal-body">
                            <p style="color: var(--text-muted);">Abandon your current ruler and take control of another character in the world. Your old realm will fall to AI control. This enables "what if" scenarios — play as your enemy, a minor lord, or a mercenary captain.</p>
                            <div id="meta-switch-content"></div>
                        </div>
                    </div>`;
                document.body.appendChild(m);
            }
            const content = m.querySelector('#meta-switch-content');
            // List all non-player, non-hidden characters
            let chars = [];
            try {
                Object.keys(gameData.characters).forEach(id => {
                    if (id === 'player') return;
                    const c = gameData.characters[id];
                    if (!c || c.hidden) return;
                    chars.push({ id, name: c.name, title: c.title, dynasty: c.dynasty, opinion: c.opinion });
                });
            } catch (e) {}
            let html = '<h4>Available Characters</h4>';
            html += `<p>Currently playing as: <strong>${meta_escapeHtml(meta_rulerName())}</strong></p>`;
            html += '<div class="scrollable-list" style="max-height:400px;">';
            chars.forEach(c => {
                html += `<div class="meta-switch-row">
                    <span><strong>${meta_escapeHtml(c.title || '')} ${meta_escapeHtml(c.name || '')}</strong> ${c.dynasty ? `<span style="color:var(--text-muted);">(${meta_escapeHtml(c.dynasty)})</span>` : ''}</span>
                    <button class="action-button" onclick="meta_switchCharacter('${c.id}')">Switch</button>
                </div>`;
            });
            html += '</div>';
            content.innerHTML = html;
            m.style.display = 'flex';
        }, 'open switch menu');
    }

    function meta_switchCharacter(newCharId) {
        safe(() => {
            if (newCharId === 'player') return;
            const newChar = gameData.characters[newCharId];
            if (!newChar) { meta_notif('danger', 'Switch Failed', 'Character not found.'); return; }
            // Save old player state
            const oldPlayer = Object.assign({}, gameData.characters.player);
            const oldRealmName = meta_realmName();
            // Record in history
            if (!gameState.characterSwitch) gameState.characterSwitch = { history: [], oldRealmsAI: [] };
            gameState.characterSwitch.history.push({
                fromCharId: 'player',
                toCharId: newCharId,
                year: meta_yearStr(),
                reason: 'voluntary',
            });
            gameState.characterSwitch.oldRealmsAI.push({
                realmId: oldRealmName,
                charId: 'player_old',
                charName: oldPlayer.name,
                year: meta_yearStr(),
            });
            // Make the new character the player
            const newPlayerData = Object.assign({}, newChar);
            newPlayerData.id = 'player';
            newPlayerData.title = newChar.title || 'Ruler';
            newPlayerData.opinion = null;
            newPlayerData.history = newChar.history ? newChar.history.slice() : [];
            newPlayerData.history.unshift(`Ascended to the throne of ${oldRealmName} in ${meta_yearStr()} (formerly ${newChar.name}).`);
            gameData.characters.player = newPlayerData;
            // Mark old character as AI-controlled (delete the entry to avoid duplication, or hide)
            try {
                if (gameData.characters[newCharId]) {
                    gameData.characters[newCharId].hidden = true;
                    gameData.characters[newCharId].aiControlled = true;
                }
            } catch (e) {}
            // Chronicle
            meta_chronicleAdd('ruler', `In the year ${meta_yearStr()}, the Crown passed from ${oldPlayer.name} to ${newChar.name} by voluntary abdication. A new era begins.`, 5);
            meta_notif('success', 'Character Switched', `You now control ${newChar.name}. Your old realm is now AI-controlled.`);
            meta_lore(`${oldPlayer.name} abdicated in ${meta_yearStr()}, and ${newChar.name} took the throne.`);
            // Close modal
            const m = document.getElementById('meta-switch-modal');
            if (m) m.style.display = 'none';
            // Refresh UI
            meta_populateAllUI();
        }, 'switch character');
    }

    // ========================================================================
    // SECTION 5: ESPIONAGE NETWORKS
    // ========================================================================
    const META_OPERATIONS = {
        gather_intel: {
            id: 'gather_intel', name: 'Gather Intelligence', icon: '[EYE]',
            desc: 'Learn enemy army strength, treasury, and current plans.',
            cost: 50, minStrength: 10, duration: 3, risk: 10,
        },
        steal_tech: {
            id: 'steal_tech', name: 'Steal Technology', icon: '[SCROLL]',
            desc: 'Copy a researched technology from another realm.',
            cost: 150, minStrength: 40, duration: 6, risk: 25,
        },
        sabotage: {
            id: 'sabotage', name: 'Sabotage', icon: '[FIRE]',
            desc: 'Destroy buildings and reduce development in a target province.',
            cost: 200, minStrength: 50, duration: 4, risk: 35,
        },
        assassinate: {
            id: 'assassinate', name: 'Assassinate', icon: '[DAGGER]',
            desc: 'Kill a foreign character. Very risky; can be caught and trigger war.',
            cost: 400, minStrength: 60, duration: 5, risk: 50,
        },
        sow_discord: {
            id: 'sow_discord', name: 'Sow Discord', icon: '[WHISPER]',
            desc: 'Reduce enemy vassal opinions and incite unrest.',
            cost: 120, minStrength: 30, duration: 4, risk: 20,
        },
        fabricate_evidence: {
            id: 'fabricate_evidence', name: 'Fabricate Evidence', icon: '[FORGED]',
            desc: 'Create false claims or forged letters to damage a rival.',
            cost: 180, minStrength: 35, duration: 5, risk: 25,
        },
        intercept_letters: {
            id: 'intercept_letters', name: 'Intercept Letters', icon: '[LETTER]',
            desc: 'Read enemy communications to learn diplomatic intentions.',
            cost: 100, minStrength: 25, duration: 3, risk: 15,
        },
        spread_rumors: {
            id: 'spread_rumors', name: 'Spread Rumors', icon: '[MOUTH]',
            desc: 'Damage the reputation of a rival ruler or realm.',
            cost: 80, minStrength: 15, duration: 3, risk: 12,
        },
    };

    const META_AGENT_TYPES = {
        informant: { id: 'informant', name: 'Informant', desc: 'A local who reports what they see. Cheap, low skill.', baseSkill: 20, baseLoyalty: 60, cost: 100 },
        infiltrator: { id: 'infiltrator', name: 'Infiltrator', desc: 'A spy placed inside the enemy court. High value.', baseSkill: 50, baseLoyalty: 50, cost: 300 },
        double_agent: { id: 'double_agent', name: 'Double Agent', desc: 'An enemy spy turned to your side. Rare and powerful.', baseSkill: 70, baseLoyalty: 40, cost: 500 },
    };

    function meta_getRealms() {
        const realms = [];
        try {
            if (typeof REALM_LIST !== 'undefined') REALM_LIST.forEach(r => { if (r !== 'player') realms.push(r); });
            else if (typeof window.REALM_LIST !== 'undefined') window.REALM_LIST.forEach(r => { if (r !== 'player') realms.push(r); });
        } catch (e) {}
        if (realms.length === 0) realms.push('solara', 'aeridor', 'valorian_tribes');
        return realms;
    }

    function meta_getRealmName(id) {
        const names = {
            solara: 'Solara', aeridor: 'Aeridor', valorian_tribes: 'Valorian Tribes',
            player: meta_realmName(),
        };
        return names[id] || id.charAt(0).toUpperCase() + id.slice(1);
    }

    function meta_buildNetwork(realmId) {
        safe(() => {
            if (!gameState.espionage.networks[realmId]) {
                if (!meta_spendGold(150)) { meta_notif('danger', 'Insufficient Gold', 'Building a spy network costs 150 gold.'); return; }
                gameState.espionage.networks[realmId] = {
                    strength: 5, established: meta_yearStr(), lastGrowth: gameState.date.month,
                };
                meta_notif('success', 'Spy Network Established', `A spy network has been established in ${meta_getRealmName(realmId)}. It will grow stronger over time.`);
                meta_chronicleAdd('intrigue', `A spy network was established in ${meta_getRealmName(realmId)} in ${meta_yearStr()}.`);
            }
            // Boost strength (cost 50g for +5)
            const net = gameState.espionage.networks[realmId];
            if (net.strength >= 100) { meta_notif('info', 'Network Maxed', `Your spy network in ${meta_getRealmName(realmId)} is at full strength.`); return; }
            if (!meta_spendGold(50)) { meta_notif('danger', 'Insufficient Gold', 'Expanding the network costs 50 gold.'); return; }
            net.strength = meta_clamp(net.strength + 5, 0, 100);
            meta_notif('success', 'Network Expanded', `Spy network in ${meta_getRealmName(realmId)} strength: ${net.strength}/100.`);
            meta_renderEspionagePanel();
        }, 'build network');
    }

    function meta_recruitAgent(type, targetRealm) {
        safe(() => {
            const def = META_AGENT_TYPES[type];
            if (!def) return;
            if (!meta_spendGold(def.cost)) { meta_notif('danger', 'Insufficient Gold', `Recruiting a ${def.name} costs ${def.cost} gold.`); return; }
            const id = meta_randomId('agent_');
            const names = ['Vex','Sable','Quill','Thorne','Mirren','Cael','Wyatt','Nyx','Ravyn','Percival','Mira','Bors','Hale','Tessa'];
            gameState.espionage.agents[id] = {
                id, name: meta_pick(names), type: type, targetRealm: targetRealm || 'solara',
                status: 'active', loyalty: def.baseLoyalty, skill: def.baseSkill,
                recruited: meta_yearStr(),
            };
            meta_notif('success', 'Agent Recruited', `${def.name} "${gameState.espionage.agents[id].name}" has been recruited and assigned to ${meta_getRealmName(targetRealm || 'solara')}.`);
            meta_renderEspionagePanel();
        }, 'recruit agent');
    }

    function meta_runOperation(opId, targetRealm) {
        safe(() => {
            const def = META_OPERATIONS[opId];
            if (!def) return;
            const net = gameState.espionage.networks[targetRealm];
            if (!net || net.strength < def.minStrength) {
                meta_notif('danger', 'Network Too Weak', `Your network in ${meta_getRealmName(targetRealm)} must be at least ${def.minStrength} strength (currently ${net ? net.strength : 0}).`);
                return;
            }
            if (!meta_spendGold(def.cost)) { meta_notif('danger', 'Insufficient Gold', `Operation costs ${def.cost} gold.`); return; }
            // Calculate success
            const agentBonus = Object.values(gameState.espionage.agents).filter(a => a.targetRealm === targetRealm && a.status === 'active').reduce((s,a) => s + a.skill, 0) / 10;
            const baseChance = net.strength + agentBonus - def.risk;
            const success = meta_chance(baseChance);
            const op = {
                uid: meta_randomId('op_'),
                type: opId, name: def.name, target: targetRealm,
                status: success ? 'success' : 'failed',
                started: meta_yearStr(), result: '',
            };
            if (success) {
                // Apply effects
                let result = '';
                if (opId === 'gather_intel') {
                    const army = Math.floor(2000 + Math.random() * 8000);
                    const gold = Math.floor(500 + Math.random() * 3000);
                    gameState.espionage.knownIntel[targetRealm] = { armySize: army, gold: gold, lastUpdated: meta_yearStr() };
                    result = `Intel gathered: ${meta_getRealmName(targetRealm)} has ~${army} troops and ~${gold}g in treasury.`;
                    meta_notif('success', 'Intel Gathered', result);
                } else if (opId === 'steal_tech') {
                    try {
                        const techs = (typeof TECHS !== 'undefined' ? TECHS : []);
                        const unresearched = techs.filter(t => !gameState.technology.researchedTechs.includes(t.id));
                        if (unresearched.length > 0) {
                            const t = meta_pick(unresearched);
                            gameState.technology.researchedTechs.push(t.id);
                            result = `Stole technology: ${t.name}.`;
                            meta_notif('success', 'Tech Stolen', result);
                        } else {
                            result = 'No new tech to steal.';
                            meta_notif('info', 'No Tech', 'Nothing new to steal.');
                        }
                    } catch (e) { result = 'Tech steal inconclusive.'; }
                } else if (opId === 'sabotage') {
                    gameState.espionage.networks[targetRealm].strength = meta_clamp(gameState.espionage.networks[targetRealm].strength - 10, 0, 100);
                    result = `Sabotage successful in ${meta_getRealmName(targetRealm)}.`;
                    meta_notif('success', 'Sabotage', result);
                    if (typeof updateDiplomacyRelation === 'function') try { updateDiplomacyRelation(targetRealm, -15, 'Sabotage discovered'); } catch (e) {}
                } else if (opId === 'assassinate') {
                    result = `Assassination succeeded in ${meta_getRealmName(targetRealm)}!`;
                    meta_notif('success', 'Assassination!', result);
                    meta_chronicleAdd('intrigue', `A covert assassination struck ${meta_getRealmName(targetRealm)} in ${meta_yearStr()}.`, 4);
                } else if (opId === 'sow_discord') {
                    result = `Discord sown among vassals of ${meta_getRealmName(targetRealm)}.`;
                    meta_notif('success', 'Discord Sown', result);
                } else if (opId === 'fabricate_evidence') {
                    meta_updateRes('prestige', 10, false);
                    result = `Forged evidence planted. +10 prestige from a fabricated claim.`;
                    meta_notif('success', 'Evidence Fabricated', result);
                } else if (opId === 'intercept_letters') {
                    const letters = ['planning a trade embargo', 'negotiating a secret alliance', 'preparing for war next spring', 'offering a marriage pact', 'discussing a border adjustment'];
                    result = `Intercepted letters reveal ${meta_getRealmName(targetRealm)} is ${meta_pick(letters)}.`;
                    meta_notif('success', 'Letters Intercepted', result);
                } else if (opId === 'spread_rumors') {
                    result = `Rumors spread about ${meta_getRealmName(targetRealm)}'s ruler.`;
                    meta_notif('success', 'Rumors Spread', result);
                }
                op.result = result;
                // Network takes a small hit
                net.strength = meta_clamp(net.strength - 5, 0, 100);
            } else {
                op.result = `Operation failed. Network exposed.`;
                meta_notif('danger', 'Operation Failed', `The ${def.name} operation in ${meta_getRealmName(targetRealm)} failed. Network strength reduced.`);
                net.strength = meta_clamp(net.strength - 15, 0, 100);
                if (typeof updateDiplomacyRelation === 'function') try { updateDiplomacyRelation(targetRealm, -20, 'Spy caught'); } catch (e) {}
                meta_chronicleAdd('disaster', `A failed ${def.name} operation exposed Crown agents in ${meta_getRealmName(targetRealm)} in ${meta_yearStr()}.`);
            }
            gameState.espionage.operations.push(op);
            if (gameState.espionage.operations.length > 50) gameState.espionage.operations.shift();
            meta_renderEspionagePanel();
        }, 'run operation');
    }

    function meta_assignSpymaster(charId) {
        safe(() => {
            gameState.espionage.counterintel.spymaster = charId;
            gameState.espionage.counterintel.effectiveness = 50;
            const c = gameData.characters[charId];
            meta_notif('success', 'Spymaster Assigned', `${c ? c.name : 'A capable agent'} is now your Spymaster, hunting enemy spies.`);
            meta_renderEspionagePanel();
        }, 'assign spymaster');
    }

    function meta_sweepSpies() {
        safe(() => {
            const eff = gameState.espionage.counterintel.effectiveness || 30;
            const caught = meta_chance(eff);
            if (caught) {
                const spy = {
                    id: meta_randomId('spy_'),
                    name: meta_pick(['Vex','Sable','Quill','Thorne','Mirren']),
                    realm: meta_pick(meta_getRealms()),
                    captured: meta_yearStr(),
                    interrogated: false,
                };
                gameState.espionage.counterintel.capturedSpies.push(spy);
                meta_notif('success', 'Spy Captured', `An enemy spy from ${meta_getRealmName(spy.realm)} has been captured! Interrogate or execute.`);
                meta_chronicleAdd('intrigue', `An enemy spy from ${meta_getRealmName(spy.realm)} was captured in ${meta_yearStr()}.`);
            } else {
                meta_notif('info', 'No Spies Found', 'Your counterintelligence sweep found no enemy agents this month.');
            }
            meta_renderEspionagePanel();
        }, 'sweep spies');
    }

    function meta_interrogateSpy(spyId) {
        safe(() => {
            const spy = gameState.espionage.counterintel.capturedSpies.find(s => s.id === spyId);
            if (!spy || spy.interrogated) return;
            spy.interrogated = true;
            // Reveal info about the enemy network
            meta_notif('success', 'Spy Interrogated', `${spy.name} revealed details of ${meta_getRealmName(spy.realm)}'s networks. Your intel on them has improved.`);
            const realmIntel = gameState.espionage.knownIntel[spy.realm] || { armySize: 0, gold: 0, lastUpdated: meta_yearStr() };
            realmIntel.armySize = Math.floor(2000 + Math.random() * 8000);
            realmIntel.gold = Math.floor(500 + Math.random() * 3000);
            realmIntel.lastUpdated = meta_yearStr();
            gameState.espionage.knownIntel[spy.realm] = realmIntel;
            meta_renderEspionagePanel();
        }, 'interrogate spy');
    }

    function meta_executeSpy(spyId) {
        safe(() => {
            const idx = gameState.espionage.counterintel.capturedSpies.findIndex(s => s.id === spyId);
            if (idx < 0) return;
            const spy = gameState.espionage.counterintel.capturedSpies[idx];
            gameState.espionage.counterintel.capturedSpies.splice(idx, 1);
            meta_notif('warning', 'Spy Executed', `${spy.name} has been executed. ${meta_getRealmName(spy.realm)} will think twice before sending another.`);
            if (typeof updateDiplomacyRelation === 'function') try { updateDiplomacyRelation(spy.realm, -25, 'Spy executed'); } catch (e) {}
            meta_renderEspionagePanel();
        }, 'execute spy');
    }

    function meta_renderEspionagePanel() {
        safe(() => {
            const box = document.getElementById('meta-espionage-panel');
            if (!box) return;
            const es = gameState.espionage;
            const realms = meta_getRealms();
            let html = '<h3 style="margin-top:18px;">Espionage Networks <span class="new-badge">NEW</span></h3>';
            html += '<p style="color: var(--text-muted); font-size: 0.88em;">Build spy networks in foreign realms, recruit agents, and run covert operations. Stronger networks unlock more dangerous operations. Beware: failed operations expose your networks and damage relations.</p>';

            // Spymaster
            html += '<h4>Counterintelligence</h4>';
            const sm = es.counterintel.spymaster;
            const smChar = sm ? gameData.characters[sm] : null;
            html += `<div class="meta-esp-section">
                <div>Spymaster: <strong>${smChar ? smChar.name : '— (unassigned)'}</strong> &nbsp;|&nbsp; Effectiveness: ${es.counterintel.effectiveness || 30}%</div>
                <div style="margin-top:6px;">
                    <select id="meta-spymaster-select" class="meta-select">
                        <option value="">— Select Spymaster —</option>`;
            try {
                Object.keys(gameData.characters).forEach(id => {
                    if (id === 'player') return;
                    const c = gameData.characters[id];
                    if (!c || c.hidden) return;
                    html += `<option value="${id}" ${sm===id?'selected':''}>${c.name} (Int: ${c.stats && c.stats.int || '?'})</option>`;
                });
            } catch (e) {}
            html += `</select>
                    <button class="action-button" onclick="meta_assignSpymaster(document.getElementById('meta-spymaster-select').value)">Assign</button>
                    <button class="action-button" onclick="meta_sweepSpies()">Sweep for Spies</button>
                </div>
            </div>`;

            // Captured spies
            if (es.counterintel.capturedSpies && es.counterintel.capturedSpies.length > 0) {
                html += '<h4>Captured Spies</h4><div class="meta-esp-list">';
                es.counterintel.capturedSpies.forEach(s => {
                    html += `<div class="meta-esp-row">
                        <span>${meta_escapeHtml(s.name)} (${meta_getRealmName(s.realm)}) ${s.interrogated ? '— interrogated' : ''}</span>
                        ${!s.interrogated ? `<button class="action-button" onclick="meta_interrogateSpy('${s.id}')">Interrogate</button>` : ''}
                        <button class="action-button danger-button" onclick="meta_executeSpy('${s.id}')">Execute</button>
                    </div>`;
                });
                html += '</div>';
            }

            // Networks
            html += '<h4>Spy Networks</h4><div class="meta-esp-list">';
            realms.forEach(r => {
                const net = es.networks[r];
                const strength = net ? net.strength : 0;
                html += `<div class="meta-esp-row">
                    <div style="flex:1;">
                        <strong>${meta_getRealmName(r)}</strong>
                        <div class="meta-strength-bar"><div class="meta-strength-bar-fill" style="width:${strength}%"></div></div>
                        <small>Strength: ${strength}/100 ${net ? `(est. ${net.established})` : '(no network)'}</small>
                    </div>
                    <button class="action-button" onclick="meta_buildNetwork('${r}')">${net ? 'Expand (+5, 50g)' : 'Establish (150g)'}</button>
                </div>`;
            });
            html += '</div>';

            // Agents
            const agentList = Object.values(es.agents);
            html += '<h4>Agents</h4>';
            if (agentList.length > 0) {
                html += '<div class="meta-esp-list">';
                agentList.forEach(a => {
                    html += `<div class="meta-esp-row">
                        <span><strong>${meta_escapeHtml(a.name)}</strong> (${META_AGENT_TYPES[a.type].name}, ${meta_getRealmName(a.targetRealm)}) — Skill: ${a.skill}, Loyalty: ${a.loyalty}</span>
                    </div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color: var(--text-muted); font-style: italic;">No agents recruited yet.</p>';
            }
            html += '<div style="margin-top:8px;">';
            Object.values(META_AGENT_TYPES).forEach(def => {
                html += `<button class="action-button" onclick="meta_recruitAgent('${def.id}', '${realms[0]}')">Recruit ${def.name} (${def.cost}g)</button>`;
            });
            html += '</div>';

            // Operations
            html += '<h4>Covert Operations</h4>';
            html += '<div style="margin-bottom:8px;"><label>Target: <select id="meta-op-target" class="meta-select">';
            realms.forEach(r => { html += `<option value="${r}">${meta_getRealmName(r)}</option>`; });
            html += '</select></label></div>';
            html += '<div class="meta-ops-grid">';
            Object.values(META_OPERATIONS).forEach(def => {
                html += `<div class="meta-op-card">
                    <div><strong>${def.icon} ${def.name}</strong></div>
                    <div style="color:var(--text-muted); font-size:0.85em;">${def.desc}</div>
                    <div style="font-size:0.85em; margin-top:4px;">Cost: ${def.cost}g &nbsp;|&nbsp; Min Str: ${def.minStrength} &nbsp;|&nbsp; Risk: ${def.risk}%</div>
                    <button class="action-button" onclick="meta_runOperation('${def.id}', document.getElementById('meta-op-target').value)">Run</button>
                </div>`;
            });
            html += '</div>';

            // Recent operations
            if (es.operations && es.operations.length > 0) {
                html += '<h4>Recent Operations</h4><div class="scrollable-list" style="max-height:200px;">';
                es.operations.slice(-15).reverse().forEach(op => {
                    const statusColor = op.status === 'success' ? '#3a8a5a' : '#c43838';
                    html += `<div class="meta-chronicle-entry"><span class="meta-chronicle-date">[${op.started}]</span> <span style="color:${statusColor};">(${op.status})</span> <strong>${op.name}</strong> → ${meta_getRealmName(op.target)}: ${meta_escapeHtml(op.result)}</div>`;
                });
                html += '</div>';
            }

            // Known intel
            const intelKeys = Object.keys(es.knownIntel || {});
            if (intelKeys.length > 0) {
                html += '<h4>Known Intel</h4><div class="meta-esp-list">';
                intelKeys.forEach(r => {
                    const i = es.knownIntel[r];
                    html += `<div class="meta-esp-row"><span><strong>${meta_getRealmName(r)}</strong> (as of ${i.lastUpdated}): ~${i.armySize} troops, ~${i.gold}g</span></div>`;
                });
                html += '</div>';
            }

            box.innerHTML = html;
        }, 'render espionage panel');
    }

    // ========================================================================
    // SECTION 6: COURT POSITIONS (10)
    // ========================================================================
    const META_COURT_POSITIONS = [
        { id: 'cupbearer', name: 'Cupbearer', desc: 'Tastes the ruler\'s wine. High trust; can be a spy.', stat: 'int', bonus: 1 },
        { id: 'chamberlain', name: 'Chamberlain', desc: 'Manages the royal household and daily affairs.', stat: 'ste', bonus: 2 },
        { id: 'herald', name: 'Herald', desc: 'Master of ceremonies and proclamations.', stat: 'dip', bonus: 2 },
        { id: 'physician', name: 'Court Physician', desc: 'Tends to the ruler\'s health; reduces plague risk.', stat: 'lrn', bonus: 2 },
        { id: 'court_jester', name: 'Court Jester', desc: 'Amuses the court; small approval boost.', stat: 'dip', bonus: 1 },
        { id: 'master_of_horse', name: 'Master of Horse', desc: 'Oversees the royal stables and cavalry.', stat: 'mar', bonus: 2 },
        { id: 'keeper_of_seals', name: 'Keeper of Seals', desc: 'Guards the royal signet and decrees.', stat: 'int', bonus: 2 },
        { id: 'court_composer', name: 'Court Composer', desc: 'Composes music for state occasions.', stat: 'dip', bonus: 1 },
        { id: 'royal_astronomer', name: 'Royal Astronomer', desc: 'Reads the stars and tracks omens.', stat: 'lrn', bonus: 3 },
        { id: 'master_of_wardrobe', name: 'Master of Wardrobe', desc: 'Manages royal attire; small prestige boost.', stat: 'ste', bonus: 1 },
    ];

    function meta_assignCourtPosition(posId, charId) {
        safe(() => {
            gameState.courtPositions.filled[posId] = charId;
            const pos = META_COURT_POSITIONS.find(p => p.id === posId);
            const c = gameData.characters[charId];
            if (pos && c) {
                meta_notif('success', 'Position Filled', `${c.name} has been appointed ${pos.name}.`);
                if (pos.id === 'physician') gameState.meta = gameState.meta || {};
                if (pos.id === 'court_jester') gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) + 2, 0, 100);
                if (pos.id === 'master_of_wardrobe') meta_updateRes('prestige', 5, false);
                if (pos.id === 'royal_astronomer') gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.05;
                meta_chronicleAdd('triumph', `${c.name} was appointed ${pos.name} in ${meta_yearStr()}.`);
            }
            meta_renderCourtPositions();
        }, 'assign court position');
    }

    function meta_clearCourtPosition(posId) {
        safe(() => {
            delete gameState.courtPositions.filled[posId];
            meta_renderCourtPositions();
        }, 'clear court position');
    }

    function meta_renderCourtPositions() {
        safe(() => {
            const box = document.getElementById('meta-court-positions-panel');
            if (!box) return;
            let html = '<h3 style="margin-top:18px;">Court Positions <span class="new-badge">NEW</span></h3>';
            html += '<p style="color: var(--text-muted); font-size: 0.88em;">Appoint trusted courtiers to ceremonial and administrative positions. Each grants a small bonus based on the appointee\'s aptitude.</p>';
            html += '<div class="meta-court-grid">';
            META_COURT_POSITIONS.forEach(pos => {
                const filled = gameState.courtPositions.filled[pos.id];
                const c = filled ? gameData.characters[filled] : null;
                html += `<div class="meta-court-card">
                    <div class="meta-court-name">${pos.name}</div>
                    <div class="meta-court-desc">${pos.desc}</div>
                    <div class="meta-court-stat">Bonus: +${pos.bonus} ${pos.stat.toUpperCase()}</div>
                    <div class="meta-court-filled">${c ? `Held by: <strong>${meta_escapeHtml(c.name)}</strong>` : '<em>Vacant</em>'}</div>
                    <select id="meta-court-${pos.id}" class="meta-select">`;
                html += `<option value="">— Assign —</option>`;
                try {
                    Object.keys(gameData.characters).forEach(id => {
                        if (id === 'player') return;
                        const ch = gameData.characters[id];
                        if (!ch || ch.hidden) return;
                        const statVal = (ch.stats && ch.stats[pos.stat]) || 0;
                        html += `<option value="${id}" ${filled===id?'selected':''}>${ch.name} (${pos.stat.toUpperCase()}: ${statVal})</option>`;
                    });
                } catch (e) {}
                html += `</select>
                    <button class="action-button" onclick="meta_assignCourtPosition('${pos.id}', document.getElementById('meta-court-${pos.id}').value)">Assign</button>
                    ${filled ? `<button class="action-button danger-button" onclick="meta_clearCourtPosition('${pos.id}')">Dismiss</button>` : ''}
                </div>`;
            });
            html += '</div>';
            box.innerHTML = html;
        }, 'render court positions');
    }

    // ========================================================================
    // SECTION 7: MILITARY TRADITIONS (10 features)
    // ========================================================================
    function meta_getUnitXp(unitId) {
        return (gameState.militaryTraditions && gameState.militaryTraditions.unitExperience[unitId]) || 0;
    }

    function meta_addUnitXp(unitId, amt) {
        safe(() => {
            if (!gameState.militaryTraditions) return;
            const cur = gameState.militaryTraditions.unitExperience[unitId] || 0;
            gameState.militaryTraditions.unitExperience[unitId] = Math.min(100, cur + amt);
        }, 'add unit xp');
    }

    function meta_addBattleHonor(name, regiment, deed) {
        safe(() => {
            if (!gameState.militaryTraditions) return;
            gameState.militaryTraditions.battleHonors.push({
                name, regiment, deed, year: meta_yearStr(),
            });
            meta_chronicleAdd('triumph', `Battle honors bestowed upon ${regiment} for ${deed} in ${meta_yearStr()}.`);
        }, 'add battle honor');
    }

    function meta_captureStandard(fromRealm, regiment) {
        safe(() => {
            if (!gameState.militaryTraditions) return;
            gameState.militaryTraditions.capturedStandards.push({
                fromRealm, regiment, year: meta_yearStr(),
            });
            meta_chronicleAdd('triumph', `The standard of ${regiment} was captured from ${meta_getRealmName(fromRealm)} in ${meta_yearStr()}!`);
            meta_notif('success', 'Standard Captured!', `Your forces have captured the standard of ${regiment} from ${meta_getRealmName(fromRealm)}!`);
            meta_updateRes('prestige', 15, false);
        }, 'capture standard');
    }

    function meta_checkMutiny() {
        safe(() => {
            if (!gameState.militaryTraditions) return;
            const approval = gameState.currentPeasantApproval || 50;
            const gold = gameState.gold || 0;
            let risk = 0;
            if (approval < 30) risk += 20;
            if (gold < 50) risk += 15;
            risk += (gameState.militaryTraditions.mutinyRisk || 0);
            if (meta_chance(risk)) {
                meta_notif('danger', 'Mutiny Threat!', `Your soldiers grumble about pay and provisions. Mutiny risk: ${risk}%. Address their grievances or risk desertion.`);
                gameState.militaryTraditions.mutinyRisk = Math.min(100, risk + 5);
                // Some deserters
                const deserters = Math.floor(50 + Math.random() * 200);
                gameState.manpower = Math.max(0, (gameState.manpower || 0) - deserters);
                gameState.militaryTraditions.deserterCount += deserters;
                meta_chronicleAdd('disaster', `Mutiny in the ranks! ${deserter} soldiers deserted in ${meta_yearStr()}.`);
            } else {
                gameState.militaryTraditions.mutinyRisk = Math.max(0, risk - 5);
            }
        }, 'check mutiny');
    }

    function meta_holdWarGames() {
        safe(() => {
            if (!meta_spendGold(150)) { meta_notif('danger', 'Insufficient Gold', 'War games cost 150 gold.'); return; }
            gameState.militaryTraditions.warGames.lastHeld = meta_yearStr();
            gameState.militaryTraditions.warGames.bonus = (gameState.militaryTraditions.warGames.bonus || 0) + 5;
            meta_notif('success', 'War Games Held', 'Your troops have trained. +5% battle effectiveness for the next campaign.');
            meta_chronicleAdd('triumph', `War games were held in ${meta_yearStr()}, sharpening the army's edge.`);
            meta_renderMilitaryTraditionsPanel();
        }, 'hold war games');
    }

    function meta_buildAcademy() {
        safe(() => {
            if (gameState.militaryTraditions.academyBuilt) { meta_notif('info', 'Already Built', 'A military academy already stands.'); return; }
            if (!meta_spendGold(800)) { meta_notif('danger', 'Insufficient Gold', 'A military academy costs 800 gold.'); return; }
            gameState.militaryTraditions.academyBuilt = true;
            meta_notif('success', 'Academy Built', 'The Royal Military Academy opens its doors. New units now gain experience faster.');
            meta_chronicleAdd('triumph', `The Royal Military Academy was founded in ${meta_yearStr()}.`);
            meta_renderMilitaryTraditionsPanel();
        }, 'build academy');
    }

    function meta_renderMilitaryTraditionsPanel() {
        safe(() => {
            const box = document.getElementById('meta-military-traditions-panel');
            if (!box) return;
            const mt = gameState.militaryTraditions;
            let html = '<h3 style="margin-top:18px;">Military Traditions <span class="new-badge">NEW</span></h3>';
            html += '<p style="color: var(--text-muted); font-size: 0.88em;">Unit experience, regimental histories, captured standards, and the rituals of an army at war.</p>';

            html += '<div class="meta-mt-grid">';
            html += `<div class="meta-mt-card">
                <h4>Royal Military Academy</h4>
                <p style="color:var(--text-muted); font-size:0.85em;">New units gain +25% experience from battles.</p>
                <p>Status: <strong>${mt.academyBuilt ? 'Built' : 'Not Built'}</strong></p>
                ${!mt.academyBuilt ? `<button class="action-button" onclick="meta_buildAcademy()">Build Academy (800g)</button>` : ''}
            </div>`;
            html += `<div class="meta-mt-card">
                <h4>War Games</h4>
                <p style="color:var(--text-muted); font-size:0.85em;">Hold mock battles to train your troops. +5% battle effectiveness each time.</p>
                <p>Last held: <strong>${mt.warGames.lastHeld || 'Never'}</strong> | Bonus: +${mt.warGames.bonus || 0}%</p>
                <button class="action-button" onclick="meta_holdWarGames()">Hold War Games (150g)</button>
            </div>`;
            html += `<div class="meta-mt-card">
                <h4>Mutiny Risk</h4>
                <p style="color:var(--text-muted); font-size:0.85em;">Low approval or empty treasuries raise the risk of desertion.</p>
                <p>Current Risk: <strong>${mt.mutinyRisk || 0}%</strong> | Total Deserters: ${mt.deserterCount || 0}</p>
            </div>`;
            html += '</div>';

            // Battle honors
            html += '<h4>Battle Honors</h4>';
            if (mt.battleHonors && mt.battleHonors.length > 0) {
                html += '<div class="scrollable-list" style="max-height:150px;">';
                mt.battleHonors.slice(-15).reverse().forEach(h => {
                    html += `<div class="meta-chronicle-entry"><span class="meta-chronicle-date">[${h.year}]</span> <strong>${meta_escapeHtml(h.name)}</strong> — ${meta_escapeHtml(h.regiment)}: ${meta_escapeHtml(h.deed)}</div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color:var(--text-muted); font-style:italic;">No battle honors awarded yet.</p>';
            }

            // Captured standards
            html += '<h4>Captured Standards</h4>';
            if (mt.capturedStandards && mt.capturedStandards.length > 0) {
                html += '<div class="scrollable-list" style="max-height:150px;">';
                mt.capturedStandards.slice(-15).reverse().forEach(s => {
                    html += `<div class="meta-chronicle-entry"><span class="meta-chronicle-date">[${s.year}]</span> Standard of <strong>${meta_escapeHtml(s.regiment)}</strong> from ${meta_getRealmName(s.fromRealm)}</div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color:var(--text-muted); font-style:italic;">No captured standards yet. Win battles to claim enemy banners.</p>';
            }

            box.innerHTML = html;
        }, 'render military traditions panel');
    }

    // ========================================================================
    // SECTION 8: WORLD / LEGACY SYSTEMS (10 features)
    // ========================================================================
    function meta_checkRuinsDiscovery() {
        safe(() => {
            if (meta_chance(3)) {
                const ruinNames = ['Old Cairn','Sunken Tower','Forgotten Vault','Lost Shrine','Crumbling Aqueduct','Barrow of Kings','Witch\'s Spire','Broken Citadel'];
                const ruin = {
                    id: meta_randomId('ruin_'),
                    name: meta_pick(ruinNames),
                    location: meta_pick(['the northern hills','the eastern marches','the western coast','the deep woods','the river delta']),
                    discovered: meta_yearStr(),
                    treasure: Math.floor(100 + Math.random() * 800),
                    claimed: false,
                };
                gameState.worldLegacy.ruins.push(ruin);
                meta_notif('info', 'Ruin Discovered', `Scouts report a ruin — ${ruin.name} — in ${ruin.location}.`);
                meta_chronicleAdd('triumph', `Explorers discovered ${ruin.name} in ${ruin.location} in ${meta_yearStr()}.`);
            }
        }, 'check ruins');
    }

    function meta_claimRuin(ruinId) {
        safe(() => {
            const r = gameState.worldLegacy.ruins.find(x => x.id === ruinId);
            if (!r || r.claimed) return;
            r.claimed = true;
            gameState.gold += r.treasure;
            meta_notif('success', 'Ruin Claimed', `Your expedition has claimed ${r.name}, recovering ${r.treasure} gold in ancient treasure.`);
            meta_chronicleAdd('triumph', `Treasures were recovered from ${r.name} in ${meta_yearStr()}: ${r.treasure} gold.`);
            meta_renderWorldLegacyPanel();
            if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
        }, 'claim ruin');
    }

    function meta_checkGoldenAgeCycle() {
        safe(() => {
            // Every 25 years, there's a chance of a golden age or dark age
            try {
                if (gameState.date.month !== 0) return; // only check at year start
            } catch (e) { return; }
            if (!meta_chance(15)) return;
            const isGolden = meta_chance(50);
            const duration = 5 + Math.floor(Math.random() * 10); // 5-15 years
            const startYear = meta_yearStr();
            const endYear = startYear + duration;
            const cycle = {
                type: isGolden ? 'golden' : 'dark',
                startYear, endYear,
                modifier: isGolden ? 0.10 : -0.10,
            };
            gameState.worldLegacy.goldenAgeCycles.push(cycle);
            if (isGolden) {
                gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5;
                gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) + 15, 0, 100);
                meta_notif('success', 'Golden Age Begins!', `A golden age has dawned upon ${meta_realmName()}. +5 income, +15 approval for ${duration} years.`);
                meta_chronicleAdd('triumph', `A Golden Age dawned in ${meta_yearStr()}, lasting ${duration} years.`);
            } else {
                gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) - 5;
                gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) - 15, 0, 100);
                meta_notif('danger', 'Dark Age Begins', `A dark age has fallen upon ${meta_realmName()}. -5 income, -15 approval for ${duration} years.`);
                meta_chronicleAdd('disaster', `A Dark Age fell upon the realm in ${meta_yearStr()}, lasting ${duration} years.`);
            }
        }, 'check golden age');
    }

    function meta_checkLostKingdoms() {
        safe(() => {
            if (meta_chance(2)) {
                const names = ['Eldoria','Old Valoria','Ancient Aeridor','The Sunken Realm','The Lost Kingdom of Mar','Kael\'or','The Empire of Dror'];
                const lk = {
                    id: meta_randomId('lk_'),
                    name: meta_pick(names),
                    yearFallen: meta_yearStr() - Math.floor(50 + Math.random() * 300),
                    claimantId: null,
                    restored: false,
                };
                gameState.worldLegacy.lostKingdoms.push(lk);
                meta_notif('info', 'Lost Kingdom Discovered', `Historians have uncovered records of ${lk.name}, fallen in ${lk.yearFallen}. A claim could be pressed.`);
                meta_chronicleAdd('triumph', `Chroniclers rediscovered the lost kingdom of ${lk.name} (fallen ${lk.yearFallen}) in ${meta_yearStr()}.`);
            }
        }, 'check lost kingdoms');
    }

    function meta_pressClaim(lkId) {
        safe(() => {
            const lk = gameState.worldLegacy.lostKingdoms.find(x => x.id === lkId);
            if (!lk || lk.restored) return;
            if (!meta_spendPrestige(200)) { meta_notif('danger', 'Insufficient Prestige', 'Pressing a claim costs 200 prestige.'); return; }
            lk.restored = true;
            lk.claimantId = 'player';
            meta_notif('success', 'Kingdom Restored!', `You have pressed your claim to ${lk.name} and restored it to glory!`);
            meta_chronicleAdd('triumph', `${lk.name} was restored to glory by ${meta_rulerName()} in ${meta_yearStr()}.`);
            meta_updateRes('dynastyPrestige', 50, false);
            meta_renderWorldLegacyPanel();
        }, 'press claim');
    }

    function meta_addLegend(title, text) {
        safe(() => {
            gameState.worldLegacy.legends.push({
                title, text, year: meta_yearStr(),
                culture: meta_pick(['Northern','Southern','Eastern','Western','Highland','Coastal']),
            });
            meta_chronicleAdd('triumph', `Legend: "${title}" — ${text}`);
        }, 'add legend');
    }

    function meta_renameProvince(oldName, newName) {
        safe(() => {
            gameState.worldLegacy.renamedProvinces.push({
                oldName, newName, year: meta_yearStr(), byRealm: 'player',
            });
            meta_notif('success', 'Province Renamed', `${oldName} has been renamed to ${newName}.`);
            meta_chronicleAdd('triumph', `The province of ${oldName} was renamed ${newName} in ${meta_yearStr()}.`);
        }, 'rename province');
    }

    function meta_renderWorldLegacyPanel() {
        safe(() => {
            const box = document.getElementById('meta-world-legacy-panel');
            if (!box) return;
            const wl = gameState.worldLegacy;
            let html = '<h3 style="margin-top:18px;">World &amp; Legacy <span class="new-badge">NEW</span></h3>';
            html += `<div class="meta-legacy-score">DYNASTY LEGACY SCORE: <strong>${wl.legacyScore || 0}</strong></div>`;

            // Ruins
            html += '<h4>Dynamic Ruins</h4>';
            if (wl.ruins && wl.ruins.length > 0) {
                html += '<div class="meta-esp-list">';
                wl.ruins.slice(-10).forEach(r => {
                    html += `<div class="meta-esp-row">
                        <span><strong>${meta_escapeHtml(r.name)}</strong> — ${meta_escapeHtml(r.location)} (discovered ${r.discovered}) ${r.claimed ? '— claimed' : `Treasure: ${r.treasure}g`}</span>
                        ${!r.claimed ? `<button class="action-button" onclick="meta_claimRuin('${r.id}')">Send Expedition</button>` : ''}
                    </div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color:var(--text-muted); font-style:italic;">No ruins discovered yet.</p>';
            }

            // Lost Kingdoms
            html += '<h4>Lost Kingdoms</h4>';
            if (wl.lostKingdoms && wl.lostKingdoms.length > 0) {
                html += '<div class="meta-esp-list">';
                wl.lostKingdoms.slice(-10).forEach(lk => {
                    html += `<div class="meta-esp-row">
                        <span><strong>${meta_escapeHtml(lk.name)}</strong> — fallen ${lk.yearFallen} ${lk.restored ? '— restored!' : ''}</span>
                        ${!lk.restored ? `<button class="action-button" onclick="meta_pressClaim('${lk.id}')">Press Claim (200p)</button>` : ''}
                    </div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color:var(--text-muted); font-style:italic;">No lost kingdoms uncovered yet.</p>';
            }

            // Golden/Dark age cycles
            html += '<h4>Era Cycles</h4>';
            if (wl.goldenAgeCycles && wl.goldenAgeCycles.length > 0) {
                html += '<div class="scrollable-list" style="max-height:120px;">';
                wl.goldenAgeCycles.slice(-10).reverse().forEach(c => {
                    const color = c.type === 'golden' ? '#d4af37' : '#7a4a4a';
                    html += `<div class="meta-chronicle-entry"><span style="color:${color};">[${c.type.toUpperCase()} AGE]</span> ${c.startYear}–${c.endYear}</div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color:var(--text-muted); font-style:italic;">No era cycles recorded yet.</p>';
            }

            // Legends
            html += '<h4>Legends &amp; Folklore</h4>';
            if (wl.legends && wl.legends.length > 0) {
                html += '<div class="scrollable-list" style="max-height:150px;">';
                wl.legends.slice(-10).reverse().forEach(l => {
                    html += `<div class="meta-chronicle-entry"><span class="meta-chronicle-date">[${l.year}]</span> <strong>${meta_escapeHtml(l.title)}</strong> (${l.culture}): ${meta_escapeHtml(l.text)}</div>`;
                });
                html += '</div>';
            } else {
                html += '<p style="color:var(--text-muted); font-style:italic;">No legends collected yet.</p>';
            }

            // Legacy summary
            const ls = meta_chronicleLegacySummary();
            if (ls) {
                html += '<h4>Legacy Summary</h4>';
                html += `<div class="meta-legacy-summary">
                    <div>Total Chronicle Entries: <strong>${ls.totalEntries}</strong></div>
                    <div>Rulers Recorded: <strong>${ls.rulers}</strong></div>
                    <div>Wars Fought: <strong>${ls.wars}</strong></div>
                    <div>Disasters Endured: <strong>${ls.disasters}</strong></div>
                    <div>Triumphs Achieved: <strong>${ls.triumphs}</strong></div>
                    <div>Great Projects Built: <strong>${ls.greatProjects}</strong></div>
                    <div>Dynasty Prestige: <strong>${ls.dynastyPrestige}</strong></div>
                    <div>Legacy Score: <strong>${ls.legacyScore}</strong></div>
                </div>`;
            }

            box.innerHTML = html;
        }, 'render world legacy panel');
    }

    // ========================================================================
    // SECTION 9: 100 CONTENT ITEMS — DYNASTY RELICS (10)
    // ========================================================================
    const META_NEW_RELICS = {
        relic_ancestral_sword: {
            id:'relic_ancestral_sword', name:"Grandfather's Blade", type:'relic', slot:'weapon',
            rarity:'legendary', icon:'[SWD]', value:1800, unique:true,
            lore:'The sword of your grandfather, wielded in three wars and stained with the blood of kings. It hums faintly when enemies are near.',
            effects:{ atk:12, stats:{ mar:3 } }
        },
        relic_crown_of_ages: {
            id:'relic_crown_of_ages', name:'Crown of Ages', type:'relic', slot:'head',
            rarity:'legendary', icon:'[CROWN]', value:2200, unique:true,
            lore:'A crown passed down through twenty generations of your line. Each king has added a jewel; each jewel remembers a reign.',
            effects:{ prestigePerMonth:15, vassalOpinion:8, stats:{ dip:2 } }
        },
        relic_dynasty_banner: {
            id:'relic_dynasty_banner', name:'Dynasty Banner', type:'relic', slot:'accessory',
            rarity:'epic', icon:'[FLAG]', value:900, unique:true,
            lore:'The personal banner of your house, carried at every battle since the founding. To lose it is to lose face; to fly it is to inspire.',
            effects:{ armyMorale:10, stats:{ mar:1 } }
        },
        relic_ring_of_dynasty: {
            id:'relic_ring_of_dynasty', name:'Ring of Dynasty', type:'relic', slot:'accessory',
            rarity:'epic', icon:'[RING]', value:1100, unique:true,
            lore:'A signet ring engraved with the family arms. Pressed into wax, it commands the loyalty of every servant of the house.',
            effects:{ vassalOpinion:6, plotPower:5 }
        },
        relic_sacred_chalice: {
            id:'relic_sacred_chalice', name:'Sacred Chalice', type:'relic', slot:'accessory',
            rarity:'epic', icon:'[CUP]', value:1300, unique:true,
            lore:'A golden chalice used in the coronation rites of every king of your line. It is said to fill with wine of its own accord in times of joy.',
            effects:{ faithPerMonth:10, approvalBonus:4 }
        },
        relic_shield_of_founder: {
            id:'relic_shield_of_founder', name:'Shield of the Founder', type:'relic', slot:'armor',
            rarity:'legendary', icon:'[SHD]', value:1500, unique:true,
            lore:'The shield borne by the founder of your dynasty at the battle that won the realm. Arrow-pierced, but never broken.',
            effects:{ def:14, stats:{ mar:2 } }
        },
        relic_tome_of_lineage: {
            id:'relic_tome_of_lineage', name:'Tome of Lineage', type:'relic', slot:'accessory',
            rarity:'epic', icon:'[BOOK]', value:1000, unique:true,
            lore:'A great leather-bound tome recording every birth, death, and marriage of your house for three centuries. The ink never fades.',
            effects:{ researchMult:0.15, stats:{ lrn:3 } }
        },
        relic_coronation_stone: {
            id:'relic_coronation_stone', name:'Coronation Stone', type:'relic', slot:'accessory',
            rarity:'legendary', icon:'[STONE]', value:2000, unique:true,
            lore:'The ancient stone upon which every king of your line has been crowned. It is said to reject the unworthy with a thunderclap.',
            effects:{ prestigePerMonth:20, faithPerMonth:5, approvalBonus:5 }
        },
        relic_royal_scepter: {
            id:'relic_royal_scepter', name:'Royal Scepter', type:'relic', slot:'accessory',
            rarity:'epic', icon:'[SCEPTER]', value:1400, unique:true,
            lore:'A scepter of gold topped with a great ruby. It symbolizes the sovereign authority of the Crown over all vassals and subjects.',
            effects:{ vassalOpinion:10, prestigePerMonth:8 }
        },
        relic_family_sigil_ring: {
            id:'relic_family_sigil_ring', name:'Family Sigil Ring', type:'relic', slot:'accessory',
            rarity:'rare', icon:'[RING]', value:600, unique:false,
            lore:'A small ring engraved with the family sigil. Worn by every member of the house from the day they come of age.',
            effects:{ generalOpinion:5, stats:{ dip:1 } }
        },
    };

    // ========================================================================
    // SECTION 10: 100 CONTENT ITEMS — 60 NEW EVENTS
    // ========================================================================
    const META_NEW_EVENTS = [
        // ====== CHILDHOOD & EDUCATION EVENTS (10) ======
        {
            id: 'event_meta_mentor_choice',
            title: 'A Mentor for the Young',
            description: 'Your heir has reached the age where they require a mentor. The choice will shape them for life. Whom do you appoint?',
            options: [
                { text: 'A renowned scholar to foster learning.', hint: '(-50 Gold, +1 Heir Learning)', cost: { gold: 50 }, outcome: () => { meta_lore('A scholar was appointed mentor to the heir.'); meta_chronicleAdd('ruler', `The heir was placed under a scholar's tutelage in ${meta_yearStr()}.`); meta_notif('success','Mentor Appointed','The heir will be a scholar.'); } },
                { text: 'An old warrior to teach the sword.', hint: '(-50 Gold, +1 Heir Martial)', cost: { gold: 50 }, outcome: () => { meta_lore('A warrior was appointed mentor to the heir.'); meta_chronicleAdd('ruler', `The heir was placed under a warrior's tutelage in ${meta_yearStr()}.`); meta_notif('success','Mentor Appointed','The heir will be a warrior.'); } },
                { text: 'A cunning spymaster to teach intrigue.', hint: '(-50 Gold, +1 Heir Intrigue)', cost: { gold: 50 }, outcome: () => { meta_lore('A spymaster was appointed mentor to the heir.'); meta_chronicleAdd('ruler', `The heir was placed under a spymaster's tutelage in ${meta_yearStr()}.`); meta_notif('success','Mentor Appointed','The heir will be cunning.'); } },
            ],
        },
        {
            id: 'event_meta_childhood_friend',
            title: 'A Childhood Friend',
            description: 'Your child has formed a fast friendship with the child of a minor noble. Such bonds, forged young, can last a lifetime — for good or ill.',
            options: [
                { text: 'Encourage the friendship.', hint: '(+5 Opinion with the noble family, +1 Heir Diplomacy)', cost: {}, outcome: () => { meta_lore('The heir made a fast friend in childhood.'); meta_chronicleAdd('ruler', `The heir forged a lifelong friendship in ${meta_yearStr()}.`); meta_notif('success','Friendship Sealed','The bond is sealed.'); } },
                { text: 'Discourage it — they are beneath your house.', hint: '(-5 Opinion, +1 Heir Prestige)', cost: {}, outcome: () => { meta_lore('The heir was forbidden their friend.'); meta_notif('warning','Friendship Forbidden','The child resents the interference.'); } },
            ],
        },
        {
            id: 'event_meta_childhood_rival',
            title: 'A Childhood Rival',
            description: 'Your child has developed a bitter rivalry with another young noble. The enmity may fester into adulthood.',
            options: [
                { text: 'Intervene and reconcile them.', hint: '(-25 Gold, +5 Approval)', cost: { gold: 25 }, outcome: () => { meta_lore('A childhood rivalry was reconciled.'); meta_notif('success','Rivalry Reconciled','Peace is restored.'); } },
                { text: 'Let them sort it out themselves.', hint: '(+1 Heir Martial, risk of grudge)', cost: {}, outcome: () => { meta_lore('A childhood rivalry was left to fester.'); meta_chronicleAdd('disaster', `A bitter rivalry took root among the noble children in ${meta_yearStr()}.`); meta_notif('info','Rivalry Continues','The children fight on.'); } },
            ],
        },
        {
            id: 'event_meta_first_blood',
            title: 'First Blood',
            description: 'Your heir, now a youth, has drawn first blood in a skirmish with bandits on the road. They return with a bloodied sword and a fevered look in their eye.',
            options: [
                { text: 'Praise their valor.', hint: '(+1 Heir Martial, +5 Prestige)', cost: {}, outcome: () => { meta_lore('The heir drew first blood.'); meta_chronicleAdd('ruler', `The heir drew first blood in ${meta_yearStr()}.`); meta_notif('success','Valor Recognized','The heir is celebrated.'); } },
                { text: 'Caution them against recklessness.', hint: '(+1 Heir Diplomacy, -5 Prestige)', cost: {}, outcome: () => { meta_lore('The heir was cautioned after their first kill.'); meta_notif('info','Caution Given','The heir learns restraint.'); } },
            ],
        },
        {
            id: 'event_meta_coming_of_age',
            title: 'Coming of Age',
            description: 'Your heir has come of age. A great feast is prepared, and the realm gathers to celebrate. What gift do you bestow?',
            options: [
                { text: 'A noble steed.', hint: '(-100 Gold, +2 Heir Martial)', cost: { gold: 100 }, outcome: () => { meta_lore('The heir came of age and was gifted a steed.'); meta_chronicleAdd('triumph', `The heir came of age in ${meta_yearStr()}.`); meta_notif('success','Coming of Age','The heir is now a man/woman grown.'); } },
                { text: 'A book of wisdom.', hint: '(-100 Gold, +2 Heir Learning)', cost: { gold: 100 }, outcome: () => { meta_lore('The heir was gifted a book at coming of age.'); meta_chronicleAdd('triumph', `The heir came of age in ${meta_yearStr()}.`); meta_notif('success','Coming of Age','The heir is now a man/woman grown.'); } },
                { text: 'A pouch of gold for their future.', hint: '(-200 Gold, +5 Heir Stewardship)', cost: { gold: 200 }, outcome: () => { meta_lore('The heir was gifted gold at coming of age.'); meta_chronicleAdd('triumph', `The heir came of age in ${meta_yearStr()}.`); meta_notif('success','Coming of Age','The heir is now a man/woman grown.'); } },
            ],
        },
        {
            id: 'event_meta_education_choice',
            title: 'Education Choice',
            description: 'A learned visitor offers to take your heir as a student at a distant academy. The education would be excellent, but you would not see them for years.',
            options: [
                { text: 'Send them away.', hint: '(+3 Heir Learning, -10 Heir Opinion)', cost: {}, outcome: () => { meta_lore('The heir was sent to a distant academy.'); meta_chronicleAdd('ruler', `The heir was sent away to study in ${meta_yearStr()}.`); meta_notif('info','Heir Sent Away','The heir departs for their studies.'); } },
                { text: 'Keep them at court.', hint: '(+5 Heir Opinion, no bonus)', cost: {}, outcome: () => { meta_lore('The heir was kept at court for education.'); meta_notif('info','Heir Kept Close','The heir stays home.'); } },
            ],
        },
        {
            id: 'event_meta_school_rivals',
            title: 'School Rivals',
            description: 'Word reaches you that your heir has been bested in a scholarly contest by a rival student. The household awaits your response.',
            options: [
                { text: 'Hire a private tutor to catch up.', hint: '(-75 Gold, +1 Heir Learning)', cost: { gold: 75 }, outcome: () => { meta_lore('A private tutor was hired for the heir.'); meta_notif('success','Tutor Hired','The heir will improve.'); } },
                { text: 'Tell them to study harder on their own.', hint: '(+1 Heir Learning, -5 Heir Opinion)', cost: {}, outcome: () => { meta_lore('The heir was told to study harder.'); meta_notif('info','Self-Reliance','The heir must improve alone.'); } },
            ],
        },
        {
            id: 'event_meta_prodigy_discovery',
            title: 'A Prodigy Discovered',
            description: 'A servant\'s child in your household has shown an uncanny aptitude for letters and numbers. The maesters say they could become great — with proper patronage.',
            options: [
                { text: 'Sponsor their education.', hint: '(-100 Gold, +5 Approval, +5% Research)', cost: { gold: 100 }, outcome: () => { meta_lore('A prodigy was discovered and sponsored.'); meta_chronicleAdd('triumph', `A prodigy was discovered and sponsored in ${meta_yearStr()}.`); gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.05; meta_notif('success','Prodigy Sponsored','A new scholar is born.'); } },
                { text: 'Let them rise on their own merits.', hint: '(No cost, no bonus)', cost: {}, outcome: () => { meta_lore('A prodigy was left to rise alone.'); meta_notif('info','No Patronage','The prodigy must fend for themselves.'); } },
            ],
        },
        {
            id: 'event_meta_troubled_youth',
            title: 'A Troubled Youth',
            description: 'Your heir has been caught stealing from the treasury — small sums, but the principle alarms the court. How do you respond?',
            options: [
                { text: 'A stern lecture and forgiveness.', hint: '(+5 Heir Opinion, -5 Approval)', cost: {}, outcome: () => { meta_lore('The heir was sternly lectured for theft.'); meta_notif('info','Lecture Given','The heir is chastened.'); } },
                { text: 'Public punishment to set an example.', hint: '(-10 Heir Opinion, +10 Approval, +5 Prestige)', cost: {}, outcome: () => { meta_lore('The heir was publicly punished.'); meta_chronicleAdd('disaster', `The heir was publicly punished for theft in ${meta_yearStr()}.`); meta_notif('warning','Public Punishment','The court sees justice done.'); } },
            ],
        },
        {
            id: 'event_meta_noble_upbringing',
            title: 'A Noble Upbringing',
            description: 'A delegation of elder nobles has arrived to oversee your heir\'s training in the old ways — etiquette, heraldry, and the duties of their station.',
            options: [
                { text: 'Welcome their guidance.', hint: '(-50 Gold, +2 Heir Diplomacy, +5 Vassal Opinion)', cost: { gold: 50 }, outcome: () => { meta_lore('The heir received noble training.'); meta_chronicleAdd('ruler', `The heir was trained in the old ways in ${meta_yearStr()}.`); meta_notif('success','Noble Training','The heir learns the ways of the court.'); } },
                { text: 'Politely decline.', hint: '(No effect)', cost: {}, outcome: () => { meta_lore('The noble delegation was declined.'); meta_notif('info','Declined','The nobles depart.'); } },
            ],
        },

        // ====== FUNERAL & CEREMONY EVENTS (10) ======
        {
            id: 'event_meta_state_funeral',
            title: 'A State Funeral',
            description: 'A beloved elder of the realm has died. The court calls for a state funeral to honor their memory.',
            options: [
                { text: 'Hold a grand state funeral.', hint: '(-150 Gold, +10 Approval, +15 Prestige)', cost: { gold: 150 }, outcome: () => { meta_lore('A grand state funeral was held.'); meta_chronicleAdd('triumph', `A grand state funeral honored an elder in ${meta_yearStr()}.`); meta_notif('success','State Funeral','The realm mourns in grandeur.'); } },
                { text: 'A simple ceremony.', hint: '(-25 Gold, +3 Approval)', cost: { gold: 25 }, outcome: () => { meta_lore('A simple funeral was held.'); meta_notif('info','Simple Funeral','The elder is laid to rest quietly.'); } },
            ],
        },
        {
            id: 'event_meta_mourning_period',
            title: 'A Period of Mourning',
            description: 'Following a death in the royal family, the court enters a period of mourning. How long should it last?',
            options: [
                { text: 'A full year of mourning.', hint: '(+10 Approval, -5 Income for 12 months)', cost: {}, outcome: () => { meta_lore('A year of mourning was declared.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) - 5; meta_chronicleAdd('ruler', `A year of mourning was declared in ${meta_yearStr()}.`); meta_notif('info','Year of Mourning','The court wears black for a year.'); } },
                { text: 'A month is sufficient.', hint: '(+3 Approval, -2 Income for 1 month)', cost: {}, outcome: () => { meta_lore('A month of mourning was declared.'); meta_notif('info','Month of Mourning','The court mourns briefly.'); } },
            ],
        },
        {
            id: 'event_meta_coronation_ceremony',
            title: 'The Coronation Ceremony',
            description: 'It is time for your formal coronation. The realm watches to see what kind of king you will be.',
            options: [
                { text: 'A lavish coronation feast.', hint: '(-300 Gold, +30 Prestige, +10 Approval)', cost: { gold: 300 }, outcome: () => { meta_lore('A lavish coronation was held.'); meta_chronicleAdd('triumph', `A lavish coronation was held in ${meta_yearStr()}.`); meta_notif('success','Coronation Held','The realm celebrates the new king.'); } },
                { text: 'A solemn, pious ceremony.', hint: '(-100 Gold, +15 Prestige, +10 Faith)', cost: { gold: 100 }, outcome: () => { meta_lore('A solemn coronation was held.'); meta_chronicleAdd('triumph', `A solemn coronation was held in ${meta_yearStr()}.`); gameState.religion.faithPower = meta_clamp((gameState.religion.faithPower || 0) + 10, 0, 100); meta_notif('success','Solemn Coronation','The faithful rejoice.'); } },
                { text: 'A simple, austere ceremony.', hint: '(-25 Gold, +5 Prestige)', cost: { gold: 25 }, outcome: () => { meta_lore('A simple coronation was held.'); meta_notif('info','Simple Coronation','The coronation is austere.'); } },
            ],
        },
        {
            id: 'event_meta_royal_wedding',
            title: 'A Royal Wedding',
            description: 'A marriage has been arranged. The realm awaits the wedding celebration.',
            options: [
                { text: 'A wedding of unmatched splendor.', hint: '(-400 Gold, +40 Prestige, +15 Approval)', cost: { gold: 400 }, outcome: () => { meta_lore('A grand royal wedding was held.'); meta_chronicleAdd('triumph', `A grand royal wedding was held in ${meta_yearStr()}.`); meta_notif('success','Royal Wedding','The realm rejoices.'); } },
                { text: 'A modest ceremony.', hint: '(-100 Gold, +10 Prestige)', cost: { gold: 100 }, outcome: () => { meta_lore('A modest royal wedding was held.'); meta_notif('info','Modest Wedding','The wedding is quiet.'); } },
            ],
        },
        {
            id: 'event_meta_tournament_opening',
            title: 'The Tournament Opening',
            description: 'A great tournament is being organized. The opening ceremony sets the tone for the entire event.',
            options: [
                { text: 'A grand parade of knights.', hint: '(-100 Gold, +15 Prestige, +5 Approval)', cost: { gold: 100 }, outcome: () => { meta_lore('A grand parade opened the tournament.'); meta_chronicleAdd('triumph', `A tournament opened with grand parade in ${meta_yearStr()}.`); meta_notif('success','Grand Parade','The tournament begins with splendor.'); } },
                { text: 'A simple opening.', hint: '(-25 Gold, +5 Prestige)', cost: { gold: 25 }, outcome: () => { meta_lore('The tournament opened simply.'); meta_notif('info','Simple Opening','The tournament begins.'); } },
            ],
        },
        {
            id: 'event_meta_religious_investiture',
            title: 'Religious Investiture',
            description: 'A new bishop is to be invested. The ceremony will be observed by the faithful of the realm.',
            options: [
                { text: 'A grand investiture at the cathedral.', hint: '(-150 Gold, +10 Faith, +10 Prestige)', cost: { gold: 150 }, outcome: () => { meta_lore('A grand investiture was held.'); meta_chronicleAdd('triumph', `A bishop was invested with grand ceremony in ${meta_yearStr()}.`); gameState.religion.faithPower = meta_clamp((gameState.religion.faithPower || 0) + 10, 0, 100); meta_notif('success','Grand Investiture','The bishop is installed.'); } },
                { text: 'A private ceremony.', hint: '(-25 Gold, +3 Faith)', cost: { gold: 25 }, outcome: () => { meta_lore('A private investiture was held.'); meta_notif('info','Private Investiture','The bishop is installed quietly.'); } },
            ],
        },
        {
            id: 'event_meta_diplomatic_reception',
            title: 'Diplomatic Reception',
            description: 'Envoys from a neighboring realm have arrived. The reception you host will signal your regard for them.',
            options: [
                { text: 'A lavish reception.', hint: '(-200 Gold, +10 Diplomatic Opinion)', cost: { gold: 200 }, outcome: () => { meta_lore('A lavish diplomatic reception was held.'); meta_notif('success','Lavish Reception','The envoys are impressed.'); } },
                { text: 'A modest reception.', hint: '(-50 Gold, +3 Diplomatic Opinion)', cost: { gold: 50 }, outcome: () => { meta_lore('A modest reception was held.'); meta_notif('info','Modest Reception','The envoys are received.'); } },
            ],
        },
        {
            id: 'event_meta_victory_parade',
            title: 'Victory Parade',
            description: 'Your armies have returned victorious. A parade through the capital would honor their deeds.',
            options: [
                { text: 'A triumphant parade.', hint: '(-150 Gold, +25 Prestige, +15 Approval)', cost: { gold: 150 }, outcome: () => { meta_lore('A victory parade was held.'); meta_chronicleAdd('triumph', `A victory parade honored the army in ${meta_yearStr()}.`); meta_notif('success','Victory Parade','The army marches in triumph.'); } },
                { text: 'A quiet return.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The army returned quietly.'); meta_notif('info','Quiet Return','The army returns home.'); } },
            ],
        },
        {
            id: 'event_meta_funeral_games',
            title: 'Funeral Games',
            description: 'In honor of a fallen hero, the court proposes funeral games — contests of strength and skill.',
            options: [
                { text: 'Hold the games.', hint: '(-100 Gold, +10 Prestige, +5 Approval)', cost: { gold: 100 }, outcome: () => { meta_lore('Funeral games were held.'); meta_chronicleAdd('triumph', `Funeral games honored a fallen hero in ${meta_yearStr()}.`); meta_notif('success','Funeral Games','The hero is honored.'); } },
                { text: 'Decline; they are pagan.', hint: '(+5 Faith, -5 Approval)', cost: {}, outcome: () => { meta_lore('Funeral games were declined.'); meta_notif('info','Games Declined','The court forgoes the games.'); } },
            ],
        },
        {
            id: 'event_meta_memorial_construction',
            title: 'Memorial Construction',
            description: 'A movement has begun to construct a memorial to a great ruler of the past.',
            options: [
                { text: 'Commission a great statue.', hint: '(-300 Gold, +20 Prestige, +5 Approval)', cost: { gold: 300 }, outcome: () => { meta_lore('A great memorial statue was commissioned.'); meta_chronicleAdd('triumph', `A memorial statue was raised in ${meta_yearStr()}.`); meta_notif('success','Memorial Built','The statue will endure for ages.'); } },
                { text: 'A simple plaque suffices.', hint: '(-25 Gold, +3 Prestige)', cost: { gold: 25 }, outcome: () => { meta_lore('A simple memorial plaque was installed.'); meta_notif('info','Plaque Installed','A modest memorial is set.'); } },
            ],
        },

        // ====== CAMPAIGN SEASON EVENTS (10) ======
        {
            id: 'event_meta_spring_campaign',
            title: 'Spring Campaign Opens',
            description: 'The snows have melted. The generals propose opening the spring campaign against a rival realm.',
            options: [
                { text: 'Authorize the campaign.', hint: '(-100 Gold, +1 Army Movement)', cost: { gold: 100 }, outcome: () => { meta_lore('The spring campaign was authorized.'); meta_chronicleAdd('war', `The spring campaign opened in ${meta_yearStr()}.`); meta_notif('success','Spring Campaign','The army marches.'); } },
                { text: 'Hold for better intelligence.', hint: '(+5 Approval, no effect)', cost: {}, outcome: () => { meta_lore('The spring campaign was delayed.'); meta_notif('info','Campaign Delayed','The army waits.'); } },
            ],
        },
        {
            id: 'event_meta_summer_march',
            title: 'The Summer March',
            description: 'The summer heat bakes the army on the march. Men faint; supplies dwindle. How do you proceed?',
            options: [
                { text: 'Push on through the heat.', hint: '(-50 Manpower, +5 Prestige)', cost: {}, outcome: () => { meta_lore('The summer march continued.'); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 50); meta_notif('warning','Hard March','Men are lost to the heat.'); } },
                { text: 'Rest through the hottest hours.', hint: '(+5 Approval, -1 Army Movement)', cost: {}, outcome: () => { meta_lore('The army rested through the heat.'); meta_notif('info','Rest Taken','The army rests.'); } },
            ],
        },
        {
            id: 'event_meta_autumn_pause',
            title: 'Autumn Harvest Pause',
            description: 'The harvest is upon us. The army must pause to bring in the crops — or starve come winter.',
            options: [
                { text: 'Pause for the harvest.', hint: '(+10 Approval, +5 Income)', cost: {}, outcome: () => { meta_lore('The army paused for the harvest.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5; meta_notif('success','Harvest Brought In','The realm eats well.'); } },
                { text: 'Press the campaign; seize enemy grain.', hint: '(-10 Approval, +1 Army Movement)', cost: {}, outcome: () => { meta_lore('The army pressed on, seizing enemy grain.'); meta_notif('warning','Scorched Earth','The realm will go hungry.'); } },
            ],
        },
        {
            id: 'event_meta_winter_quarters',
            title: 'Winter Quarters',
            description: 'Winter closes in. The army must take quarters or risk freezing in the field.',
            options: [
                { text: 'Take winter quarters.', hint: '(-75 Gold, +5 Approval)', cost: { gold: 75 }, outcome: () => { meta_lore('The army took winter quarters.'); meta_notif('success','Winter Quarters','The army rests.'); } },
                { text: 'Press on through the snow.', hint: '(-100 Manpower, +10 Prestige)', cost: {}, outcome: () => { meta_lore('The army pressed on through winter.'); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 100); meta_chronicleAdd('war', `The army endured a brutal winter march in ${meta_yearStr()}.`); meta_notif('warning','Brutal March','Many are lost to the cold.'); } },
            ],
        },
        {
            id: 'event_meta_scorched_earth',
            title: 'Scorched Earth',
            description: 'Your generals propose burning the fields of a retreating enemy — denying them food, but damning the peasants who tend those fields.',
            options: [
                { text: 'Burn the fields.', hint: '(-15 Approval, +1 Army Effectiveness)', cost: {}, outcome: () => { meta_lore('A scorched earth policy was enacted.'); meta_chronicleAdd('disaster', `Scorched earth was enacted in ${meta_yearStr()}.`); meta_notif('warning','Fields Burned','The land is ravaged.'); } },
                { text: 'Spare the peasants.', hint: '(+10 Approval)', cost: {}, outcome: () => { meta_lore('The fields were spared.'); meta_notif('success','Fields Spared','The peasants are grateful.'); } },
            ],
        },
        {
            id: 'event_meta_foraging',
            title: 'Foraging Parties',
            description: 'Your foraging parties have returned with food — and reports of a nearby enemy patrol.',
            options: [
                { text: 'Send a raiding party to scatter them.', hint: '(-25 Manpower, +5 Prestige)', cost: {}, outcome: () => { meta_lore('A raiding party scattered the enemy.'); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 25); meta_notif('success','Patrol Scattered','The enemy flees.'); } },
                { text: 'Avoid them; preserve the men.', hint: '(No effect)', cost: {}, outcome: () => { meta_lore('The enemy patrol was avoided.'); meta_notif('info','Patrol Avoided','The army moves on.'); } },
            ],
        },
        {
            id: 'event_meta_intel_estimates',
            title: 'Military Intelligence',
            description: 'Your scouts have returned with estimates of the enemy army\'s strength. They are stronger than expected.',
            options: [
                { text: 'Plan a defensive strategy.', hint: '(+5% Defense, -1 Army Movement)', cost: {}, outcome: () => { meta_lore('A defensive strategy was planned.'); meta_notif('info','Defensive Strategy','The army digs in.'); } },
                { text: 'Strike before they can prepare.', hint: '(-50 Manpower, +5 Prestige)', cost: {}, outcome: () => { meta_lore('A preemptive strike was ordered.'); gameState.manpower = Math.max(0, (gameState.manpower || 0) - 50); meta_notif('warning','Preemptive Strike','The army attacks.'); } },
            ],
        },
        {
            id: 'event_meta_decoy_armies',
            title: 'Decoy Armies',
            description: 'Your spymaster proposes deploying decoy units to confuse the enemy about your true strength.',
            options: [
                { text: 'Deploy the decoys.', hint: '(-50 Gold, +5 Plot Power)', cost: { gold: 50 }, outcome: () => { meta_lore('Decoy armies were deployed.'); gameState.plotPower = (gameState.plotPower || 0) + 5; meta_notif('success','Decoys Deployed','The enemy is confused.'); } },
                { text: 'Reject the plan as dishonorable.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The decoy plan was rejected.'); meta_notif('info','Plan Rejected','Honor is preserved.'); } },
            ],
        },
        {
            id: 'event_meta_war_exhaustion',
            title: 'War Exhaustion',
            description: 'The long war drags on. The people tire; the treasury empties. Voices call for peace.',
            options: [
                { text: 'Push for one final offensive.', hint: '(-150 Gold, -10 Approval, +15 Prestige)', cost: { gold: 150 }, outcome: () => { meta_lore('A final offensive was launched.'); meta_chronicleAdd('war', `A final offensive was launched in ${meta_yearStr()}.`); meta_notif('warning','Final Offensive','The army surges forward.'); } },
                { text: 'Seek a peace treaty.', hint: '(+15 Approval, -10 Prestige)', cost: {}, outcome: () => { meta_lore('A peace treaty was sought.'); meta_notif('success','Peace Sought','Envoys are dispatched.'); } },
            ],
        },
        {
            id: 'event_meta_home_front_support',
            title: 'Home Front Support',
            description: 'The home front grows weary of the war. A drive to rally support is proposed.',
            options: [
                { text: 'Hold rallies and speeches.', hint: '(-75 Gold, +10 Approval)', cost: { gold: 75 }, outcome: () => { meta_lore('Home front rallies were held.'); meta_notif('success','Rallies Held','The people rally to the flag.'); } },
                { text: 'Offer gold to the families of soldiers.', hint: '(-200 Gold, +15 Approval)', cost: { gold: 200 }, outcome: () => { meta_lore('Gold was given to soldiers\' families.'); meta_chronicleAdd('triumph', `Gold was distributed to soldiers' families in ${meta_yearStr()}.`); meta_notif('success','Families Supported','The home front is heartened.'); } },
            ],
        },

        // ====== ECONOMIC EVENTS (10) ======
        {
            id: 'event_meta_guild_formation',
            title: 'Guild Formation',
            description: 'The merchants and craftsmen of your capital seek to form guilds. They promise greater output — for a price in autonomy.',
            options: [
                { text: 'Charter the guilds.', hint: '(-50 Gold, +10 Income, -5 Authority)', cost: { gold: 50 }, outcome: () => { meta_lore('The guilds were chartered.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 10; meta_chronicleAdd('triumph', `The guilds were chartered in ${meta_yearStr()}.`); meta_notif('success','Guilds Chartered','The economy grows.'); } },
                { text: 'Forbid the guilds.', hint: '(+5 Authority, -5 Approval)', cost: {}, outcome: () => { meta_lore('The guilds were forbidden.'); meta_notif('warning','Guilds Forbidden','The merchants grumble.'); } },
            ],
        },
        {
            id: 'event_meta_banking_house',
            title: 'Banking House Offer',
            description: 'A foreign banking house offers to lend you gold — at a steep interest rate. The treasury could use the influx.',
            options: [
                { text: 'Take the loan.', hint: '(+500 Gold now, -25 Income/mo for 12 months)', cost: {}, outcome: () => { meta_lore('A banking loan was taken.'); gameState.gold += 500; gameState.monthlyExpensesModifiers = (gameState.monthlyExpensesModifiers || 0) + 25; meta_chronicleAdd('disaster', `The Crown took a banking loan in ${meta_yearStr()}.`); meta_notif('success','Loan Taken','The treasury fills — for now.'); } },
                { text: 'Refuse the offer.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The banking offer was refused.'); meta_notif('info','Loan Refused','The Crown stays solvent.'); } },
            ],
        },
        {
            id: 'event_meta_government_debt',
            title: 'Government Debt',
            description: 'The treasury is deep in debt. Your councilors propose drastic measures.',
            options: [
                { text: 'Raise taxes sharply.', hint: '(+15 Income/mo, -20 Approval)', cost: {}, outcome: () => { meta_lore('Taxes were raised to cover debt.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 15; gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) - 20, 0, 100); meta_notif('warning','Taxes Raised','The peasants groan.'); } },
                { text: 'Cut court expenses.', hint: '(-5 Income/mo, +10 Prestige, +5 Approval)', cost: {}, outcome: () => { meta_lore('Court expenses were cut.'); gameState.monthlyExpensesModifiers = (gameState.monthlyExpensesModifiers || 0) - 5; meta_notif('success','Austerity','The court tightens its belt.'); } },
            ],
        },
        {
            id: 'event_meta_trade_embargo',
            title: 'Trade Embargo',
            description: 'A rival realm has placed a trade embargo on your merchants. How do you respond?',
            options: [
                { text: 'Retaliate with your own embargo.', hint: '(-10 Income/mo, +10 Prestige)', cost: {}, outcome: () => { meta_lore('A retaliatory embargo was declared.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) - 10; meta_notif('warning','Retaliatory Embargo','Trade suffers on both sides.'); } },
                { text: 'Seek new markets elsewhere.', hint: '(-100 Gold, +5 Income/mo)', cost: { gold: 100 }, outcome: () => { meta_lore('New trade markets were sought.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 5; meta_notif('success','New Markets','New trade routes open.'); } },
            ],
        },
        {
            id: 'event_meta_smuggling',
            title: 'Smuggling Discovered',
            description: 'Your customs officials have uncovered a major smuggling ring operating in your ports.',
            options: [
                { text: 'Crack down harshly.', hint: '(+50 Gold, +5 Authority, -5 Approval)', cost: {}, outcome: () => { meta_lore('The smuggling ring was crushed.'); gameState.gold += 50; meta_notif('success','Smugglers Crushed','The Crown seizes their goods.'); } },
                { text: 'Quietly take a cut.', hint: '(+25 Gold/mo, -5 Prestige)', cost: {}, outcome: () => { meta_lore('The Crown took a cut of the smuggling.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 25; meta_notif('warning','Crown Complicit','The Crown is tainted.'); } },
            ],
        },
        {
            id: 'event_meta_black_market',
            title: 'Black Market',
            description: 'A thriving black market has emerged in the capital, selling stolen and forbidden goods.',
            options: [
                { text: 'Send in the guard to shut it down.', hint: '(-25 Gold, +10 Approval, +5 Authority)', cost: { gold: 25 }, outcome: () => { meta_lore('The black market was shut down.'); meta_notif('success','Market Shut','The black market is broken.'); } },
                { text: 'Turn a blind eye.', hint: '(+10 Gold/mo, -5 Authority)', cost: {}, outcome: () => { meta_lore('The black market was tolerated.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + 10; meta_notif('info','Market Tolerated','The trade continues.'); } },
            ],
        },
        {
            id: 'event_meta_economic_boom',
            title: 'Economic Boom',
            description: 'A surge in trade and good harvests have produced an unexpected economic boom!',
            options: [
                { text: 'Reinvest in the realm.', hint: '(+200 Gold, +10 Approval)', cost: {}, outcome: () => { meta_lore('The economic boom was reinvested.'); gameState.gold += 200; meta_chronicleAdd('triumph', `An economic boom enriched the realm in ${meta_yearStr()}.`); meta_notif('success','Economic Boom','The realm prospers.'); } },
                { text: 'Hoard the wealth.', hint: '(+400 Gold, -5 Approval)', cost: {}, outcome: () => { meta_lore('The boom wealth was hoarded.'); gameState.gold += 400; meta_notif('info','Wealth Hoarded','The treasury swells.'); } },
            ],
        },
        {
            id: 'event_meta_economic_crash',
            title: 'Economic Crash',
            description: 'A panic in the markets has caused a crash. Merchants are ruined; the treasury suffers.',
            options: [
                { text: 'Bail out the major merchants.', hint: '(-200 Gold, +5 Approval)', cost: { gold: 200 }, outcome: () => { meta_lore('The merchants were bailed out.'); meta_notif('success','Merchants Bailed Out','The market stabilizes.'); } },
                { text: 'Let the market sort itself.', hint: '(-15 Income/mo, +5 Prestige)', cost: {}, outcome: () => { meta_lore('The crash was allowed to run its course.'); gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) - 15; meta_chronicleAdd('disaster', `An economic crash struck in ${meta_yearStr()}.`); meta_notif('warning','Market Crash','The realm suffers.'); } },
            ],
        },
        {
            id: 'event_meta_population_migration',
            title: 'Population Migration',
            description: 'A wave of migrants has arrived at your borders, fleeing hardship in their homeland.',
            options: [
                { text: 'Welcome them.', hint: '(-100 Gold, +50 Manpower, +5 Approval)', cost: { gold: 100 }, outcome: () => { meta_lore('Migrants were welcomed.'); gameState.manpower = (gameState.manpower || 0) + 50; meta_chronicleAdd('triumph', `Migrants were welcomed into the realm in ${meta_yearStr()}.`); meta_notif('success','Migrants Welcomed','The realm grows.'); } },
                { text: 'Turn them away.', hint: '(+5 Prestige, -5 Approval)', cost: {}, outcome: () => { meta_lore('Migrants were turned away.'); meta_notif('warning','Migrants Refused','They wander elsewhere.'); } },
            ],
        },
        {
            id: 'event_meta_refugee_crisis',
            title: 'Refugee Crisis',
            description: 'War in a neighboring realm has sent a flood of refugees to your borders. They are starving and desperate.',
            options: [
                { text: 'Open the granaries.', hint: '(-200 Gold, +10 Approval, +25 Manpower)', cost: { gold: 200 }, outcome: () => { meta_lore('Refugees were fed and sheltered.'); gameState.manpower = (gameState.manpower || 0) + 25; meta_chronicleAdd('triumph', `Refugees were sheltered in ${meta_yearStr()}.`); meta_notif('success','Refugees Sheltered','The realm shows mercy.'); } },
                { text: 'Send them back.', hint: '(-10 Approval, +5 Prestige)', cost: {}, outcome: () => { meta_lore('Refugees were sent back.'); meta_chronicleAdd('disaster', `Refugees were turned away in ${meta_yearStr()}.`); meta_notif('warning','Refugees Refused','They return to war.'); } },
            ],
        },

        // ====== CHARACTER EVENTS (10) ======
        {
            id: 'event_meta_personal_journal',
            title: 'A Personal Journal',
            description: 'In a quiet hour, you take up the pen and write of your reign. What do you record?',
            options: [
                { text: 'A record of conquests and victories.', hint: '(+10 Prestige)', cost: {}, outcome: () => { meta_lore('A journal of conquests was written.'); meta_chronicleAdd('ruler', `${meta_rulerName()} recorded their conquests in a journal in ${meta_yearStr()}.`); meta_notif('info','Journal Written','Your deeds are recorded.'); } },
                { text: 'A meditation on rule and duty.', hint: '(+5 Prestige, +1 Learning)', cost: {}, outcome: () => { meta_lore('A meditation on rule was written.'); try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 1; } catch (e) {} meta_notif('success','Meditation Written','Wisdom is gained.'); } },
            ],
        },
        {
            id: 'event_meta_nicknames_earned',
            title: 'A Nickname Earned',
            description: 'The bards and the smallfolk have begun to call you by a new name. What have you done to earn it?',
            options: [
                { text: '"The Bold" — for your daring in battle.', hint: '(+10 Prestige, +1 Martial)', cost: {}, outcome: () => { meta_lore('The ruler earned the nickname "The Bold".'); try { gameData.characters.player.epithet = 'the Bold'; gameData.characters.player.stats.mar = (gameData.characters.player.stats.mar || 0) + 1; } catch (e) {} meta_chronicleAdd('ruler', `${meta_rulerName()} earned the epithet "the Bold" in ${meta_yearStr()}.`); meta_notif('success','Epithet Earned','You are known as "the Bold".'); } },
                { text: '"The Wise" — for your just rulings.', hint: '(+10 Prestige, +1 Learning)', cost: {}, outcome: () => { meta_lore('The ruler earned the nickname "The Wise".'); try { gameData.characters.player.epithet = 'the Wise'; gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 1; } catch (e) {} meta_chronicleAdd('ruler', `${meta_rulerName()} earned the epithet "the Wise" in ${meta_yearStr()}.`); meta_notif('success','Epithet Earned','You are known as "the Wise".'); } },
                { text: '"The Cunning" — for your intrigues.', hint: '(+10 Prestige, +1 Intrigue)', cost: {}, outcome: () => { meta_lore('The ruler earned the nickname "The Cunning".'); try { gameData.characters.player.epithet = 'the Cunning'; gameData.characters.player.stats.int = (gameData.characters.player.stats.int || 0) + 1; } catch (e) {} meta_chronicleAdd('ruler', `${meta_rulerName()} earned the epithet "the Cunning" in ${meta_yearStr()}.`); meta_notif('success','Epithet Earned','You are known as "the Cunning".'); } },
            ],
        },
        {
            id: 'event_meta_minor_promotion',
            title: 'A Minor Character Promoted',
            description: 'A minor courtier has shown great aptitude. Promoting them could earn their loyalty — and anger the older nobles.',
            options: [
                { text: 'Promote them.', hint: '(-25 Gold, +10 Courtier Opinion, -5 Vassal Opinion)', cost: { gold: 25 }, outcome: () => { meta_lore('A minor courtier was promoted.'); meta_notif('success','Courtier Promoted','The courtier is grateful.'); } },
                { text: 'Honor the established hierarchy.', hint: '(+5 Vassal Opinion)', cost: {}, outcome: () => { meta_lore('The courtier was passed over.'); meta_notif('info','Hierarchy Honored','The vassals are pleased.'); } },
            ],
        },
        {
            id: 'event_meta_random_soldier_hero',
            title: 'A Soldier Becomes a Hero',
            description: 'A common soldier in your army has performed a deed of astounding valor in battle. The men sing his name.',
            options: [
                { text: 'Knight him on the field.', hint: '(-50 Gold, +15 Prestige, +5 Approval)', cost: { gold: 50 }, outcome: () => { meta_lore('A common soldier was knighted for valor.'); meta_chronicleAdd('triumph', `A common soldier was knighted for valor in ${meta_yearStr()}.`); meta_notif('success','Soldier Knighted','A new hero is born.'); } },
                { text: 'Reward him with gold.', hint: '(-100 Gold, +10 Approval)', cost: { gold: 100 }, outcome: () => { meta_lore('A valorous soldier was rewarded with gold.'); meta_notif('success','Soldier Rewarded','The hero is enriched.'); } },
            ],
        },
        {
            id: 'event_meta_old_commander_retirement',
            title: 'An Old Commander Retires',
            description: 'A venerable commander, white-bearded and weary, asks to retire from service. He has served three kings.',
            options: [
                { text: 'Grant his request with honors.', hint: '(-50 Gold, +10 Prestige, +5 Approval)', cost: { gold: 50 }, outcome: () => { meta_lore('An old commander retired with honors.'); meta_chronicleAdd('triumph', `An aged commander retired with honors in ${meta_yearStr()}.`); meta_notif('success','Commander Retired','He goes in peace.'); } },
                { text: 'Beg him to serve one more year.', hint: '(+1 Martial, -5 Approval)', cost: {}, outcome: () => { meta_lore('The old commander was persuaded to stay.'); try { gameData.characters.player.stats.mar = (gameData.characters.player.stats.mar || 0) + 1; } catch (e) {} meta_notif('info','Commander Persuaded','He stays — for now.'); } },
            ],
        },
        {
            id: 'event_meta_young_prodigy',
            title: 'A Young Prodigy',
            description: 'A young noble has been brought to court, displaying remarkable talent in letters, numbers, and the arts.',
            options: [
                { text: 'Take them as a ward.', hint: '(-50 Gold, +5 Prestige, +1 Learning)', cost: { gold: 50 }, outcome: () => { meta_lore('A young prodigy was taken as a ward.'); try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 1; } catch (e) {} meta_notif('success','Ward Taken','The prodigy joins your court.'); } },
                { text: 'Send them to the university.', hint: '(-100 Gold, +5% Research)', cost: { gold: 100 }, outcome: () => { meta_lore('A prodigy was sent to the university.'); gameState.technology.researchModifier = (gameState.technology.researchModifier || 1) + 0.05; meta_notif('success','Prodigy Sent','The prodigy will study.'); } },
            ],
        },
        {
            id: 'event_meta_character_crisis',
            title: 'A Crisis of Conscience',
            description: 'In a quiet hour, you find yourself questioning the costs of your reign. Has it all been worth it?',
            options: [
                { text: 'Reaffirm your faith in the Crown.', hint: '(+5 Prestige, +1 Faith)', cost: {}, outcome: () => { meta_lore('The ruler reaffirmed their faith.'); gameState.religion.faithPower = meta_clamp((gameState.religion.faithPower || 0) + 5, 0, 100); meta_notif('success','Faith Reaffirmed','Your resolve is strengthened.'); } },
                { text: 'Pledge to rule more justly.', hint: '(+10 Approval, +1 Diplomacy)', cost: {}, outcome: () => { meta_lore('The ruler pledged to be more just.'); gameState.currentPeasantApproval = meta_clamp((gameState.currentPeasantApproval || 0) + 10, 0, 100); try { gameData.characters.player.stats.dip = (gameData.characters.player.stats.dip || 0) + 1; } catch (e) {} meta_notif('success','Pledge Made','The people are heartened.'); } },
            ],
        },
        {
            id: 'event_meta_midlife_crisis',
            title: 'A Midlife Crisis',
            description: 'You feel the weight of your years. The court whispers that you have grown weary and overly cautious.',
            options: [
                { text: 'Embark on a great hunt to prove your vigor.', hint: '(-75 Gold, +10 Prestige)', cost: { gold: 75 }, outcome: () => { meta_lore('The ruler went on a great hunt.'); meta_chronicleAdd('triumph', `${meta_rulerName()} went on a great hunt to dispel whispers of age in ${meta_yearStr()}.`); meta_notif('success','Great Hunt','The court is impressed.'); } },
                { text: 'Embrace the wisdom of age.', hint: '(+1 Learning, +5 Approval)', cost: {}, outcome: () => { meta_lore('The ruler embraced their age.'); try { gameData.characters.player.stats.lrn = (gameData.characters.player.stats.lrn || 0) + 1; } catch (e) {} meta_notif('info','Wisdom Embraced','The ruler grows in counsel.'); } },
            ],
        },
        {
            id: 'event_meta_religious_conversion',
            title: 'A Religious Conversion',
            description: 'A traveling holy man has preached to you of a different faith. His words have stirred something in your heart.',
            options: [
                { text: 'Convert to the new faith.', hint: '(+15 Faith, -20 Vassal Opinion, +5 Prestige)', cost: {}, outcome: () => { meta_lore('The ruler considered religious conversion.'); gameState.religion.faithPower = meta_clamp((gameState.religion.faithPower || 0) + 15, 0, 100); meta_chronicleAdd('ruler', `${meta_rulerName()} considered a religious conversion in ${meta_yearStr()}.`); meta_notif('warning','Conversion Considered','The court is unsettled.'); } },
                { text: 'Reject the new faith.', hint: '(+5 Vassal Opinion, +5 Faith)', cost: {}, outcome: () => { meta_lore('The ruler rejected the new faith.'); gameState.religion.faithPower = meta_clamp((gameState.religion.faithPower || 0) + 5, 0, 100); meta_notif('success','Faith Rejected','The court is pleased.'); } },
            ],
        },
        {
            id: 'event_meta_madness',
            title: 'A Touch of Madness',
            description: 'You have not slept in three nights. Visions plague your dreams. The court physician whispers of melancholia.',
            options: [
                { text: 'Rest and recover.', hint: '(-50 Gold, +1 month of inaction, +5 Approval)', cost: { gold: 50 }, outcome: () => { meta_lore('The ruler took rest to recover.'); meta_notif('info','Rest Taken','The ruler recovers.'); } },
                { text: 'Press on through it.', hint: '(-5 Approval, risk of worse)', cost: {}, outcome: () => { meta_lore('The ruler pressed on through their madness.'); meta_chronicleAdd('disaster', `Whispers of the ruler's madness spread in ${meta_yearStr()}.`); meta_notif('warning','Madness Persists','The court worries.'); } },
            ],
        },

        // ====== DIPLOMATIC ACTIONS (10) ======
        {
            id: 'event_meta_secret_treaty',
            title: 'A Secret Treaty',
            description: 'Envoys from a neighboring realm offer a secret treaty of mutual defense — unknown to your other allies.',
            options: [
                { text: 'Sign the secret treaty.', hint: '(-50 Gold, +10 Diplomatic Opinion, -5 Prestige)', cost: { gold: 50 }, outcome: () => { meta_lore('A secret treaty was signed.'); meta_chronicleAdd('triumph', `A secret treaty was signed in ${meta_yearStr()}.`); meta_notif('success','Treaty Signed','The alliance is secret.'); } },
                { text: 'Refuse; secrets breed betrayal.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The secret treaty was refused.'); meta_notif('info','Treaty Refused','You stay open and honest.'); } },
            ],
        },
        {
            id: 'event_meta_diplomatic_summit',
            title: 'A Diplomatic Summit',
            description: 'A summit of neighboring rulers has been called to discuss matters of mutual concern.',
            options: [
                { text: 'Attend in person.', hint: '(-100 Gold, +15 Prestige, +10 Diplomatic Opinion)', cost: { gold: 100 }, outcome: () => { meta_lore('The ruler attended a diplomatic summit.'); meta_chronicleAdd('triumph', `${meta_rulerName()} attended a diplomatic summit in ${meta_yearStr()}.`); meta_notif('success','Summit Attended','The realm gains prestige.'); } },
                { text: 'Send an envoy in your stead.', hint: '(-25 Gold, +5 Diplomatic Opinion)', cost: { gold: 25 }, outcome: () => { meta_lore('An envoy was sent to the summit.'); meta_notif('info','Envoy Sent','The realm is represented.'); } },
            ],
        },
        {
            id: 'event_meta_guarantee_independence',
            title: 'Guarantee of Independence',
            description: 'A small realm has asked for your guarantee of independence against a larger neighbor.',
            options: [
                { text: 'Grant the guarantee.', hint: '(-50 Gold, +15 Diplomatic Opinion, +10 Prestige)', cost: { gold: 50 }, outcome: () => { meta_lore('Independence was guaranteed.'); meta_chronicleAdd('triumph', `The Crown guaranteed the independence of a small realm in ${meta_yearStr()}.`); meta_notif('success','Guarantee Given','The small realm is grateful.'); } },
                { text: 'Decline; it is not your fight.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The guarantee was declined.'); meta_notif('info','Guarantee Declined','You stay out of it.'); } },
            ],
        },
        {
            id: 'event_meta_ultimatum',
            title: 'An Ultimatum',
            description: 'A rival realm has sent an ultimatum: cede border territory, or face war.',
            options: [
                { text: 'Accept the terms.', hint: '(-10 Prestige, avoids war)', cost: {}, outcome: () => { meta_lore('The ultimatum was accepted.'); meta_chronicleAdd('disaster', `The Crown yielded to an ultimatum in ${meta_yearStr()}.`); meta_notif('warning','Ultimatum Accepted','The realm bends.'); } },
                { text: 'Refuse and prepare for war.', hint: '(+15 Prestige, war likely)', cost: {}, outcome: () => { meta_lore('The ultimatum was refused.'); meta_chronicleAdd('war', `The Crown refused an ultimatum in ${meta_yearStr()}.`); meta_notif('warning','Ultimatum Refused','The realm prepares for war.'); } },
            ],
        },
        {
            id: 'event_meta_neutrality_agreement',
            title: 'A Neutrality Agreement',
            description: 'Two rival realms are at war. Both have asked you to remain neutral — for a price.',
            options: [
                { text: 'Accept neutrality payments from both.', hint: '(+100 Gold, +5 Diplomatic Opinion both)', cost: {}, outcome: () => { meta_lore('Neutrality payments were accepted.'); gameState.gold += 100; meta_chronicleAdd('triumph', `The Crown remained neutral in a foreign war in ${meta_yearStr()}.`); meta_notif('success','Neutrality Paid','The realm profits.'); } },
                { text: 'Side with one of them.', hint: '(+15 Prestige, -10 Opinion other)', cost: {}, outcome: () => { meta_lore('The Crown took a side.'); meta_notif('info','Side Taken','The realm chooses.'); } },
            ],
        },
        {
            id: 'event_meta_marriage_negotiations',
            title: 'Marriage Negotiations',
            description: 'A foreign ruler has proposed a marriage alliance. The terms are favorable, but the match is not.',
            options: [
                { text: 'Accept the match for the alliance.', hint: '(-50 Gold, +15 Diplomatic Opinion)', cost: { gold: 50 }, outcome: () => { meta_lore('A marriage alliance was accepted.'); meta_chronicleAdd('triumph', `A marriage alliance was arranged in ${meta_yearStr()}.`); meta_notif('success','Marriage Arranged','The alliance is sealed.'); } },
                { text: 'Decline; the match is unsuitable.', hint: '(+5 Prestige, -10 Diplomatic Opinion)', cost: {}, outcome: () => { meta_lore('The marriage proposal was declined.'); meta_notif('info','Marriage Declined','The proposal is refused.'); } },
            ],
        },
        {
            id: 'event_meta_diplomatic_hostages',
            title: 'Diplomatic Hostages',
            description: 'A rival realm has offered to exchange hostages as a guarantee of peace. Your heir would be one of them.',
            options: [
                { text: 'Exchange hostages.', hint: '(+10 Diplomatic Opinion, -5 Heir Opinion)', cost: {}, outcome: () => { meta_lore('Diplomatic hostages were exchanged.'); meta_chronicleAdd('triumph', `Hostages were exchanged as a peace guarantee in ${meta_yearStr()}.`); meta_notif('success','Hostages Exchanged','Peace is secured.'); } },
                { text: 'Refuse; your heir stays home.', hint: '(+5 Prestige, -5 Diplomatic Opinion)', cost: {}, outcome: () => { meta_lore('The hostage exchange was refused.'); meta_notif('info','Hostages Refused','Your heir is safe.'); } },
            ],
        },
        {
            id: 'event_meta_mediation',
            title: 'Mediation Offered',
            description: 'Two warring realms have asked you to mediate a peace between them.',
            options: [
                { text: 'Mediate the peace.', hint: '(-50 Gold, +15 Prestige, +10 Diplomatic Opinion both)', cost: { gold: 50 }, outcome: () => { meta_lore('The Crown mediated a peace.'); meta_chronicleAdd('triumph', `${meta_rulerName()} mediated a peace between warring realms in ${meta_yearStr()}.`); meta_notif('success','Peace Mediated','The realm gains prestige.'); } },
                { text: 'Decline; it is not your affair.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The mediation was declined.'); meta_notif('info','Mediation Declined','You stay out of it.'); } },
            ],
        },
        {
            id: 'event_meta_coalition_formation',
            title: 'A Coalition Forms',
            description: 'Several smaller realms have proposed a coalition against a growing power on your borders.',
            options: [
                { text: 'Join the coalition.', hint: '(-100 Gold, +10 Diplomatic Opinion coalition, +5 Prestige)', cost: { gold: 100 }, outcome: () => { meta_lore('The Crown joined a coalition.'); meta_chronicleAdd('triumph', `The Crown joined a coalition in ${meta_yearStr()}.`); meta_notif('success','Coalition Joined','The realm stands with allies.'); } },
                { text: 'Stay neutral.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('The coalition was declined.'); meta_notif('info','Coalition Declined','You stay uncommitted.'); } },
            ],
        },
        {
            id: 'event_meta_reputation_tracking',
            title: 'International Reputation',
            description: 'Your courtiers report that your reputation among the realms of the world has shifted.',
            options: [
                { text: 'Send gifts to improve it.', hint: '(-150 Gold, +10 Diplomatic Opinion)', cost: { gold: 150 }, outcome: () => { meta_lore('Gifts were sent to improve reputation.'); meta_notif('success','Gifts Sent','Your reputation improves.'); } },
                { text: 'Let your deeds speak for themselves.', hint: '(+5 Prestige)', cost: {}, outcome: () => { meta_lore('Reputation was left to the deeds.'); meta_notif('info','Deeds Speak','You let actions speak.'); } },
            ],
        },
    ];

    // ========================================================================
    // SECTION 11: CSS INJECTION
    // ========================================================================
    function meta_injectCSS() {
        safe(() => {
            if (document.getElementById('meta-css')) return;
            const css = `
            <style id="meta-css">
            .meta-project-list { display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:12px; margin: 10px 0; }
            .meta-project-card { background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: 6px; padding: 12px; }
            .meta-project-card.meta-project-active { border-color: #d4af37; box-shadow: 0 0 8px rgba(212,175,55,0.2); }
            .meta-project-card.meta-project-completed { border-color: #3a8a5a; background: rgba(58,138,90,0.08); }
            .meta-project-header { display:flex; align-items:center; gap:6px; margin-bottom:6px; }
            .meta-project-icon { font-size: 1.3em; color: var(--accent-color); }
            .meta-project-desc { color: var(--text-muted); font-size: 0.86em; margin-bottom:6px; }
            .meta-project-meta { font-size: 0.85em; margin-bottom:4px; }
            .meta-project-effect { font-size: 0.85em; color: #d4af37; margin-bottom:6px; }
            .meta-project-stats { font-size: 0.85em; color: var(--text-muted); margin: 4px 0; }
            .meta-project-progress { background: rgba(0,0,0,0.4); border-radius: 4px; height: 12px; margin: 6px 0; overflow: hidden; }
            .meta-project-progress-bar { background: linear-gradient(90deg, #d4af37, #f0e68c); height: 100%; transition: width 0.5s ease; }
            .meta-project-actions { display:flex; gap:6px; flex-wrap:wrap; margin-top:6px; }
            .meta-tag { font-size: 0.7em; padding: 2px 6px; border-radius: 3px; margin-left: 4px; }
            .meta-tag-rushed { background: #c43838; color: #fff; }
            .meta-tag-dlc { background: #7a4a8a; color: #fff; }
            .meta-tag-done { background: #3a8a5a; color: #fff; }

            .meta-chronicle-toolbar { display:flex; gap:6px; flex-wrap:wrap; margin: 10px 0; }
            .meta-chronicle-stats { font-size: 0.9em; margin-bottom: 8px; }
            .meta-chronicle-list { background: rgba(0,0,0,0.2); border: 1px solid var(--border-color); border-radius: 4px; padding: 8px; }
            .meta-chronicle-entry { padding: 6px 8px; border-bottom: 1px dashed rgba(255,255,255,0.1); font-size: 0.9em; line-height: 1.4; }
            .meta-chronicle-entry:last-child { border-bottom: none; }
            .meta-chronicle-date { color: var(--accent-color); font-weight: bold; margin-right: 6px; }
            .meta-chronicle-cat { font-size: 0.8em; opacity: 0.8; margin-right: 6px; text-transform: uppercase; }

            .meta-modal-overlay { position: fixed; top:0; left:0; right:0; bottom:0; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: center; z-index: 9999; }
            .meta-modal { background: var(--panel-bg, #2a2530); border: 2px solid var(--accent-color, #d4af37); border-radius: 8px; max-width: 700px; width: 90%; max-height: 85vh; overflow-y: auto; box-shadow: 0 0 30px rgba(0,0,0,0.6); }
            .meta-modal-header { display:flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid var(--border-color, #444); background: linear-gradient(180deg, rgba(212,175,55,0.08), transparent); }
            .meta-modal-header h3 { margin: 0; color: var(--accent-color, #d4af37); font-family: var(--font-heading, serif); }
            .meta-modal-close { background: none; border: none; color: var(--text-muted, #aaa); font-size: 1.6em; cursor: pointer; }
            .meta-modal-close:hover { color: #fff; }
            .meta-modal-body { padding: 16px 20px; }

            .meta-esp-section { background: rgba(0,0,0,0.2); border: 1px solid var(--border-color); border-radius: 4px; padding: 10px; margin: 6px 0; }
            .meta-esp-list { display:flex; flex-direction: column; gap: 6px; margin: 6px 0; }
            .meta-esp-row { display:flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.2); padding: 8px; border-radius: 4px; border: 1px solid var(--border-color); flex-wrap: wrap; }
            .meta-strength-bar { background: rgba(0,0,0,0.5); height: 8px; border-radius: 4px; overflow: hidden; margin: 4px 0; }
            .meta-strength-bar-fill { background: linear-gradient(90deg, #7a4a8a, #d4af37); height: 100%; transition: width 0.5s ease; }
            .meta-select { background: var(--bg-color, #1c1c2a); color: var(--text-color, #eee); border: 1px solid var(--border-color, #444); padding: 4px 8px; border-radius: 3px; }
            .meta-ops-grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 8px; }
            .meta-op-card { background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: 5px; padding: 10px; }

            .meta-court-grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; margin-top: 8px; }
            .meta-court-card { background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: 5px; padding: 10px; }
            .meta-court-name { font-weight: bold; color: var(--accent-color); margin-bottom: 4px; }
            .meta-court-desc { font-size: 0.85em; color: var(--text-muted); margin-bottom: 4px; }
            .meta-court-stat { font-size: 0.85em; margin-bottom: 4px; }
            .meta-court-filled { font-size: 0.85em; margin: 4px 0; }

            .meta-mt-grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; margin-top: 8px; }
            .meta-mt-card { background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: 5px; padding: 10px; }
            .meta-mt-card h4 { margin: 0 0 6px 0; color: var(--accent-color); font-size: 1em; }

            .meta-legacy-score { background: linear-gradient(135deg, rgba(212,175,55,0.15), rgba(212,175,55,0.05)); border: 1px solid #d4af37; padding: 14px; border-radius: 6px; text-align: center; font-size: 1.2em; margin: 10px 0; }
            .meta-legacy-summary { background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); padding: 10px; border-radius: 5px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }

            .meta-switch-row { display:flex; justify-content: space-between; align-items: center; padding: 8px; border-bottom: 1px dashed rgba(255,255,255,0.1); }
            .meta-switch-row:last-child { border-bottom: none; }

            .meta-menu-btn { position: fixed; top: 10px; right: 220px; z-index: 100; background: linear-gradient(135deg, #7a4a8a, #d4af37); color: #fff; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.9em; box-shadow: 0 2px 6px rgba(0,0,0,0.4); }
            .meta-menu-btn:hover { filter: brightness(1.15); }
            </style>`;
            document.head.insertAdjacentHTML('beforeend', css);
        }, 'inject CSS');
    }

    // ========================================================================
    // SECTION 12: HTML INJECTION (panels into existing tabs)
    // ========================================================================
    function meta_injectHTML() {
        safe(() => {
            // Court tab: add Great Projects + Court Positions + World Legacy panels
            const courtTab = document.getElementById('court-content');
            if (courtTab && !document.getElementById('meta-projects-panel')) {
                const div1 = document.createElement('div');
                div1.id = 'meta-projects-panel';
                courtTab.appendChild(div1);
                const div2 = document.createElement('div');
                div2.id = 'meta-court-positions-panel';
                courtTab.appendChild(div2);
            }

            // Dynasty tab: add Chronicle panel + World Legacy panel + Character Switch button
            const dynastyTab = document.getElementById('dynasty-content');
            if (dynastyTab && !document.getElementById('meta-chronicle-panel')) {
                const div = document.createElement('div');
                div.id = 'meta-chronicle-panel';
                dynastyTab.appendChild(div);
                const wl = document.createElement('div');
                wl.id = 'meta-world-legacy-panel';
                dynastyTab.appendChild(wl);
                // Add character switch + observer buttons
                const btnRow = document.createElement('div');
                btnRow.style.marginTop = '12px';
                btnRow.innerHTML = `
                    <button class="action-button" onclick="meta_openSwitchMenu()">Switch Character</button>
                    <button class="action-button" onclick="meta_openObserverPanel()">Observer Mode</button>
                `;
                dynastyTab.appendChild(btnRow);
            }

            // Intrigue tab: add Espionage + Military Traditions panels
            const intrigueTab = document.getElementById('intrigue-content');
            if (intrigueTab && !document.getElementById('meta-espionage-panel')) {
                const div = document.createElement('div');
                div.id = 'meta-espionage-panel';
                intrigueTab.appendChild(div);
                const mt = document.createElement('div');
                mt.id = 'meta-military-traditions-panel';
                intrigueTab.appendChild(mt);
            }

            // Add a top-right menu button for quick access
            if (!document.getElementById('meta-menu-btn')) {
                const btn = document.createElement('button');
                btn.id = 'meta-menu-btn';
                btn.className = 'meta-menu-btn';
                btn.innerHTML = 'Books';
                btn.title = 'Meta Systems: Chronicle, Observer, Switch Character';
                btn.onclick = () => {
                    // Open a quick menu
                    let m = document.getElementById('meta-quick-menu');
                    if (!m) {
                        m = document.createElement('div');
                        m.id = 'meta-quick-menu';
                        m.className = 'meta-modal-overlay';
                        m.innerHTML = `
                            <div class="meta-modal">
                                <div class="meta-modal-header">
                                    <h3>Meta Systems</h3>
                                    <button class="meta-modal-close" onclick="document.getElementById('meta-quick-menu').style.display='none'">×</button>
                                </div>
                                <div class="meta-modal-body">
                                    <p>Quick access to meta-systems.</p>
                                    <button class="action-button" onclick="document.getElementById('meta-quick-menu').style.display='none'; meta_openObserverPanel()">Observer Mode</button>
                                    <button class="action-button" onclick="document.getElementById('meta-quick-menu').style.display='none'; meta_openSwitchMenu()">Switch Character</button>
                                    <button class="action-button" onclick="document.getElementById('meta-quick-menu').style.display='none'; meta_exportChronicle()">Export Chronicle</button>
                                </div>
                            </div>`;
                        document.body.appendChild(m);
                    }
                    m.style.display = 'flex';
                };
                document.body.appendChild(btn);
            }
        }, 'inject HTML');
    }

    // ========================================================================
    // SECTION 13: HOOKS INSTALLATION
    // ========================================================================
    function meta_installHooks() {
        safe(() => {
            // Hook progressTime to process projects, chronicle auto-events, traditions
            if (typeof progressTime === 'function' && !progressTime._metaWrapped) {
                const orig = progressTime;
                const wrapped = function() {
                    const r = orig.apply(this, arguments);
                    safe(() => meta_processProjects(), 'progressTime projects');
                    safe(() => meta_checkRuinsDiscovery(), 'progressTime ruins');
                    safe(() => meta_checkGoldenAgeCycle(), 'progressTime golden age');
                    safe(() => meta_checkLostKingdoms(), 'progressTime lost kingdoms');
                    safe(() => meta_checkMutiny(), 'progressTime mutiny');
                    // Chronicle monthly observation
                    safe(() => {
                        if (meta_chance(8)) {
                            const obs = meta_pick([
                                `The realm of ${meta_realmName()} saw a quiet month under ${meta_rulerName()}.`,
                                `Trade flowed steadily through the markets of ${meta_realmName()}.`,
                                `The court of ${meta_rulerName()} held its usual audiences.`,
                                `A minor border incident was reported and resolved.`,
                                `The harvests continue apace across the realm.`,
                                `A visiting bard sang tales of old at the royal court.`,
                            ]);
                            meta_chronicleAdd('observation', obs, 1);
                        }
                    }, 'progressTime chronicle obs');
                    return r;
                };
                wrapped._metaWrapped = true;
                try { window.progressTime = wrapped; } catch (e) {}
                try { if (typeof progressTime !== 'undefined') progressTime = wrapped; } catch (e) {}
            }
        }, 'hook progressTime');

        safe(() => {
            // Hook buildSaveObject
            if (typeof buildSaveObject === 'function' && !buildSaveObject._metaWrapped) {
                const orig = buildSaveObject;
                const wrapped = function() {
                    const obj = orig.apply(this, arguments);
                    try {
                        obj.gameState = obj.gameState || (typeof gameState !== 'undefined' ? gameState : {});
                        // gameState already includes our new fields (greatProjects, chronicle, observer, etc.)
                    } catch (e) { WARN('buildSave wrap', e); }
                    return obj;
                };
                wrapped._metaWrapped = true;
                try { window.buildSaveObject = wrapped; } catch (e) {}
                try { if (typeof buildSaveObject !== 'undefined') buildSaveObject = wrapped; } catch (e) {}
            }
        }, 'hook buildSaveObject');

        safe(() => {
            // Hook applySaveObject to re-init state if missing
            if (typeof applySaveObject === 'function' && !applySaveObject._metaWrapped) {
                const orig = applySaveObject;
                const wrapped = function(obj) {
                    const r = orig.apply(this, arguments);
                    safe(() => {
                        meta_initState(); // ensure all fields exist
                        meta_renderProjectsPanel();
                        meta_renderChroniclePanel();
                        meta_renderEspionagePanel();
                        meta_renderCourtPositions();
                        meta_renderMilitaryTraditionsPanel();
                        meta_renderWorldLegacyPanel();
                    }, 'applySave re-render');
                    return r;
                };
                wrapped._metaWrapped = true;
                try { window.applySaveObject = wrapped; } catch (e) {}
                try { if (typeof applySaveObject !== 'undefined') applySaveObject = wrapped; } catch (e) {}
            }
        }, 'hook applySaveObject');

        safe(() => {
            // Hook populateAllUI to refresh our panels
            if (typeof populateAllUI === 'function' && !populateAllUI._metaWrapped) {
                const orig = populateAllUI;
                const wrapped = function() {
                    const r = orig.apply(this, arguments);
                    safe(() => {
                        meta_renderProjectsPanel();
                        meta_renderChroniclePanel();
                        meta_renderEspionagePanel();
                        meta_renderCourtPositions();
                        meta_renderMilitaryTraditionsPanel();
                        meta_renderWorldLegacyPanel();
                    }, 'populateAllUI meta refresh');
                    return r;
                };
                wrapped._metaWrapped = true;
                try { window.populateAllUI = wrapped; } catch (e) {}
                try { if (typeof populateAllUI !== 'undefined') populateAllUI = wrapped; } catch (e) {}
            }
        }, 'hook populateAllUI');

        // Hook succession to record in chronicle (if suc_applySuccession exists)
        safe(() => {
            if (typeof window.suc_applySuccession === 'function' && !window.suc_applySuccession._metaWrapped) {
                const orig = window.suc_applySuccession;
                const wrapped = function(heir, oldSummary) {
                    const r = orig.apply(this, arguments);
                    safe(() => {
                        try {
                            const oldName = oldSummary && oldSummary.name ? oldSummary.name : 'the old ruler';
                            const newName = heir && heir.name ? heir.name : 'the new ruler';
                            meta_chronicleRulerEnd(oldName, `Reign ended in ${meta_yearStr()}.`);
                            meta_chronicleRulerStart(newName);
                        } catch (e) {}
                    }, 'suc_applySuccession wrap');
                    return r;
                };
                wrapped._metaWrapped = true;
                window.suc_applySuccession = wrapped;
            }
        }, 'hook suc_applySuccession');

        // Hook addNotification to capture certain events into chronicle
        safe(() => {
            if (typeof addNotification === 'function' && !addNotification._metaWrapped) {
                const orig = addNotification;
                const wrapped = function(type, title, msg) {
                    const r = orig.apply(this, arguments);
                    safe(() => {
                        // Capture important notifications as chronicle entries
                        if (typeof gameState !== 'undefined' && gameState.chronicle) {
                            if (type === 'danger' && /war|invasion|rebellion|plague|famine|crisis/i.test(title)) {
                                meta_chronicleAdd('disaster', `${title}: ${msg}`, 3);
                            } else if (type === 'success' && /won|victory|completed|triumph|born|wedding|coronation/i.test(title)) {
                                meta_chronicleAdd('triumph', `${title}: ${msg}`, 3);
                            }
                        }
                    }, 'addNotification wrap');
                    return r;
                };
                wrapped._metaWrapped = true;
                try { window.addNotification = wrapped; } catch (e) {}
                try { if (typeof addNotification !== 'undefined') addNotification = wrapped; } catch (e) {}
            }
        }, 'hook addNotification');
    }

    // ========================================================================
    // SECTION 14: PUSH 100 CONTENT ITEMS INTO EXISTING ARRAYS
    // ========================================================================
    function meta_pushContent() {
        safe(() => {
            // Push 60 new events to randomEvents
            const events = (typeof randomEvents !== 'undefined') ? randomEvents : (typeof window.randomEvents !== 'undefined' ? window.randomEvents : null);
            if (Array.isArray(events)) {
                let added = 0;
                META_NEW_EVENTS.forEach(e => {
                    if (!events.find(x => x.id === e.id)) { events.push(e); added++; }
                });
                LOG('Added ' + added + ' new events to randomEvents. Total: ' + events.length);
                try { window.randomEvents = events; } catch (e) {}
            }
        }, 'push events');

        safe(() => {
            // Push 10 relics to IAQ_ITEMS
            let target = null;
            try { if (typeof IAQ_ITEMS !== 'undefined') target = IAQ_ITEMS; } catch (e) {}
            if (!target && window.iaq_items) target = window.iaq_items;
            if (target) {
                let added = 0;
                Object.entries(META_NEW_RELICS).forEach(([k, v]) => {
                    if (!target[k]) { target[k] = v; added++; }
                });
                LOG('Added ' + added + ' new relics to IAQ_ITEMS.');
                try { window.iaq_items = target; } catch (e) {}
            }
        }, 'push relics');
    }

    // ========================================================================
    // SECTION 15: INIT
    // ========================================================================
    function meta_init() {
        meta_injectCSS();
        meta_initState();
        meta_pushContent();
        meta_injectHTML();
        meta_installHooks();

        // Initial chronicle entry
        safe(() => {
            if (gameState.chronicle && gameState.chronicle.entries.length === 0) {
                meta_chronicleAdd('ruler', `In the year ${meta_yearStr()}, the chronicle of ${meta_realmName()} was begun. ${meta_rulerName()} sits upon the throne. May their deeds be remembered.`, 5);
            }
        }, 'initial chronicle');

        // Wire up observer auto-stop on page unload
        safe(() => {
            window.addEventListener('beforeunload', () => {
                try { if (gameState.observer && gameState.observer.intervalId) clearInterval(gameState.observer.intervalId); } catch (e) {}
            });
        }, 'beforeunload');

        // Expose public API
        window.meta_startProject = meta_startProject;
        window.meta_cancelProject = meta_cancelProject;
        window.meta_rushProject = meta_rushProject;
        window.meta_exportChronicle = meta_exportChronicle;
        window.meta_startObserver = meta_startObserver;
        window.meta_stopObserver = meta_stopObserver;
        window.meta_observerSetSpeed = meta_observerSetSpeed;
        window.meta_openObserverPanel = meta_openObserverPanel;
        window.meta_openSwitchMenu = meta_openSwitchMenu;
        window.meta_switchCharacter = meta_switchCharacter;
        window.meta_buildNetwork = meta_buildNetwork;
        window.meta_recruitAgent = meta_recruitAgent;
        window.meta_runOperation = meta_runOperation;
        window.meta_assignSpymaster = meta_assignSpymaster;
        window.meta_sweepSpies = meta_sweepSpies;
        window.meta_interrogateSpy = meta_interrogateSpy;
        window.meta_executeSpy = meta_executeSpy;
        window.meta_assignCourtPosition = meta_assignCourtPosition;
        window.meta_clearCourtPosition = meta_clearCourtPosition;
        window.meta_holdWarGames = meta_holdWarGames;
        window.meta_buildAcademy = meta_buildAcademy;
        window.meta_claimRuin = meta_claimRuin;
        window.meta_pressClaim = meta_pressClaim;
        window.meta_chronicleAdd = meta_chronicleAdd;
        window.meta_version = META_VERSION;
        window.__meta = {
            version: META_VERSION,
            GREAT_PROJECTS: META_GREAT_PROJECTS,
            OPERATIONS: META_OPERATIONS,
            AGENT_TYPES: META_AGENT_TYPES,
            COURT_POSITIONS: META_COURT_POSITIONS,
            RELICS: META_NEW_RELICS,
            EVENTS: META_NEW_EVENTS,
            addChronicle: meta_chronicleAdd,
            startProject: meta_startProject,
            startObserver: meta_startObserver,
            stopObserver: meta_stopObserver,
            switchCharacter: meta_switchCharacter,
        };

        LOG('Meta-systems module v' + META_VERSION + ' loaded: Great Projects (' + Object.keys(META_GREAT_PROJECTS).length + '), Chronicle, Observer Mode, Character Switching, Espionage (' + Object.keys(META_OPERATIONS).length + ' operations), Court Positions (' + META_COURT_POSITIONS.length + '), Military Traditions, World/Legacy, ' + META_NEW_EVENTS.length + ' new events, ' + Object.keys(META_NEW_RELICS).length + ' relics.');
    }

    // Run init when DOM is ready (or immediately if already ready)
    safe(() => {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => safe(meta_init, 'init'));
        } else {
            meta_init();
        }
        // Also re-init after a delay to catch late DOM updates from other modules
        setTimeout(() => safe(meta_init, 'late init'), 2000);
    }, 'init scheduling');
})();
