(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});
  const { NAMES_POOL, ARCHETYPES } = BG.constants;
  const { cid } = BG.utils;

  /* Relaxed, casual beginner-friendly AI ("ai2").
     Mirrors js/ai.js without modifying it, so Classic and Casual
     modes remain cleanly isolated. */
  function generateOpponent(usedNames) {
    let name;
    do {
      name = NAMES_POOL[Math.floor(Math.random() * NAMES_POOL.length)];
    } while (usedNames.has(name));
    usedNames.add(name);

    const arch = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
    const skill = 0.05 + Math.random() * 0.25;
    return {
      key: `ai-${name.toLowerCase()}`,
      name,
      archetype: arch.key,
      vibe: `Casual · ${arch.vibe}`,
      weights: {
        bluffFreq: arch.bluffFreq,
        challengeFreq: arch.challengeFreq,
        caution: arch.caution,
      },
      skill,
    };
  }

  /* Pick `n` random cards from hand (no singleton/cycle-distance optimization). */
  function pickRandomCards(player, rank, n) {
    const offRank = player.hand.filter((c) => c.rank !== rank);
    const pool = offRank.length >= n ? offRank.slice() : player.hand.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const chosen = pool.slice(0, n);
    // Keep IDs unique even on fallback paths.
    const seen = new Set();
    return chosen.filter((c) => {
      const id = cid(c);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  /* Play 1–4 matching cards if held (occasionally forgetting/playing fewer).
     When forced to bluff, toss 1 random card (rarely 2). */
  function ai2SelectPlay(player, state) {
    const rank = state.currentRank;
    const trueCards = player.hand.filter((c) => c.rank === rank);

    if (trueCards.length > 0) {
      let n = Math.min(trueCards.length, 4);
      // Casually play 1 fewer card ~22% of the time when holding 2+ matches.
      if (n >= 2 && Math.random() < 0.22) {
        n -= 1;
      }
      return trueCards.slice(0, n);
    }

    // Forced bluff: usually 1 random card, rarely 2 if hand has 6+ cards.
    let n = 1;
    if (player.hand.length >= 6 && Math.random() < 0.15) {
      n = 2;
    }
    n = Math.min(n, player.hand.length, 4);
    return pickRandomCards(player, rank, n);
  }

  /* Forgiving challenge heuristic: does NOT automatically punish provable lies,
     rarely calls BS on small claims, and uses moderate go-out pressure. */
  function ai2WantsChallenge(ai, lp, state) {
    const rank = lp.claimedRank;
    const held = ai.hand.filter((c) => c.rank === rank).length;
    const claimed = lp.count;
    const w = ai.personality.weights;
    let score = 0;

    // Only a mild bonus on provable lies so beginners aren't instantly punished.
    if (held + claimed > 4) score += 0.38;

    // Gentle suspicion for bigger claims and copies held in own hand.
    score += (claimed - 1) * 0.07;
    score += held * 0.06;

    // Moderate go-out pressure instead of aggressive call spamming.
    const actor = state.players[lp.playerIndex];
    if (actor.hand.length === 0) score += 0.34;
    else if (actor.hand.length <= 2) score += 0.08;

    // Cautious about picking up a big pile.
    score -= Math.min(0.35, state.pile.length * 0.015) * 0.85;

    // Very soft personality nudge + generous random hesitation.
    score += (w.challengeFreq - 0.5) * 0.20;
    score += (Math.random() - 0.5) * 0.70;

    return score >= 0.55;
  }

  const AI2 = {
    generateOpponent,
    ai2SelectPlay,
    ai2WantsChallenge,
    // Convenience aliases mirroring js/ai.js signatures.
    aiSelectPlay: ai2SelectPlay,
    aiWantsChallenge: ai2WantsChallenge,
  };

  root.AI2 = AI2;
  BG.ai2 = AI2;
})(window);
