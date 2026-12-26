(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});
  const {
    SUITS, RANK_VAL, RANK_PLURAL, SPEED_MULT, CHIP_COLORS, QUIPS,
  } = BG.constants;
  const {
    nextRank, pick, buildDeck, shuffle, cid, cardLabel, claimText,
  } = BG.utils;

  /* =============================================================
     Clean Pausable Timer Scheduler (no global setTimeout patch)
     ============================================================= */
  class PauseableScheduler {
    constructor() {
      this._paused = false;
      this._timers = new Set();
    }

    get isPaused() {
      return this._paused;
    }

    schedule(fn, delay) {
      const ms = Math.max(0, Number(delay) || 0);
      const entry = {
        fn,
        remaining: ms,
        startedAt: 0,
        nativeId: null,
        done: false,
      };
      this._timers.add(entry);
      if (!this._paused) {
        this._startEntry(entry);
      }
      return {
        cancel: () => this._cancelEntry(entry),
      };
    }

    _startEntry(entry) {
      if (entry.done) return;
      entry.startedAt = Date.now();
      entry.nativeId = window.setTimeout(() => {
        if (entry.done) return;
        entry.done = true;
        entry.nativeId = null;
        this._timers.delete(entry);
        entry.fn();
      }, entry.remaining);
    }

    _cancelEntry(entry) {
      if (entry.done) return;
      entry.done = true;
      if (entry.nativeId !== null) {
        window.clearTimeout(entry.nativeId);
        entry.nativeId = null;
      }
      this._timers.delete(entry);
    }

    pause() {
      if (this._paused) return;
      this._paused = true;
      const now = Date.now();
      for (const entry of this._timers) {
        if (entry.nativeId !== null) {
          window.clearTimeout(entry.nativeId);
          entry.nativeId = null;
          entry.remaining = Math.max(0, entry.remaining - (now - entry.startedAt));
        }
      }
    }

    resume() {
      if (!this._paused) return;
      this._paused = false;
      for (const entry of Array.from(this._timers)) {
        if (!entry.done && entry.nativeId === null) {
          this._startEntry(entry);
        }
      }
    }

    clearAll() {
      for (const entry of Array.from(this._timers)) {
        this._cancelEntry(entry);
      }
    }
  }

  const scheduler = new PauseableScheduler();

  function sleep(ms) {
    return new Promise((resolve) => {
      scheduler.schedule(resolve, ms);
    });
  }

  function state() {
    return BG.state;
  }

  function stale(ep) {
    return state().epoch !== ep;
  }

  function humanPlayer() {
    return state().players[0];
  }

  function speedMult() {
    const s = state();
    return s.winner !== null ? 4 : SPEED_MULT[s.config.aiSpeed - 1] || 1;
  }

  function aiPause(ms) {
    return ms / speedMult();
  }

  function animDur() {
    return state().winner !== null ? 120 : 340;
  }

  function nextIndex(from) {
    return (from + 1) % state().players.length;
  }

  function sortHumanHand() {
    const h = humanPlayer();
    if (!h) return;
    h.hand.sort(
      (a, b) =>
        RANK_VAL[b.rank] - RANK_VAL[a.rank] ||
        SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit)
    );
  }

  function clearQuips() {
    for (const p of state().players) {
      p._quip = '';
      p._caught = false;
    }
  }

  function clearChallengeTimers(ch) {
    if (!ch || !ch.timers) return;
    for (const handle of ch.timers) {
      if (handle && typeof handle.cancel === 'function') handle.cancel();
    }
    ch.timers = [];
  }

  function pauseGame() {
    scheduler.pause();
    const ch = state().challenge;
    if (ch && !ch.resolved) {
      const now = Date.now();
      ch.remainingMs = Math.max(0, ch.remainingMs - (now - ch.segmentStartedAt));
      if (BG.ui && BG.ui.freezeCountdownBar) {
        BG.ui.freezeCountdownBar();
      }
    }
  }

  function resumeGame() {
    const ch = state().challenge;
    if (ch && !ch.resolved) {
      ch.segmentStartedAt = Date.now();
      if (BG.ui && BG.ui.resumeCountdownBar) {
        BG.ui.resumeCountdownBar(ch.remainingMs);
      }
    }
    scheduler.resume();
  }

  function activeAi() {
    if (state().config.aiMode === 'custom' && (BG.aiCustom || root.AICustom)) {
      return BG.aiCustom || root.AICustom;
    }
    return BG.ai;
  }

  /* =============================================================
     Game Setup & Deal
     ============================================================= */
  function initGame(config) {
    const s = state();
    if (s.challenge) clearChallengeTimers(s.challenge);
    s.epoch++;
    s.config = Object.assign({}, s.config, config);
    s.players = [
      {
        id: 'human',
        name: 'You',
        isHuman: true,
        personality: { vibe: '', skill: 1 },
        hand: [],
        color: CHIP_COLORS[0],
      },
    ];
    const aiMod = activeAi();
    const usedNames = new Set();
    for (let i = 0; i < s.config.numOpponents; i++) {
      const personality = aiMod.generateOpponent(usedNames, s.config.customIntel);
      s.players.push({
        id: personality.key,
        name: personality.name,
        isHuman: false,
        personality,
        hand: [],
        color: CHIP_COLORS[(i + 1) % CHIP_COLORS.length],
      });
    }
    s.pile = [];
    s.lastPlay = null;
    s.reveal = null;
    s.challenge = null;
    s.selected = null;
    s.winner = null;
    s.currentRank = 'A';
    s.turnCounter = 0;
    s.inFlightCards.clear();
    s.dealerIndex = Math.floor(Math.random() * s.players.length);

    if (scheduler.isPaused) scheduler.resume();
    if (BG.stats) BG.stats.startMatch(s.config.numOpponents, s.players);
    startGame();
  }

  async function startGame() {
    const s = state();
    const deck = shuffle(buildDeck());
    s.phase = 'dealing';
    s.message = 'Shuffling…';
    clearQuips();
    BG.ui.render();

    const ep = s.epoch;
    await BG.ui.shuffleAnimation(ep);
    if (stale(ep)) return;

    s.message = 'Dealing the whole deck…';
    BG.ui.render();
    await BG.ui.dealAnimation(ep, deck);
    if (stale(ep)) return;

    s.turnIndex = nextIndex(s.dealerIndex);
    s.currentRank = 'A';
    promptActor();
  }

  /* =============================================================
     Turn Flow
     ============================================================= */
  async function promptActor() {
    const s = state();
    if (s.winner !== null) return;
    clearQuips();
    const pi = s.turnIndex;
    const p = s.players[pi];
    s.turnCounter++;

    if (p.isHuman) {
      s.phase = 'humanPlay';
      s.selected = new Set();
      let auto = 0;
      if (s.config.highlightMatches) {
        const matches = p.hand.filter((c) => c.rank === s.currentRank).slice(0, 4);
        for (const c of matches) s.selected.add(cid(c));
        auto = matches.length;
      }
      s.message =
        auto > 0
          ? `Your turn — your ${RANK_PLURAL[s.currentRank]} are pre-selected. Hit Play, or change your picks.`
          : `Your turn. You must claim ${RANK_PLURAL[s.currentRank]} — select 1–4 cards.`;
      BG.ui.render();
    } else {
      s.phase = 'aiThinking';
      s.message = `${p.name} is thinking…`;
      BG.ui.render();
      const ep = s.epoch;
      await sleep(aiPause(750) + Math.random() * aiPause(500));
      if (stale(ep) || s.winner !== null) return;
      const cards = activeAi().aiSelectPlay(p, s);
      commitPlay(pi, cards);
    }
  }

  function onHumanPlay() {
    const s = state();
    if (s.phase !== 'humanPlay' || s.turnIndex !== 0) return;
    const ids = s.selected;
    if (!ids || ids.size < 1 || ids.size > 4) return;
    const cards = humanPlayer().hand.filter((c) => ids.has(cid(c)));
    s.selected = null;
    commitPlay(0, cards);
  }

  async function commitPlay(pi, cards) {
    const s = state();
    const p = s.players[pi];
    const ep = s.epoch;

    // Capture source rects before mutating the hand.
    const srcRects = cards.map((c) => {
      if (p.isHuman) return BG.ui.rectOf(BG.ui.findCardEl(cid(c)));
      const oppEl = BG.ui.findOpponentEl(pi);
      return oppEl ? BG.ui.rectOf(oppEl.querySelector('.mini-stack')) : null;
    });

    for (const c of cards) {
      const idx = p.hand.findIndex((x) => cid(x) === cid(c));
      if (idx >= 0) p.hand.splice(idx, 1);
      s.pile.push(c);
      s.inFlightCards.add(cid(c));
    }
    s.lastPlay = {
      playerIndex: pi,
      claimedRank: s.currentRank,
      cards: cards.slice(),
      count: cards.length,
    };
    if (BG.stats) BG.stats.recordPlay(pi, cards, s.currentRank);
    s.phase = 'resolving';
    s.message = `${p.isHuman ? 'You play' : p.name + ' plays'} ${claimText(cards.length, s.currentRank)}.`;
    BG.ui.render();

    const pileRect = BG.ui.rectOf(BG.ui.el('discard-stack'));
    for (let k = 0; k < cards.length; k++) {
      await BG.ui.animateCard({
        fromRect: srcRects[k] || pileRect,
        toRect: pileRect,
        card: cards[k],
        faceDown: true,
        duration: animDur(),
      });
      if (stale(ep)) return;
      s.inFlightCards.delete(cid(cards[k]));
      BG.ui.render();
    }

    if (!p.isHuman) {
      p._quip = cards.length >= 3 ? pick(QUIPS.playBig) : pick(QUIPS.play);
    }
    BG.ui.render();

    await sleep(aiPause(450));
    if (stale(ep)) return;
    openChallengeWindow();
  }

  /* =============================================================
     Challenge Window
     ============================================================= */
  function openChallengeWindow() {
    const s = state();
    const lp = s.lastPlay;
    if (!lp) return;

    const dur = Math.round(3200 / speedMult());
    const ch = {
      resolved: false,
      timers: [],
      dur,
      remainingMs: dur,
      segmentStartedAt: Date.now(),
    };
    s.challenge = ch;

    const goingOut = s.players[lp.playerIndex].hand.length === 0;
    if (goingOut) {
      const nm = lp.playerIndex === 0 ? 'You' : s.players[lp.playerIndex].name;
      s.message = `${nm} could go out! Call it now or let it ride.`;
    }
    BG.ui.render();
    BG.ui.startCountdownBar(dur);

    const ep = s.epoch;
    for (let i = 0; i < s.players.length; i++) {
      if (i === lp.playerIndex || s.players[i].isHuman) continue;
      if (!activeAi().aiWantsChallenge(s.players[i], lp, s)) continue;
      const offset = 350 + Math.random() * Math.max(200, dur - 900);
      const t = scheduler.schedule(() => {
        if (stale(ep) || ch.resolved) return;
        ch.resolved = true;
        clearChallengeTimers(ch);
        resolveChallenge(i);
      }, offset);
      ch.timers.push(t);
    }

    const dl = scheduler.schedule(() => {
      if (stale(ep) || ch.resolved) return;
      ch.resolved = true;
      clearChallengeTimers(ch);
      resolveNoChallenge();
    }, dur + 40);
    ch.timers.push(dl);
  }

  function onHumanChallenge() {
    const s = state();
    const ch = s.challenge;
    if (!ch || ch.resolved) return;
    if (!s.lastPlay || s.lastPlay.playerIndex === 0) return;
    ch.resolved = true;
    clearChallengeTimers(ch);
    resolveChallenge(0);
  }

  async function resolveChallenge(challengerIndex) {
    const s = state();
    const lp = s.lastPlay;
    const ep = s.epoch;
    s.phase = 'resolving';
    s.challenge = null;

    const lie = lp.cards.some((c) => c.rank !== lp.claimedRank);
    const loserIndex = lie ? lp.playerIndex : challengerIndex;
    if (BG.stats) {
      BG.stats.recordChallengeOutcome(lp.playerIndex, challengerIndex, lie, s.pile.length);
    }
    const challenger = s.players[challengerIndex];
    const actor = s.players[lp.playerIndex];

    clearQuips();
    if (!challenger.isHuman) challenger._quip = pick(QUIPS.challenge);
    s.message = `${challenger.isHuman ? 'You call' : challenger.name + ' calls'} BULLSHIT on ${actor.isHuman ? 'you' : actor.name}!`;
    BG.ui.render();
    await sleep(aiPause(900));
    if (stale(ep)) return;

    s.reveal = { cards: lp.cards, claimedRank: lp.claimedRank, lie };
    const revealNames = lp.cards.map(cardLabel).join('  ');
    s.message =
      `Revealed: ${revealNames} — claimed ${RANK_PLURAL[lp.claimedRank]}. ` +
      (lie ? 'It was a BLUFF!' : 'All true!');
    BG.ui.render();
    await sleep(aiPause(1700));
    if (stale(ep)) return;

    clearQuips();
    const loser = s.players[loserIndex];
    if (lie) {
      if (!actor.isHuman) actor._quip = pick(QUIPS.caught);
      actor._caught = true;
    } else {
      if (!actor.isHuman) actor._quip = pick(QUIPS.vindicated);
      if (!challenger.isHuman) challenger._quip = pick(QUIPS.wrongCall);
    }
    s.message = `${loser.isHuman ? 'You pick' : loser.name + ' picks'} up the pile (${s.pile.length} cards).`;
    BG.ui.render();
    await sleep(aiPause(700));
    if (stale(ep)) return;

    await BG.ui.pickupPileAnimation(ep, loserIndex);
    if (stale(ep)) return;

    s.reveal = null;
    afterResolve(lp.playerIndex);
  }

  async function resolveNoChallenge() {
    const s = state();
    const lp = s.lastPlay;
    const ep = s.epoch;
    if (BG.stats && lp) {
      BG.stats.recordUnchallengedPlay(lp.playerIndex, lp.cards, lp.claimedRank);
    }
    s.challenge = null;
    s.message = 'No challenge. The play stands.';
    BG.ui.render();
    await sleep(aiPause(500));
    if (stale(ep)) return;
    afterResolve(lp.playerIndex);
  }

  function afterResolve(playerIndex) {
    const s = state();
    const p = s.players[playerIndex];
    if (p.hand.length === 0) {
      endGame(playerIndex);
      return;
    }
    s.turnIndex = nextIndex(playerIndex);
    s.currentRank = nextRank(s.currentRank);
    s.lastPlay = null;
    s.challenge = null;
    promptActor();
  }

  function endGame(winnerIndex) {
    const s = state();
    s.winner = winnerIndex;
    s.phase = 'gameOver';
    const w = s.players[winnerIndex];
    const summary = BG.stats ? BG.stats.finishMatch(winnerIndex, s.turnCounter, s.players) : null;
    clearQuips();
    s.message = `${w.isHuman ? 'You' : w.name} emptied ${w.isHuman ? 'your' : 'their'} hand — game over!`;
    BG.ui.render();
    BG.ui.showGameOver(w, summary);
  }

  function quitToSetup() {
    const s = state();
    if (s.challenge) clearChallengeTimers(s.challenge);
    if (BG.stats) BG.stats.abortMatch();
    s.epoch++;
    s.winner = null;
    s.challenge = null;
    s.reveal = null;
    s.lastPlay = null;
    s.selected = null;
    s.inFlightCards.clear();
    s.phase = 'setup';
    if (scheduler.isPaused) scheduler.resume();
    BG.ui.hideGameOver();
    BG.ui.clearFlyingCards();
    BG.ui.render();
  }

  BG.engine = {
    scheduler,
    sleep,
    stale,
    humanPlayer,
    speedMult,
    aiPause,
    animDur,
    nextIndex,
    sortHumanHand,
    clearQuips,
    pauseGame,
    resumeGame,
    initGame,
    startGame,
    promptActor,
    onHumanPlay,
    onHumanChallenge,
    quitToSetup,
  };
})(window);
