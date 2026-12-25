(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});
  const { NAMES_POOL, ARCHETYPES } = BG.constants;
  const { skillLabel, cid } = BG.utils;
  const { RANK_CYCLE } = BG.constants;

  function generateOpponent(usedNames) {
    let name;
    do {
      name = NAMES_POOL[Math.floor(Math.random() * NAMES_POOL.length)];
    } while (usedNames.has(name));
    usedNames.add(name);

    const arch = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
    const skill = Math.random();
    return {
      key: `ai-${name.toLowerCase()}`,
      name,
      archetype: arch.key,
      vibe: `${skillLabel(skill)} · ${arch.vibe}`,
      weights: {
        bluffFreq: arch.bluffFreq,
        challengeFreq: arch.challengeFreq,
        caution: arch.caution,
      },
      skill,
    };
  }

  /* Pick `n` cards to bluff away. Prefer singletons and ranks furthest
     ahead in the cycle so near-future truthful plays stay in hand. */
  function pickDumpCards(player, rank, n, exclude) {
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

  /* Choose 1–4 cards to play this turn, claiming `state.currentRank`. */
  function aiSelectPlay(player, state) {
    const rank = state.currentRank;
    const w = player.personality.weights;
    const trueCards = player.hand.filter((c) => c.rank === rank);
    let cards = [];

    if (trueCards.length > 0) {
      // Honest baseline: shed up to 4 real copies.
      const n = Math.min(trueCards.length, 4);
      cards = trueCards.slice(0, n);
      // Occasionally pad with 1 extra bluff card to shed faster.
      if (
        cards.length < 4 &&
        player.hand.length - cards.length > 0 &&
        Math.random() < w.bluffFreq * 0.4
      ) {
        cards = cards.concat(pickDumpCards(player, rank, 1, cards));
      }
    } else {
      // Forced bluff: dump 1–3 cards depending on bluffFreq and hand pressure.
      const pressure = player.hand.length >= 11 ? 1 : 0;
      let n = 1;
      const r = Math.random();
      if (r < w.bluffFreq * 0.45 + pressure * 0.2) n = 2;
      if (r < w.bluffFreq * 0.12) n = 3;
      n = Math.min(n, player.hand.length, 4);
      cards = pickDumpCards(player, rank, n, []);
    }
    return cards;
  }

  /* Decide whether an AI calls Bullshit on `lastPlay`. */
  function aiWantsChallenge(ai, lp, state) {
    const rank = lp.claimedRank;
    const held = ai.hand.filter((c) => c.rank === rank).length;
    const claimed = lp.count;
    const w = ai.personality.weights;
    let score = 0;

    // Provable lie: held + claimed exceeds the 4 copies in the deck.
    if (held + claimed > 4) score += 1.0 * (0.6 + 0.4 * ai.personality.skill);
    // Larger claims are inherently more suspicious.
    score += (claimed - 1) * 0.12;
    // Holding copies makes the claim less plausible.
    score += held * 0.10;

    // Go-out pressure: if unchallenged and hand is empty, they win immediately.
    const actor = state.players[lp.playerIndex];
    if (actor.hand.length === 0) score += 0.55;
    else if (actor.hand.length <= 2) score += 0.18;

    // Pile risk penalty (scaled by caution, caps at 34+ cards).
    score -= Math.min(0.4, state.pile.length * 0.012) * w.caution * 1.6;

    // Personality baseline + skill-scaled noise.
    score += (w.challengeFreq - 0.5) * 0.45;
    score += (Math.random() - 0.5) * (1 - ai.personality.skill) * 0.85;

    return score >= 0.5;
  }

  BG.ai = {
    generateOpponent,
    pickDumpCards,
    aiSelectPlay,
    aiWantsChallenge,
  };
})(window);
