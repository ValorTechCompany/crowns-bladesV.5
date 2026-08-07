
    // ===================================================================
    // ===========  FACTION ORIGINS & VICTORY GOALS SYSTEM  ==============
    // ===================================================================
    // (Task 5-a) Adds:
    //   - Faction origin selection modal (shown before kingdom creation)
    //   - Per-origin starting bonuses & unique victory goals
    //   - Victory progress panel (in Dynasty tab)
    //   - Peaceful start (no wars/revolts/hostility)
    //   - Hooks into: initializeSetupScreens, finalizeSetupAndStartGame,
    //     progressTime, setupMainGameUI, applySaveObject
    // ===================================================================
    (function () {
        'use strict';

        // ----------  CSS INJECTION  ----------
        const __originStyle = document.createElement('style');
        __originStyle.textContent = `
            /* --- Origin Select Modal --- */
            #origin-select-modal { z-index: 1500; }
            #origin-select-modal .modal-content { max-width: 1100px; }
            .origin-cards-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
                gap: 14px;
                margin: 18px 0;
            }
            .origin-card {
                background: linear-gradient(160deg, var(--bg-color), var(--panel-bg));
                border: 2px solid var(--border-color);
                border-radius: 8px;
                padding: 14px;
                cursor: pointer;
                transition: transform 0.15s, border-color 0.2s, box-shadow 0.2s;
                position: relative;
                overflow: hidden;
            }
            .origin-card::before {
                content: '';
                position: absolute;
                top: 0; left: 0; right: 0;
                height: 4px;
                background: var(--origin-color, var(--accent-color));
            }
            .origin-card:hover {
                border-color: var(--accent-hover);
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(0,0,0,0.45);
            }
            .origin-card.selected {
                border-color: var(--accent-hover);
                background: linear-gradient(160deg, rgba(212,175,55,0.25), var(--panel-bg));
                box-shadow: 0 0 18px rgba(212,175,55,0.55);
            }
            .origin-card.selected::before { height: 6px; }
            .origin-card .origin-icon {
                font-size: 2.6em;
                line-height: 1;
                margin-bottom: 8px;
                color: var(--origin-color, var(--accent-color));
                text-shadow: 0 2px 6px rgba(0,0,0,0.6);
            }
            .origin-card h4 {
                font-family: var(--font-heading);
                color: var(--origin-color, var(--accent-color));
                font-size: 1.15em;
                margin-bottom: 4px;
            }
            .origin-card .origin-tagline {
                font-size: 0.82em;
                color: var(--text-muted);
                font-style: italic;
                margin-bottom: 8px;
            }
            .origin-card .origin-desc {
                font-size: 0.85em;
                color: var(--text-color);
                margin-bottom: 8px;
                line-height: 1.4;
            }
            .origin-card .origin-bonuses {
                font-size: 0.78em;
                color: var(--accent-hover);
                background: rgba(0,0,0,0.30);
                padding: 6px 8px;
                border-radius: 4px;
                border-left: 3px solid var(--origin-color, var(--accent-color));
            }
            .origin-card .origin-goal {
                font-size: 0.76em;
                color: var(--success-hover);
                margin-top: 6px;
            }
            .origin-confirm-row {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                margin-top: 10px;
                flex-wrap: wrap;
            }
            .origin-confirm-row .selected-summary {
                color: var(--text-muted);
                font-size: 0.92em;
                flex: 1 1 auto;
                min-width: 200px;
            }
            #origin-confirm-btn {
                padding: 12px 28px;
                background-color: var(--accent-color);
                color: var(--bg-color);
                border: none;
                border-radius: 4px;
                font-family: var(--font-heading);
                font-size: 1.05em;
                cursor: pointer;
                font-weight: bold;
            }
            #origin-confirm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
            #origin-skip-btn {
                padding: 8px 16px;
                background: transparent;
                color: var(--text-muted);
                border: 1px solid var(--border-color);
                border-radius: 4px;
                cursor: pointer;
                font-size: 0.85em;
            }
            #origin-skip-btn:hover { color: var(--accent-hover); border-color: var(--accent-hover); }
            .origin-custom-goal-picker {
                background: rgba(0,0,0,0.30);
                border: 1px dashed var(--accent-color);
                padding: 10px;
                border-radius: 4px;
                margin-top: 10px;
                display: none;
            }
            .origin-custom-goal-picker.active { display: block; }
            .origin-custom-goal-picker label {
                display: block;
                color: var(--text-muted);
                margin-bottom: 6px;
                font-size: 0.9em;
            }
            .origin-custom-goal-picker select {
                width: 100%;
                padding: 6px 10px;
                background: var(--bg-color);
                color: var(--text-color);
                border: 1px solid var(--border-color);
                border-radius: 3px;
            }

            /* --- Victory Progress Panel (Dynasty tab) --- */
            .victory-panel {
                background: linear-gradient(135deg, rgba(212,175,55,0.10), rgba(0,0,0,0.20));
                border: 2px solid var(--accent-color);
                border-radius: 8px;
                padding: 14px;
                margin: 14px 0;
            }
            .victory-panel h3 {
                color: var(--accent-color);
                font-family: var(--font-heading);
                margin-bottom: 8px;
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            .victory-panel .victory-origin-tag {
                font-size: 0.8em;
                color: var(--text-muted);
                font-weight: normal;
            }
            .victory-goal-row {
                background: rgba(0,0,0,0.30);
                border-left: 3px solid var(--accent-color);
                padding: 8px 10px;
                margin-bottom: 6px;
                border-radius: 4px;
            }
            .victory-goal-row.achieved {
                border-left-color: var(--success-color);
                background: rgba(76,174,76,0.15);
            }
            .victory-goal-row .goal-label {
                font-size: 0.9em;
                color: var(--text-color);
            }
            .victory-goal-row .goal-progress-bar {
                height: 8px;
                background: rgba(0,0,0,0.40);
                border-radius: 4px;
                overflow: hidden;
                margin: 5px 0 3px;
            }
            .victory-goal-row .goal-progress-fill {
                height: 100%;
                background: linear-gradient(90deg, var(--accent-color), var(--accent-hover));
                transition: width 0.3s;
            }
            .victory-goal-row.achieved .goal-progress-fill {
                background: linear-gradient(90deg, var(--success-color), var(--success-hover));
            }
            .victory-goal-row .goal-status {
                font-size: 0.78em;
                color: var(--text-muted);
                display: flex;
                justify-content: space-between;
            }
            .victory-actions {
                margin-top: 10px;
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
            }
            .victory-action-btn {
                padding: 6px 12px;
                background: var(--bg-color);
                color: var(--text-color);
                border: 1px solid var(--border-color);
                border-radius: 3px;
                cursor: pointer;
                font-size: 0.85em;
            }
            .victory-action-btn:hover:not(:disabled) {
                border-color: var(--accent-hover);
                color: var(--accent-hover);
            }
            .victory-action-btn:disabled { opacity: 0.45; cursor: not-allowed; }

            /* --- Victory Modal --- */
            #victory-modal-overlay .modal-content {
                max-width: 600px;
                border-color: var(--accent-color);
                text-align: center;
                background: radial-gradient(ellipse at top, var(--panel-bg), var(--bg-color));
            }
            #victory-modal-overlay h2 {
                color: var(--accent-color);
                font-family: var(--font-heading);
                font-size: 2.4em;
                text-shadow: 0 2px 12px rgba(212,175,55,0.5);
                margin-bottom: 8px;
            }
            #victory-modal-overlay .victory-icon {
                font-size: 4em;
                margin: 14px 0;
            }
            #victory-modal-overlay .victory-flavor {
                font-style: italic;
                color: var(--text-muted);
                margin: 14px 0;
                font-size: 1.05em;
            }
            #victory-modal-overlay button {
                margin-top: 14px;
                padding: 10px 24px;
                background: var(--accent-color);
                color: var(--bg-color);
                border: none;
                border-radius: 4px;
                font-family: var(--font-heading);
                font-size: 1em;
                cursor: pointer;
            }
        `;
        document.head.appendChild(__originStyle);

        // ----------  GAME STATE EXTENSIONS  ----------
        if (!gameState.factionOrigin) gameState.factionOrigin = null;
        if (!gameState.victory) {
            gameState.victory = {
                originId: null,
                achieved: false,
                achievedGoalId: null,
                customGoalId: null,
                stats: {
                    totalGoldEarned: 0,
                    rulersAssassinated: 0,
                    provincesCorrupted: 0,
                    tradeRoutesControlled: 0,
                    tradeRoutesTotal: 20
                },
                tradeRoutes: []
            };
        }

        // ----------  FACTION ORIGIN DEFINITIONS  ----------
        const FACTION_ORIGINS = {
            noble_house: {
                id: 'noble_house', name: 'Noble House', icon: '👑', color: '#d4af37',
                tagline: 'Traditional rulers with land and vassals.',
                description: 'A proud noble dynasty. You begin with abundant lands, loyal vassals, and high prestige.',
                startBonuses: { gold: 300, prestige: 500, manpower: 5000, retinues: 300, monthlyIncomeBonus: 5, vassalOpinion: 10 },
                bonusesText: '+300 Gold, +500 Prestige, +5000 Manpower, +300 Retinues, +5 Income/m, +10 Vassal Opinion',
                victoryGoals: ['control_provinces', 'reach_prestige'],
                victoryText: 'Control 15 provinces OR reach 5,000 prestige'
            },
            mercenary_company: {
                id: 'mercenary_company', name: 'Mercenary Company', icon: '⚔', color: '#c05050',
                tagline: 'Elite troops for hire. No land, just gold and steel.',
                description: 'A feared company of sellswords. You start with elite troops and earn gold from contracts, but hold no hereditary land.',
                startBonuses: { gold: 800, prestige: 100, manpower: 3000, retinues: 1500, monthlyIncomeBonus: 15, vassalOpinion: -10 },
                bonusesText: '+800 Gold, +1500 Elite Retinues, +15 Income/m (contracts), -10 Vassal Opinion',
                victoryGoals: ['earn_gold_total', 'win_battles'],
                victoryText: 'Earn 10,000 gold total OR win 20 battles'
            },
            merchant_guild: {
                id: 'merchant_guild', name: 'Merchant Guild', icon: '⚖', color: '#3a9a7a',
                tagline: 'Trade routes and ledgers. Gold can buy armies.',
                description: 'A wealthy guild of merchants controlling trade routes. You begin with vast gold and can purchase mercenary armies.',
                startBonuses: { gold: 2500, prestige: 200, manpower: 1000, retinues: 200, monthlyIncomeBonus: 30, vassalOpinion: 5, tradeRoutes: 4 },
                bonusesText: '+2500 Gold, +30 Income/m, +4 Trade Routes controlled',
                victoryGoals: ['control_trade_routes', 'reach_gold'],
                victoryText: 'Control 50% of trade routes OR reach 20,000 gold'
            },
            wanderer: {
                id: 'wanderer', name: 'Wanderer / Adventurer', icon: '🧭', color: '#7a9ac0',
                tagline: 'Nothing but freedom. Anything is possible.',
                description: 'A lone wanderer with nothing but your wits and freedom. No land, no vassals, but boundless opportunity.',
                startBonuses: { gold: 100, prestige: 0, manpower: 500, retinues: 100, monthlyIncomeBonus: 0 },
                bonusesText: 'Bare-bones: +100 Gold, +100 Retinues. Total freedom.',
                victoryGoals: ['become_ruler', 'reach_achievements'],
                victoryText: 'Become ruler of any realm OR unlock 20 achievements'
            },
            church_temple: {
                id: 'church_temple', name: 'Church / Temple', icon: '✚', color: '#f0e0a0',
                tagline: 'Faith is power. Lead the flock to glory.',
                description: 'A religious institution wielding spiritual authority. You begin with high Faith Power and devoted followers.',
                startBonuses: { gold: 400, prestige: 300, manpower: 2000, retinues: 100, monthlyIncomeBonus: 5, faithPower: 90, vassalOpinion: 5, generalOpinion: 10 },
                bonusesText: '+400 Gold, +300 Prestige, 90 Faith Power, +10 General Opinion',
                victoryGoals: ['convert_provinces', 'win_holy_wars'],
                victoryText: 'Convert 10 provinces OR win 3 holy wars'
            },
            dark_faction: {
                id: 'dark_faction', name: 'Dark Faction / Cult', icon: '☠', color: '#9a4ab0',
                tagline: 'Shadows and whispers. Power through fear.',
                description: 'A clandestine cult operating from the shadows. You gain bonuses to intrigue and can perform dark rituals.',
                startBonuses: { gold: 300, prestige: 100, manpower: 1000, retinues: 200, monthlyIncomeBonus: 0, plotPowerBonus: 15, plotDiscoveryBonus: 15, faithPower: 30, vassalOpinion: -5 },
                bonusesText: '+15 Plot Power, +15% Plot Discovery, Dark Rituals available',
                victoryGoals: ['assassinate_rulers', 'corrupt_provinces'],
                victoryText: 'Assassinate 5 rulers OR corrupt 10 provinces'
            },
            custom: {
                id: 'custom', name: 'Start Your Own', icon: '★', color: '#c0c0c0',
                tagline: 'Write your own legend.',
                description: 'A blank slate. Choose your bonuses and your victory goal from the available options.',
                startBonuses: { gold: 500, prestige: 200, manpower: 2000, retinues: 300, monthlyIncomeBonus: 5 },
                bonusesText: 'Balanced start. Pick your victory goal below.',
                victoryGoals: ['custom_pick'],
                victoryText: 'Pick any goal from the list below'
            }
        };

        // ----------  VICTORY GOAL DEFINITIONS  ----------
        const VICTORY_GOALS = {
            control_provinces:     { id: 'control_provinces',     text: 'Control 15 Provinces',                    target: 15,    getCurrent: () => countPlayerProvinces() },
            reach_prestige:        { id: 'reach_prestige',        text: 'Reach 5,000 Prestige',                    target: 5000,  getCurrent: () => gameState.prestige },
            earn_gold_total:       { id: 'earn_gold_total',       text: 'Earn 10,000 Gold (Lifetime)',             target: 10000, getCurrent: () => gameState.victory.stats.totalGoldEarned },
            win_battles:           { id: 'win_battles',           text: 'Win 20 Battles',                          target: 20,    getCurrent: () => (gameState.achievements.stats.battlesWon || 0) },
            control_trade_routes:  { id: 'control_trade_routes',  text: 'Control 50% of Trade Routes',             target: 0.5,   getCurrent: () => { const s = getTradeRouteStats(); return s.total > 0 ? s.controlled / s.total : 0; }, isPercent: true },
            reach_gold:            { id: 'reach_gold',            text: 'Reach 20,000 Gold',                       target: 20000, getCurrent: () => gameState.gold },
            become_ruler:          { id: 'become_ruler',          text: 'Become Ruler (Own 1+ Province)',          target: 1,     getCurrent: () => countPlayerProvinces() },
            reach_achievements:    { id: 'reach_achievements',    text: 'Unlock 20 Achievements',                  target: 20,    getCurrent: () => (gameState.achievements.unlocked ? gameState.achievements.unlocked.length : 0) },
            convert_provinces:     { id: 'convert_provinces',     text: 'Convert 10 Provinces',                    target: 10,    getCurrent: () => (gameState.religion.conversionsThisReign || 0) },
            win_holy_wars:         { id: 'win_holy_wars',         text: 'Win 3 Holy Wars',                         target: 3,     getCurrent: () => (gameState.achievements.stats.holyWarsWon || 0) },
            assassinate_rulers:    { id: 'assassinate_rulers',    text: 'Assassinate 5 Rulers',                    target: 5,     getCurrent: () => gameState.victory.stats.rulersAssassinated },
            corrupt_provinces:     { id: 'corrupt_provinces',     text: 'Corrupt 10 Provinces',                    target: 10,    getCurrent: () => gameState.victory.stats.provincesCorrupted }
        };

        // ----------  HELPER: count player-owned provinces  ----------
        function countPlayerProvinces() {
            if (typeof mapState === 'undefined' || !mapState.provinces) return 0;
            return mapState.provinces.filter(p => p.owner === 'player').length;
        }

        // ----------  SYNTHETIC TRADE ROUTES  ----------
        function generateTradeRoutes() {
            if (typeof mapState === 'undefined' || !mapState.provinces || !mapState.provinces.length) return;
            const candidates = mapState.provinces.slice();
            const total = 20;
            const step = Math.max(1, Math.floor(candidates.length / total));
            gameState.victory.tradeRoutes = [];
            for (let i = 0; i < candidates.length && gameState.victory.tradeRoutes.length < total; i += step) {
                const prov = candidates[i];
                gameState.victory.tradeRoutes.push({
                    id: `tr_${gameState.victory.tradeRoutes.length + 1}`,
                    provinceId: prov.id,
                    owner: prov.owner
                });
            }
            gameState.victory.stats.tradeRoutesTotal = gameState.victory.tradeRoutes.length;
        }

        function syncTradeRouteOwners() {
            if (!gameState.victory.tradeRoutes || !mapState || !mapState.provinces) return;
            gameState.victory.tradeRoutes.forEach(tr => {
                const prov = mapState.provinces.find(p => p.id === tr.provinceId);
                if (prov) tr.owner = prov.owner;
            });
        }

        function getTradeRouteStats() {
            if (!gameState.victory.tradeRoutes || !gameState.victory.tradeRoutes.length) {
                return { controlled: 0, total: 0 };
            }
            syncTradeRouteOwners();
            const controlled = gameState.victory.tradeRoutes.filter(tr => tr.owner === 'player').length;
            return { controlled, total: gameState.victory.tradeRoutes.length };
        }

        // ----------  ORIGIN SELECT MODAL  ----------
        function buildOriginSelectModal() {
            if (document.getElementById('origin-select-modal')) return;
            const modal = document.createElement('div');
            modal.className = 'modal-overlay creator-modal';
            modal.id = 'origin-select-modal';
            modal.style.display = 'none';
            modal.innerHTML = `
                <div class="modal-content">
                    <h2>Choose Your Faction Origin</h2>
                    <p style="color: var(--text-muted); margin-bottom: 10px;">
                        Before founding your kingdom, decide what kind of power you wield. Each origin grants unique starting bonuses and a unique path to victory.
                    </p>
                    <div class="origin-cards-grid" id="origin-cards-grid"></div>
                    <div class="origin-custom-goal-picker" id="origin-custom-goal-picker">
                        <label for="origin-custom-goal-select">Choose your victory goal:</label>
                        <select id="origin-custom-goal-select"></select>
                    </div>
                    <div class="origin-confirm-row">
                        <button id="origin-skip-btn" type="button">Skip (use default)</button>
                        <div class="selected-summary" id="origin-selected-summary">No origin selected.</div>
                        <button id="origin-confirm-btn" type="button" disabled>Proceed to Kingdom Creation</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('origin-confirm-btn').addEventListener('click', function () {
                try { confirmOrigin(); } catch (e) { console.warn('Origin confirm error:', e); }
            });
            document.getElementById('origin-skip-btn').addEventListener('click', function () {
                try {
                    selectOrigin('noble_house');
                    confirmOrigin();
                } catch (e) { console.warn('Origin skip error:', e); }
            });

            renderOriginCards();

            const sel = document.getElementById('origin-custom-goal-select');
            Object.values(VICTORY_GOALS).forEach(g => {
                const opt = document.createElement('option');
                opt.value = g.id;
                opt.textContent = g.text;
                sel.appendChild(opt);
            });
            sel.addEventListener('change', function () {
                gameState.victory.customGoalId = this.value;
            });
        }

        function renderOriginCards() {
            const grid = document.getElementById('origin-cards-grid');
            if (!grid) return;
            grid.innerHTML = '';
            Object.values(FACTION_ORIGINS).forEach(origin => {
                const card = document.createElement('div');
                card.className = 'origin-card';
                card.dataset.id = origin.id;
                card.style.setProperty('--origin-color', origin.color);
                card.innerHTML = `
                    <div class="origin-icon">${origin.icon}</div>
                    <h4>${origin.name}</h4>
                    <div class="origin-tagline">${origin.tagline}</div>
                    <div class="origin-desc">${origin.description}</div>
                    <div class="origin-bonuses"><strong>Start:</strong> ${origin.bonusesText}</div>
                    <div class="origin-goal"><strong>Victory:</strong> ${origin.victoryText}</div>
                `;
                card.addEventListener('click', function () { selectOrigin(origin.id); });
                grid.appendChild(card);
            });
        }

        let _selectedOriginId = null;

        function showOriginSelect() {
            buildOriginSelectModal();
            buildVictoryModal();
            _selectedOriginId = null;
            gameState.factionOrigin = null;
            gameState.victory.originId = null;
            gameState.victory.achieved = false;
            gameState.victory.achievedGoalId = null;
            const cards = document.querySelectorAll('.origin-card');
            if (cards) cards.forEach(c => c.classList.remove('selected'));
            const picker = document.getElementById('origin-custom-goal-picker');
            if (picker) picker.classList.remove('active');
            const summary = document.getElementById('origin-selected-summary');
            if (summary) summary.textContent = 'No origin selected.';
            const confirmBtn = document.getElementById('origin-confirm-btn');
            if (confirmBtn) confirmBtn.disabled = true;
            if (typeof uiElements !== 'undefined' && uiElements.kingdomCreateModal) {
                uiElements.kingdomCreateModal.style.display = 'none';
            }
            const om = document.getElementById('origin-select-modal');
            if (om) om.style.display = 'flex';
        }

        function selectOrigin(originId) {
            const origin = FACTION_ORIGINS[originId];
            if (!origin) return;
            _selectedOriginId = originId;
            document.querySelectorAll('.origin-card').forEach(c => {
                c.classList.toggle('selected', c.dataset.id === originId);
            });
            const picker = document.getElementById('origin-custom-goal-picker');
            if (originId === 'custom') {
                if (picker) picker.classList.add('active');
                const sel = document.getElementById('origin-custom-goal-select');
                gameState.victory.customGoalId = (sel && sel.value) || 'control_provinces';
            } else {
                if (picker) picker.classList.remove('active');
            }
            const summary = document.getElementById('origin-selected-summary');
            if (summary) summary.innerHTML =
                `<strong style="color:${origin.color};">${origin.icon} ${origin.name}</strong> &mdash; ${origin.tagline}`;
            const confirmBtn = document.getElementById('origin-confirm-btn');
            if (confirmBtn) confirmBtn.disabled = false;
        }

        function confirmOrigin() {
            if (!_selectedOriginId) return;
            const origin = FACTION_ORIGINS[_selectedOriginId];
            if (!origin) return;
            gameState.factionOrigin = origin.id;
            gameState.victory.originId = origin.id;
            if (origin.id === 'custom' && !gameState.victory.customGoalId) {
                const sel = document.getElementById('origin-custom-goal-select');
                gameState.victory.customGoalId = (sel && sel.value) || 'control_provinces';
            }
            const om = document.getElementById('origin-select-modal');
            if (om) om.style.display = 'none';
            if (typeof uiElements !== 'undefined' && uiElements.kingdomCreateModal) {
                uiElements.kingdomCreateModal.style.display = 'flex';
            }
            try { if (typeof addLoreEntry === 'function') addLoreEntry(`The legend begins as a ${origin.name}.`); } catch (e) {}
        }

        // ----------  APPLY ORIGIN BONUSES  ----------
        function applyFactionOriginBonuses() {
            if (!gameState.factionOrigin) return;
            const origin = FACTION_ORIGINS[gameState.factionOrigin];
            if (!origin || !origin.startBonuses) return;
            const b = origin.startBonuses;
            if (b.gold)               gameState.gold = (gameState.gold || 0) + b.gold;
            if (b.prestige)           gameState.prestige = (gameState.prestige || 0) + b.prestige;
            if (b.manpower)           gameState.manpower = (gameState.manpower || 0) + b.manpower;
            if (b.retinues)           gameState.retinues = (gameState.retinues || 0) + b.retinues;
            if (b.monthlyIncomeBonus) gameState.monthlyIncomeBase = (gameState.monthlyIncomeBase || 0) + b.monthlyIncomeBonus;
            if (b.faithPower)         gameState.religion.faithPower = Math.max(0, Math.min(100, (gameState.religion.faithPower || 0) + b.faithPower));
            if (b.plotPowerBonus)     gameState.plotPower = (gameState.plotPower || 0) + b.plotPowerBonus;
            if (b.plotDiscoveryBonus) gameState.plotDiscoveryChance = (gameState.plotDiscoveryChance || 0) + b.plotDiscoveryBonus;

            if (b.vassalOpinion) {
                gameData.vassals.forEach(vid => {
                    if (gameData.characters[vid] && gameData.characters[vid].opinion !== null) {
                        updateCharacterOpinion(vid, b.vassalOpinion, `${origin.name} origin`);
                    }
                });
            }
            if (b.generalOpinion) {
                Object.keys(gameData.characters).forEach(cid => {
                    if (cid !== 'player' && gameData.characters[cid] && gameData.characters[cid].opinion !== null) {
                        updateCharacterOpinion(cid, b.generalOpinion, `${origin.name} origin`);
                    }
                });
            }

            // Merchant Guild: mark first N trade-route provinces as player-owned so they count toward control
            if (b.tradeRoutes && gameState.victory.tradeRoutes && gameState.victory.tradeRoutes.length > 0) {
                if (typeof mapState !== 'undefined' && mapState.provinces) {
                    for (let i = 0; i < Math.min(b.tradeRoutes, gameState.victory.tradeRoutes.length); i++) {
                        const tr = gameState.victory.tradeRoutes[i];
                        const prov = mapState.provinces.find(p => p.id === tr.provinceId);
                        if (prov) prov.owner = 'player';
                    }
                }
            }

            try { if (typeof addLoreEntry === 'function') addLoreEntry(`Origin bonuses applied: ${origin.bonusesText}`); } catch (e) {}
            try { if (typeof updateResourceDisplay === 'function') updateResourceDisplay(); } catch (e) {}
            try { if (typeof addNotification === 'function') addNotification('success', 'Origin Bonuses Applied', `${origin.name}: ${origin.bonusesText}`); } catch (e) {}
        }

        // ----------  PEACEFUL START  ----------
        function ensurePeacefulStart() {
            try {
                // 1. Remove all starting wars
                if (gameData && gameData.wars) {
                    Object.keys(gameData.wars).forEach(warId => {
                        if (gameData.wars[warId]) {
                            gameData.wars[warId].active = false;
                            gameData.wars[warId].score = 0;
                        }
                    });
                    if (gameData.wars['peasant_revolt']) gameData.wars['peasant_revolt'].active = false;
                }

                // 2. Set all character opinions to minimum +20 (friendly)
                if (gameData && gameData.characters) {
                    Object.keys(gameData.characters).forEach(cid => {
                        const c = gameData.characters[cid];
                        if (c && c.opinion !== null && c.opinion !== undefined) {
                            if (c.opinion < 20) c.opinion = 20;
                        }
                    });
                }

                // 3. Set all diplomacy relations to minimum +10
                if (gameData && gameData.diplomacy) {
                    Object.keys(gameData.diplomacy).forEach(rid => {
                        const r = gameData.diplomacy[rid];
                        if (r && typeof r.relationValue === 'number') {
                            if (r.relationValue < 10) {
                                r.relationValue = 10;
                                r.opinionClass = getOpinionClass(10);
                                r.status = 'Neutral';
                            }
                            if (r.atWar) r.atWar = false;
                        }
                    });
                }

                // 4. Disable "rebel" factions (peasant rebellion, etc.)
                if (gameData && gameData.factions) {
                    Object.keys(gameData.factions).forEach(fid => {
                        const f = gameData.factions[fid];
                        if (fid === 'rebel_peasant' || fid.indexOf('rebel') === 0 ||
                            (f && f.id && String(f.id).indexOf('rebel') === 0)) {
                            f.hidden = true;
                            f.strength = 0;
                            f.ultimatumSent = false;
                        }
                    });
                    if (gameData.factions['rebel_peasant']) {
                        gameData.factions['rebel_peasant'].hidden = true;
                        gameData.factions['rebel_peasant'].strength = 0;
                    }
                }

                // 5. No peasant revolt pressure
                if (gameState) {
                    gameState.currentPeasantApproval = Math.max(60, gameState.currentPeasantApproval || 0);
                    gameState.lowApprovalTurns = 0;
                }

                try { if (typeof addLoreEntry === 'function') addLoreEntry('A peaceful dawn breaks over the realm — no wars, no revolts, no enmities.'); } catch (e) {}
                try { if (typeof addNotification === 'function') addNotification('success', 'Peaceful Start', 'All factions begin neutral or friendly. No wars, no revolts.'); } catch (e) {}
            } catch (e) {
                console.warn('ensurePeacefulStart error:', e);
            }
        }

        // ----------  VICTORY PROGRESS SYNC  ----------
        function syncVictoryStats() {
            try {
                syncTradeRouteOwners();
                const trStats = getTradeRouteStats();
                gameState.victory.stats.tradeRoutesControlled = trStats.controlled;
                gameState.victory.stats.tradeRoutesTotal = trStats.total;
            } catch (e) { console.warn('syncVictoryStats error:', e); }
        }

        // ----------  CHECK VICTORY  ----------
        function checkVictory() {
            if (gameState.victory.achieved) return;
            if (!gameState.victory.originId) return;
            const origin = FACTION_ORIGINS[gameState.victory.originId];
            if (!origin) return;

            let goalIds = origin.victoryGoals.slice();
            if (origin.id === 'custom') {
                goalIds = [gameState.victory.customGoalId || 'control_provinces'];
            }

            for (const goalId of goalIds) {
                const goal = VICTORY_GOALS[goalId];
                if (!goal) continue;
                try {
                    const current = goal.getCurrent();
                    if (current >= goal.target) {
                        gameState.victory.achieved = true;
                        gameState.victory.achievedGoalId = goalId;
                        showVictoryModal(goal);
                        return;
                    }
                } catch (e) { console.warn(`Victory goal check error for ${goalId}:`, e); }
            }
        }

        function buildVictoryModal() {
            if (document.getElementById('victory-modal-overlay')) return;
            const modal = document.createElement('div');
            modal.className = 'modal-overlay';
            modal.id = 'victory-modal-overlay';
            modal.style.display = 'none';
            modal.innerHTML = `
                <div class="modal-content">
                    <h2>VICTORY!</h2>
                    <div class="victory-icon">🏆</div>
                    <p style="font-size:1.1em; color: var(--accent-hover);"><strong>Goal Achieved:</strong> <span class="victory-goal-achieved"></span></p>
                    <p class="victory-flavor"></p>
                    <button type="button" onclick="document.getElementById('victory-modal-overlay').style.display='none';">Continue Your Legend</button>
                </div>
            `;
            document.body.appendChild(modal);
        }

        function showVictoryModal(goal) {
            try {
                const origin = FACTION_ORIGINS[gameState.victory.originId];
                const modal = document.getElementById('victory-modal-overlay');
                if (!modal) return;
                const flavor = origin ? `${origin.icon} ${origin.name} — Victory achieved!` : 'Victory achieved!';
                const goalSpan = modal.querySelector('.victory-goal-achieved');
                const flavorP = modal.querySelector('.victory-flavor');
                if (goalSpan) goalSpan.textContent = goal.text;
                if (flavorP) flavorP.textContent = flavor + ' Your reign shall be remembered in song and legend.';
                modal.style.display = 'flex';
                try { if (typeof addLoreEntry === 'function') addLoreEntry(`VICTORY: ${goal.text} achieved!`); } catch (e) {}
                try { if (typeof addNotification === 'function') addNotification('success', 'VICTORY!', `${goal.text}. Your legend is complete.`); } catch (e) {}
            } catch (e) { console.warn('showVictoryModal error:', e); }
        }

        // ----------  GET VICTORY PROGRESS (UI data)  ----------
        function getVictoryProgress() {
            if (!gameState.victory.originId) return null;
            const origin = FACTION_ORIGINS[gameState.victory.originId];
            if (!origin) return null;
            let goalIds = origin.victoryGoals.slice();
            if (origin.id === 'custom') {
                goalIds = [gameState.victory.customGoalId || 'control_provinces'];
            }
            return {
                origin: origin,
                goals: goalIds.map(gid => {
                    const goal = VICTORY_GOALS[gid];
                    if (!goal) return null;
                    const current = goal.getCurrent();
                    const pct = goal.isPercent
                        ? Math.min(100, current * 100)
                        : Math.min(100, (current / goal.target) * 100);
                    return {
                        id: goal.id,
                        text: goal.text,
                        current: goal.isPercent ? `${(current * 100).toFixed(0)}%` : Math.floor(current),
                        target: goal.isPercent ? `${(goal.target * 100).toFixed(0)}%` : goal.target,
                        percent: pct,
                        achieved: current >= goal.target
                    };
                }).filter(Boolean),
                achieved: gameState.victory.achieved
            };
        }

        // ----------  VICTORY PANEL INJECTION & POPULATION  ----------
        function injectVictoryPanel() {
            const dyn = document.getElementById('dynasty-content');
            if (!dyn) return;
            if (document.getElementById('victory-progress-panel')) return;
            const panel = document.createElement('div');
            panel.className = 'victory-panel';
            panel.id = 'victory-progress-panel';
            panel.innerHTML = `
                <h3><span id="victory-origin-icon">★</span> Victory Progress <span class="victory-origin-tag" id="victory-origin-name">(No origin selected)</span></h3>
                <div id="victory-goals-container"></div>
                <div class="victory-actions" id="victory-actions-container"></div>
            `;
            const h2 = dyn.querySelector('h2');
            if (h2 && h2.nextSibling) {
                dyn.insertBefore(panel, h2.nextSibling);
            } else {
                dyn.insertBefore(panel, dyn.firstChild);
            }
        }

        function populateVictoryPanel() {
            const panel = document.getElementById('victory-progress-panel');
            if (!panel) return;
            const progress = getVictoryProgress();
            const iconEl = document.getElementById('victory-origin-icon');
            const nameEl = document.getElementById('victory-origin-name');
            const goalsEl = document.getElementById('victory-goals-container');
            const actionsEl = document.getElementById('victory-actions-container');

            if (!progress) {
                if (iconEl) { iconEl.textContent = '★'; iconEl.style.color = ''; }
                if (nameEl) nameEl.textContent = '(Choose origin at game start)';
                if (goalsEl) goalsEl.innerHTML = '<div style="color:var(--text-muted); font-style:italic; font-size:0.88em;">No faction origin selected. Start a new game to choose one.</div>';
                if (actionsEl) actionsEl.innerHTML = '';
                return;
            }

            if (iconEl) { iconEl.textContent = progress.origin.icon; iconEl.style.color = progress.origin.color; }
            if (nameEl) nameEl.innerHTML = `<strong style="color:${progress.origin.color};">${progress.origin.name}</strong>`;

            if (goalsEl) {
                goalsEl.innerHTML = progress.goals.map(g => {
                    const cls = g.achieved ? 'victory-goal-row achieved' : 'victory-goal-row';
                    return `<div class="${cls}">
                        <div class="goal-label">${g.achieved ? '✓ ' : ''}${g.text}</div>
                        <div class="goal-progress-bar"><div class="goal-progress-fill" style="width:${g.percent.toFixed(1)}%;"></div></div>
                        <div class="goal-status"><span>Progress: ${g.current} / ${g.target}</span><span>${g.percent.toFixed(1)}%</span></div>
                    </div>`;
                }).join('');
            }

            if (actionsEl) {
                actionsEl.innerHTML = '';
                if (progress.origin.id === 'dark_faction') {
                    actionsEl.innerHTML = `
                        <button class="victory-action-btn" id="dark-assassinate-btn" type="button">🗡 Assassinate Ruler (50 PP, 100g)</button>
                        <button class="victory-action-btn" id="dark-corrupt-btn" type="button">☠ Corrupt Province (30 PP, 50g)</button>
                    `;
                    const aBtn = document.getElementById('dark-assassinate-btn');
                    const cBtn = document.getElementById('dark-corrupt-btn');
                    if (aBtn) aBtn.addEventListener('click', function () { performDarkRitual('assassinate'); });
                    if (cBtn) cBtn.addEventListener('click', function () { performDarkRitual('corrupt'); });
                } else if (progress.origin.id === 'church_temple') {
                    actionsEl.innerHTML = `
                        <button class="victory-action-btn" id="church-convert-btn" type="button">✚ Convert Province (100g, 25p)</button>
                        <button class="victory-action-btn" id="church-holywar-btn" type="button">⚔ Call Holy War (200p, 60 Faith)</button>
                    `;
                    const convBtn = document.getElementById('church-convert-btn');
                    const hwBtn = document.getElementById('church-holywar-btn');
                    if (convBtn) convBtn.addEventListener('click', function () {
                        try { if (typeof religionAction === 'function') religionAction('convert'); populateVictoryPanel(); } catch (e) {}
                    });
                    if (hwBtn) hwBtn.addEventListener('click', function () {
                        try { if (typeof religionAction === 'function') religionAction('call_holy_war'); populateVictoryPanel(); } catch (e) {}
                    });
                } else if (progress.origin.id === 'mercenary_company') {
                    actionsEl.innerHTML = `
                        <button class="victory-action-btn" id="merc-contract-btn" type="button">📜 Sign Mercenary Contract (+150g)</button>
                    `;
                    const mBtn = document.getElementById('merc-contract-btn');
                    if (mBtn) mBtn.addEventListener('click', function () { signMercenaryContract(); });
                } else if (progress.origin.id === 'merchant_guild') {
                    actionsEl.innerHTML = `
                        <button class="victory-action-btn" id="guild-buy-army-btn" type="button">💰 Buy Mercenary Army (500g)</button>
                    `;
                    const gBtn = document.getElementById('guild-buy-army-btn');
                    if (gBtn) gBtn.addEventListener('click', function () { buyMercenaryArmy(); });
                }
            }
        }

        // ----------  ORIGIN-SPECIFIC ACTIONS  ----------
        function performDarkRitual(type) {
            try {
                if (type === 'assassinate') {
                    if (gameState.plotPower < 50) { if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Plot Power', 'Need 50+ plot power.'); return; }
                    if (gameState.gold < 100)     { if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Gold', 'Need 100g.'); return; }
                    updatePlayerResource('gold', -100, false);
                    gameState.plotPower -= 50;
                    const success = Math.random() < 0.7;
                    if (success) {
                        gameState.victory.stats.rulersAssassinated++;
                        if (typeof addNotification === 'function') addNotification('success', 'Assassination Successful', 'A rival ruler has been eliminated in the shadows.');
                        if (typeof addLoreEntry === 'function') addLoreEntry('A rival ruler met an untimely end at the hands of the cult.');
                    } else {
                        if (typeof addNotification === 'function') addNotification('warning', 'Assassination Failed', 'The plot was uncovered, but no trail leads back to you.');
                    }
                } else if (type === 'corrupt') {
                    if (gameState.plotPower < 30) { if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Plot Power', 'Need 30+ plot power.'); return; }
                    if (gameState.gold < 50)      { if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Gold', 'Need 50g.'); return; }
                    updatePlayerResource('gold', -50, false);
                    gameState.plotPower -= 30;
                    gameState.victory.stats.provincesCorrupted++;
                    if (typeof addNotification === 'function') addNotification('success', 'Province Corrupted', 'A province falls under your dark influence.');
                    if (typeof addLoreEntry === 'function') addLoreEntry('Whispers of the cult spread through a neighboring province.');
                }
                if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
                populateVictoryPanel();
                checkVictory();
            } catch (e) { console.warn('Dark ritual error:', e); }
        }

        function signMercenaryContract() {
            try {
                if (gameState.gold < 50) { if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Gold', 'Need 50g to seal the contract.'); return; }
                updatePlayerResource('gold', -50, false);
                updatePlayerResource('gold', 200, false);
                gameState.victory.stats.totalGoldEarned += 150;
                if (typeof addNotification === 'function') addNotification('success', 'Contract Fulfilled', '+150 gold earned from a mercenary contract.');
                if (typeof addLoreEntry === 'function') addLoreEntry('Your company completed a lucrative contract.');
                if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
                populateVictoryPanel();
                checkVictory();
            } catch (e) { console.warn('Merc contract error:', e); }
        }

        function buyMercenaryArmy() {
            try {
                if (gameState.gold < 500) { if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Gold', 'Need 500g to buy an army.'); return; }
                updatePlayerResource('gold', -500, false);
                gameState.retinues = (gameState.retinues || 0) + 800;
                if (typeof addNotification === 'function') addNotification('success', 'Army Purchased', '+800 retinues hired with gold.');
                if (typeof addLoreEntry === 'function') addLoreEntry('The guild purchased a mercenary army with vast sums of gold.');
                if (typeof updateResourceDisplay === 'function') updateResourceDisplay();
                populateVictoryPanel();
            } catch (e) { console.warn('Buy army error:', e); }
        }

        // ----------  HOOKS  ----------
        // 1. Show origin modal BEFORE kingdom creation
        if (typeof initializeSetupScreens === 'function') {
            const _initSetupOrigin = initializeSetupScreens;
            initializeSetupScreens = function () {
                try {
                    buildVictoryModal();
                    _initSetupOrigin.apply(this, arguments);
                    showOriginSelect();
                } catch (e) {
                    console.warn('Origin init hook error:', e);
                    try { _initSetupOrigin.apply(this, arguments); } catch (e2) {}
                }
            };
        }

        // 2. After setup completes: generate trade routes, apply origin bonuses, ensure peaceful start
        if (typeof finalizeSetupAndStartGame === 'function') {
            const _finalizeSetupOrigin = finalizeSetupAndStartGame;
            finalizeSetupAndStartGame = function () {
                _finalizeSetupOrigin.apply(this, arguments);
                try {
                    generateTradeRoutes();
                    applyFactionOriginBonuses();
                    ensurePeacefulStart();
                    populateVictoryPanel();
                } catch (e) {
                    console.warn('Origin finalize hook error:', e);
                }
            };
        }

        // 3. Each turn: accumulate lifetime gold earned, sync stats, check victory, refresh panel
        if (typeof progressTime === 'function') {
            const _progressTimeVictory = progressTime;
            progressTime = function () {
                const goldBefore = gameState.gold || 0;
                _progressTimeVictory.apply(this, arguments);
                try {
                    const goldDelta = (gameState.gold || 0) - goldBefore;
                    if (goldDelta > 0) gameState.victory.stats.totalGoldEarned += goldDelta;
                    syncVictoryStats();
                    checkVictory();
                    populateVictoryPanel();
                } catch (e) {
                    console.warn('Victory progressTime hook error:', e);
                }
            };
        }

        // 4. After setupMainGameUI: inject victory panel + populate
        if (typeof setupMainGameUI === 'function') {
            const _setupMainGameUIOrigin = setupMainGameUI;
            setupMainGameUI = function () {
                _setupMainGameUIOrigin.apply(this, arguments);
                try {
                    injectVictoryPanel();
                    populateVictoryPanel();
                } catch (e) {
                    console.warn('Victory setupMainGameUI hook error:', e);
                }
            };
        }

        // 5. After load: ensure panel is present and populated
        if (typeof applySaveObject === 'function') {
            const _applySaveOrigin = applySaveObject;
            applySaveObject = function (obj) {
                _applySaveOrigin.apply(this, arguments);
                try {
                    if (obj && obj.gameState) {
                        if (obj.gameState.factionOrigin) gameState.factionOrigin = obj.gameState.factionOrigin;
                        if (obj.gameState.victory) {
                            gameState.victory = Object.assign({
                                originId: null, achieved: false, achievedGoalId: null, customGoalId: null,
                                stats: { totalGoldEarned: 0, rulersAssassinated: 0, provincesCorrupted: 0, tradeRoutesControlled: 0, tradeRoutesTotal: 20 },
                                tradeRoutes: []
                            }, obj.gameState.victory);
                        }
                    }
                    injectVictoryPanel();
                    populateVictoryPanel();
                } catch (e) {
                    console.warn('Origin applySave hook error:', e);
                }
            };
        }

        // ----------  GLOBAL EXPORTS (for inline onclick / debugging)  ----------
        window.showOriginSelect        = showOriginSelect;
        window.selectOrigin            = selectOrigin;
        window.confirmOrigin           = confirmOrigin;
        window.checkVictory            = checkVictory;
        window.ensurePeacefulStart     = ensurePeacefulStart;
        window.getVictoryProgress      = getVictoryProgress;
        window.populateVictoryPanel    = populateVictoryPanel;
        window.FACTION_ORIGINS         = FACTION_ORIGINS;
        window.VICTORY_GOALS           = VICTORY_GOALS;

    })();
