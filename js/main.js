(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});
  const {
    SPEED_LABELS, SUITS, RANKS,
    VALID_AI_MODES, AI_MODE_STORAGE_KEY,
    CUSTOM_INTEL_STORAGE_KEY, SHOW_BOT_INTEL_STORAGE_KEY,
  } = BG.constants;
  const { nextRank, buildDeck, claimText } = BG.utils;
  const { el } = BG.ui;

  function loadSavedAiMode() {
    try {
      const saved = window.localStorage.getItem(AI_MODE_STORAGE_KEY);
      if (saved && VALID_AI_MODES.includes(saved)) return saved;
    } catch (_) {
      // Ignore storage errors in restricted contexts.
    }
    return 'classic';
  }

  function loadSavedCustomIntel() {
    try {
      const raw = window.localStorage.getItem(CUSTOM_INTEL_STORAGE_KEY);
      if (raw !== null) {
        const n = parseInt(raw, 10);
        if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n / 5) * 5));
      }
    } catch (_) {
      // Ignore storage errors.
    }
    return 65;
  }

  function loadSavedShowBotIntel() {
    try {
      return window.localStorage.getItem(SHOW_BOT_INTEL_STORAGE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function applyAiMode(mode, persist) {
    const chosen = VALID_AI_MODES.includes(mode) ? mode : 'classic';
    const isCustom = chosen === 'custom';
    BG.state.config.aiMode = chosen;
    document.querySelectorAll('.ai-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.aiMode === chosen);
    });
    const seg = el('ai-mode-seg');
    if (seg) seg.dataset.mode = chosen;
    const accordion = el('custom-intel-accordion');
    if (accordion) {
      accordion.classList.toggle('is-open', isCustom);
      accordion.setAttribute('aria-hidden', isCustom ? 'false' : 'true');
    }
    const slider = el('custom-intel-slider');
    const showBox = el('show-bot-intel');
    if (slider) slider.tabIndex = isCustom ? 0 : -1;
    if (showBox) showBox.tabIndex = isCustom ? 0 : -1;
    if (persist) {
      try {
        window.localStorage.setItem(AI_MODE_STORAGE_KEY, chosen);
      } catch (_) {
        // Ignore storage errors.
      }
    }
  }

  function applyCustomIntel(value, persist) {
    const n = Math.max(0, Math.min(100, Math.round((Number(value) || 0) / 5) * 5));
    BG.state.config.customIntel = n;
    const slider = el('custom-intel-slider');
    const lbl = el('custom-intel-value');
    const wrap = el('intel-slider-wrap');
    if (slider) slider.value = String(n);
    if (lbl) lbl.textContent = `${n}%`;
    if (wrap) {
      wrap.dataset.zone = n < 50 ? 'casual' : 'smart';
      wrap.style.setProperty('--fill-pct', `${n}%`);
    }
    if (persist) {
      try {
        window.localStorage.setItem(CUSTOM_INTEL_STORAGE_KEY, String(n));
      } catch (_) {
        // Ignore storage errors.
      }
    }
  }

  function applyShowBotIntel(flag, persist) {
    const enabled = !!flag;
    BG.state.config.showBotIntel = enabled;
    const box = el('show-bot-intel');
    if (box) box.checked = enabled;
    if (persist) {
      try {
        window.localStorage.setItem(SHOW_BOT_INTEL_STORAGE_KEY, enabled ? '1' : '0');
      } catch (_) {
        // Ignore storage errors.
      }
    }
  }

  function setupWiring() {
    const oppSlider = el('opp-slider');
    const oppValue = el('opp-value');
    const oppWrap = el('opp-slider-wrap');
    const oppStops = el('opp-stops');
    const speedSlider = el('speed-slider');
    const speedValue = el('speed-value');
    const speedWrap = el('speed-slider-wrap');
    const speedStops = el('speed-stops');

    const syncSegmented = (slider, wrap, stopsEl) => {
      if (!slider) return;
      const min = Number(slider.min);
      const val = Number(slider.value);
      const pos = val - min;
      if (wrap) wrap.style.setProperty('--seg-pos', String(pos));
      if (stopsEl) {
        stopsEl.querySelectorAll('.pill-stop').forEach((s) => {
          s.classList.toggle('active', Number(s.dataset.val) === val);
        });
      }
    };

    const updateOpp = () => {
      oppValue.textContent = oppSlider.value;
      syncSegmented(oppSlider, oppWrap, oppStops);
    };
    const updateSpeed = () => {
      speedValue.textContent = SPEED_LABELS[Number(speedSlider.value) - 1];
      syncSegmented(speedSlider, speedWrap, speedStops);
    };

    oppSlider.addEventListener('input', updateOpp);
    speedSlider.addEventListener('input', updateSpeed);
    updateOpp();
    updateSpeed();

    // Fluid Pointer Events controller for segmented gold chips (Opponents & Speed).
    const bindFluidSegmented = ({ wrap, input, stopsEl, onPreview, onCommit }) => {
      if (!wrap || !input) return;
      const min = Number(input.min);
      const max = Number(input.max);
      const count = max - min + 1;

      const posFromEvent = (e) => {
        const rect = wrap.getBoundingClientRect();
        if (!rect.width) return 0;
        const innerLeft = rect.left + 3;
        const innerW = Math.max(1, rect.width - 6);
        const frac = (e.clientX - innerLeft) / innerW;
        return Math.max(0, Math.min(count - 1, frac * count - 0.5));
      };

      const snapFromPos = (pos) => Math.max(min, Math.min(max, min + Math.round(pos)));

      let activePointerId = null;
      let startX = 0;
      let didMove = false;
      let lastPos = 0;

      wrap.setAttribute('draggable', 'false');
      wrap.addEventListener('dragstart', (e) => e.preventDefault());
      wrap.addEventListener('selectstart', (e) => e.preventDefault());

      wrap.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        startX = e.clientX;
        didMove = false;
        try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
        lastPos = posFromEvent(e);
      });

      wrap.addEventListener('pointermove', (e) => {
        if (activePointerId === null || e.pointerId !== activePointerId) return;
        e.preventDefault();
        if (!didMove && Math.abs(e.clientX - startX) > 3) {
          didMove = true;
          wrap.classList.add('is-dragging');
        }
        if (!didMove) return;
        lastPos = posFromEvent(e);
        wrap.style.setProperty('--seg-pos', lastPos.toFixed(4));
        const nearest = snapFromPos(lastPos);
        if (stopsEl) {
          stopsEl.querySelectorAll('.pill-stop').forEach((s) => {
            s.classList.toggle('active', Number(s.dataset.val) === nearest);
          });
        }
        onPreview(nearest);
      });

      const finishDrag = (e) => {
        if (activePointerId === null || e.pointerId !== activePointerId) return;
        try { wrap.releasePointerCapture(e.pointerId); } catch (_) {}
        activePointerId = null;
        const snapped = snapFromPos(lastPos);
        if (didMove) {
          wrap.classList.remove('is-dragging');
          void wrap.offsetWidth;
        }
        input.value = String(snapped);
        onCommit(snapped);
      };

      wrap.addEventListener('pointerup', finishDrag);
      wrap.addEventListener('pointercancel', finishDrag);
    };

    // Custom Pointer Events fluid drag controller with snap-on-release (Bot intelligence pin slider).
    const bindFluidSlider = ({ wrap, input, onPreview, onCommit }) => {
      if (!wrap || !input) return;
      const min = Number(input.min);
      const max = Number(input.max);
      const step = Number(input.step) || 1;
      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      const snapVal = (t) => {
        const raw = min + t * (max - min);
        return Math.max(min, Math.min(max, min + Math.round((raw - min) / step) * step));
      };
      const fracFromEvent = (e) => {
        const rect = wrap.getBoundingClientRect();
        if (!rect.width) return 0;
        return clamp01((e.clientX - rect.left) / rect.width);
      };

      let activePointerId = null;
      let startX = 0;
      let didMove = false;
      let lastT = 0;

      wrap.setAttribute('draggable', 'false');
      wrap.addEventListener('dragstart', (e) => e.preventDefault());
      wrap.addEventListener('selectstart', (e) => e.preventDefault());

      wrap.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        startX = e.clientX;
        didMove = false;
        try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
        lastT = fracFromEvent(e);
      });

      wrap.addEventListener('pointermove', (e) => {
        if (activePointerId === null || e.pointerId !== activePointerId) return;
        e.preventDefault();
        if (!didMove && Math.abs(e.clientX - startX) > 3) {
          didMove = true;
          wrap.classList.add('is-dragging');
        }
        if (!didMove) return;
        lastT = fracFromEvent(e);
        wrap.style.setProperty('--fill-pct', `${(lastT * 100).toFixed(3)}%`);
        onPreview(snapVal(lastT));
      });

      const finishDrag = (e) => {
        if (activePointerId === null || e.pointerId !== activePointerId) return;
        try { wrap.releasePointerCapture(e.pointerId); } catch (_) {}
        activePointerId = null;
        const snapped = snapVal(lastT);
        if (didMove) {
          // Re-enable smooth glide before snapping from the release pixel to the target stop.
          wrap.classList.remove('is-dragging');
          void wrap.offsetWidth;
        }
        input.value = String(snapped);
        onCommit(snapped);
      };

      wrap.addEventListener('pointerup', finishDrag);
      wrap.addEventListener('pointercancel', finishDrag);
    };

    bindFluidSegmented({
      wrap: oppWrap,
      input: oppSlider,
      stopsEl: oppStops,
      onPreview: (v) => { oppValue.textContent = String(v); },
      onCommit: () => updateOpp(),
    });

    bindFluidSegmented({
      wrap: speedWrap,
      input: speedSlider,
      stopsEl: speedStops,
      onPreview: (v) => { speedValue.textContent = SPEED_LABELS[v - 1]; },
      onCommit: () => updateSpeed(),
    });

    const intelWrap = el('intel-slider-wrap');
    const intelSlider = el('custom-intel-slider');
    const intelValue = el('custom-intel-value');
    const intelDots = el('intel-dots');
    if (intelDots && intelDots.children.length === 0) {
      for (let i = 0; i <= 20; i++) {
        const dot = document.createElement('span');
        dot.className = 'intel-dot' + (i === 10 ? ' is-mid' : '');
        dot.style.left = `${i * 5}%`;
        intelDots.appendChild(dot);
      }
    }
    bindFluidSlider({
      wrap: intelWrap,
      input: intelSlider,
      onPreview: (v) => {
        if (intelValue) intelValue.textContent = `${v}%`;
        if (intelWrap) intelWrap.dataset.zone = v < 50 ? 'casual' : 'smart';
      },
      onCommit: (v) => applyCustomIntel(v, true),
    });

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => BG.ui.setTheme(btn.dataset.theme, true));
    });

    document.querySelectorAll('.hl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.hl-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const hlSeg = el('hl-seg');
        if (hlSeg) hlSeg.dataset.hl = btn.dataset.hl;
        BG.state.config.highlightMatches = btn.dataset.hl === '1';
      });
    });

    document.querySelectorAll('.ai-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyAiMode(btn.dataset.aiMode, true));
    });

    if (intelSlider) {
      intelSlider.addEventListener('input', () => applyCustomIntel(intelSlider.value, true));
    }

    const showBotIntelBox = el('show-bot-intel');
    if (showBotIntelBox) {
      showBotIntelBox.addEventListener('change', () => applyShowBotIntel(showBotIntelBox.checked, true));
    }

    el('deal-btn').addEventListener('click', () => {
      BG.engine.initGame({
        numOpponents: parseInt(oppSlider.value, 10),
        aiSpeed: parseInt(speedSlider.value, 10),
        aiMode: BG.state.config.aiMode,
        customIntel: BG.state.config.customIntel,
        showBotIntel: BG.state.config.showBotIntel,
        highlightMatches: BG.state.config.highlightMatches,
        theme: BG.state.config.theme,
        deckKey: BG.state.config.deckKey,
      });
    });

    const closeOverlay = (overlay, onAfter) => {
      if (!overlay || overlay.hidden || overlay.classList.contains('is-closing')) return;
      const reduceMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduceMotion) {
        overlay.hidden = true;
        if (onAfter) onAfter();
        return;
      }
      overlay.classList.add('is-closing');
      window.setTimeout(() => {
        overlay.classList.remove('is-closing');
        overlay.hidden = true;
        if (onAfter) onAfter();
      }, 150);
    };

    const settingsModal = el('settings-modal');
    const settingsBtn = el('settings-btn');
    const settingsCloseBtn = el('settings-close-btn');
    if (settingsBtn && settingsModal) {
      settingsBtn.addEventListener('click', () => { settingsModal.hidden = false; });
    }
    if (settingsCloseBtn && settingsModal) {
      settingsCloseBtn.addEventListener('click', () => closeOverlay(settingsModal));
    }
    if (settingsModal) {
      settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) closeOverlay(settingsModal);
      });
    }

    const deckModal = el('deck-modal');
    el('deck-picker-btn').addEventListener('click', () => {
      BG.ui.renderDeckModal();
      deckModal.hidden = false;
    });
    el('deck-close-btn').addEventListener('click', () => closeOverlay(deckModal));
    deckModal.addEventListener('click', (e) => {
      if (e.target === deckModal) closeOverlay(deckModal);
    });

    const rulesModal = el('rules-modal');
    const profileModal = el('profile-modal');
    const leaderboardModal = el('leaderboard-modal');

    const syncPause = () => {
      const anyBlockingOpen =
        !rulesModal.hidden || !profileModal.hidden || !leaderboardModal.hidden;
      if (anyBlockingOpen) BG.engine.pauseGame();
      else BG.engine.resumeGame();
    };

    const openRules = () => {
      rulesModal.hidden = false;
      syncPause();
    };
    const closeRules = () => closeOverlay(rulesModal, syncPause);
    el('rules-btn').addEventListener('click', openRules);
    el('rules-close-btn').addEventListener('click', closeRules);
    rulesModal.addEventListener('click', (e) => {
      if (e.target === rulesModal) closeRules();
    });

    const openProfileModal = () => {
      if (el('profile-edit-form')) el('profile-edit-form').hidden = true;
      BG.ui.renderProfileModal();
      profileModal.hidden = false;
      syncPause();
    };
    const closeProfileModal = () => closeOverlay(profileModal, syncPause);
    el('setup-profile-btn').addEventListener('click', openProfileModal);
    el('game-profile-btn').addEventListener('click', openProfileModal);
    el('profile-close-btn').addEventListener('click', closeProfileModal);
    profileModal.addEventListener('click', (e) => {
      if (e.target === profileModal) closeProfileModal();
    });

    const openLeaderboardModal = () => {
      BG.ui.renderLeaderboardModal();
      leaderboardModal.hidden = false;
      syncPause();
    };
    const closeLeaderboardModal = () => closeOverlay(leaderboardModal, syncPause);
    el('setup-leaderboard-btn').addEventListener('click', openLeaderboardModal);
    el('game-leaderboard-btn').addEventListener('click', openLeaderboardModal);
    el('leaderboard-close-btn').addEventListener('click', closeLeaderboardModal);
    leaderboardModal.addEventListener('click', (e) => {
      if (e.target === leaderboardModal) closeLeaderboardModal();
    });
    el('gameover-stats-btn').addEventListener('click', openProfileModal);
    el('lb-open-profiles-btn').addEventListener('click', () => {
      leaderboardModal.hidden = true;
      openProfileModal();
    });

    // Profile create form
    el('profile-create-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = el('new-profile-name');
      const res = BG.stats.createAndSelectProfile(
        input.value,
        BG.ui.modalUiState.newAvatar,
        BG.ui.modalUiState.newColor
      );
      if (res.error) {
        BG.ui.toast(res.error);
        return;
      }
      input.value = '';
      BG.ui.renderProfileBadges();
      BG.ui.renderProfileModal();
    });

    // Profile rename / restyle
    el('profile-edit-btn').addEventListener('click', () => {
      const active = BG.stats.getActiveProfile();
      el('edit-profile-name').value = active.name;
      BG.ui.modalUiState.editAvatar = active.avatar;
      BG.ui.modalUiState.editColor = active.color;
      el('profile-edit-form').hidden = false;
      BG.ui.renderProfileModal();
    });
    el('profile-edit-cancel').addEventListener('click', () => {
      el('profile-edit-form').hidden = true;
    });
    el('profile-edit-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const active = BG.stats.getActiveProfile();
      const res = BG.stats.updateProfile(active.id, {
        name: el('edit-profile-name').value,
        avatar: BG.ui.modalUiState.editAvatar,
        color: BG.ui.modalUiState.editColor,
      });
      if (res.error) {
        BG.ui.toast(res.error);
        return;
      }
      el('profile-edit-form').hidden = true;
      BG.ui.renderProfileBadges();
      BG.ui.renderProfileModal();
    });

    // Reset stats / Delete profile with confirmation
    el('profile-reset-btn').addEventListener('click', () => {
      const active = BG.stats.getActiveProfile();
      if (window.confirm(`Reset all stats and match history for "${active.name}"?`)) {
        BG.stats.resetProfileStats(active.id);
        BG.ui.renderProfileBadges();
        BG.ui.renderProfileModal();
      }
    });
    el('profile-delete-btn').addEventListener('click', () => {
      const active = BG.stats.getActiveProfile();
      const count = BG.stats.listProfiles().length;
      const msg =
        count <= 1
          ? `Delete "${active.name}"? A fresh default profile will be created.`
          : `Permanently delete profile "${active.name}" and all its stats?`;
      if (window.confirm(msg)) {
        BG.stats.deleteProfile(active.id);
        el('profile-edit-form').hidden = true;
        BG.ui.renderProfileBadges();
        BG.ui.renderProfileModal();
      }
    });

    // Clear all local storage, Cache Storage, and Service Workers
    const clearAllBtn = el('clear-all-data-btn');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => clearAllLocalData());
    }

    // Leaderboard tabs, sort, AI toggle, clear AI
    document.querySelectorAll('.lb-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        BG.ui.modalUiState.lbTab = btn.dataset.tab;
        BG.ui.renderLeaderboardModal();
      });
    });
    document.querySelectorAll('.lb-sort-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        BG.ui.modalUiState.lbSort = btn.dataset.sort;
        BG.ui.renderLeaderboardModal();
      });
    });
    el('lb-include-ai').addEventListener('change', (e) => {
      BG.ui.modalUiState.lbIncludeAi = !!e.target.checked;
      BG.ui.renderLeaderboardModal();
    });
    el('lb-clear-ai-btn').addEventListener('click', () => {
      if (window.confirm('Clear recorded stats for all AI opponents?')) {
        BG.stats.clearAiOpponents();
        BG.ui.renderLeaderboardModal();
      }
    });

    el('rematch-btn').addEventListener('click', () => {
      BG.ui.hideGameOver();
      BG.engine.initGame(BG.state.config);
    });
    el('new-game-btn').addEventListener('click', () => {
      BG.ui.hideGameOver();
      BG.engine.quitToSetup();
    });
    el('quit-btn').addEventListener('click', () => {
      if (window.confirm('Quit this game and return to setup?')) {
        BG.engine.quitToSetup();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!rulesModal.hidden) closeRules();
        else if (!profileModal.hidden) closeProfileModal();
        else if (!leaderboardModal.hidden) closeLeaderboardModal();
        else if (!deckModal.hidden) closeOverlay(deckModal);
        else if (settingsModal && !settingsModal.hidden) closeOverlay(settingsModal);
      }
    });

    let resizeTO;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTO);
      resizeTO = window.setTimeout(() => {
        if (BG.state.phase !== 'setup') BG.ui.renderPlayer();
      }, 120);
    });
  }

  /* Optional self-test: open index.html?test=1 and check console. */
  function runSelfTests() {
    let pass = 0;
    let fail = 0;
    const check = (name, cond) => {
      if (cond) pass++;
      else {
        fail++;
        console.error('FAIL:', name);
      }
    };

    check('A -> 2', nextRank('A') === '2');
    check('10 -> J', nextRank('10') === 'J');
    check('K -> A wrap', nextRank('K') === 'A');

    const lieOutcome = (cards, claimed) => cards.some((c) => c.rank !== claimed);
    check(
      'all-match = truth',
      lieOutcome([{ rank: 'K', suit: 'S' }, { rank: 'K', suit: 'H' }], 'K') === false
    );
    check(
      'one-off = bluff',
      lieOutcome([{ rank: 'K', suit: 'S' }, { rank: '2', suit: 'H' }], 'K') === true
    );
    check('claimText 1', claimText(1, 'A') === 'one Ace');
    check('claimText 2', claimText(2, 'K') === 'two Kings');

    const full = buildDeck();
    check('deck is 52 cards', full.length === 52);
    check('deck has 4 aces', full.filter((c) => c.rank === 'A').length === 4);

    const isValidCardUrl = (u) =>
      typeof u === 'string' &&
      (u.startsWith('data:image/svg+xml') || /^assets\/cards\/.+\.svg$/.test(u));
    for (const deck of BG.decks.DECKS) {
      check(`deck ${deck.key} back SVG`, isValidCardUrl(deck.backUrl));
      let allFacesOk = true;
      for (const s of SUITS) {
        for (const r of RANKS) {
          if (!isValidCardUrl(deck.faceUrl({ rank: r, suit: s }))) {
            allFacesOk = false;
          }
        }
      }
      check(`deck ${deck.key} 52 face SVGs`, allFacesOk);
    }

    // Confirm AI picks singletons furthest ahead when forced to bluff.
    const mockPlayer = {
      hand: [
        { rank: '2', suit: 'S' },
        { rank: '2', suit: 'H' },
        { rank: '8', suit: 'D' },
        { rank: 'K', suit: 'C' },
      ],
    };
    const dumped = BG.ai.pickDumpCards(mockPlayer, 'A', 1, []);
    check('pickDumpCards prefers furthest singleton (K)', dumped.length === 1 && dumped[0].rank === 'K');

    // Confirm PauseableScheduler holds callbacks while paused.
    let fired = false;
    BG.engine.scheduler.pause();
    const h = BG.engine.scheduler.schedule(() => { fired = true; }, 10);
    check('scheduler starts paused', BG.engine.scheduler.isPaused === true);
    h.cancel();
    BG.engine.scheduler.resume();
    check('cancelled paused timer did not fire', fired === false);

    console.log(`Bullshit self-tests: ${pass} passed, ${fail} failed.`);
    return { pass, fail };
  }

  async function clearAllLocalData() {
    const confirmed = window.confirm(
      'Clear ALL local data? This will permanently delete all profiles, stats, saved theme/deck preferences, offline caches, and reload the game.'
    );
    if (!confirmed) return;

    try {
      window.localStorage.clear();
    } catch (_) {
      // Ignore storage errors in restricted contexts.
    }

    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch (_) {
      // Ignore cache deletion errors.
    }

    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (_) {
      // Ignore service worker unregister errors.
    }

    window.location.reload();
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const proto = window.location.protocol;
    const host = window.location.hostname;
    const isSecureOrigin =
      proto === 'https:' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]';
    if (!isSecureOrigin) return; // Skip silently on file:// to avoid console errors.

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {
        // Ignore registration failures gracefully.
      });
    });
  }

  BG.runSelfTests = runSelfTests;
  BG.clearAllLocalData = clearAllLocalData;

  function boot() {
    BG.ui.setTheme(BG.ui.loadSavedTheme(), false);
    BG.ui.applyDeckForTheme(BG.state.config.theme);
    applyAiMode(loadSavedAiMode(), false);
    applyCustomIntel(loadSavedCustomIntel(), false);
    applyShowBotIntel(loadSavedShowBotIntel(), false);
    BG.ui.renderProfileBadges();
    setupWiring();
    BG.ui.render();
    registerServiceWorker();
    if (new URLSearchParams(window.location.search).get('test') === '1') {
      runSelfTests();
    }
  }

  boot();
})(window);
