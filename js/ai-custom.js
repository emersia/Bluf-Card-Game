(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});
  const { NAMES_POOL, ARCHETYPES, RANK_CYCLE } = BG.constants;
  const { skillLabel, cid } = BG.utils;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function generateOpponent(usedNames, baseIntel) {
    let name;
    do {
      name = NAMES_POOL[Math.floor(Math.random() * NAMES_POOL.length)];
    } while (usedNames.has(name));
    usedNames.add(name);

    const arch = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
    const rawIntel = Number.isFinite(Number(baseIntel)) ? Number(baseIntel) : 65;
    const target = clamp(Math.round(rawIntel), 0, 100);

    let intelligence;
    if (target === 0) {
      intelligence = 0; // Strictly clamped at 0% (no spread).
    } else if (target === 100) {
      intelligence = 100; // Strictly clamped at 100% (no spread).
    } else {
      const spread = Math.round(Math.random() * 20 - 10); // -10% to +10%
      intelligence = clamp(target + spread, 0, 100);
    }

    const skill = intelligence / 100;
    const tier = skillLabel(skill);
    return {
      key: `ai-${name.toLowerCase()}`,
      name,
      archetype: arch.key,
      archetypeVibe: arch.vibe,
      tierLabel: tier,
      intelligence,
      vibe: `${tier} · ${arch.vibe}`,
      weights: {
        bluffFreq: arch.bluffFreq,
        challengeFreq: arch.challengeFreq,
        caution: arch.caution,
      },
      skill,
    };
  }

  /* Smart dump selection (matches js/ai.js): singletons first, furthest ahead in RANK_CYCLE. */
  function pickDumpCardsSmart(player, rank, n, exclude) {
    const excl = new Set(exclude.map(cid));
    const rankCount = {};
    for (const c of player.hand) {
      rankCount[c.rank] = (rankCount[c.rank] || 0) + 1;
    }
    const curPos = RANK_CYCLE.indexOf(rank);
    const seqPos = (r) => (RANK_CYCLE.indexOf(r) - curPos + RANK_CYCLE.length) % RANK_CYCLE.length;

    const candidates = player.hand.filter((c) => !excl.has(cid(c)) && c.rank !== rank);
    candidates.sort(
      (a, b) => rankCount[a.rank] - rankCount[b.rank] || seqPos(b.rank) - seqPos(a.rank)
    );
    if (candidates.length >= n) return candidates.slice(0, n);

    const extra = player.hand.filter((c) => !excl.has(cid(c)) && !candidates.includes(c));
    return candidates.concat(extra).slice(0, n);
  }

  /* Clueless dump selection: purely random cards from hand (no cycle/singleton sorting). */
  function pickDumpCardsRandom(player, rank, n, exclude) {
    const excl = new Set(exclude.map(cid));
    const offRank = player.hand.filter((c) => !excl.has(cid(c)) && c.rank !== rank);
    const pool = offRank.length >= n
      ? offRank.slice()
      : player.hand.filter((c) => !excl.has(cid(c)));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, n);
  }

  function pickDumpCards(player, rank, n, exclude, skill) {
    if (Math.random() < skill) {
      return pickDumpCardsSmart(player, rank, n, exclude);
    }
    return pickDumpCardsRandom(player, rank, n, exclude);
  }

  /* Play selection scaled smoothly by skill (0.00 clueless/random -> 1.00 full ai.js smarts). */
  function aiSelectPlay(player, state) {
    const rank = state.currentRank;
    const w = player.personality.weights;
    const skill = clamp(Number(player.personality.skill) || 0, 0, 1);
    const trueCards = player.hand.filter((c) => c.rank === rank);
    let cards = [];

    if (trueCards.length > 0) {
      let n = Math.min(trueCards.length, 4);
      // Lower-skill bots may forget to play all matching cards.
      const forgetChance = lerp(0.45, 0.0, skill);
      if (n >= 2 && Math.random() < forgetChance) {
        n = 1 + Math.floor(Math.random() * (n - 1));
      }
      cards = trueCards.slice(0, n);

      // At 0% skill, may even carelessly play a random off-rank card instead of matches.
      if (skill === 0 && player.hand.length > 1 && Math.random() < 0.35) {
        return pickDumpCardsRandom(player, rank, 1, []);
      }

      // Smart padding with an extra bluff card scales smoothly up to ai.js's bluffFreq * 0.4.
      if (
        cards.length < 4 &&
        player.hand.length - cards.length > 0 &&
        Math.random() < w.bluffFreq * 0.4 * skill
      ) {
        cards = cards.concat(pickDumpCards(player, rank, 1, cards, skill));
      }
    } else {
      // Forced bluff: blend from random 1–2 card dumps (0%) to ai.js's pressure + bluffFreq sizing (100%).
      const pressure = player.hand.length >= 11 ? 1 : 0;
      const smartDoubleProb = w.bluffFreq * 0.45 + pressure * 0.2;
      const smartTripleProb = w.bluffFreq * 0.12;
      const doubleProb = lerp(0.15, smartDoubleProb, skill);
      const tripleProb = lerp(0.0, smartTripleProb, skill);

      let n = 1;
      const r = Math.random();
      if (r < doubleProb) n = 2;
      if (r < tripleProb) n = 3;
      n = Math.min(n, player.hand.length, 4);
      cards = pickDumpCards(player, rank, n, [], skill);
    }

    return cards;
  }

  /* Challenge decision scaled linearly by skill (0.00 clueless -> 1.00 exact ai.js weights). */
  function aiWantsChallenge(ai, lp, state) {
    const rank = lp.claimedRank;
    const held = ai.hand.filter((c) => c.rank === rank).length;
    const claimed = lp.count;
    const w = ai.personality.weights;
    const skill = clamp(Number(ai.personality.skill) || 0, 0, 1);
    let score = 0;

    // Provable lie bonus: 0.0 at 0% skill -> 1.0 at 100% skill (matches ai.js at skill=1).
    if (held + claimed > 4) {
      score += lerp(0.0, 1.0, skill);
    }

    // Claim size & held copies scale linearly up to ai.js (0.12 / 0.10).
    score += (claimed - 1) * lerp(0.015, 0.12, skill);
    score += held * lerp(0.01, 0.10, skill);

    // Go-out pressure scales linearly up to ai.js (0.55 / 0.18).
    const actor = state.players[lp.playerIndex];
    if (actor.hand.length === 0) score += lerp(0.05, 0.55, skill);
    else if (actor.hand.length <= 2) score += lerp(0.02, 0.18, skill);

    // Pile risk penalty scales linearly up to ai.js (caution * 1.6).
    score -= Math.min(0.4, state.pile.length * 0.012) * w.caution * lerp(0.35, 1.6, skill);

    // Archetype baseline scales linearly up to ai.js (0.45).
    score += (w.challengeFreq - 0.5) * lerp(0.05, 0.45, skill);

    // Random noise scales linearly down from wide clueless hesitation at 0% to deterministic at 100%.
    const noiseSpan = lerp(1.2, 0.0, skill);
    score += (Math.random() - 0.5) * noiseSpan;

    return score >= 0.5;
  }

  const AICustom = {
    generateOpponent,
    pickDumpCardsSmart,
    pickDumpCardsRandom,
    aiSelectPlay,
    aiWantsChallenge,
  };

  root.AICustom = AICustom;
  BG.aiCustom = AICustom;
})(window);
