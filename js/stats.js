(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});

  const STORAGE_KEY = 'bullshitProfilesV1';
  const MAX_HISTORY = 25;
  const SCHEMA_VERSION = 1;

  const AVATARS = [
    { key: 'spade',   symbol: '♠', label: 'Spade' },
    { key: 'heart',   symbol: '♥', label: 'Heart' },
    { key: 'diamond', symbol: '♦', label: 'Diamond' },
    { key: 'club',    symbol: '♣', label: 'Club' },
    { key: 'crown',   symbol: '♛', label: 'Crown' },
    { key: 'star',    symbol: '★', label: 'Star' },
    { key: 'fox',     symbol: '◈', label: 'Diamond Gem' },
    { key: 'shield',  symbol: '⛨', label: 'Shield' },
  ];

  const BADGE_COLORS = [
    { key: 'gold',   hex: '#d4af37', label: 'Gold' },
    { key: 'crimson',hex: '#dd2e44', label: 'Crimson' },
    { key: 'cobalt', hex: '#3b82f6', label: 'Cobalt' },
    { key: 'emerald',hex: '#10b981', label: 'Emerald' },
    { key: 'violet', hex: '#8b5cf6', label: 'Violet' },
    { key: 'amber',  hex: '#f59e0b', label: 'Amber' },
    { key: 'teal',   hex: '#14b8a6', label: 'Teal' },
    { key: 'rose',   hex: '#ec4899', label: 'Rose' },
  ];

  function createEmptyStats() {
    return {
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      currentStreak: 0,
      bestStreak: 0,
      bluffsAttempted: 0,
      bluffsSucceeded: 0,
      bluffsFailed: 0,
      callsMade: 0,
      callsCorrect: 0,
      callsWrong: 0,
      cardsForced: 0,
      cardsPickedUp: 0,
    };
  }

  function createProfile(name, avatar, color) {
    const cleanName = String(name || 'Player').trim().slice(0, 24) || 'Player';
    return {
      id: 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
      name: cleanName,
      avatar: AVATARS.some((a) => a.key === avatar) ? avatar : 'spade',
      color: BADGE_COLORS.some((c) => c.hex === color) ? color : BADGE_COLORS[0].hex,
      createdAt: new Date().toISOString(),
      stats: createEmptyStats(),
      history: [],
    };
  }

  function createEmptyStore() {
    const def = createProfile('Player 1', 'spade', BADGE_COLORS[0].hex);
    return {
      version: SCHEMA_VERSION,
      activeProfileId: def.id,
      profiles: [def],
      aiOpponents: {}, // keyed by name.toLowerCase() -> { name, vibe, games, wins, losses, bluffsAttempted, bluffsSucceeded, callsMade, callsCorrect }
    };
  }

  function normalizeStats(raw) {
    const base = createEmptyStats();
    if (!raw || typeof raw !== 'object') return base;
    for (const k of Object.keys(base)) {
      const v = Number(raw[k]);
      base[k] = Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    }
    return base;
  }

  function normalizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const p = createProfile(raw.name, raw.avatar, raw.color);
    if (typeof raw.id === 'string' && raw.id.length > 0) p.id = raw.id;
    if (typeof raw.createdAt === 'string') p.createdAt = raw.createdAt;
    p.stats = normalizeStats(raw.stats);
    p.history = Array.isArray(raw.history) ? raw.history.slice(0, MAX_HISTORY) : [];
    return p;
  }

  let store = loadStore();
  let currentMatch = null; // per-match live accumulator for the human player

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyStore();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.profiles)) {
        return createEmptyStore();
      }
      const profiles = parsed.profiles.map(normalizeProfile).filter(Boolean);
      if (profiles.length === 0) return createEmptyStore();
      const activeId = profiles.some((p) => p.id === parsed.activeProfileId)
        ? parsed.activeProfileId
        : profiles[0].id;
      const aiOpponents =
        parsed.aiOpponents && typeof parsed.aiOpponents === 'object' ? parsed.aiOpponents : {};
      return {
        version: SCHEMA_VERSION,
        activeProfileId: activeId,
        profiles,
        aiOpponents,
      };
    } catch (_) {
      return createEmptyStore();
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (_) {
      // Ignore quota / restricted storage errors.
    }
  }

  function getActiveProfile() {
    const found = store.profiles.find((p) => p.id === store.activeProfileId);
    if (found) return found;
    if (store.profiles.length === 0) {
      const def = createProfile('Player 1', 'spade', BADGE_COLORS[0].hex);
      store.profiles.push(def);
    }
    store.activeProfileId = store.profiles[0].id;
    saveStore();
    return store.profiles[0];
  }

  function listProfiles() {
    return store.profiles.slice();
  }

  function createAndSelectProfile(name, avatar, color) {
    const trimmed = String(name || '').trim();
    if (!trimmed) return { error: 'Please enter a profile name.' };
    if (trimmed.length > 24) return { error: 'Name must be 24 characters or fewer.' };
    const p = createProfile(trimmed, avatar, color);
    store.profiles.push(p);
    store.activeProfileId = p.id;
    saveStore();
    return { profile: p };
  }

  function updateProfile(id, updates) {
    const p = store.profiles.find((x) => x.id === id);
    if (!p) return { error: 'Profile not found.' };
    if (updates.name !== undefined) {
      const trimmed = String(updates.name).trim().slice(0, 24);
      if (!trimmed) return { error: 'Please enter a profile name.' };
      p.name = trimmed;
    }
    if (updates.avatar && AVATARS.some((a) => a.key === updates.avatar)) {
      p.avatar = updates.avatar;
    }
    if (updates.color && BADGE_COLORS.some((c) => c.hex === updates.color)) {
      p.color = updates.color;
    }
    saveStore();
    return { profile: p };
  }

  function switchProfile(id) {
    if (!store.profiles.some((p) => p.id === id)) return false;
    store.activeProfileId = id;
    saveStore();
    return true;
  }

  function resetProfileStats(id) {
    const p = store.profiles.find((x) => x.id === id);
    if (!p) return false;
    p.stats = createEmptyStats();
    p.history = [];
    saveStore();
    return true;
  }

  function deleteProfile(id) {
    const idx = store.profiles.findIndex((x) => x.id === id);
    if (idx < 0) return false;
    store.profiles.splice(idx, 1);
    if (store.profiles.length === 0) {
      const def = createProfile('Player 1', 'spade', BADGE_COLORS[0].hex);
      store.profiles.push(def);
    }
    if (store.activeProfileId === id) {
      store.activeProfileId = store.profiles[0].id;
    }
    saveStore();
    return true;
  }

  function clearAiOpponents() {
    store.aiOpponents = {};
    saveStore();
  }

  function avatarSymbol(avatarKey) {
    const found = AVATARS.find((a) => a.key === avatarKey);
    return found ? found.symbol : '♠';
  }

  /* =============================================================
     Per-Match Live Tracking
     ============================================================= */
  function startMatch(numOpponents, players) {
    const aiMap = {};
    for (let i = 1; i < players.length; i++) {
      const pl = players[i];
      aiMap[i] = {
        name: pl.name,
        archetype: pl.personality ? pl.personality.archetype : 'unknown',
        vibe: pl.personality ? pl.personality.vibe : '',
        bluffsAttempted: 0,
        bluffsSucceeded: 0,
        callsMade: 0,
        callsCorrect: 0,
      };
    }
    currentMatch = {
      profileId: getActiveProfile().id,
      startedAt: new Date().toISOString(),
      numOpponents,
      finished: false,
      bluffsAttempted: 0,
      bluffsSucceeded: 0,
      bluffsFailed: 0,
      callsMade: 0,
      callsCorrect: 0,
      callsWrong: 0,
      cardsForced: 0,
      cardsPickedUp: 0,
      ai: aiMap,
    };
  }

  function abortMatch() {
    currentMatch = null;
  }

  function recordPlay(actorIndex, cards, claimedRank) {
    if (!currentMatch || currentMatch.finished) return;
    const isBluff = cards.some((c) => c.rank !== claimedRank);
    if (!isBluff) return;
    if (actorIndex === 0) {
      currentMatch.bluffsAttempted++;
    } else if (currentMatch.ai[actorIndex]) {
      currentMatch.ai[actorIndex].bluffsAttempted++;
    }
  }

  function recordUnchallengedPlay(actorIndex, cards, claimedRank) {
    if (!currentMatch || currentMatch.finished) return;
    const isBluff = cards.some((c) => c.rank !== claimedRank);
    if (!isBluff) return;
    if (actorIndex === 0) {
      currentMatch.bluffsSucceeded++;
    } else if (currentMatch.ai[actorIndex]) {
      currentMatch.ai[actorIndex].bluffsSucceeded++;
    }
  }

  function recordChallengeOutcome(actorIndex, challengerIndex, wasBluff, pileSize) {
    if (!currentMatch || currentMatch.finished) return;
    const loserIndex = wasBluff ? actorIndex : challengerIndex;

    if (actorIndex === 0 && wasBluff) {
      currentMatch.bluffsFailed++;
    }
    if (challengerIndex === 0) {
      currentMatch.callsMade++;
      if (wasBluff) currentMatch.callsCorrect++;
      else currentMatch.callsWrong++;
    } else if (currentMatch.ai[challengerIndex]) {
      currentMatch.ai[challengerIndex].callsMade++;
      if (wasBluff) currentMatch.ai[challengerIndex].callsCorrect++;
    }

    // Track cards forced on opponents vs. picked up by the human.
    if (loserIndex === 0) {
      currentMatch.cardsPickedUp += pileSize;
    } else if (actorIndex === 0 && !wasBluff) {
      // Opponent wrongly called Bullshit on our truthful play.
      currentMatch.cardsForced += pileSize;
    } else if (challengerIndex === 0 && wasBluff) {
      // We caught an opponent bluffing and forced the pile on them.
      currentMatch.cardsForced += pileSize;
    }
  }

  function finishMatch(winnerIndex, turnsTaken, players) {
    if (!currentMatch || currentMatch.finished) return null;
    currentMatch.finished = true;

    const p = store.profiles.find((x) => x.id === currentMatch.profileId) || getActiveProfile();
    const won = winnerIndex === 0;
    const human = players && players[0] ? players[0] : null;
    const finalCards = human && Array.isArray(human.hand) ? human.hand.length : 0;

    const st = p.stats;
    st.gamesPlayed++;
    if (won) {
      st.wins++;
      st.currentStreak++;
      if (st.currentStreak > st.bestStreak) st.bestStreak = st.currentStreak;
    } else {
      st.losses++;
      st.currentStreak = 0;
    }
    st.bluffsAttempted += currentMatch.bluffsAttempted;
    st.bluffsSucceeded += currentMatch.bluffsSucceeded;
    st.bluffsFailed += currentMatch.bluffsFailed;
    st.callsMade += currentMatch.callsMade;
    st.callsCorrect += currentMatch.callsCorrect;
    st.callsWrong += currentMatch.callsWrong;
    st.cardsForced += currentMatch.cardsForced;
    st.cardsPickedUp += currentMatch.cardsPickedUp;

    const entry = {
      date: new Date().toISOString(),
      result: won ? 'Win' : 'Loss',
      opponents: currentMatch.numOpponents,
      turns: Math.max(0, Number(turnsTaken) || 0),
      bluffsSucceeded: currentMatch.bluffsSucceeded,
      bluffsFailed: currentMatch.bluffsFailed,
      callsCorrect: currentMatch.callsCorrect,
      callsWrong: currentMatch.callsWrong,
      cardsForced: currentMatch.cardsForced,
      cardsPickedUp: currentMatch.cardsPickedUp,
      finalCards,
      winnerName:
        players && players[winnerIndex] ? players[winnerIndex].name : won ? p.name : 'AI',
    };
    p.history.unshift(entry);
    if (p.history.length > MAX_HISTORY) p.history.length = MAX_HISTORY;

    // Aggregate AI opponent stats across matches.
    for (const idxStr of Object.keys(currentMatch.ai)) {
      const idx = Number(idxStr);
      const matchAi = currentMatch.ai[idxStr];
      const key = matchAi.name.toLowerCase();
      let rec = store.aiOpponents[key];
      if (!rec) {
        rec = {
          name: matchAi.name,
          vibe: matchAi.vibe,
          games: 0,
          wins: 0,
          losses: 0,
          bluffsAttempted: 0,
          bluffsSucceeded: 0,
          callsMade: 0,
          callsCorrect: 0,
        };
        store.aiOpponents[key] = rec;
      }
      rec.vibe = matchAi.vibe || rec.vibe;
      rec.games++;
      if (winnerIndex === idx) rec.wins++;
      else rec.losses++;
      rec.bluffsAttempted += matchAi.bluffsAttempted;
      rec.bluffsSucceeded += matchAi.bluffsSucceeded;
      rec.callsMade += matchAi.callsMade;
      rec.callsCorrect += matchAi.callsCorrect;
    }

    saveStore();
    const summary = entry;
    currentMatch = null;
    return summary;
  }

  /* =============================================================
     Computed Metrics & Leaderboard Queries
     ============================================================= */
  function pct(part, total) {
    if (!total || total <= 0) return null;
    return Math.round((part / total) * 100);
  }

  function formatPct(part, total) {
    const v = pct(part, total);
    return v === null ? '—' : `${v}%`;
  }

  function derivedMetrics(st) {
    const s = st || createEmptyStats();
    return {
      winRate: pct(s.wins, s.gamesPlayed),
      bluffRate: pct(s.bluffsSucceeded, s.bluffsAttempted),
      callAccuracy: pct(s.callsCorrect, s.callsMade),
    };
  }

  function getLeaderboard(tab, sortBy, includeAi) {
    const rows = store.profiles.map((p) => {
      const d = derivedMetrics(p.stats);
      return {
        id: p.id,
        isAi: false,
        name: p.name,
        avatar: avatarSymbol(p.avatar),
        color: p.color,
        gamesPlayed: p.stats.gamesPlayed,
        wins: p.stats.wins,
        losses: p.stats.losses,
        winRate: d.winRate,
        currentStreak: p.stats.currentStreak,
        bestStreak: p.stats.bestStreak,
        bluffsAttempted: p.stats.bluffsAttempted,
        bluffsSucceeded: p.stats.bluffsSucceeded,
        bluffRate: d.bluffRate,
        callsMade: p.stats.callsMade,
        callsCorrect: p.stats.callsCorrect,
        callAccuracy: d.callAccuracy,
        cardsForced: p.stats.cardsForced,
        cardsPickedUp: p.stats.cardsPickedUp,
        active: p.id === store.activeProfileId,
      };
    });

    if (includeAi) {
      for (const rec of Object.values(store.aiOpponents)) {
        if (!rec || !rec.games) continue;
        rows.push({
          id: 'ai_' + rec.name.toLowerCase(),
          isAi: true,
          name: rec.name,
          subtitle: rec.vibe || 'AI opponent',
          avatar: 'AI',
          color: '#64748b',
          gamesPlayed: rec.games,
          wins: rec.wins,
          losses: rec.losses,
          winRate: pct(rec.wins, rec.games),
          currentStreak: 0,
          bestStreak: 0,
          bluffsAttempted: rec.bluffsAttempted,
          bluffsSucceeded: rec.bluffsSucceeded,
          bluffRate: pct(rec.bluffsSucceeded, rec.bluffsAttempted),
          callsMade: rec.callsMade,
          callsCorrect: rec.callsCorrect,
          callAccuracy: pct(rec.callsCorrect, rec.callsMade),
          cardsForced: 0,
          cardsPickedUp: 0,
          active: false,
        });
      }
    }

    const numVal = (v) => (v === null || v === undefined ? -1 : v);

    if (tab === 'bluff') {
      rows.sort(
        (a, b) =>
          numVal(b.bluffRate) - numVal(a.bluffRate) ||
          b.bluffsSucceeded - a.bluffsSucceeded ||
          b.bluffsAttempted - a.bluffsAttempted ||
          a.name.localeCompare(b.name)
      );
    } else if (tab === 'detector') {
      rows.sort(
        (a, b) =>
          numVal(b.callAccuracy) - numVal(a.callAccuracy) ||
          b.callsCorrect - a.callsCorrect ||
          b.callsMade - a.callsMade ||
          a.name.localeCompare(b.name)
      );
    } else {
      // Overall rankings: wins | winRate | bestStreak
      const mode = sortBy || 'wins';
      rows.sort((a, b) => {
        if (mode === 'winRate') {
          return (
            numVal(b.winRate) - numVal(a.winRate) ||
            b.wins - a.wins ||
            b.gamesPlayed - a.gamesPlayed ||
            a.name.localeCompare(b.name)
          );
        }
        if (mode === 'bestStreak') {
          return (
            b.bestStreak - a.bestStreak ||
            b.currentStreak - a.currentStreak ||
            b.wins - a.wins ||
            a.name.localeCompare(b.name)
          );
        }
        return (
          b.wins - a.wins ||
          numVal(b.winRate) - numVal(a.winRate) ||
          b.bestStreak - a.bestStreak ||
          a.name.localeCompare(b.name)
        );
      });
    }
    return rows;
  }

  BG.stats = {
    STORAGE_KEY,
    MAX_HISTORY,
    AVATARS,
    BADGE_COLORS,
    avatarSymbol,
    getActiveProfile,
    listProfiles,
    createAndSelectProfile,
    updateProfile,
    switchProfile,
    resetProfileStats,
    deleteProfile,
    clearAiOpponents,
    startMatch,
    abortMatch,
    recordPlay,
    recordUnchallengedPlay,
    recordChallengeOutcome,
    finishMatch,
    pct,
    formatPct,
    derivedMetrics,
    getLeaderboard,
    _reloadForTest() {
      store = loadStore();
      return store;
    },
  };
})(window);
