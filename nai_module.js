// ===== TASK 13-c: NATIONAL BEHAVIOR AI + CULTURAL IDENTITY + DIALOGUE STYLE =====
// Single self-contained IIFE module. All symbols prefixed `nai_`.
// Hooks: progressTime, processAINations, showDetailModal, buildSaveObject,
//        applySaveObject, finalizeSetupAndStartGame, bg3_startDialogue,
//        bg3_selectOption, populateDiplomacy.
// Integrates with: gameState._nai persistence, gameData.diplomacy realms,
//                  BG3 dialogue engine, Court Politics (cps_) reputations,
//                  CB5d world news (cbAddWorldNews).
(function () {
    'use strict';

    if (window.__nai_installed) return;
    window.__nai_installed = true;

    const MODULE_NAME = 'NAI';
    const NAI_VERSION = '1.0.0';
    const log = (...a) => { try { console.log('[' + MODULE_NAME + ']', ...a); } catch (e) {} };
    const warn = (...a) => { try { console.warn('[' + MODULE_NAME + ']', ...a); } catch (e) {} };
    const err = (ctx, e) => warn('err ' + (ctx || '?') + ':', e);
    const safe = (fn, ctx) => { try { return fn(); } catch (e) { warn('err ' + (ctx || '?') + ':', e); return undefined; } };
    const pick = (arr) => (!arr || !arr.length) ? '' : arr[Math.floor(Math.random() * arr.length)];
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
    const chance = (p) => Math.random() < p;
    const has = (o, k) => !!(o && typeof o === 'object' && o.hasOwnProperty(k));

    log('National AI + Culture + Dialogue module v' + NAI_VERSION + ' loading...');

    // ===================================================================
    // 1. STATE
    // ===================================================================

    /**
     * nai_state.realms[realmId] = {
     *   behavior: { expansionism, diplomacy, trade, religiousZeal, militarism, internalFreedom, centralization },
     *   doctrines: [doctrineId, ...],                // 3-5 active doctrines
     *   culture: { id, name, sliders: {honor,aggression,formality,religiosity,xenophobia,ambition,loyalty,mercantile}, values: [..3] },
     *   dialogueStyle: 'formal_militaristic' | 'poetic_formal' | 'casual_merchant' | 'blunt_tribal' | 'religious_formal' | 'scholarly_formal',
     *   archetype: 'norman' | 'steppe' | 'republic' | 'theocracy' | 'byzantine' | 'tribal' | 'pirate' | 'mercenary' | ...,
     *   lastActionMonth: -999,
     *   lastActionId: null,
     *   actionHistory: [{action, month, year, target}],
     *   cooldowns: { actionId: monthUntilAvailable },
     *   historicalMemory: { otherRealmId: score },  // -100..+100, decays slowly
     *   custom: false,
     * }
     *
     * nai_state.tensions[provinceId] = {
     *   culture, rulerCulture, friction: 0..100, assimilationProgress: 0..100, lastTickMonth,
     *   unrestPenalty: 0..30,  // derived
     * }
     *
     * nai_state.charDeviations[charId] = { honor: -2, ambition: +3, ... }  // individual deviations from cultural baseline
     */

    const nai_state = {
        realms: {},
        tensions: {},
        charDeviations: {},
        nextId: 1,
    };

    function nai_ensureState() {
        try {
            if (typeof gameState === 'undefined') gameState = {};
            if (!gameState._nai) gameState._nai = {
                realms: {},
                tensions: {},
                charDeviations: {},
                lastMonthlyTick: -1,
                lastTensionTick: -1,
                nextId: 1,
            };
            const s = gameState._nai;
            if (!s.realms) s.realms = {};
            if (!s.tensions) s.tensions = {};
            if (!s.charDeviations) s.charDeviations = {};
            if (typeof s.lastMonthlyTick !== 'number') s.lastMonthlyTick = -1;
            if (typeof s.lastTensionTick !== 'number') s.lastTensionTick = -1;
            if (typeof s.nextId !== 'number') s.nextId = 1;
            nai_state.realms = s.realms;
            nai_state.tensions = s.tensions;
            nai_state.charDeviations = s.charDeviations;
            nai_state.nextId = s.nextId;
        } catch (e) { err('ensureState', e); }
    }

    // ===================================================================
    // 2. CONSTANTS — DOCTRINES
    // ===================================================================
    // Each doctrine: { id, name, desc, category, blocks:[actionId], boosts:[actionId], opinionMods: {doctrineId: delta} }
    // blocks: actions that violate the doctrine (forced reject)
    // boosts: actions that align with the doctrine (score multiplier)

    const NAI_DOCTRINES = {
        never_surrender_territory: {
            id: 'never_surrender_territory', name: 'Never Surrender Ancestral Territory',
            desc: 'Will fight to the death for core provinces. Rejects all cessions, never accepts surrender that costs land.',
            category: 'military',
            blocks: ['offer_peace_concession', 'cede_territory'],
            boosts: ['raise_army', 'build_fort', 'declare_war'],
            opposes: ['seek_balance_power'],
        },
        prefer_vassalization: {
            id: 'prefer_vassalization', name: 'Prefer Vassalization Over Annexation',
            desc: 'Creates puppet states instead of outright conquering. Reduces infamy, builds loyal buffer realms.',
            category: 'diplomatic',
            blocks: ['annex_province', 'force_annex'],
            boosts: ['demand_vassalization', 'install_puppet'],
            opposes: [],
        },
        protect_culture_abroad: {
            id: 'protect_culture_abroad', name: 'Protect Members of Our Culture Abroad',
            desc: 'Intervenes when co-culturalists are oppressed. Will declare war to liberate cultural kin.',
            category: 'diplomatic',
            blocks: [],
            boosts: ['declare_war', 'demand_vassalization', 'send_gift'],
            opposes: ['isolationist'],
        },
        never_marry_outside_faith: {
            id: 'never_marry_outside_faith', name: 'Never Marry Outside the Faith',
            desc: 'Restricts diplomatic marriages to co-religionists. Rejects cross-faith marriage proposals.',
            category: 'religious',
            blocks: ['arrange_marriage'],
            boosts: ['build_temple', 'convert_province'],
            opposes: [],
        },
        mercenaries_honorable: {
            id: 'mercenaries_honorable', name: 'Mercenaries Are Honorable',
            desc: 'Hires mercenaries freely, with no stigma. Mercenary captains can rise to high office.',
            category: 'military',
            blocks: [],
            boosts: ['hire_mercenaries', 'recruit_units'],
            opposes: [],
        },
        always_honor_alliances: {
            id: 'always_honor_alliances', name: 'Always Honor Alliances',
            desc: 'Never breaks a treaty. Will ride to war for an ally even at great cost. Very rare.',
            category: 'diplomatic',
            blocks: ['break_alliance', 'betray_ally'],
            boosts: ['call_ally_to_war', 'propose_alliance'],
            opposes: [],
        },
        expand_through_trade: {
            id: 'expand_through_trade', name: 'Expand Through Trade, Not War',
            desc: 'Economic imperialism. Prefers trade leagues and mercantile dominance over conquest.',
            category: 'economic',
            blocks: ['declare_war', 'raid_coast'],
            boosts: ['build_trade_route', 'sign_trade_deal', 'invest_development'],
            opposes: ['raid_coastal', 'convert_or_conquer'],
        },
        convert_or_conquer: {
            id: 'convert_or_conquer', name: 'Convert or Conquer',
            desc: 'Religious expansionism. Heathen lands must be brought into the true faith, by sword if need be.',
            category: 'religious',
            blocks: [],
            boosts: ['declare_war', 'build_temple', 'convert_province', 'call_holy_war'],
            opposes: ['expand_through_trade', 'isolationist'],
        },
        might_makes_right: {
            id: 'might_makes_right', name: 'The Strong Take What They Will',
            desc: 'Might-makes-right philosophy. No false casus belli needed — power is its own justification.',
            category: 'military',
            blocks: ['fabricate_claim'],
            boosts: ['declare_war', 'raise_army', 'issue_ultimatum'],
            opposes: ['seek_balance_power'],
        },
        seek_balance_power: {
            id: 'seek_balance_power', name: 'Seek Balance of Power',
            desc: 'Prevents any one nation from dominating. Forms coalitions against rising powers.',
            category: 'diplomatic',
            blocks: ['annex_province', 'force_annex'],
            boosts: ['form_coalition', 'propose_alliance', 'send_gift'],
            opposes: ['might_makes_right', 'never_surrender_territory'],
        },
        isolationist_until_provoked: {
            id: 'isolationist_until_provoked', name: 'Isolationist Until Provoked',
            desc: 'Stays out of foreign affairs unless attacked. Builds tall instead of wide.',
            category: 'diplomatic',
            blocks: ['declare_war', 'issue_ultimatum', 'raid_coast'],
            boosts: ['build_fort', 'invest_development', 'build_infrastructure'],
            opposes: ['protect_culture_abroad', 'expand_through_trade'],
        },
        raid_coastal: {
            id: 'raid_coastal', name: 'Raid Coastal Neighbors',
            desc: 'Piracy and raiding doctrine. Coastal raids are a way of life.',
            category: 'military',
            blocks: ['sign_trade_deal'],
            boosts: ['raid_coast', 'hire_mercenaries', 'build_fort'],
            opposes: ['expand_through_trade', 'isolationist'],
        },
        form_coalitions: {
            id: 'form_coalitions', name: 'Form Coalitions Against Conquerors',
            desc: 'Leads anti-aggressor alliances. Will rally neighbors against any expanding power.',
            category: 'diplomatic',
            blocks: ['force_annex', 'annex_province'],
            boosts: ['form_coalition', 'propose_alliance', 'send_gift'],
            opposes: ['might_makes_right'],
        },
        preserve_old_ways: {
            id: 'preserve_old_ways', name: 'Preserve the Old Ways',
            desc: 'Resists technological and social change. Rejects innovation, clings to tradition.',
            category: 'internal',
            blocks: ['invest_research', 'enact_reform'],
            boosts: ['build_temple', 'enact_law'],
            opposes: ['embrace_innovation'],
        },
        embrace_innovation: {
            id: 'embrace_innovation', name: 'Embrace Innovation',
            desc: 'Prioritizes research and modernization. Eager for reform and new technologies.',
            category: 'internal',
            blocks: ['build_temple'],
            boosts: ['invest_research', 'enact_reform', 'invest_development'],
            opposes: ['preserve_old_ways'],
        },
    };

    // ===================================================================
    // 3. CONSTANTS — CULTURE PRESETS
    // ===================================================================

    const NAI_CULTURE_PRESETS = {
        andari: {
            id: 'andari', name: 'Andari',
            sliders: { honor: 7, aggression: 5, formality: 7, religiosity: 5, xenophobia: 4, ambition: 6, loyalty: 6, mercantile: 5 },
            values: ['honor', 'family', 'glory'],
            dialogueStyle: 'formal_militaristic', archetype: 'norman',
        },
        vesh: {
            id: 'vesh', name: 'Vesh',
            sliders: { honor: 4, aggression: 7, formality: 4, religiosity: 3, xenophobia: 6, ambition: 8, loyalty: 4, mercantile: 3 },
            values: ['glory', 'strength', 'freedom'],
            dialogueStyle: 'blunt_tribal', archetype: 'steppe',
        },
        khalean: {
            id: 'khalean', name: 'Khalean',
            sliders: { honor: 8, aggression: 4, formality: 9, religiosity: 7, xenophobia: 5, ambition: 5, loyalty: 8, mercantile: 4 },
            values: ['honor', 'tradition', 'faith'],
            dialogueStyle: 'poetic_formal', archetype: 'byzantine',
        },
        norric: {
            id: 'norric', name: 'Norric',
            sliders: { honor: 9, aggression: 6, formality: 5, religiosity: 4, xenophobia: 5, ambition: 7, loyalty: 8, mercantile: 3 },
            values: ['honor', 'valor', 'kinship'],
            dialogueStyle: 'blunt_tribal', archetype: 'tribal',
        },
        sylvan: {
            id: 'sylvan', name: 'Sylvan',
            sliders: { honor: 6, aggression: 4, formality: 7, religiosity: 6, xenophobia: 6, ambition: 5, loyalty: 6, mercantile: 4 },
            values: ['nature', 'tradition', 'harmony'],
            dialogueStyle: 'poetic_formal', archetype: 'tribal',
        },
        turanic: {
            id: 'turanic', name: 'Turanic',
            sliders: { honor: 5, aggression: 9, formality: 3, religiosity: 6, xenophobia: 7, ambition: 9, loyalty: 5, mercantile: 4 },
            values: ['conquest', 'strength', 'glory'],
            dialogueStyle: 'blunt_tribal', archetype: 'steppe',
        },
        iberic: {
            id: 'iberic', name: 'Iberic',
            sliders: { honor: 6, aggression: 5, formality: 6, religiosity: 8, xenophobia: 6, ambition: 6, loyalty: 6, mercantile: 6 },
            values: ['faith', 'honor', 'gold'],
            dialogueStyle: 'religious_formal', archetype: 'theocracy',
        },
        volsk: {
            id: 'volsk', name: 'Volsk',
            sliders: { honor: 5, aggression: 8, formality: 3, religiosity: 3, xenophobia: 5, ambition: 7, loyalty: 4, mercantile: 4 },
            values: ['strength', 'plunder', 'kinship'],
            dialogueStyle: 'blunt_tribal', archetype: 'pirate',
        },
        marese: {
            id: 'marese', name: 'Marese',
            sliders: { honor: 5, aggression: 3, formality: 6, religiosity: 4, xenophobia: 2, ambition: 6, loyalty: 5, mercantile: 9 },
            values: ['profit', 'freedom', 'commerce'],
            dialogueStyle: 'casual_merchant', archetype: 'republic',
        },
        dravik: {
            id: 'dravik', name: 'Dravik',
            sliders: { honor: 6, aggression: 4, formality: 8, religiosity: 5, xenophobia: 3, ambition: 7, loyalty: 6, mercantile: 5 },
            values: ['knowledge', 'progress', 'honor'],
            dialogueStyle: 'scholarly_formal', archetype: 'academy',
        },
    };

    // Default culture for the player realm (based on nation creator)
    function nai_getDefaultCultureName() {
        try {
            if (typeof setupState !== 'undefined' && setupState.nationConfig && setupState.nationConfig.culture && setupState.nationConfig.culture.name) {
                return setupState.nationConfig.culture.name;
            }
            if (gameState && gameState.customCulture) return gameState.customCulture;
        } catch (e) {}
        return 'Andari';
    }

    // ===================================================================
    // 4. CONSTANTS — DIALOGUE STYLES
    // ===================================================================

    const NAI_DIALOGUE_STYLES = {
        formal_militaristic: {
            id: 'formal_militaristic', name: 'Formal / Militaristic',
            formality: 'formal', pattern: 'militaristic',
            greetings: [
                'Well met, warrior. Speak your purpose.',
                'Hail, ally of the realm. The watch continues.',
                'You stand before steel and duty. State your intent.',
                'Welcome, soldier of fortune. The hour is yours.',
            ],
            farewells: [
                'May your blade stay sharp.',
                'Until we meet again, on field or feast.',
                'Go with honor. The watch is yours.',
                'Duty calls us both. Farewell.',
            ],
            threats: [
                'You try my patience, sirrah.',
                'Speak carefully, lest you lose your tongue.',
                'My patience is a sword — and it grows short.',
                'One more word and steel will answer.',
            ],
            compliments: [
                'Your valor is noted, and remembered.',
                'A worthy deed, worth a warrior\'s praise.',
                'You carry yourself as one born to command.',
                'The realm honors your conduct.',
            ],
            flourishes: ['By the sword', 'In duty', 'With honor', 'Steel and steadfast'],
        },
        poetic_formal: {
            id: 'poetic_formal', name: 'Poetic / Formal',
            formality: 'formal', pattern: 'poetic',
            greetings: [
                'The lotus of the court opens at your approach, honored guest.',
                'You arrive as the moon arrives — silent, awaited, full of meaning.',
                'A thousand auspicious mornings upon your house, traveler.',
                'The silk of your presence graces my humble court.',
            ],
            farewells: [
                'May rivers of fortune find your descendants.',
                'Until the seasons turn and bring us again to one another.',
                'Go as the crane goes — with grace, and with purpose.',
                'The garden of memory holds your visit, ever blooming.',
            ],
            threats: [
                'Even the gentlest river may become a torrent, my friend.',
                'The silk of patience tears, eventually, against rude hands.',
                'I would grieve to see your house fall — but fall it shall.',
                'A storm gathers behind my smile. Pray it does not break.',
            ],
            compliments: [
                'Your wisdom shines like the moon upon still waters.',
                'Truly, the ancestors smile upon your endeavors.',
                'A treasure of counsel, worth more than jade.',
                'Your name shall be sung in the halls of memory.',
            ],
            flourishes: ['As the sages say', 'In the manner of our house', 'With profound regard', 'By the grace of heaven'],
        },
        casual_merchant: {
            id: 'casual_merchant', name: 'Casual / Merchant',
            formality: 'casual', pattern: 'merchant',
            greetings: [
                'Ah, good to see you! Come, come — let us talk terms.',
                'Welcome, friend. A drink? Or straight to business?',
                'You bring coin, I hope. Or at least good news.',
                'Sit, sit. We deal better when we deal in comfort.',
            ],
            farewells: [
                'Pleasure doing business. May the ledgers favor us both.',
                'Come back any time — bring gold.',
                'A deal well struck. Good fortune to you.',
                'Until our next profitable encounter.',
            ],
            threats: [
                'You try my goodwill, and my goodwill is not infinite.',
                'Push too hard and the deal walks out the door.',
                'I have other partners, friend. Less trouble than this.',
                'Careful — bad debt has a way of finding its way home.',
            ],
            compliments: [
                'Sharp eye! You have a merchant\'s instincts.',
                'A pleasure to deal with one of sense and silver.',
                'You drive a hard bargain — I respect that.',
                'Your word is good as gold, and just as heavy.',
            ],
            flourishes: ['In coin and contract', 'As the ledger shows', 'Between us merchants', 'By the scales of trade'],
        },
        blunt_tribal: {
            id: 'blunt_tribal', name: 'Blunt / Tribal',
            formality: 'blunt', pattern: 'tribal',
            greetings: [
                'You. Sit. Talk.',
                'Speak. I listen.',
                'I know you. Or I kill you. Choose.',
                'Fire is warm. Words are cheap. Sit.',
            ],
            farewells: [
                'Go. Fight well.',
                'Run if you must. Stand if you can.',
                'May your blood feed the earth well.',
                'Until the next hunt.',
            ],
            threats: [
                'Speak again. I dare you.',
                'My axe is hungry.',
                'Your tongue offends my patience.',
                'One word. One strike. Choose.',
            ],
            compliments: [
                'You fight well. I remember.',
                'Strong arm. Strong heart.',
                'Your deeds are sung by the fire.',
                'A worthy one. Rare.',
            ],
            flourishes: ['By blood and bone', 'As the ancestors witnessed', 'In the old way', 'With steel in hand'],
        },
        religious_formal: {
            id: 'religious_formal', name: 'Religious / Formal',
            formality: 'formal', pattern: 'religious',
            greetings: [
                'The Light bless your coming, faithful one.',
                'Peace be upon your house, in the name of the Most High.',
                'Walk in the way, traveler. The faithful welcome you.',
                'By the sacred verses, you are heard and welcomed.',
            ],
            farewells: [
                'May the divine watch keep you.',
                'Go in peace, and sin no more.',
                'The path is long. Walk it with faith.',
                'Until the faithful meet again, in light.',
            ],
            threats: [
                'The divine patience is not without limit, heretic.',
                'Tempt not the wrath of the righteous.',
                'Your words border on blasphemy. Repent.',
                'I would not see you damned. Yet I will.',
            ],
            compliments: [
                'Your piety honors the divine.',
                'A soul of true devotion — rare in these times.',
                'The faithful rejoice in your deeds.',
                'Your works shall be recorded in the book of light.',
            ],
            flourishes: ['By the divine will', 'In the name of the Most High', 'As the sacred verses teach', 'With the blessing of the faithful'],
        },
        scholarly_formal: {
            id: 'scholarly_formal', name: 'Scholarly / Formal',
            formality: 'formal', pattern: 'scholarly',
            greetings: [
                'A pleasure. I had just opened a most interesting volume.',
                'Welcome. I trust you come with questions worth asking?',
                'You arrive at an auspicious moment for discourse.',
                'Please, sit. The matter at hand deserves precise consideration.',
            ],
            farewells: [
                'May your inquiries bear fruit.',
                'Until our next exchange of ideas.',
                'I look forward to your further reflections.',
                'Go — and observe with care.',
            ],
            threats: [
                'Your reasoning, sir, is profoundly flawed — and consequences follow.',
                'I would counsel reflection, before events compel it.',
                'History is unkind to those who ignore its lessons.',
                'A word to the wise: you are not, as yet, sufficiently wise.',
            ],
            compliments: [
                'Your reasoning is uncommonly sound.',
                'A mind of notable subtlety — I commend it.',
                'You argue from principle. That is rare, and welcome.',
                'Your scholarship does you credit.',
            ],
            flourishes: ['To employ the precise term', 'With scholarly regard', 'By way of observation', 'As the philosophers observed'],
        },
    };

    // ===================================================================
    // 5. CONSTANTS — REALM ARCHETYPES (default profiles)
    // ===================================================================
    // Maps aiPersonality / kind / government → behavior sliders + doctrines + culture + dialogue style

    const NAI_ARCHETYPES = {
        // aiPersonality-based defaults (used when no kind match)
        Expansionist: {
            behavior: { expansionism: 85, diplomacy: 30, trade: 30, religiousZeal: 30, militarism: 85, internalFreedom: 40, centralization: 75 },
            doctrines: ['might_makes_right', 'never_surrender_territory', 'protect_culture_abroad'],
            culture: 'turanic', dialogueStyle: 'blunt_tribal',
        },
        Cautious: {
            behavior: { expansionism: 35, diplomacy: 65, trade: 50, religiousZeal: 40, militarism: 45, internalFreedom: 50, centralization: 60 },
            doctrines: ['seek_balance_power', 'always_honor_alliances', 'isolationist_until_provoked'],
            culture: 'andari', dialogueStyle: 'formal_militaristic',
        },
        Defensive: {
            behavior: { expansionism: 25, diplomacy: 55, trade: 45, religiousZeal: 45, militarism: 65, internalFreedom: 45, centralization: 65 },
            doctrines: ['isolationist_until_provoked', 'always_honor_alliances', 'never_surrender_territory'],
            culture: 'norric', dialogueStyle: 'blunt_tribal',
        },
        Aggressive: {
            behavior: { expansionism: 80, diplomacy: 20, trade: 25, religiousZeal: 35, militarism: 90, internalFreedom: 30, centralization: 70 },
            doctrines: ['might_makes_right', 'raid_coastal', 'mercenaries_honorable'],
            culture: 'volsk', dialogueStyle: 'blunt_tribal',
        },
        Mercantile: {
            behavior: { expansionism: 30, diplomacy: 65, trade: 95, religiousZeal: 25, militarism: 30, internalFreedom: 65, centralization: 45 },
            doctrines: ['expand_through_trade', 'always_honor_alliances', 'seek_balance_power'],
            culture: 'marese', dialogueStyle: 'casual_merchant',
        },
        Opportunistic: {
            behavior: { expansionism: 55, diplomacy: 45, trade: 55, religiousZeal: 35, militarism: 55, internalFreedom: 50, centralization: 55 },
            doctrines: ['mercenaries_honorable', 'seek_balance_power', 'might_makes_right'],
            culture: 'dravik', dialogueStyle: 'scholarly_formal',
        },
        Loyal: {
            behavior: { expansionism: 30, diplomacy: 75, trade: 50, religiousZeal: 50, militarism: 50, internalFreedom: 55, centralization: 60 },
            doctrines: ['always_honor_alliances', 'never_surrender_territory', 'protect_culture_abroad'],
            culture: 'andari', dialogueStyle: 'formal_militaristic',
        },
        Player: {
            behavior: { expansionism: 50, diplomacy: 50, trade: 50, religiousZeal: 50, militarism: 50, internalFreedom: 50, centralization: 50 },
            doctrines: ['always_honor_alliances', 'seek_balance_power'],
            culture: 'andari', dialogueStyle: 'formal_militaristic',
        },
    };

    // kind-based overrides (more specific than aiPersonality)
    const NAI_KIND_OVERRIDES = {
        major_kingdom: { culture: 'andari', dialogueStyle: 'formal_militaristic', extraDoctrines: ['seek_balance_power'] },
        minor_kingdom: { culture: 'andari', dialogueStyle: 'formal_militaristic', extraDoctrines: [] },
        duchy:         { culture: 'khalean', dialogueStyle: 'poetic_formal', extraDoctrines: [] },
        barony:        { culture: 'norric', dialogueStyle: 'blunt_tribal', extraDoctrines: [] },
        city_state:    { culture: 'marese', dialogueStyle: 'casual_merchant', extraDoctrines: ['expand_through_trade'] },
        tribal:        { culture: 'norric', dialogueStyle: 'blunt_tribal', extraDoctrines: ['never_surrender_territory'] },
        religious:     { culture: 'iberic', dialogueStyle: 'religious_formal', extraDoctrines: ['convert_or_conquer'] },
        mercenary:     { culture: 'volsk', dialogueStyle: 'blunt_tribal', extraDoctrines: ['mercenaries_honorable'] },
        pirate:        { culture: 'volsk', dialogueStyle: 'blunt_tribal', extraDoctrines: ['raid_coastal'] },
    };

    // government-based overrides
    const NAI_GOV_OVERRIDES = {
        'Kingdom':          { dialogueStyle: 'formal_militaristic' },
        'Empire':           { dialogueStyle: 'poetic_formal' },
        'Republic':         { dialogueStyle: 'casual_merchant' },
        'Theocracy':        { dialogueStyle: 'religious_formal' },
        'Tribal':           { dialogueStyle: 'blunt_tribal' },
        'Merchant Republic':{ dialogueStyle: 'casual_merchant' },
        'Military Junta':   { dialogueStyle: 'formal_militaristic' },
        'Mercenary Company':{ dialogueStyle: 'blunt_tribal' },
        'Pirate Haven':     { dialogueStyle: 'blunt_tribal' },
        'Duchy':            { dialogueStyle: 'poetic_formal' },
        'Barony':           { dialogueStyle: 'formal_militaristic' },
        'Elective Monarchy':{ dialogueStyle: 'formal_militaristic' },
    };

    // ===================================================================
    // 6. PUBLIC HELPERS — get behavior / doctrines / culture / dialogue style
    // ===================================================================

    function nai_getRealmProfile(realmId) {
        nai_ensureState();
        if (!nai_state.realms[realmId]) nai_initRealm(realmId);
        return nai_state.realms[realmId];
    }

    function nai_getBehavior(realmId) {
        return nai_getRealmProfile(realmId).behavior;
    }

    function nai_getDoctrineIds(realmId) {
        return nai_getRealmProfile(realmId).doctrines || [];
    }

    function nai_getDoctrines(realmId) {
        return nai_getDoctrineIds(realmId).map(id => NAI_DOCTRINES[id]).filter(Boolean);
    }

    function nai_getCulture(realmId) {
        const p = nai_getRealmProfile(realmId);
        return p.culture || NAI_CULTURE_PRESETS.andari;
    }

    function nai_getDialogueStyle(realmId) {
        const p = nai_getRealmProfile(realmId);
        return NAI_DIALOGUE_STYLES[p.dialogueStyle] || NAI_DIALOGUE_STYLES.formal_militaristic;
    }

    function nai_getDialogueStyleId(realmId) {
        return nai_getRealmProfile(realmId).dialogueStyle;
    }

    // Set / override behavior (used by Nation Creator or external systems)
    function nai_setBehavior(realmId, behavior) {
        nai_ensureState();
        const p = nai_getRealmProfile(realmId);
        p.behavior = Object.assign(p.behavior, behavior);
        p.custom = true;
    }

    function nai_setDoctrines(realmId, doctrineIds) {
        nai_ensureState();
        const p = nai_getRealmProfile(realmId);
        p.doctrines = doctrineIds.filter(id => NAI_DOCTRINES[id]).slice(0, 5);
        p.custom = true;
    }

    function nai_setCulture(realmId, cultureId) {
        nai_ensureState();
        const p = nai_getRealmProfile(realmId);
        const c = NAI_CULTURE_PRESETS[cultureId];
        if (c) { p.culture = JSON.parse(JSON.stringify(c)); p.dialogueStyle = c.dialogueStyle; p.custom = true; }
    }

    function nai_setDialogueStyle(realmId, styleId) {
        nai_ensureState();
        const p = nai_getRealmProfile(realmId);
        if (NAI_DIALOGUE_STYLES[styleId]) { p.dialogueStyle = styleId; p.custom = true; }
    }

    // ===================================================================
    // 7. REALM INITIALIZATION
    // ===================================================================

    function nai_pickDoctrinesForArchetype(archetypeDoctrines, count) {
        // Take the archetype's preset doctrines; if fewer than count, fill with random unopposed doctrines.
        const result = (archetypeDoctrines || []).slice();
        const pool = Object.keys(NAI_DOCTRINES).filter(id => !result.includes(id));
        // shuffle pool
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        for (const id of pool) {
            if (result.length >= count) break;
            // skip if opposed by an already-chosen doctrine
            const d = NAI_DOCTRINES[id];
            if (d.opposes && d.opposes.some(opp => result.includes(opp))) continue;
            result.push(id);
        }
        return result.slice(0, count);
    }

    function nai_initRealm(realmId) {
        nai_ensureState();
        if (nai_state.realms[realmId]) return nai_state.realms[realmId];
        const realm = (typeof gameData !== 'undefined' && gameData.diplomacy && gameData.diplomacy[realmId]) || { id: realmId, name: realmId, aiPersonality: 'Cautious', type: 'Kingdom' };

        // Determine archetype: aiPersonality is the primary signal, then kind/government override culture+style
        const personality = realm.aiPersonality || 'Cautious';
        const archetype = NAI_ARCHETYPES[personality] || NAI_ARCHETYPES.Cautious;
        const kindOverride = NAI_KIND_OVERRIDES[realm.kind] || {};
        const govOverride = NAI_GOV_OVERRIDES[realm.type] || NAI_GOV_OVERRIDES[realm.government] || {};

        // Culture: prefer kind override; then realm.culture; then archetype default
        let cultureId = kindOverride.culture || archetype.culture || 'andari';
        // If realm has a culture name that matches one of our presets (case-insensitive), use it
        if (realm.culture) {
            const matched = Object.keys(NAI_CULTURE_PRESETS).find(k => NAI_CULTURE_PRESETS[k].name.toLowerCase() === String(realm.culture).toLowerCase());
            if (matched) cultureId = matched;
        }
        const culturePreset = NAI_CULTURE_PRESETS[cultureId] || NAI_CULTURE_PRESETS.andari;

        // Dialogue style: prefer government override; then kind override; then culture preset's style; then archetype default
        const dialogueStyle = govOverride.dialogueStyle || kindOverride.dialogueStyle || culturePreset.dialogueStyle || archetype.dialogueStyle || 'formal_militaristic';

        // Doctrines: archetype doctrines + kind extra doctrines, deduped, capped at 4
        const baseDoctrines = (archetype.doctrines || []).slice();
        if (kindOverride.extraDoctrines) kindOverride.extraDoctrines.forEach(d => { if (!baseDoctrines.includes(d)) baseDoctrines.push(d); });
        const doctrines = nai_pickDoctrinesForArchetype(baseDoctrines, 4);

        // Behavior: clone archetype sliders, with slight randomization (±5)
        const behavior = {};
        Object.keys(archetype.behavior).forEach(k => {
            behavior[k] = clamp(Math.round(archetype.behavior[k] + (Math.random() * 10 - 5)), 0, 100);
        });

        const profile = {
            behavior,
            doctrines,
            culture: JSON.parse(JSON.stringify(culturePreset)),
            dialogueStyle,
            archetype: culturePreset.archetype || 'norman',
            lastActionMonth: -999,
            lastActionId: null,
            actionHistory: [],
            cooldowns: {},
            historicalMemory: {},
            custom: false,
        };
        nai_state.realms[realmId] = profile;
        return profile;
    }

    // Initialize all known diplomacy realms (called after game setup)
    function nai_initAllRealms() {
        nai_ensureState();
        try {
            if (typeof gameData === 'undefined' || !gameData.diplomacy) return;
            Object.keys(gameData.diplomacy).forEach(rid => nai_initRealm(rid));
            // Ensure player realm has a profile too
            nai_initRealm('player');
        } catch (e) { err('initAllRealms', e); }
    }

    // ===================================================================
    // 8. STRATEGIC ASSESSMENT
    // ===================================================================

    function nai_assessRealm(realmId) {
        const realm = (gameData.diplomacy && gameData.diplomacy[realmId]) || {};
        const profile = nai_getRealmProfile(realmId);
        const behavior = profile.behavior;
        const mil = typeof realm.cbMilitary === 'number' ? realm.cbMilitary : ((realm.stats && realm.stats.military) || 5) * 1000;
        const stab = typeof realm.cbStability === 'number' ? realm.cbStability : ((realm.stats && realm.stats.stability) || 5);
        const eco = (realm.stats && realm.stats.economy) || 5;
        const atWar = !!realm.atWar;
        const relationValue = realm.relationValue || 0;
        const allied = !!realm.alliance;

        // Threat assessment: find strongest hostile neighbor
        let strongestThreat = null;
        let strongestThreatMil = 0;
        let weakestNeighbor = null;
        let weakestNeighborMil = 999999;
        let hostileCount = 0;
        let friendlyCount = 0;
        try {
            Object.values(gameData.diplomacy).forEach(other => {
                if (other.id === realmId) return;
                const otherMil = typeof other.cbMilitary === 'number' ? other.cbMilitary : ((other.stats && other.stats.military) || 5) * 1000;
                const rel = nai_getRelation(realmId, other.id);
                if (rel < -20) {
                    hostileCount++;
                    if (otherMil > strongestThreatMil) { strongestThreatMil = otherMil; strongestThreat = other; }
                } else if (rel > 20) {
                    friendlyCount++;
                }
                if (otherMil < weakestNeighborMil && other.id !== realmId) { weakestNeighborMil = otherMil; weakestNeighbor = other; }
            });
        } catch (e) { /* ignore */ }

        // Player strength
        let playerMil = 5000;
        try { if (typeof calculatePlayerMilitaryStrength === 'function') playerMil = calculatePlayerMilitaryStrength() || 5000; } catch (e) {}

        // Strategic state
        const treasury = (typeof realm.gold === 'number') ? realm.gold : (eco * 100);
        const isWeak = mil < playerMil * 0.5;
        const isStrong = mil > playerMil * 1.5;
        const isStable = stab >= 7;
        const isUnstable = stab <= 3;
        const threatened = hostileCount >= 2 || (strongestThreat && strongestThreatMil > mil);

        return {
            realm, profile, behavior,
            mil, stab, eco, treasury,
            atWar, allied, relationValue,
            strongestThreat, strongestThreatMil,
            weakestNeighbor, weakestNeighborMil,
            hostileCount, friendlyCount,
            playerMil, isWeak, isStrong, isStable, isUnstable, threatened,
        };
    }

    // ===================================================================
    // 9. DOCTRINE ENFORCEMENT
    // ===================================================================

    function nai_doctrineBlocks(profile, actionId) {
        // Returns true if any active doctrine blocks this action
        const doctrines = profile.doctrines || [];
        for (const did of doctrines) {
            const d = NAI_DOCTRINES[did];
            if (d && d.blocks && d.blocks.includes(actionId)) return d;
        }
        return null;
    }

    function nai_doctrineBoostMultiplier(profile, actionId) {
        // Returns a multiplier (1.0 = neutral, 1.3 = boosted, 1.5 = strongly boosted)
        const doctrines = profile.doctrines || [];
        let mult = 1.0;
        for (const did of doctrines) {
            const d = NAI_DOCTRINES[did];
            if (d && d.boosts && d.boosts.includes(actionId)) mult += 0.25;
        }
        return mult;
    }

    function nai_doctrineAllows(profile, actionId) {
        // True if no doctrine blocks the action
        return !nai_doctrineBlocks(profile, actionId);
    }

    // ===================================================================
    // 10. AI ACTIONS
    // ===================================================================
    // Each action: { id, name, category, desc, cooldownMonths,
    //   available(ctx): bool,
    //   score(ctx): 0..100 weight,
    //   execute(ctx): performs the action (mutates state, notifies) }

    const NAI_ACTIONS = [
        // ============ MILITARY ============
        {
            id: 'raise_army', name: 'Raise Army', category: 'military', cooldownMonths: 4,
            desc: 'Increase military strength through recruitment.',
            available: (c) => !c.atWar || c.mil < c.playerMil * 1.2,
            score: (c) => {
                let s = 20 + c.behavior.militarism * 0.6;
                if (c.threatened) s += 25;
                if (c.atWar) s += 15;
                if (c.isWeak) s += 15;
                if (c.behavior.expansionism > 70) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                const gain = randInt(800, 1800);
                c.realm.cbMilitary = (c.realm.cbMilitary || 5000) + gain;
                c.realm.cbStability = clamp((c.realm.cbStability || 5) - 1, 1, 10);
                nai_recordAction(c, 'raise_army', null, `Raised ${gain} new troops.`);
            },
        },
        {
            id: 'build_fort', name: 'Build Fortifications', category: 'military', cooldownMonths: 8,
            desc: 'Reinforce border defenses.',
            available: (c) => c.treasury >= 50,
            score: (c) => {
                let s = 15 + c.behavior.militarism * 0.3;
                if (c.threatened) s += 30;
                if (c.behavior.expansionism < 40) s += 15;
                if (c.isUnstable) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold -= 50; else c.realm.gold = 0;
                c.realm.cbStability = clamp((c.realm.cbStability || 5) + 1, 1, 10);
                nai_recordAction(c, 'build_fort', null, `Strengthened border fortifications.`);
            },
        },
        {
            id: 'declare_war', name: 'Declare War on Neighbor', category: 'military', cooldownMonths: 12,
            desc: 'Open hostilities against a weaker neighbor.',
            available: (c) => !c.atWar && c.weakestNeighbor && c.behavior.expansionism > 50,
            score: (c) => {
                if (!c.weakestNeighbor) return 0;
                let s = 5 + c.behavior.expansionism * 0.5 + c.behavior.militarism * 0.2;
                if (c.isStrong) s += 25;
                if (c.isStable) s += 10;
                // Cultural aggression
                s += (c.profile.culture.sliders.aggression - 5) * 3;
                // Pick on weak
                if (c.weakestNeighborMil < c.mil * 0.7) s += 20;
                // Honor-driven cultures declare war over insults
                if (c.profile.culture.sliders.honor > 7 && c.realm.relationValue < -40) s += 15;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                const target = c.weakestNeighbor;
                if (!target) return;
                c.realm.atWar = true; c.realm.cbWarWith = target.id;
                target.atWar = true; target.cbWarWith = c.realm.id;
                if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`${c.realm.name} has declared war on ${target.name}!`, 'war');
                else if (typeof addNotification === 'function') addNotification('danger', 'War Declared', `${c.realm.name} has declared war on ${target.name}.`);
                nai_recordAction(c, 'declare_war', target.id, `Declared war on ${target.name}.`);
                nai_adjustMemory(c.realm.id, target.id, -25, 'Declared war');
            },
        },
        {
            id: 'recruit_units', name: 'Recruit Specialist Units', category: 'military', cooldownMonths: 5,
            desc: 'Recruit elite or specialist troops.',
            available: (c) => c.treasury >= 100,
            score: (c) => {
                let s = 18 + c.behavior.militarism * 0.4;
                if (c.atWar) s += 15;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 100);
                c.realm.cbMilitary = (c.realm.cbMilitary || 5000) + randInt(500, 1200);
                nai_recordAction(c, 'recruit_units', null, `Recruited specialist units.`);
            },
        },
        {
            id: 'station_troops', name: 'Station Troops at Border', category: 'military', cooldownMonths: 3,
            desc: 'Move troops to a contested border.',
            available: (c) => c.threatened,
            score: (c) => {
                let s = 25 + c.behavior.militarism * 0.3;
                if (c.threatened) s += 25;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                nai_recordAction(c, 'station_troops', c.strongestThreat ? c.strongestThreat.id : null, `Stationed troops at border.`);
            },
        },
        {
            id: 'hire_mercenaries', name: 'Hire Mercenaries', category: 'military', cooldownMonths: 6,
            desc: 'Recruit mercenary companies for temporary strength.',
            available: (c) => c.treasury >= 150,
            score: (c) => {
                let s = 12 + c.behavior.militarism * 0.3;
                if (c.threatened) s += 25;
                if (c.atWar) s += 20;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 150);
                c.realm.cbMilitary = (c.realm.cbMilitary || 5000) + randInt(1000, 2200);
                nai_recordAction(c, 'hire_mercenaries', null, `Hired mercenary companies.`);
            },
        },

        // ============ DIPLOMATIC ============
        {
            id: 'propose_alliance', name: 'Propose Alliance', category: 'diplomatic', cooldownMonths: 10,
            desc: 'Seek a formal alliance with a friendly neighbor.',
            available: (c) => !c.allied && c.behavior.diplomacy > 40,
            score: (c) => {
                let s = 15 + c.behavior.diplomacy * 0.4;
                if (c.threatened) s += 30;  // Seek allies when threatened
                if (c.isWeak) s += 15;
                if (c.profile.culture.sliders.loyalty > 7) s += 10;
                // Cultural formality slows the process
                if (c.profile.culture.sliders.formality > 7) s -= 5;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                // Find best candidate: strongest friendly neighbor
                let best = null, bestMil = 0;
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id || o.alliance || o.atWar) return;
                        const rel = nai_getRelation(c.realm.id, o.id);
                        const oMil = typeof o.cbMilitary === 'number' ? o.cbMilitary : ((o.stats && o.stats.military) || 5) * 1000;
                        if (rel > 20 && oMil > bestMil) { bestMil = oMil; best = o; }
                    });
                } catch (e) {}
                if (best) {
                    nai_adjustMemory(c.realm.id, best.id, +10, 'Proposed alliance');
                    // If the target is the player, show a player offer
                    if (best.id === 'player' && typeof cbShowOfferToPlayer === 'function') {
                        nai_showAllianceOffer(c.realm, best);
                    } else {
                        // AI-AI: chance to form alliance
                        if (chance(0.4)) {
                            c.realm.alliance = true; best.alliance = true;
                            if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`${c.realm.name} and ${best.name} have formed an alliance.`, 'alliance');
                        }
                    }
                    nai_recordAction(c, 'propose_alliance', best.id, `Proposed alliance with ${best.name}.`);
                } else {
                    nai_recordAction(c, 'propose_alliance', null, `Sought alliance but no suitable partner.`);
                }
            },
        },
        {
            id: 'sign_trade_deal', name: 'Sign Trade Deal', category: 'diplomatic', cooldownMonths: 8,
            desc: 'Negotiate a trade agreement for mutual economic benefit.',
            available: (c) => c.behavior.trade > 40,
            score: (c) => {
                let s = 12 + c.behavior.trade * 0.5;
                if (c.profile.culture.sliders.mercantile > 6) s += 20;
                if (!c.threatened) s += 5;  // Trade when at peace
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                let best = null, bestRel = -100;
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id || o.atWar) return;
                        const rel = nai_getRelation(c.realm.id, o.id);
                        if (rel > bestRel) { bestRel = rel; best = o; }
                    });
                } catch (e) {}
                if (best) {
                    nai_adjustMemory(c.realm.id, best.id, +5, 'Trade deal');
                    if (best.id === 'player' && typeof cbShowOfferToPlayer === 'function') {
                        nai_showTradeOffer(c.realm, best);
                    } else {
                        // AI-AI: small mutual economic boost
                        if (typeof best.gold === 'number') best.gold += 30;
                        if (typeof c.realm.gold === 'number') c.realm.gold += 30;
                    }
                    nai_recordAction(c, 'sign_trade_deal', best.id, `Signed trade deal with ${best.name}.`);
                } else {
                    nai_recordAction(c, 'sign_trade_deal', null, `No trade partner available.`);
                }
            },
        },
        {
            id: 'arrange_marriage', name: 'Arrange Diplomatic Marriage', category: 'diplomatic', cooldownMonths: 12,
            desc: 'Seek a dynastic marriage with another realm.',
            available: (c) => !c.atWar && c.behavior.diplomacy > 30,
            score: (c) => {
                let s = 8 + c.behavior.diplomacy * 0.3;
                if (c.profile.culture.sliders.loyalty > 6) s += 10;
                if (c.profile.culture.values.includes('family')) s += 15;
                if (c.behavior.religiousZeal > 70) s -= 10;  // Zealous cultures hesitant
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                let best = null, bestRel = -100;
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id || o.atWar) return;
                        const rel = nai_getRelation(c.realm.id, o.id);
                        // "Never marry outside the faith" blocks cross-faith marriages
                        if (c.profile.doctrines.includes('never_marry_outside_faith') && o.faithId && c.realm.faithId && o.faithId !== c.realm.faithId) return;
                        if (rel > bestRel) { bestRel = rel; best = o; }
                    });
                } catch (e) {}
                if (best) {
                    nai_adjustMemory(c.realm.id, best.id, +15, 'Marriage alliance');
                    nai_recordAction(c, 'arrange_marriage', best.id, `Arranged marriage with ${best.name}.`);
                } else {
                    nai_recordAction(c, 'arrange_marriage', null, `No suitable marriage candidate.`);
                }
            },
        },
        {
            id: 'send_gift', name: 'Send Diplomatic Gift', category: 'diplomatic', cooldownMonths: 4,
            desc: 'Send a gift to improve relations.',
            available: (c) => c.treasury >= 80,
            score: (c) => {
                let s = 10 + c.behavior.diplomacy * 0.3;
                if (c.profile.culture.sliders.honor > 6) s += 5;
                if (c.threatened) s += 15;  // Buy goodwill when weak
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                let best = null, bestRel = -100;
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id || o.atWar) return;
                        const rel = nai_getRelation(c.realm.id, o.id);
                        if (rel > bestRel && rel < 50) { bestRel = rel; best = o; }
                    });
                } catch (e) {}
                if (best) {
                    if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 80);
                    if (best.id === 'player' && typeof updateDiplomacyRelation === 'function') {
                        updateDiplomacyRelation(c.realm.id, +12, 'Gift received');
                    }
                    nai_adjustMemory(c.realm.id, best.id, +8, 'Sent gift');
                    nai_recordAction(c, 'send_gift', best.id, `Sent diplomatic gift to ${best.name}.`);
                } else {
                    nai_recordAction(c, 'send_gift', null, `No gift recipient available.`);
                }
            },
        },
        {
            id: 'issue_ultimatum', name: 'Issue Ultimatum', category: 'diplomatic', cooldownMonths: 12,
            desc: 'Demand tribute or submission from a weaker realm.',
            available: (c) => c.behavior.expansionism > 60 && c.weakestNeighbor,
            score: (c) => {
                if (!c.weakestNeighbor) return 0;
                let s = 5 + c.behavior.expansionism * 0.3 + c.behavior.militarism * 0.2;
                if (c.isStrong) s += 20;
                s += (c.profile.culture.sliders.aggression - 5) * 4;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                const target = c.weakestNeighbor;
                if (!target) return;
                if (target.id === 'player' && typeof cbShowOfferToPlayer === 'function') {
                    nai_showUltimatumOffer(c.realm, target);
                } else {
                    // AI-AI: chance target pays
                    if (chance(0.5) && typeof target.gold === 'number' && target.gold >= 100) {
                        target.gold -= 100;
                        if (typeof c.realm.gold === 'number') c.realm.gold += 100;
                    } else {
                        // Target refuses — could escalate to war
                        if (chance(0.3)) {
                            c.realm.atWar = true; target.atWar = true;
                            c.realm.cbWarWith = target.id; target.cbWarWith = c.realm.id;
                        }
                    }
                }
                nai_adjustMemory(c.realm.id, target.id, -20, 'Issued ultimatum');
                nai_recordAction(c, 'issue_ultimatum', target.id, `Issued ultimatum to ${target.name}.`);
            },
        },
        {
            id: 'form_coalition', name: 'Form Anti-Aggressor Coalition', category: 'diplomatic', cooldownMonths: 14,
            desc: 'Rally neighbors against a rising power.',
            available: (c) => c.strongestThreat && c.strongestThreatMil > c.mil * 1.3,
            score: (c) => {
                let s = 5 + c.behavior.diplomacy * 0.4;
                if (c.strongestThreat && c.strongestThreatMil > c.mil * 1.5) s += 35;
                if (c.profile.culture.sliders.loyalty > 6) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                const target = c.strongestThreat;
                if (!target) return;
                if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`${c.realm.name} is rallying a coalition against ${target.name}!`, 'alliance');
                // All neighbors of the target with low relation gain a small alliance
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id || o.id === target.id) return;
                        const rel = nai_getRelation(o.id, target.id);
                        if (rel < -20 && chance(0.4)) {
                            // Coalition members improve relations with us
                            nai_adjustMemory(c.realm.id, o.id, +15, 'Coalition');
                        }
                    });
                } catch (e) {}
                nai_recordAction(c, 'form_coalition', target.id, `Formed coalition against ${target.name}.`);
            },
        },

        // ============ ECONOMIC ============
        {
            id: 'build_trade_route', name: 'Establish Trade Route', category: 'economic', cooldownMonths: 8,
            desc: 'Build a new trade route to boost economy.',
            available: (c) => c.treasury >= 120,
            score: (c) => {
                let s = 12 + c.behavior.trade * 0.5;
                if (c.profile.culture.sliders.mercantile > 6) s += 25;
                if (!c.threatened) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 120);
                // Boost economy stat
                if (c.realm.stats) c.realm.stats.economy = clamp((c.realm.stats.economy || 5) + 1, 1, 10);
                if (typeof c.realm.gold === 'number') c.realm.gold += 25;  // immediate partial return
                nai_recordAction(c, 'build_trade_route', null, `Established a new trade route.`);
            },
        },
        {
            id: 'invest_development', name: 'Invest in Provincial Development', category: 'economic', cooldownMonths: 6,
            desc: 'Invest capital into developing provinces.',
            available: (c) => c.treasury >= 100,
            score: (c) => {
                let s = 14 + c.behavior.trade * 0.4;
                if (c.behavior.expansionism < 40) s += 15;
                if (c.isStable) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 100);
                if (c.realm.stats) {
                    c.realm.stats.economy = clamp((c.realm.stats.economy || 5) + 1, 1, 10);
                    c.realm.stats.stability = clamp((c.realm.stats.stability || 5) + 1, 1, 10);
                }
                nai_recordAction(c, 'invest_development', null, `Invested in provincial development.`);
            },
        },
        {
            id: 'raise_taxes', name: 'Raise Taxes', category: 'economic', cooldownMonths: 6,
            desc: 'Increase taxation for short-term revenue at the cost of stability.',
            available: (c) => true,
            score: (c) => {
                let s = 10 + (100 - c.behavior.internalFreedom) * 0.2;
                if (c.treasury < 50) s += 25;
                if (c.isUnstable) s -= 20;  // Don't raise taxes during unrest
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold += 80;
                c.realm.cbStability = clamp((c.realm.cbStability || 5) - 1, 1, 10);
                nai_recordAction(c, 'raise_taxes', null, `Raised taxes (+80g, -1 stability).`);
            },
        },
        {
            id: 'lower_taxes', name: 'Lower Taxes', category: 'economic', cooldownMonths: 8,
            desc: 'Lower taxes to win popular support.',
            available: (c) => c.treasury >= 30,
            score: (c) => {
                let s = 6 + c.behavior.internalFreedom * 0.2;
                if (c.isUnstable) s += 25;
                if (c.profile.culture.sliders.honor > 7 && c.isUnstable) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 30);
                c.realm.cbStability = clamp((c.realm.cbStability || 5) + 2, 1, 10);
                nai_recordAction(c, 'lower_taxes', null, `Lowered taxes to win popular support.`);
            },
        },
        {
            id: 'build_infrastructure', name: 'Build Infrastructure', category: 'economic', cooldownMonths: 10,
            desc: 'Construct roads, bridges, and harbors.',
            available: (c) => c.treasury >= 150,
            score: (c) => {
                let s = 10 + c.behavior.trade * 0.3 + c.behavior.centralization * 0.15;
                if (c.isStable) s += 10;
                if (c.profile.doctrines.includes('embrace_innovation')) s += 15;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 150);
                if (c.realm.stats) c.realm.stats.economy = clamp((c.realm.stats.economy || 5) + 2, 1, 10);
                nai_recordAction(c, 'build_infrastructure', null, `Built new infrastructure.`);
            },
        },

        // ============ INTERNAL ============
        {
            id: 'enact_law', name: 'Enact Law', category: 'internal', cooldownMonths: 12,
            desc: 'Pass a new law to strengthen the realm.',
            available: (c) => c.behavior.centralization > 50,
            score: (c) => {
                let s = 12 + c.behavior.centralization * 0.3;
                if (c.isStable) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                c.realm.cbStability = clamp((c.realm.cbStability || 5) + 1, 1, 10);
                nai_recordAction(c, 'enact_law', null, `Enacted a new royal law.`);
            },
        },
        {
            id: 'handle_unrest', name: 'Quell Unrest', category: 'internal', cooldownMonths: 4,
            desc: 'Address internal disorder through force or concession.',
            available: (c) => c.isUnstable,
            score: (c) => {
                if (!c.isUnstable) return 0;
                let s = 30 + (c.isUnstable ? 30 : 0);
                if (c.behavior.internalFreedom < 40) s += 20;  // Oppressive: crackdown
                else s += 10;  // Liberal: concession
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                c.realm.cbStability = clamp((c.realm.cbStability || 5) + 2, 1, 10);
                if (c.behavior.internalFreedom < 40 && typeof c.realm.gold === 'number') c.realm.gold += 20;  // Confiscations
                else if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 30);  // Concessions
                nai_recordAction(c, 'handle_unrest', null, `Quelled internal unrest.`);
            },
        },
        {
            id: 'appoint_officials', name: 'Appoint Officials', category: 'internal', cooldownMonths: 8,
            desc: 'Appoint loyal administrators to key positions.',
            available: (c) => c.behavior.centralization > 40,
            score: (c) => {
                let s = 12 + c.behavior.centralization * 0.3;
                if (c.isUnstable) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                c.realm.cbStability = clamp((c.realm.cbStability || 5) + 1, 1, 10);
                nai_recordAction(c, 'appoint_officials', null, `Appointed new officials.`);
            },
        },
        {
            id: 'enact_reform', name: 'Enact Reform', category: 'internal', cooldownMonths: 14,
            desc: 'Pursue a program of social or administrative reform.',
            available: (c) => true,
            score: (c) => {
                let s = 8 + c.behavior.centralization * 0.2;
                if (c.profile.doctrines.includes('embrace_innovation')) s += 25;
                if (c.profile.doctrines.includes('preserve_old_ways')) s = 0;  // Blocked by doctrine
                if (c.isStable) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (c.realm.stats) {
                    c.realm.stats.economy = clamp((c.realm.stats.economy || 5) + 1, 1, 10);
                    c.realm.stats.stability = clamp((c.realm.stats.stability || 5) + 1, 1, 10);
                }
                nai_recordAction(c, 'enact_reform', null, `Enacted a major reform.`);
            },
        },

        // ============ ESPIONAGE ============
        {
            id: 'send_spy', name: 'Send Spy Network', category: 'espionage', cooldownMonths: 6,
            desc: 'Establish a spy network in a rival realm.',
            available: (c) => c.treasury >= 60 && c.strongestThreat,
            score: (c) => {
                let s = 8 + (100 - c.behavior.diplomacy) * 0.15;
                if (c.threatened) s += 20;
                if (c.profile.culture.sliders.honor < 4) s += 10;  // Low-honor cultures scheme more
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 60);
                const target = c.strongestThreat;
                nai_recordAction(c, 'send_spy', target ? target.id : null, `Sent spy network${target ? ' to ' + target.name : ''}.`);
            },
        },
        {
            id: 'fabricate_claim', name: 'Fabricate Claim', category: 'espionage', cooldownMonths: 10,
            desc: 'Manufacture a legal claim on a neighbor\'s territory.',
            available: (c) => c.treasury >= 100 && c.behavior.expansionism > 50,
            score: (c) => {
                let s = 6 + c.behavior.expansionism * 0.2;
                if (c.profile.culture.sliders.honor < 5) s += 15;
                if (c.profile.doctrines.includes('might_makes_right')) s = 0;  // Doctrine blocks
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 100);
                const target = c.weakestNeighbor;
                nai_recordAction(c, 'fabricate_claim', target ? target.id : null, `Fabricated claim${target ? ' against ' + target.name : ''}.`);
            },
        },
        {
            id: 'sabotage_enemy', name: 'Sabotage Enemy', category: 'espionage', cooldownMonths: 8,
            desc: 'Sabotage a rival\'s economy or military.',
            available: (c) => c.strongestThreat && c.treasury >= 80,
            score: (c) => {
                let s = 6;
                if (c.atWar) s += 25;
                if (c.threatened) s += 15;
                if (c.profile.culture.sliders.honor < 4) s += 15;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 80);
                const target = c.strongestThreat;
                if (target) {
                    target.cbMilitary = Math.max(500, (target.cbMilitary || 5000) - randInt(300, 800));
                    if (target.id === 'player' && typeof updatePlayerResource === 'function') {
                        // Sabotage reduces player manpower slightly
                        try { updatePlayerResource('manpower', -randInt(50, 150), false); } catch (e) {}
                    }
                    nai_adjustMemory(c.realm.id, target.id, -10, 'Sabotage');
                }
                nai_recordAction(c, 'sabotage_enemy', target ? target.id : null, `Sabotaged ${target ? target.name : 'enemy'}.`);
            },
        },
        {
            id: 'assassinate_rival', name: 'Assassinate Rival', category: 'espionage', cooldownMonths: 14,
            desc: 'Attempt to assassinate a key rival figure.',
            available: (c) => c.treasury >= 150 && c.strongestThreat,
            score: (c) => {
                let s = 3;
                if (c.atWar) s += 15;
                if (c.profile.culture.sliders.honor < 3) s += 25;  // Very low honor only
                if (c.profile.culture.sliders.aggression > 8) s += 10;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 150);
                const target = c.strongestThreat;
                if (target && chance(0.3)) {
                    if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`A trusted advisor to ${target.name}'s ruler has been assassinated!`, 'collapse');
                    target.cbStability = clamp((target.cbStability || 5) - 2, 1, 10);
                }
                nai_recordAction(c, 'assassinate_rival', target ? target.id : null, `Attempted assassination in ${target ? target.name : 'rival realm'}.`);
            },
        },

        // ============ RELIGIOUS ============
        {
            id: 'build_temple', name: 'Build Temple', category: 'religious', cooldownMonths: 10,
            desc: 'Construct a temple to honor the faith.',
            available: (c) => c.treasury >= 120 && c.behavior.religiousZeal > 40,
            score: (c) => {
                let s = 8 + c.behavior.religiousZeal * 0.4;
                if (c.profile.culture.sliders.religiosity > 7) s += 20;
                if (c.profile.doctrines.includes('embrace_innovation')) s = 0;  // Innovation blocks temple
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold = Math.max(0, c.realm.gold - 120);
                c.realm.cbStability = clamp((c.realm.cbStability || 5) + 1, 1, 10);
                nai_recordAction(c, 'build_temple', null, `Built a new temple.`);
            },
        },
        {
            id: 'convert_province', name: 'Convert Province', category: 'religious', cooldownMonths: 8,
            desc: 'Send missionaries to convert a province.',
            available: (c) => c.behavior.religiousZeal > 50,
            score: (c) => {
                let s = 6 + c.behavior.religiousZeal * 0.3;
                if (c.profile.culture.sliders.religiosity > 7) s += 15;
                if (c.profile.doctrines.includes('convert_or_conquer')) s += 20;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                nai_recordAction(c, 'convert_province', null, `Sent missionaries to convert provinces.`);
            },
        },
        {
            id: 'call_holy_war', name: 'Call Holy War', category: 'religious', cooldownMonths: 18,
            desc: 'Declare a holy war against heathens.',
            available: (c) => !c.atWar && c.behavior.religiousZeal > 70,
            score: (c) => {
                let s = 4 + c.behavior.religiousZeal * 0.2;
                if (c.profile.doctrines.includes('convert_or_conquer')) s += 30;
                if (c.profile.culture.sliders.religiosity > 8) s += 20;
                // Find a heathen neighbor
                let hasHeathen = false;
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id) return;
                        if (c.realm.faithId && o.faithId && o.faithId !== c.realm.faithId) hasHeathen = true;
                    });
                } catch (e) {}
                if (!hasHeathen) s = 0;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                let target = null;
                try {
                    Object.values(gameData.diplomacy).forEach(o => {
                        if (o.id === c.realm.id || o.atWar) return;
                        if (c.realm.faithId && o.faithId && o.faithId !== c.realm.faithId) {
                            if (!target) target = o;
                        }
                    });
                } catch (e) {}
                if (target) {
                    c.realm.atWar = true; target.atWar = true;
                    c.realm.cbWarWith = target.id; target.cbWarWith = c.realm.id;
                    if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`${c.realm.name} has declared a holy war on ${target.name}!`, 'war');
                    nai_adjustMemory(c.realm.id, target.id, -30, 'Holy war');
                }
                nai_recordAction(c, 'call_holy_war', target ? target.id : null, `Called a holy war${target ? ' on ' + target.name : ''}.`);
            },
        },
        {
            id: 'raid_coast', name: 'Raid Coastal Neighbors', category: 'military', cooldownMonths: 5,
            desc: 'Launch coastal raids for plunder.',
            available: (c) => c.treasury < 200 || c.profile.doctrines.includes('raid_coastal'),
            score: (c) => {
                let s = 5;
                if (c.profile.doctrines.includes('raid_coastal')) s += 35;
                if (c.profile.culture.sliders.aggression > 7) s += 15;
                if (c.treasury < 50) s += 20;
                if (c.profile.doctrines.includes('expand_through_trade')) s = 0;
                return clamp(s, 0, 100);
            },
            execute: (c) => {
                if (typeof c.realm.gold === 'number') c.realm.gold += randInt(30, 80);
                else c.realm.gold = randInt(30, 80);
                // Damage a random neighbor's economy
                let target = null;
                try {
                    const candidates = Object.values(gameData.diplomacy).filter(o => o.id !== c.realm.id);
                    if (candidates.length) target = pick(candidates);
                } catch (e) {}
                if (target) {
                    if (target.stats) target.stats.economy = clamp((target.stats.economy || 5) - 1, 1, 10);
                    if (target.id === 'player' && typeof updatePlayerResource === 'function') {
                        try { updatePlayerResource('gold', -randInt(20, 50), false); } catch (e) {}
                    }
                    nai_adjustMemory(c.realm.id, target.id, -15, 'Raided');
                }
                if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`${c.realm.name} has raided coastal settlements!`, 'war');
                nai_recordAction(c, 'raid_coast', target ? target.id : null, `Raided coastal neighbors.`);
            },
        },
    ];

    // ===================================================================
    // 11. AI DECISION ENGINE — processNationalAI(realmId)
    // ===================================================================

    function nai_recordAction(ctx, actionId, targetId, summary) {
        try {
            const profile = ctx.profile;
            const month = (typeof getGlobalMonth === 'function') ? getGlobalMonth() : 0;
            const year = (gameState && gameState.date) ? gameState.date.year : 0;
            profile.lastActionMonth = month;
            profile.lastActionId = actionId;
            profile.actionHistory.unshift({ action: actionId, target: targetId, summary, month, year });
            if (profile.actionHistory.length > 20) profile.actionHistory.length = 20;
            // Set cooldown
            const action = NAI_ACTIONS.find(a => a.id === actionId);
            if (action && action.cooldownMonths) {
                profile.cooldowns[actionId] = month + action.cooldownMonths;
            }
            // Notify player if this is a major event affecting them
            if (targetId === 'player' && typeof addNotification === 'function') {
                const actionDef = NAI_ACTIONS.find(a => a.id === actionId);
                if (actionDef) {
                    try { addNotification('info', `${ctx.realm.name}: ${actionDef.name}`, summary); } catch (e) {}
                }
            }
            // Lore entry
            if (typeof addLoreEntry === 'function' && chance(0.3)) {
                try { addLoreEntry(`In the year ${year}, ${ctx.realm.name} ${summary.toLowerCase()}`); } catch (e) {}
            }
        } catch (e) { err('recordAction', e); }
    }

    function nai_isOnCooldown(profile, actionId) {
        const month = (typeof getGlobalMonth === 'function') ? getGlobalMonth() : 0;
        if (profile.cooldowns && profile.cooldowns[actionId] && profile.cooldowns[actionId] > month) return true;
        return false;
    }

    function nai_pickAction(ctx) {
        const profile = ctx.profile;
        const candidates = [];
        for (const action of NAI_ACTIONS) {
            // Skip if on cooldown
            if (nai_isOnCooldown(profile, action.id)) continue;
            // Skip if doctrine blocks
            if (!nai_doctrineAllows(profile, action.id)) continue;
            // Skip if not available
            let avail = false;
            try { avail = action.available(ctx); } catch (e) { avail = false; }
            if (!avail) continue;
            // Compute score
            let score = 0;
            try { score = action.score(ctx) || 0; } catch (e) { score = 0; }
            // Apply doctrine boost multiplier
            score *= nai_doctrineBoostMultiplier(profile, action.id);
            // Apply cultural slider influence
            score = nai_applyCultureModifier(profile, action, score);
            // Apply historical memory bias (avoid recently betrayed allies)
            score = nai_applyMemoryBias(ctx, action, score);
            // Add small randomization for variety
            score += Math.random() * 8;
            if (score > 0) candidates.push({ action, score });
        }
        if (!candidates.length) return null;
        // Sort by score desc
        candidates.sort((a, b) => b.score - a.score);
        // Pick top with small chance to pick 2nd
        if (candidates.length > 1 && chance(0.15)) return candidates[1].action;
        return candidates[0].action;
    }

    function nai_applyCultureModifier(profile, action, score) {
        const c = profile.culture.sliders;
        switch (action.category) {
            case 'military':
                score += (c.aggression - 5) * 0.8;
                break;
            case 'diplomatic':
                score += (c.formality - 5) * 0.4 + (c.loyalty - 5) * 0.4;
                break;
            case 'economic':
                score += (c.mercantile - 5) * 1.0;
                break;
            case 'espionage':
                // Low honor cultures scheme more
                score += (5 - c.honor) * 1.2;
                break;
            case 'religious':
                score += (c.religiosity - 5) * 1.2;
                break;
            case 'internal':
                score += (c.loyalty - 5) * 0.4;
                break;
        }
        // Cultural values
        if (profile.culture.values) {
            if (profile.culture.values.includes('honor') && action.category === 'espionage') score -= 5;
            if (profile.culture.values.includes('profit') && action.category === 'economic') score += 5;
            if (profile.culture.values.includes('glory') && (action.id === 'declare_war' || action.id === 'call_holy_war')) score += 8;
            if (profile.culture.values.includes('faith') && action.category === 'religious') score += 6;
            if (profile.culture.values.includes('tradition') && action.id === 'enact_reform') score -= 5;
            if (profile.culture.values.includes('progress') && (action.id === 'enact_reform' || action.id === 'build_infrastructure')) score += 6;
        }
        return score;
    }

    function nai_applyMemoryBias(ctx, action, score) {
        // If action targets a specific realm and historical memory is very positive, reduce aggressive actions
        if (action.id === 'declare_war' || action.id === 'issue_ultimatum' || action.id === 'raid_coast' || action.id === 'sabotage_enemy') {
            // Find likely target
            const target = ctx.weakestNeighbor || ctx.strongestThreat;
            if (target) {
                const mem = ctx.profile.historicalMemory[target.id] || 0;
                if (mem > 30) score -= 15;  // Don't attack friends
            }
        }
        return score;
    }

    function nai_processNationalAI(realmId) {
        try {
            nai_ensureState();
            const profile = nai_getRealmProfile(realmId);
            const ctx = nai_assessRealm(realmId);
            if (!ctx.realm) return;

            // Throttle: only act every 2 months (processAINations already throttles, but extra safety)
            const month = (typeof getGlobalMonth === 'function') ? getGlobalMonth() : 0;
            if (month - profile.lastActionMonth < 2) return;

            const action = nai_pickAction(ctx);
            if (!action) {
                // No action available — record idle
                profile.actionHistory.unshift({ action: 'idle', target: null, summary: 'Held counsel and waited.', month, year: (gameState.date ? gameState.date.year : 0) });
                if (profile.actionHistory.length > 20) profile.actionHistory.length = 20;
                profile.lastActionMonth = month;
                return;
            }
            // Execute
            try {
                action.execute(ctx);
            } catch (e) {
                err('execute ' + action.id, e);
            }
        } catch (e) { err('processNationalAI', e); }
    }

    function nai_processAllAIRealms() {
        try {
            nai_ensureState();
            if (typeof gameData === 'undefined' || !gameData.diplomacy) return;
            Object.keys(gameData.diplomacy).forEach(rid => {
                if (rid === 'player') return;
                nai_processNationalAI(rid);
            });
        } catch (e) { err('processAllAIRealms', e); }
    }

    // ===================================================================
    // 12. RELATIONSHIP MATRIX
    // ===================================================================

    function nai_getRelation(realmA, realmB) {
        try {
            nai_ensureState();
            if (realmA === realmB) return 100;
            const a = gameData.diplomacy[realmA] || {};
            const b = gameData.diplomacy[realmB] || {};
            const pa = nai_getRealmProfile(realmA);
            const pb = nai_getRealmProfile(realmB);
            let score = 0;

            // Base from existing relationValue (only meaningful for player)
            if (realmA === 'player' && typeof a.relationValue === 'number') score += a.relationValue * 0.5;
            if (realmB === 'player' && typeof b.relationValue === 'number') score += b.relationValue * 0.5;

            // Same culture: +20
            if (a.culture && b.culture && String(a.culture).toLowerCase() === String(b.culture).toLowerCase()) score += 20;
            else if (pa.culture.id && pb.culture.id && pa.culture.id === pb.culture.id) score += 20;

            // Same religion: +15
            const faithA = a.faithId || a.religion;
            const faithB = b.faithId || b.religion;
            if (faithA && faithB && faithA === faithB) score += 15;
            else if (faithA && faithB && faithA !== faithB) score -= 10;  // Heathen penalty

            // Opposing doctrines: -15 each
            const da = pa.doctrines || [];
            const db = pb.doctrines || [];
            da.forEach(did => {
                const d = NAI_DOCTRINES[did];
                if (d && d.opposes) {
                    d.opposes.forEach(opp => {
                        if (db.includes(opp)) score -= 15;
                    });
                }
            });

            // Cultural values alignment: +5 if shared, -5 if opposing
            const va = pa.culture.values || [];
            const vb = pb.culture.values || [];
            const shared = va.filter(v => vb.includes(v));
            score += shared.length * 5;
            // Opposing value pairs
            const opposingPairs = [['honor', 'profit'], ['faith', 'progress'], ['glory', 'harmony'], ['freedom', 'tradition']];
            opposingPairs.forEach(([x, y]) => {
                if ((va.includes(x) && vb.includes(y)) || (va.includes(y) && vb.includes(x))) score -= 5;
            });

            // Historical memory
            const memAB = pa.historicalMemory[realmB] || 0;
            const memBA = pb.historicalMemory[realmA] || 0;
            score += (memAB + memBA) * 0.3;

            // Xenophobia penalty
            const xeno = Math.max(pa.culture.sliders.xenophobia || 0, pb.culture.sliders.xenophobia || 0);
            if (xeno > 5 && !(a.culture && b.culture && a.culture === b.culture)) score -= (xeno - 5) * 3;

            // Alliance bonus
            if (a.alliance && b.alliance && (a.alliance !== false) && (b.alliance !== false)) score += 30;
            if (a.atWar && b.atWar && a.cbWarWith === b.id) score -= 60;

            return clamp(Math.round(score), -100, 100);
        } catch (e) {
            err('getRelation', e);
            return 0;
        }
    }

    function nai_adjustMemory(realmA, realmB, delta, reason) {
        try {
            nai_ensureState();
            const pa = nai_getRealmProfile(realmA);
            const pb = nai_getRealmProfile(realmB);
            pa.historicalMemory[realmB] = clamp((pa.historicalMemory[realmB] || 0) + delta, -100, 100);
            pb.historicalMemory[realmA] = clamp((pb.historicalMemory[realmA] || 0) + delta, -100, 100);
        } catch (e) { err('adjustMemory', e); }
    }

    function nai_decayMemory() {
        try {
            nai_ensureState();
            // Monthly decay: 1 point toward 0
            Object.keys(nai_state.realms).forEach(rid => {
                const mem = nai_state.realms[rid].historicalMemory || {};
                Object.keys(mem).forEach(other => {
                    const v = mem[other];
                    if (v > 0) mem[other] = Math.max(0, v - 1);
                    else if (v < 0) mem[other] = Math.min(0, v + 1);
                });
            });
        } catch (e) { err('decayMemory', e); }
    }

    // ===================================================================
    // 13. CULTURAL TENSION SYSTEM
    // ===================================================================

    function nai_ensureTension(provinceId, culture, rulerCulture) {
        nai_ensureState();
        if (!nai_state.tensions[provinceId]) {
            nai_state.tensions[provinceId] = {
                culture: culture || null,
                rulerCulture: rulerCulture || culture || null,
                friction: 0,
                assimilationProgress: 0,
                lastTickMonth: -1,
                unrestPenalty: 0,
            };
        } else {
            if (culture && !nai_state.tensions[provinceId].culture) nai_state.tensions[provinceId].culture = culture;
            if (rulerCulture && !nai_state.tensions[provinceId].rulerCulture) nai_state.tensions[provinceId].rulerCulture = rulerCulture;
        }
        return nai_state.tensions[provinceId];
    }

    function nai_processCulturalTension() {
        try {
            nai_ensureState();
            if (typeof mapState === 'undefined' || !mapState.provinces) return;
            const month = (typeof getGlobalMonth === 'function') ? getGlobalMonth() : 0;
            // Run every 3 months
            if (gameState._nai.lastTensionTick >= 0 && month - gameState._nai.lastTensionTick < 3) return;
            gameState._nai.lastTensionTick = month;

            mapState.provinces.forEach(p => {
                if (!p || p.terrain === 'sea' || p.owner === 'neutral') return;
                const ownerRealm = gameData.diplomacy[p.owner];
                if (!ownerRealm) return;
                const ownerCulture = ownerRealm.culture || (nai_getCulture(p.owner) || {}).name;
                const provinceCulture = p.culture || ownerCulture;
                const t = nai_ensureTension(p.id, provinceCulture, ownerCulture);

                // Check neighbors for cultural friction
                let frictionDelta = 0;
                try {
                    if (typeof getNeighbors === 'function') {
                        const neighbors = getNeighbors(p);
                        neighbors.forEach(n => {
                            if (!n || n.terrain === 'sea') return;
                            const nCulture = n.culture || (gameData.diplomacy[n.owner] && gameData.diplomacy[n.owner].culture) || ownerCulture;
                            if (nCulture && nCulture !== provinceCulture) frictionDelta += 2;
                        });
                    }
                } catch (e) {}

                // Xenophobia modifier: high xenophobia rulers oppress minorities
                if (provinceCulture !== ownerCulture) {
                    const ownerProfile = nai_getRealmProfile(p.owner);
                    const xeno = ownerProfile.culture.sliders.xenophobia || 0;
                    frictionDelta += xeno * 0.5;
                    // Assimilation: ruler culture slowly converts province culture
                    const assimilationRate = 1 + (ownerProfile.behavior.centralization * 0.05) + (xeno * 0.2);
                    t.assimilationProgress = clamp(t.assimilationProgress + assimilationRate, 0, 100);
                    // When assimilation completes, switch culture
                    if (t.assimilationProgress >= 100) {
                        p.culture = ownerCulture;
                        t.culture = ownerCulture;
                        t.assimilationProgress = 0;
                        t.friction = 0;
                        if (typeof cbAddWorldNews === 'function' && chance(0.4)) cbAddWorldNews(`The province of ${p.name || p.id} has adopted the ${ownerCulture} culture.`, 'info');
                    }
                } else {
                    // Same culture: friction decays
                    frictionDelta -= 3;
                    t.assimilationProgress = 0;
                }

                // Apply friction change with randomness
                t.friction = clamp(t.friction + frictionDelta + (Math.random() * 4 - 2), 0, 100);

                // Unrest penalty derived from friction
                t.unrestPenalty = Math.floor(t.friction * 0.3);

                // Cultural revival: oppressed minority cultures may rebel
                if (provinceCulture !== ownerCulture && t.friction > 80 && chance(0.05)) {
                    if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`Cultural revival in ${p.name || p.id}! The ${provinceCulture} people rise against ${ownerRealm.name}.`, 'collapse');
                    if (ownerRealm.cbStability) ownerRealm.cbStability = clamp(ownerRealm.cbStability - 2, 1, 10);
                    if (typeof p.garrison === 'number') p.garrison = Math.max(0, p.garrison - 20);
                    t.friction = 50;  // Reset partially after revolt
                }
            });
        } catch (e) { err('processCulturalTension', e); }
    }

    // ===================================================================
    // 14. CHARACTER CULTURAL DEVIATIONS
    // ===================================================================

    function nai_getCharCulturalProfile(charId) {
        try {
            nai_ensureState();
            // Accept either a character ID or a realm ID (fallback)
            const c = (typeof gameData !== 'undefined' && gameData.characters && gameData.characters[charId]) || null;
            // If charId is a diplomacy realm id, treat as realm (no character deviation)
            const isRealm = !!(typeof gameData !== 'undefined' && gameData.diplomacy && gameData.diplomacy[charId]);
            if (!c && !isRealm) return null;
            // Derive character's realm
            const realmId = isRealm ? charId : nai_getCharRealmId(charId);
            const realmProfile = realmId ? nai_getRealmProfile(realmId) : null;
            const baseCulture = realmProfile ? realmProfile.culture : NAI_CULTURE_PRESETS.andari;
            // Apply individual deviation (only for actual characters)
            const dev = (!isRealm && nai_state.charDeviations[charId]) || {};
            const sliders = {};
            Object.keys(baseCulture.sliders).forEach(k => {
                sliders[k] = clamp((baseCulture.sliders[k] || 0) + (dev[k] || 0), 0, 10);
            });
            return {
                charId, realmId, isRealm,
                culture: { id: baseCulture.id, name: baseCulture.name, sliders, values: baseCulture.values },
                dialogueStyle: realmProfile ? realmProfile.dialogueStyle : 'formal_militaristic',
                deviation: dev,
            };
        } catch (e) { err('getCharCulturalProfile', e); return null; }
    }

    function nai_setCharDeviation(charId, slider, value) {
        nai_ensureState();
        if (!nai_state.charDeviations[charId]) nai_state.charDeviations[charId] = {};
        nai_state.charDeviations[charId][slider] = clamp(value, -5, 5);
    }

    function nai_getCharRealmId(charId) {
        try {
            const c = gameData.characters && gameData.characters[charId];
            if (!c) return null;
            // Player's courtiers/vassals → player realm
            if (c.id === 'player') return 'player';
            if (gameData.vassals && gameData.vassals.includes(charId)) return 'player';
            if (c.court === 'player') return 'player';
            // Custom kingdom court
            if (c.court && c.court !== 'wanderer' && gameData.diplomacy && gameData.diplomacy[c.court]) return c.court;
            // Try location-based match
            if (c.location) {
                const matches = Object.values(gameData.diplomacy).find(r => r.name && c.location.includes(r.name));
                if (matches) return matches.id;
            }
            return 'player';  // Default fallback
        } catch (e) { return 'player'; }
    }

    // Auto-generate deviations for newly created characters
    function nai_assignCharDeviation(charId) {
        try {
            nai_ensureState();
            if (nai_state.charDeviations[charId]) return;
            const c = gameData.characters && gameData.characters[charId];
            if (!c) return;
            // Generate deviation: -3..+3 per slider, biased by character traits
            const dev = {};
            const traitInfluence = {
                'Greedy': { mercantile: +3, honor: -1 },
                'Honest': { honor: +3 },
                'Deceitful': { honor: -3 },
                'Brave': { aggression: +2, honor: +1 },
                'Craven': { aggression: -3, loyalty: -1 },
                'Ambitious': { ambition: +3 },
                'Content': { ambition: -3 },
                'Zealous': { religiosity: +3, xenophobia: +1 },
                'Cynical': { religiosity: -3 },
                'Loyal': { loyalty: +3 },
                'Gregarious': { mercantile: +1, formality: -1 },
                'Wrathful': { aggression: +3 },
                'Kind': { honor: +1, aggression: -1 },
                'Scholar': { formality: +1 },
                'Paranoid': { loyalty: -1, xenophobia: +1 },
                'Mercenary Leader': { mercantile: +2, honor: -2 },
            };
            (c.traits || []).forEach(t => {
                const inf = traitInfluence[t];
                if (inf) Object.keys(inf).forEach(k => { dev[k] = (dev[k] || 0) + inf[k]; });
            });
            // Random fluctuation
            ['honor', 'aggression', 'formality', 'religiosity', 'xenophobia', 'ambition', 'loyalty', 'mercantile'].forEach(k => {
                if (dev[k] === undefined) dev[k] = Math.floor(Math.random() * 5) - 2;
            });
            nai_state.charDeviations[charId] = dev;
        } catch (e) { err('assignCharDeviation', e); }
    }

    // ===================================================================
    // 15. DIALOGUE STYLE INTEGRATION (BG3 hook)
    // ===================================================================

    function nai_getCharDialogueStyle(charId) {
        const prof = nai_getCharCulturalProfile(charId);
        if (!prof) return NAI_DIALOGUE_STYLES.formal_militaristic;
        return NAI_DIALOGUE_STYLES[prof.dialogueStyle] || NAI_DIALOGUE_STYLES.formal_militaristic;
    }

    // Flavor a generated line with dialogue style greeting/farewell/threat/compliment
    function nai_flavorLine(charId, text, kind) {
        try {
            const style = nai_getCharDialogueStyle(charId);
            if (!style) return text;
            let phrase = '';
            switch (kind) {
                case 'greeting': phrase = pick(style.greetings); break;
                case 'farewell': phrase = pick(style.farewells); break;
                case 'threat': phrase = pick(style.threats); break;
                case 'compliment': phrase = pick(style.compliments); break;
                case 'flourish': phrase = pick(style.flourishes); break;
                default: return text;
            }
            if (!phrase) return text;
            // For formal styles: prepend greeting, append farewell
            // For casual: append inline
            if (style.formality === 'formal') {
                if (kind === 'greeting') return phrase + ' ' + text;
                if (kind === 'farewell') return text + ' ' + phrase;
                if (kind === 'threat') return text + ' ' + phrase;
                if (kind === 'compliment') return phrase + ' ' + text;
                if (kind === 'flourish') return text + ' — ' + phrase + '.';
            } else if (style.formality === 'casual') {
                if (kind === 'greeting') return phrase + ' ' + text;
                if (kind === 'farewell') return text + ' ' + phrase;
                if (kind === 'threat') return text + ' ' + phrase;
                if (kind === 'compliment') return text + ' ' + phrase;
            } else { // blunt
                if (kind === 'greeting') return phrase + ' ' + text;
                if (kind === 'farewell') return text + ' ' + phrase;
                if (kind === 'threat') return phrase + ' ' + text;
                if (kind === 'compliment') return phrase + ' ' + text;
            }
            return text;
        } catch (e) { err('flavorLine', e); return text; }
    }

    // BG3 hook: wrap startDialogue to add greeting prefix
    function nai_hookBG3() {
        try {
            if (typeof window.bg3_startDialogue !== 'function' || window.bg3_startDialogue._naiWrapped) return;
            const orig = window.bg3_startDialogue;
            window.bg3_startDialogue = function (npcId, goalId, topicId) {
                const r = orig.apply(this, arguments);
                try {
                    // After dialogue starts, mutate the first NPC log entry to add a greeting
                    setTimeout(() => {
                        try {
                            // Find latest NPC message in DOM and prepend greeting
                            const log = document.getElementById('bg3-dialogue-log');
                            if (!log) return;
                            const msgs = log.querySelectorAll('.bg3-msg-npc, .bg3-msg-npc-text, [data-speaker="npc"]');
                            if (!msgs.length) return;
                            const last = msgs[msgs.length - 1];
                            const textEl = last.querySelector('.bg3-msg-text') || last;
                            const orig_text = textEl.textContent || textEl.innerText || '';
                            const flavored = nai_flavorLine(npcId, orig_text, 'greeting');
                            if (flavored !== orig_text) textEl.textContent = flavored;
                        } catch (e) {}
                    }, 60);
                } catch (e) { err('bg3_startDialogue post', e); }
                return r;
            };
            window.bg3_startDialogue._naiWrapped = true;
        } catch (e) { err('hookBG3 start', e); }

        try {
            if (typeof window.bg3_selectOption !== 'function' || window.bg3_selectOption._naiWrapped) return;
            const orig2 = window.bg3_selectOption;
            window.bg3_selectOption = function (optionIdx) {
                const r = orig2.apply(this, arguments);
                try {
                    // After NPC responds, flavor the latest NPC message based on the player's chosen approach
                    setTimeout(() => {
                        try {
                            const npcId = (window.bg3_current && window.bg3_current.npcId) || null;
                            if (!npcId) return;
                            const log = document.getElementById('bg3-dialogue-log');
                            if (!log) return;
                            const msgs = log.querySelectorAll('[data-speaker="npc"], .bg3-msg-npc');
                            if (!msgs.length) return;
                            const last = msgs[msgs.length - 1];
                            const textEl = last.querySelector('.bg3-msg-text') || last;
                            const orig_text = textEl.textContent || textEl.innerText || '';
                            // Detect approach from data attribute
                            const approach = last.getAttribute('data-approach') || '';
                            let kind = 'flourish';
                            if (/threat| intimidate/.test(approach)) kind = 'threat';
                            else if (/flatter| charm| compliment/.test(approach)) kind = 'compliment';
                            const flavored = nai_flavorLine(npcId, orig_text, kind);
                            if (flavored !== orig_text) textEl.textContent = flavored;
                        } catch (e) {}
                    }, 80);
                } catch (e) { err('bg3_selectOption post', e); }
                return r;
            };
            window.bg3_selectOption._naiWrapped = true;
        } catch (e) { err('hookBG3 select', e); }
    }

    // ===================================================================
    // 16. AI DIPLOMATIC OFFERS TO PLAYER
    // ===================================================================

    function nai_showAllianceOffer(realm, target) {
        try {
            if (typeof cbShowOfferToPlayer !== 'function') return;
            cbShowOfferToPlayer({
                id: `nai_ally_${getGlobalMonth()}_${Math.floor(Math.random() * 9999)}`,
                from: realm.id, type: 'alliance',
                title: `Alliance Proposal from ${realm.name}`,
                text: `${realm.name} proposes a formal alliance between your realms. Their ${nai_getCulture(realm.id).name} culture values ${nai_getCulture(realm.id).values.join(', ')}. Accepting will bind your houses.`,
                acceptText: 'Accept Alliance', declineText: 'Politely Decline',
                onAccept: () => {
                    realm.alliance = true;
                    if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realm.id, 25, 'Alliance accepted');
                    if (typeof updatePlayerResource === 'function') updatePlayerResource('prestige', 30, false);
                    if (typeof addNotification === 'function') addNotification('success', 'Alliance Formed', `You are now allied with ${realm.name}.`);
                    if (typeof addLoreEntry === 'function') addLoreEntry(`You formed an alliance with ${realm.name} in ${gameState.date.year}.`);
                    nai_adjustMemory(realm.id, 'player', +30, 'Alliance accepted');
                },
                onDecline: () => {
                    if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realm.id, -10, 'Alliance declined');
                    if (typeof addNotification === 'function') addNotification('info', 'Alliance Declined', `You declined ${realm.name}'s alliance proposal.`);
                    nai_adjustMemory(realm.id, 'player', -5, 'Alliance declined');
                },
            });
        } catch (e) { err('showAllianceOffer', e); }
    }

    function nai_showTradeOffer(realm, target) {
        try {
            if (typeof cbShowOfferToPlayer !== 'function') return;
            const income = 6 + Math.floor((realm.stats && realm.stats.economy || 5) * 0.5);
            cbShowOfferToPlayer({
                id: `nai_trade_${getGlobalMonth()}_${Math.floor(Math.random() * 9999)}`,
                from: realm.id, type: 'trade',
                title: `Trade Agreement from ${realm.name}`,
                text: `Merchants from ${realm.name} propose a trade agreement. Their ${nai_getCulture(realm.id).name} merchants speak of profit and partnership. Monthly income +${income}g.`,
                acceptText: 'Sign the Treaty', declineText: 'Reject',
                onAccept: () => {
                    gameState.monthlyIncomeModifiers = (gameState.monthlyIncomeModifiers || 0) + income;
                    if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realm.id, 15, 'Trade agreement');
                    if (typeof addNotification === 'function') addNotification('success', 'Trade Signed', `Trade agreement with ${realm.name} boosts your income by ${income}g/month.`);
                    nai_adjustMemory(realm.id, 'player', +10, 'Trade accepted');
                },
                onDecline: () => {
                    if (typeof addNotification === 'function') addNotification('info', 'Trade Rejected', `You rejected ${realm.name}'s trade proposal.`);
                },
            });
        } catch (e) { err('showTradeOffer', e); }
    }

    function nai_showUltimatumOffer(realm, target) {
        try {
            if (typeof cbShowOfferToPlayer !== 'function') return;
            const tribute = 80 + Math.floor(Math.random() * 80);
            cbShowOfferToPlayer({
                id: `nai_ult_${getGlobalMonth()}_${Math.floor(Math.random() * 9999)}`,
                from: realm.id, type: 'threat',
                title: `Ultimatum from ${realm.name}`,
                text: `${realm.name} sends an ultimatum: pay ${tribute} gold within the month, or face their armies. Their ${nai_getCulture(realm.id).name} culture values ${pick(nai_getCulture(realm.id).values)} — they will not back down.`,
                acceptText: `Pay Tribute (-${tribute}g)`, declineText: 'Refuse! (Risk of War)',
                onAccept: () => {
                    if (gameState.gold >= tribute) {
                        if (typeof updatePlayerResource === 'function') updatePlayerResource('gold', -tribute, false);
                        if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realm.id, 15, 'Tribute paid');
                        if (typeof addNotification === 'function') addNotification('info', 'Tribute Paid', `You paid tribute to ${realm.name}.`);
                    } else {
                        if (typeof addNotification === 'function') addNotification('warning', 'Insufficient Gold', 'You could not afford the tribute!');
                        if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realm.id, -20, 'Failed tribute');
                    }
                },
                onDecline: () => {
                    if (typeof updateDiplomacyRelation === 'function') updateDiplomacyRelation(realm.id, -20, 'Ultimatum refused');
                    if (typeof addNotification === 'function') addNotification('danger', 'Ultimatum Refused', `${realm.name} is furious!`);
                    const playerMil = (typeof calculatePlayerMilitaryStrength === 'function') ? calculatePlayerMilitaryStrength() : 5000;
                    const realmMil = typeof realm.cbMilitary === 'number' ? realm.cbMilitary : 5000;
                    if (chance(0.6) && realmMil > playerMil * 0.7) {
                        realm.atWar = true;
                        const warId = `war_${realm.id}_ult_${gameState.date.year}`;
                        gameData.wars[warId] = { id: warId, name: `War with ${realm.name}`, type: "AI Ultimatum", score: 0, attackers: [realm.id], defenders: ["player"], goal: `${realm.name} demands submission!`, active: true };
                        if (typeof cbAddWorldNews === 'function') cbAddWorldNews(`${realm.name} has declared war on you after you refused their ultimatum!`, 'war');
                    }
                },
            });
        } catch (e) { err('showUltimatumOffer', e); }
    }

    // ===================================================================
    // 17. AI DISPLAY — Diplomacy Detail Modal Panel
    // ===================================================================

    function nai_renderBehaviorBars(behavior) {
        const labels = {
            expansionism: 'Expansionism', diplomacy: 'Diplomacy', trade: 'Trade',
            religiousZeal: 'Religious Zeal', militarism: 'Militarism',
            internalFreedom: 'Internal Freedom', centralization: 'Centralization',
        };
        return Object.keys(labels).map(k => {
            const v = behavior[k] || 0;
            const color = v > 70 ? '#c93030' : v > 50 ? '#d4af37' : v > 30 ? '#5fa7c4' : '#6a7a8a';
            return `<div class="nai-bar-row">
                <span class="nai-bar-label">${labels[k]}</span>
                <div class="nai-bar-track"><div class="nai-bar-fill" style="width:${v}%;background:${color}"></div></div>
                <span class="nai-bar-val">${v}</span>
            </div>`;
        }).join('');
    }

    function nai_renderCultureSliders(sliders) {
        const labels = {
            honor: 'Honor', aggression: 'Aggression', formality: 'Formality',
            religiosity: 'Religiosity', xenophobia: 'Xenophobia', ambition: 'Ambition',
            loyalty: 'Loyalty', mercantile: 'Mercantile',
        };
        return Object.keys(labels).map(k => {
            const v = sliders[k] || 0;
            const pct = (v / 10) * 100;
            const color = v >= 8 ? '#d4af37' : v >= 6 ? '#9c88cc' : v >= 4 ? '#5fa7c4' : '#6a7a8a';
            return `<div class="nai-bar-row nai-culture-bar">
                <span class="nai-bar-label">${labels[k]}</span>
                <div class="nai-bar-track"><div class="nai-bar-fill" style="width:${pct}%;background:${color}"></div></div>
                <span class="nai-bar-val">${v}/10</span>
            </div>`;
        }).join('');
    }

    function nai_renderDoctrines(doctrineIds) {
        if (!doctrineIds || !doctrineIds.length) return '<p class="nai-empty">No doctrines defined.</p>';
        return doctrineIds.map(id => {
            const d = NAI_DOCTRINES[id];
            if (!d) return '';
            const catColor = {
                military: '#c93030', diplomatic: '#5fa7c4', economic: '#4cae4c',
                religious: '#d4af37', internal: '#9c88cc',
            }[d.category] || '#6a7a8a';
            return `<div class="nai-doctrine-card">
                <div class="nai-doctrine-head"><span class="nai-doctrine-cat" style="background:${catColor}">${d.category}</span><strong>${d.name}</strong></div>
                <p class="nai-doctrine-desc">${d.desc}</p>
            </div>`;
        }).join('');
    }

    function nai_renderDialogueSample(styleId) {
        const s = NAI_DIALOGUE_STYLES[styleId] || NAI_DIALOGUE_STYLES.formal_militaristic;
        return `<div class="nai-dialogue-sample">
            <div class="nai-ds-row"><span class="nai-ds-label">Greeting:</span> <em>"${pick(s.greetings)}"</em></div>
            <div class="nai-ds-row"><span class="nai-ds-label">Farewell:</span> <em>"${pick(s.farewells)}"</em></div>
            <div class="nai-ds-row"><span class="nai-ds-label">Threat:</span> <em>"${pick(s.threats)}"</em></div>
            <div class="nai-ds-row"><span class="nai-ds-label">Compliment:</span> <em>"${pick(s.compliments)}"</em></div>
            <div class="nai-ds-row"><span class="nai-ds-label">Style:</span> <strong>${s.name}</strong></div>
        </div>`;
    }

    function nai_renderStrategicAssessment(realmId) {
        try {
            const ctx = nai_assessRealm(realmId);
            const lines = [];
            if (ctx.threatened) lines.push(`<span class="nai-tag nai-tag-warn">Threatened</span>`);
            if (ctx.atWar) lines.push(`<span class="nai-tag nai-tag-danger">At War</span>`);
            if (ctx.allied) lines.push(`<span class="nai-tag nai-tag-good">Allied</span>`);
            if (ctx.isWeak) lines.push(`<span class="nai-tag nai-tag-warn">Weak</span>`);
            if (ctx.isStrong) lines.push(`<span class="nai-tag nai-tag-good">Strong</span>`);
            if (ctx.isStable) lines.push(`<span class="nai-tag nai-tag-good">Stable</span>`);
            if (ctx.isUnstable) lines.push(`<span class="nai-tag nai-tag-danger">Unstable</span>`);
            // Predicted next action
            const next = nai_predictNextAction(realmId);
            lines.push(`<div class="nai-predict"><strong>Predicted focus:</strong> ${next}</div>`);
            return `<div class="nai-assessment">${lines.join('')}</div>`;
        } catch (e) {
            return '<div class="nai-assessment"><em>Assessment unavailable.</em></div>';
        }
    }

    function nai_predictNextAction(realmId) {
        try {
            const ctx = nai_assessRealm(realmId);
            const profile = ctx.profile;
            // Score top 3 actions and report their categories
            const candidates = [];
            for (const action of NAI_ACTIONS) {
                if (nai_isOnCooldown(profile, action.id)) continue;
                if (!nai_doctrineAllows(profile, action.id)) continue;
                let avail = false;
                try { avail = action.available(ctx); } catch (e) { avail = false; }
                if (!avail) continue;
                let score = 0;
                try { score = action.score(ctx) || 0; } catch (e) { continue; }
                score *= nai_doctrineBoostMultiplier(profile, action.id);
                score = nai_applyCultureModifier(profile, action, score);
                candidates.push({ action, score });
            }
            candidates.sort((a, b) => b.score - a.score);
            if (!candidates.length) return 'Holding counsel';
            const top = candidates.slice(0, 3).map(c => c.action.name);
            return top.join(' · ');
        } catch (e) { return 'Unknown'; }
    }

    function nai_renderRelationsMatrix(realmId) {
        try {
            const others = Object.keys(gameData.diplomacy).filter(id => id !== realmId).slice(0, 8);
            if (!others.length) return '<p class="nai-empty">No other known realms.</p>';
            const rows = others.map(oid => {
                const rel = nai_getRelation(realmId, oid);
                const cls = rel >= 25 ? 'nai-rel-pos' : rel <= -25 ? 'nai-rel-neg' : 'nai-rel-neu';
                const otherRealm = gameData.diplomacy[oid];
                return `<div class="nai-rel-row">
                    <span class="nai-rel-name">${otherRealm ? otherRealm.name : oid}</span>
                    <span class="nai-rel-val ${cls}">${rel >= 0 ? '+' : ''}${rel}</span>
                </div>`;
            }).join('');
            return `<div class="nai-rel-matrix">${rows}</div>`;
        } catch (e) {
            return '<p class="nai-empty">Relations matrix unavailable.</p>';
        }
    }

    function nai_renderActionHistory(realmId) {
        try {
            const profile = nai_getRealmProfile(realmId);
            const hist = profile.actionHistory || [];
            if (!hist.length) return '<p class="nai-empty">No recent actions.</p>';
            return '<ul class="nai-history-list">' + hist.slice(0, 6).map(h => {
                const actionDef = NAI_ACTIONS.find(a => a.id === h.action);
                const name = actionDef ? actionDef.name : (h.action === 'idle' ? 'Idle' : h.action);
                return `<li><span class="nai-hist-date">Y${h.year}</span> <strong>${name}</strong>${h.target ? ' → ' + (gameData.diplomacy[h.target] ? gameData.diplomacy[h.target].name : h.target) : ''}<br><span class="nai-hist-sum">${h.summary || ''}</span></li>`;
            }).join('') + '</ul>';
        } catch (e) { return '<p class="nai-empty">History unavailable.</p>'; }
    }

    function nai_renderAIPanel(realmId) {
        try {
            nai_ensureState();
            const profile = nai_getRealmProfile(realmId);
            const culture = profile.culture || NAI_CULTURE_PRESETS.andari;
            const html = `
                <div class="nai-panel" id="nai-ai-panel">
                    <h3 class="nai-panel-title">National Behavior AI</h3>
                    <div class="nai-section">
                        <h4>Strategic Personality</h4>
                        <div class="nai-bar-grid">${nai_renderBehaviorBars(profile.behavior)}</div>
                    </div>
                    <div class="nai-section">
                        <h4>Active Doctrines (${profile.doctrines.length})</h4>
                        <div class="nai-doctrine-grid">${nai_renderDoctrines(profile.doctrines)}</div>
                    </div>
                    <div class="nai-section">
                        <h4>Cultural Identity — ${culture.name}</h4>
                        <div class="nai-culture-grid">
                            <div class="nai-bar-grid">${nai_renderCultureSliders(culture.sliders)}</div>
                            <div class="nai-culture-values">
                                <strong>Cultural Values:</strong>
                                <div class="nai-values-tags">${(culture.values || []).map(v => `<span class="nai-value-tag">${v}</span>`).join('')}</div>
                            </div>
                        </div>
                    </div>
                    <div class="nai-section">
                        <h4>Dialogue Style</h4>
                        ${nai_renderDialogueSample(profile.dialogueStyle)}
                    </div>
                    <div class="nai-section">
                        <h4>Strategic Assessment</h4>
                        ${nai_renderStrategicAssessment(realmId)}
                    </div>
                    <div class="nai-section">
                        <h4>Relationship Matrix</h4>
                        ${nai_renderRelationsMatrix(realmId)}
                    </div>
                    <div class="nai-section">
                        <h4>Recent Actions</h4>
                        ${nai_renderActionHistory(realmId)}
                    </div>
                </div>
            `;
            return html;
        } catch (e) {
            err('renderAIPanel', e);
            return '<div class="nai-panel"><em>AI panel unavailable.</em></div>';
        }
    }

    function nai_injectAIPanelIntoDetail(realmId) {
        try {
            const container = (typeof uiElements !== 'undefined' && uiElements.detailSpecificContent) || document.getElementById('detail-specific-content');
            if (!container) return;
            // Avoid double-injection
            if (document.getElementById('nai-ai-panel')) {
                document.getElementById('nai-ai-panel').remove();
            }
            const wrapper = document.createElement('div');
            wrapper.innerHTML = nai_renderAIPanel(realmId);
            container.appendChild(wrapper.firstChild);
        } catch (e) { err('injectAIPanelIntoDetail', e); }
    }

    // ===================================================================
    // 18. CSS INJECTION
    // ===================================================================

    function nai_injectCSS() {
        try {
            if (document.getElementById('nai-styles')) return;
            const css = `
<style id="nai-styles">
.nai-panel {
    margin-top: 18px; padding: 14px; border: 1px solid #6a5a3a; border-radius: 6px;
    background: rgba(40, 32, 20, 0.4); color: var(--text-color, #e8e0d0);
}
.nai-panel-title {
    margin: 0 0 10px 0; color: var(--accent-color, #d4af37);
    font-family: 'Trajan Pro', 'Cinzel', serif; font-size: 1.1em;
    border-bottom: 1px solid #6a5a3a; padding-bottom: 6px;
}
.nai-section { margin-bottom: 14px; }
.nai-section h4 {
    margin: 0 0 6px 0; color: var(--accent-color, #d4af37); font-size: 0.95em;
    font-family: 'Trajan Pro', 'Cinzel', serif;
}
.nai-bar-grid { display: flex; flex-direction: column; gap: 4px; }
.nai-bar-row {
    display: grid; grid-template-columns: 130px 1fr 36px;
    align-items: center; gap: 8px; font-size: 0.85em;
}
.nai-bar-label { color: var(--text-muted, #a09080); }
.nai-bar-track {
    height: 8px; background: rgba(0,0,0,0.4); border-radius: 4px;
    border: 1px solid rgba(106, 90, 58, 0.5); overflow: hidden;
}
.nai-bar-fill { height: 100%; transition: width 0.4s ease; border-radius: 3px; }
.nai-bar-val { text-align: right; color: var(--text-color, #e8e0d0); font-size: 0.85em; }
.nai-culture-bar .nai-bar-val { color: var(--accent-color, #d4af37); }
.nai-doctrine-grid, .nai-culture-grid { display: grid; gap: 8px; }
.nai-culture-grid { grid-template-columns: 2fr 1fr; gap: 14px; }
.nai-doctrine-card {
    padding: 8px 10px; background: rgba(20, 16, 10, 0.5);
    border: 1px solid rgba(106, 90, 58, 0.5); border-radius: 4px;
}
.nai-doctrine-head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.nai-doctrine-head strong { font-size: 0.9em; color: var(--text-color, #e8e0d0); }
.nai-doctrine-cat {
    font-size: 0.7em; padding: 2px 6px; border-radius: 3px;
    color: #1a1a1a; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px;
}
.nai-doctrine-desc { margin: 0; font-size: 0.82em; color: var(--text-muted, #a09080); font-style: italic; }
.nai-culture-values { padding: 8px 10px; background: rgba(20, 16, 10, 0.5); border: 1px solid rgba(106, 90, 58, 0.5); border-radius: 4px; }
.nai-values-tags { margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px; }
.nai-value-tag {
    padding: 2px 8px; background: rgba(212, 175, 55, 0.15);
    border: 1px solid rgba(212, 175, 55, 0.5); border-radius: 10px;
    color: var(--accent-color, #d4af37); font-size: 0.8em; text-transform: capitalize;
}
.nai-dialogue-sample {
    padding: 10px; background: rgba(20, 16, 10, 0.5);
    border: 1px solid rgba(106, 90, 58, 0.5); border-radius: 4px;
}
.nai-ds-row { margin-bottom: 6px; font-size: 0.88em; }
.nai-ds-label { color: var(--text-muted, #a09080); display: inline-block; min-width: 90px; }
.nai-ds-row em { color: var(--text-color, #e8e0d0); }
.nai-assessment { padding: 8px 10px; background: rgba(20, 16, 10, 0.4); border-radius: 4px; }
.nai-tag {
    display: inline-block; padding: 2px 8px; border-radius: 3px;
    font-size: 0.78em; margin-right: 4px; margin-bottom: 4px;
    border: 1px solid currentColor;
}
.nai-tag-good { color: #5cd460; }
.nai-tag-warn { color: #d4af37; }
.nai-tag-danger { color: #c93030; }
.nai-predict { margin-top: 8px; font-size: 0.88em; }
.nai-rel-matrix { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.nai-rel-row {
    display: flex; justify-content: space-between;
    padding: 4px 8px; background: rgba(20, 16, 10, 0.4); border-radius: 3px;
    font-size: 0.85em;
}
.nai-rel-pos { color: #5cd460; font-weight: bold; }
.nai-rel-neg { color: #c93030; font-weight: bold; }
.nai-rel-neu { color: var(--text-muted, #a09080); }
.nai-history-list { list-style: none; padding: 0; margin: 0; max-height: 200px; overflow-y: auto; }
.nai-history-list li {
    padding: 6px 8px; border-bottom: 1px solid rgba(106, 90, 58, 0.3);
    font-size: 0.85em;
}
.nai-hist-date { color: var(--accent-color, #d4af37); margin-right: 6px; font-weight: bold; }
.nai-hist-sum { color: var(--text-muted, #a09080); font-style: italic; font-size: 0.92em; }
.nai-empty { color: var(--text-muted, #a09080); font-style: italic; padding: 8px; }
.nai-toast-host {
    position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%);
    z-index: 10010; display: flex; flex-direction: column; gap: 6px;
    pointer-events: none; max-width: 380px;
}
.nai-toast {
    padding: 8px 14px; background: rgba(30, 24, 16, 0.95);
    border: 1px solid #6a5a3a; border-radius: 4px; color: #e8e0d0;
    font-size: 0.88em; box-shadow: 0 4px 16px rgba(0,0,0,0.6);
    animation: naiToastIn 0.3s ease;
}
.nai-toast.nai-toast-good { border-color: #5cd460; color: #5cd460; }
.nai-toast.nai-toast-warn { border-color: #d4af37; color: #d4af37; }
.nai-toast.nai-toast-danger { border-color: #c93030; color: #ff8080; }
@keyframes naiToastIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
</style>`;
            document.head.insertAdjacentHTML('beforeend', css);
        } catch (e) { err('injectCSS', e); }
    }

    function nai_injectToastHost() {
        try {
            if (document.getElementById('nai-toast-host')) return;
            const host = document.createElement('div');
            host.id = 'nai-toast-host';
            host.className = 'nai-toast-host';
            document.body.appendChild(host);
        } catch (e) { err('injectToastHost', e); }
    }

    function nai_toast(text, kind) {
        try {
            const host = document.getElementById('nai-toast-host');
            if (!host) return;
            const el = document.createElement('div');
            el.className = 'nai-toast' + (kind ? ' nai-toast-' + kind : '');
            el.textContent = text;
            host.appendChild(el);
            setTimeout(() => { try { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s'; } catch (e) {} }, 3500);
            setTimeout(() => { try { el.remove(); } catch (e) {} }, 4000);
        } catch (e) { err('toast', e); }
    }

    // ===================================================================
    // 19. HOOKS
    // ===================================================================

    function nai_installHooks() {
        // --- Hook 1: processAINations — wrap to call nai_processAllAIRealms BEFORE original
        try {
            const orig = window.processAINations;
            if (typeof orig === 'function' && !orig._naiWrapped) {
                const wrapped = function () {
                    try { nai_processAllAIRealms(); } catch (e) { err('processAINations pre', e); }
                    return orig.apply(this, arguments);
                };
                wrapped._naiWrapped = true;
                window.processAINations = wrapped;
            }
        } catch (e) { err('hook processAINations', e); }

        // --- Hook 2: progressTime — wrap to call nai_processCulturalTension + nai_decayMemory + char deviation assignment AFTER original
        try {
            const orig = window.progressTime;
            if (typeof orig === 'function' && !orig._naiWrapped) {
                const wrapped = function () {
                    const r = orig.apply(this, arguments);
                    try {
                        nai_ensureState();
                        const month = (typeof getGlobalMonth === 'function') ? getGlobalMonth() : 0;
                        // Cultural tension every 3 months (function checks internally)
                        nai_processCulturalTension();
                        // Memory decay every month
                        nai_decayMemory();
                        // Auto-assign deviations for new characters every 6 months
                        if (month - gameState._nai.lastMonthlyTick >= 6) {
                            gameState._nai.lastMonthlyTick = month;
                            try {
                                if (typeof gameData !== 'undefined' && gameData.characters) {
                                    Object.keys(gameData.characters).forEach(cid => {
                                        if (!nai_state.charDeviations[cid]) nai_assignCharDeviation(cid);
                                    });
                                }
                            } catch (e) {}
                        }
                    } catch (e) { err('progressTime post', e); }
                    return r;
                };
                wrapped._naiWrapped = true;
                window.progressTime = wrapped;
            }
        } catch (e) { err('hook progressTime', e); }

        // --- Hook 3: showDetailModal — wrap to inject AI panel for diplomacy detail
        try {
            const orig = window.showDetailModal;
            if (typeof orig === 'function' && !orig._naiWrapped) {
                const wrapped = function (type, id) {
                    const r = orig.apply(this, arguments);
                    try {
                        if (type === 'diplomacy' && id) {
                            setTimeout(() => { try { nai_injectAIPanelIntoDetail(id); } catch (e) {} }, 100);
                        } else if (type === 'character' && id) {
                            // Also show cultural profile summary for characters
                            setTimeout(() => { try { nai_injectCharCulturalPanel(id); } catch (e) {} }, 100);
                        }
                    } catch (e) { err('showDetailModal post', e); }
                    return r;
                };
                wrapped._naiWrapped = true;
                window.showDetailModal = wrapped;
            }
        } catch (e) { err('hook showDetailModal', e); }

        // --- Hook 4: buildSaveObject — persist _nai
        try {
            const orig = window.buildSaveObject;
            if (typeof orig === 'function' && !orig._naiWrapped) {
                const wrapped = function () {
                    let obj = {};
                    try { obj = orig.apply(this, arguments) || {}; } catch (e) { err('buildSaveObject orig', e); obj = {}; }
                    try {
                        nai_ensureState();
                        obj._nai = {
                            realms: nai_state.realms,
                            tensions: nai_state.tensions,
                            charDeviations: nai_state.charDeviations,
                            lastMonthlyTick: gameState._nai.lastMonthlyTick,
                            lastTensionTick: gameState._nai.lastTensionTick,
                            nextId: nai_state.nextId,
                        };
                    } catch (e) { err('buildSaveObject post', e); }
                    return obj;
                };
                wrapped._naiWrapped = true;
                window.buildSaveObject = wrapped;
            }
        } catch (e) { err('hook buildSaveObject', e); }

        // --- Hook 5: applySaveObject — restore _nai
        try {
            const orig = window.applySaveObject;
            if (typeof orig === 'function' && !orig._naiWrapped) {
                const wrapped = function (obj) {
                    const r = orig.apply(this, arguments);
                    try {
                        if (obj && obj._nai) {
                            nai_ensureState();
                            const s = obj._nai;
                            if (s.realms) nai_state.realms = s.realms;
                            if (s.tensions) nai_state.tensions = s.tensions;
                            if (s.charDeviations) nai_state.charDeviations = s.charDeviations;
                            if (typeof s.lastMonthlyTick === 'number') gameState._nai.lastMonthlyTick = s.lastMonthlyTick;
                            if (typeof s.lastTensionTick === 'number') gameState._nai.lastTensionTick = s.lastTensionTick;
                            if (typeof s.nextId === 'number') nai_state.nextId = s.nextId;
                        }
                    } catch (e) { err('applySaveObject post', e); }
                    return r;
                };
                wrapped._naiWrapped = true;
                window.applySaveObject = wrapped;
            }
        } catch (e) { err('hook applySaveObject', e); }

        // --- Hook 6: finalizeSetupAndStartGame — init all realms after game setup
        try {
            const orig = window.finalizeSetupAndStartGame;
            if (typeof orig === 'function' && !orig._naiWrapped) {
                const wrapped = function () {
                    const r = orig.apply(this, arguments);
                    try {
                        setTimeout(() => {
                            try {
                                nai_initAllRealms();
                                nai_assignPlayerRealmCulture();
                                nai_toast('National AI system engaged.', 'good');
                            } catch (e) { err('finalize post', e); }
                        }, 200);
                    } catch (e) { err('finalizeSetupAndStartGame post', e); }
                    return r;
                };
                wrapped._naiWrapped = true;
                window.finalizeSetupAndStartGame = wrapped;
            }
        } catch (e) { err('hook finalizeSetupAndStartGame', e); }

        // --- Hook 7: BG3 dialogue
        nai_hookBG3();
    }

    // Apply player's nation creator culture to player realm
    function nai_assignPlayerRealmCulture() {
        try {
            nai_ensureState();
            const profile = nai_getRealmProfile('player');
            // Pull culture name from setupState
            const cultureName = nai_getDefaultCultureName();
            const matched = Object.keys(NAI_CULTURE_PRESETS).find(k => NAI_CULTURE_PRESETS[k].name.toLowerCase() === String(cultureName).toLowerCase());
            if (matched) {
                profile.culture = JSON.parse(JSON.stringify(NAI_CULTURE_PRESETS[matched]));
                profile.dialogueStyle = NAI_CULTURE_PRESETS[matched].dialogueStyle;
            }
            // Player's doctrines from setup choices
            try {
                if (typeof setupState !== 'undefined' && setupState.nationConfig) {
                    const cfg = setupState.nationConfig;
                    // Map government to a doctrine
                    const govDoctrineMap = {
                        'kingdom': 'seek_balance_power',
                        'empire': 'might_makes_right',
                        'republic': 'expand_through_trade',
                        'theocracy': 'convert_or_conquer',
                        'tribal': 'never_surrender_territory',
                        'merchant_republic': 'expand_through_trade',
                        'military_junta': 'mercenaries_honorable',
                        'elective_monarchy': 'always_honor_alliances',
                    };
                    if (cfg.government && govDoctrineMap[cfg.government] && !profile.doctrines.includes(govDoctrineMap[cfg.government])) {
                        profile.doctrines.unshift(govDoctrineMap[cfg.government]);
                        profile.doctrines = profile.doctrines.slice(0, 5);
                    }
                    // Map ideology
                    const ideoDoctrineMap = {
                        'expansionist': 'might_makes_right',
                        'isolationist': 'isolationist_until_provoked',
                        'religious': 'convert_or_conquer',
                        'mercantile': 'expand_through_trade',
                        'militarist': 'mercenaries_honorable',
                        'traditionalist': 'preserve_old_ways',
                        'progressive': 'embrace_innovation',
                    };
                    if (cfg.ideology && ideoDoctrineMap[cfg.ideology] && !profile.doctrines.includes(ideoDoctrineMap[cfg.ideology])) {
                        profile.doctrines.unshift(ideoDoctrineMap[cfg.ideology]);
                        profile.doctrines = profile.doctrines.slice(0, 5);
                    }
                }
            } catch (e) { err('assignPlayerRealmCulture doctrines', e); }
        } catch (e) { err('assignPlayerRealmCulture', e); }
    }

    // Inject cultural profile summary for a character into the detail modal
    function nai_injectCharCulturalPanel(charId) {
        try {
            const prof = nai_getCharCulturalProfile(charId);
            if (!prof) return;
            const container = (typeof uiElements !== 'undefined' && uiElements.detailSpecificContent) || document.getElementById('detail-specific-content');
            if (!container) return;
            if (document.getElementById('nai-char-panel')) document.getElementById('nai-char-panel').remove();
            const c = prof.culture;
            const style = NAI_DIALOGUE_STYLES[prof.dialogueStyle] || NAI_DIALOGUE_STYLES.formal_militaristic;
            const wrapper = document.createElement('div');
            wrapper.innerHTML = `
                <div class="nai-panel" id="nai-char-panel">
                    <h3 class="nai-panel-title">Cultural Heritage — ${c.name}</h3>
                    <div class="nai-section">
                        <h4>Cultural Sliders (with personal deviation)</h4>
                        <div class="nai-bar-grid">${nai_renderCultureSliders(c.sliders)}</div>
                    </div>
                    <div class="nai-section">
                        <h4>Values</h4>
                        <div class="nai-values-tags">${(c.values || []).map(v => `<span class="nai-value-tag">${v}</span>`).join('')}</div>
                    </div>
                    <div class="nai-section">
                        <h4>Speech Style — ${style.name}</h4>
                        ${nai_renderDialogueSample(prof.dialogueStyle)}
                    </div>
                </div>
            `;
            container.appendChild(wrapper.firstChild);
        } catch (e) { err('injectCharCulturalPanel', e); }
    }

    // ===================================================================
    // 20. INIT
    // ===================================================================

    function nai_init() {
        try {
            nai_ensureState();
            nai_injectCSS();
            nai_injectToastHost();
            nai_installHooks();
            console.log('[NAI] National AI + Culture + Dialogue module v' + NAI_VERSION + ' loaded.');
        } catch (e) { err('init', e); }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => nai_init());
    } else {
        nai_init();
    }

    // Late init: ensure all realms have profiles 2.5s after load
    setTimeout(() => { try { nai_ensureState(); nai_initAllRealms(); nai_assignPlayerRealmCulture(); } catch (e) {} }, 2500);

    // ===================================================================
    // 21. PUBLIC API
    // ===================================================================
    window.nai_getBehavior = nai_getBehavior;
    window.nai_setBehavior = nai_setBehavior;
    window.nai_getDoctrines = nai_getDoctrines;
    window.nai_getDoctrineIds = nai_getDoctrineIds;
    window.nai_setDoctrines = nai_setDoctrines;
    window.nai_getCulture = nai_getCulture;
    window.nai_setCulture = nai_setCulture;
    window.nai_getDialogueStyle = nai_getDialogueStyle;
    window.nai_getDialogueStyleId = nai_getDialogueStyleId;
    window.nai_setDialogueStyle = nai_setDialogueStyle;
    window.nai_getRealmProfile = nai_getRealmProfile;
    window.nai_processNationalAI = nai_processNationalAI;
    window.nai_processAllAIRealms = nai_processAllAIRealms;
    window.nai_getRelation = nai_getRelation;
    window.nai_adjustMemory = nai_adjustMemory;
    window.nai_getCharCulturalProfile = nai_getCharCulturalProfile;
    window.nai_setCharDeviation = nai_setCharDeviation;
    window.nai_assignCharDeviation = nai_assignCharDeviation;
    window.nai_getCharDialogueStyle = nai_getCharDialogueStyle;
    window.nai_flavorLine = nai_flavorLine;
    window.nai_renderAIPanel = nai_renderAIPanel;
    window.nai_predictNextAction = nai_predictNextAction;
    window.nai_toast = nai_toast;
    window.nai_initAllRealms = nai_initAllRealms;

    window.__nai = {
        version: NAI_VERSION,
        state: nai_state,
        doctrines: NAI_DOCTRINES,
        cultures: NAI_CULTURE_PRESETS,
        dialogueStyles: NAI_DIALOGUE_STYLES,
        archetypes: NAI_ARCHETYPES,
        actions: NAI_ACTIONS,
        getBehavior: nai_getBehavior,
        getCulture: nai_getCulture,
        getDoctrines: nai_getDoctrines,
        getRelation: nai_getRelation,
        predictNextAction: nai_predictNextAction,
        flavorLine: nai_flavorLine,
    };
})();
// ===== END TASK 13-c: NATIONAL BEHAVIOR AI + CULTURAL IDENTITY + DIALOGUE STYLE =====
