(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});
  const {
    RANK_SINGULAR, RANK_PLURAL, VALID_THEMES,
    THEME_STORAGE_KEY, DECK_STORAGE_KEYS, DEFAULT_DECK_FOR_THEME,
  } = BG.constants;
  const { nextRank, cid, cardLabel, claimText, colorizeSuits } = BG.utils;

  function el(id) {
    return document.getElementById(id);
  }

  function state() {
    return BG.state;
  }

  function findCardEl(cardId) {
    return document.querySelector(`.card[data-card-id="${cardId}"]:not(.flying)`);
  }

  function findOpponentEl(playerIdx) {
    return document.querySelector(`.opponent[data-player-idx="${playerIdx}"]`);
  }

  function rectOf(elem) {
    return elem ? elem.getBoundingClientRect() : null;
  }

  function makeCardEl(card, options) {
    const opts = options || {};
    const d = document.createElement('div');
    d.className = 'card';
    if (card) d.dataset.cardId = cid(card);
    if (opts.faceDown) {
      d.style.backgroundImage = `url("${BG.decks.cardBackUrl()}")`;
      d.dataset.faceDown = '1';
    } else if (card) {
      d.style.backgroundImage = `url("${BG.decks.cardImgUrl(card)}")`;
      d.title = cardLabel(card);
    }
    if (card && state().inFlightCards.has(cid(card))) {
      d.classList.add('in-flight');
    }
    return d;
  }

  function mkBadge(cls, txt) {
    const b = document.createElement('span');
    b.className = 'badge ' + cls;
    b.textContent = txt;
    return b;
  }

  /* =============================================================
     Card Flight & Table Animations
     ============================================================= */
  function animateCard({ fromRect, toRect, card, faceDown, duration }) {
    return new Promise((resolve) => {
      if (!fromRect || !toRect) {
        resolve();
        return;
      }
      const dur = duration || BG.engine.animDur();
      const flying = document.createElement('div');
      flying.className = 'card flying';
      Object.assign(flying.style, {
        left: fromRect.left + 'px',
        top: fromRect.top + 'px',
        width: fromRect.width + 'px',
        height: fromRect.height + 'px',
        transition: 'none',
        backgroundImage: faceDown
          ? `url("${BG.decks.cardBackUrl()}")`
          : `url("${BG.decks.cardImgUrl(card)}")`,
      });
      document.body.appendChild(flying);
      void flying.offsetHeight;
      flying.style.transition =
        `left ${dur}ms cubic-bezier(.4,.05,.4,1), ` +
        `top ${dur}ms cubic-bezier(.4,.05,.4,1), ` +
        `width ${dur}ms ease, height ${dur}ms ease`;
      flying.style.left = toRect.left + 'px';
      flying.style.top = toRect.top + 'px';
      flying.style.width = toRect.width + 'px';
      flying.style.height = toRect.height + 'px';
      BG.engine.scheduler.schedule(() => {
        flying.remove();
        resolve();
      }, dur + 20);
    });
  }

  function clearFlyingCards() {
    document
      .querySelectorAll('.card.flying, .card.shuffle-card')
      .forEach((node) => node.remove());
  }

  async function shuffleAnimation(ep) {
    const stockRect = rectOf(el('discard-stack'));
    if (!stockRect) return;
    const N = 8;
    const clones = [];
    for (let i = 0; i < N; i++) {
      const c = document.createElement('div');
      c.className = 'card flying shuffle-card';
      c.style.width = stockRect.width + 'px';
      c.style.height = stockRect.height + 'px';
      c.style.left = stockRect.left + 'px';
      c.style.top = stockRect.top - i * 1.2 + 'px';
      c.style.backgroundImage = `url("${BG.decks.cardBackUrl()}")`;
      c.style.zIndex = 500 + i;
      document.body.appendChild(c);
      clones.push(c);
    }
    const dur = state().winner !== null ? 50 : 240;
    const halfWidth = stockRect.width * 0.7;
    try {
      for (let pass = 0; pass < 2; pass++) {
        if (BG.engine.stale(ep)) return;
        clones.forEach((c, i) => {
          const dir = i < N / 2 ? -1 : 1;
          c.style.transform = `translateX(${dir * halfWidth}px) rotate(${dir * 5}deg)`;
        });
        await BG.engine.sleep(dur);
        if (BG.engine.stale(ep)) return;
        clones.forEach((c, i) => {
          const dy = (i % 2 === 0 ? -1 : 1) * 4;
          c.style.transform = `translate(0, ${dy}px) rotate(0)`;
        });
        await BG.engine.sleep(dur);
        if (BG.engine.stale(ep)) return;
        clones.forEach((c) => {
          c.style.transform = 'translate(0, 0) rotate(0)';
        });
        await BG.engine.sleep(Math.round(dur * 0.4));
      }
    } finally {
      for (const c of clones) c.remove();
    }
  }

  async function dealAnimation(ep, deck) {
    const s = state();
    const n = s.players.length;
    const order = [];
    let idx = BG.engine.nextIndex(s.dealerIndex);
    for (let k = 0; k < n; k++) {
      order.push(idx);
      idx = BG.engine.nextIndex(idx);
    }

    const perCardDur = s.winner !== null ? 22 : 90;
    const perCardPause = s.winner !== null ? 3 : 16;
    let oi = 0;
    while (deck.length > 0) {
      if (BG.engine.stale(ep)) return;
      const pIdx = order[oi % n];
      oi++;
      const stockRect = rectOf(el('discard-stack'));
      const card = deck.pop();
      const p = s.players[pIdx];
      p.hand.push(card);
      if (p.isHuman) BG.engine.sortHumanHand();
      s.inFlightCards.add(cid(card));
      render();
      let targetEl = null;
      if (p.isHuman) {
        targetEl = findCardEl(cid(card));
      } else {
        const oppEl = findOpponentEl(pIdx);
        if (oppEl) {
          const kids = oppEl.querySelector('.mini-stack').children;
          targetEl = kids[kids.length - 1];
        }
      }
      await animateCard({
        fromRect: stockRect,
        toRect: rectOf(targetEl),
        card,
        faceDown: !p.isHuman,
        duration: perCardDur,
      });
      if (BG.engine.stale(ep)) return;
      s.inFlightCards.delete(cid(card));
      render();
      await BG.engine.sleep(perCardPause);
    }
    if (BG.engine.stale(ep)) return;
    BG.engine.sortHumanHand();
    render();
  }

  async function pickupPileAnimation(ep, loserIndex) {
    const s = state();
    const loser = s.players[loserIndex];
    const cards = s.pile.slice();
    s.pile = [];
    s.lastPlay = null;
    s.reveal = null;
    render();

    const n = cards.length;
    const perCardDur =
      s.winner !== null
        ? 18
        : Math.max(45, Math.min(130, Math.round(1600 / Math.max(1, n))));
    const perCardPause =
      s.winner !== null ? 2 : Math.max(6, Math.round(perCardDur * 0.18));

    for (const card of cards) {
      if (BG.engine.stale(ep)) return;
      const pileRect = rectOf(el('discard-stack'));
      loser.hand.push(card);
      if (loser.isHuman) BG.engine.sortHumanHand();
      s.inFlightCards.add(cid(card));
      render();
      let targetEl = null;
      if (loser.isHuman) {
        targetEl = findCardEl(cid(card));
      } else {
        const oppEl = findOpponentEl(loserIndex);
        if (oppEl) {
          const kids = oppEl.querySelector('.mini-stack').children;
          targetEl = kids[kids.length - 1];
        }
      }
      await animateCard({
        fromRect: pileRect,
        toRect: rectOf(targetEl),
        card,
        faceDown: !loser.isHuman,
        duration: perCardDur,
      });
      if (BG.engine.stale(ep)) return;
      s.inFlightCards.delete(cid(card));
      render();
      await BG.engine.sleep(perCardPause);
    }
    if (BG.engine.stale(ep)) return;
    render();
  }

  /* =============================================================
     Countdown Bar (with clean pause / resume support)
     ============================================================= */
  function startCountdownBar(dur) {
    const bar = el('cd-bar');
    if (!bar) return;
    bar.style.transition = 'none';
    bar.style.width = '100%';
    void bar.offsetWidth;
    bar.style.transition = `width ${dur}ms linear`;
    bar.style.width = '0%';
  }

  function freezeCountdownBar() {
    const bar = el('cd-bar');
    const wrap = el('cd-bar-wrap');
    if (!bar || !wrap) return;
    const wrapW = wrap.getBoundingClientRect().width;
    const barW = bar.getBoundingClientRect().width;
    const pct = wrapW > 0 ? Math.max(0, Math.min(100, (barW / wrapW) * 100)) : 0;
    bar.style.transition = 'none';
    bar.style.width = pct.toFixed(3) + '%';
  }

  function resumeCountdownBar(remainingMs) {
    const bar = el('cd-bar');
    if (!bar) return;
    void bar.offsetWidth;
    bar.style.transition = `width ${Math.max(0, remainingMs)}ms linear`;
    bar.style.width = '0%';
  }

  /* =============================================================
     Main Renderers
     ============================================================= */
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMatchDate(iso) {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '—';
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return '—';
    }
  }

  function renderProfileBadges() {
    if (!BG.stats) return;
    const p = BG.stats.getActiveProfile();
    const sym = BG.stats.avatarSymbol(p.avatar);
    const d = BG.stats.derivedMetrics(p.stats);

    const sAv = el('setup-profile-avatar');
    const sNm = el('setup-profile-name');
    const sSum = el('setup-profile-summary');
    if (sAv) {
      sAv.textContent = sym;
      sAv.style.backgroundColor = p.color;
    }
    if (sNm) sNm.textContent = p.name;
    if (sSum) {
      sSum.textContent =
        p.stats.gamesPlayed > 0
          ? `${p.stats.wins}W–${p.stats.losses}L (${d.winRate}%) ▸`
          : 'New · Manage ▸';
    }

    const gAv = el('game-profile-avatar');
    const gNm = el('game-profile-name');
    if (gAv) {
      gAv.textContent = sym;
      gAv.style.backgroundColor = p.color;
    }
    if (gNm) gNm.textContent = p.name;
  }

  function render() {
    const s = state();
    document.body.className = `theme-${s.config.theme} deck-${s.config.deckKey}`;
    renderProfileBadges();
    el('setup-screen').hidden = s.phase !== 'setup';
    el('game-screen').hidden = s.phase === 'setup';
    if (s.phase === 'setup') return;
    renderTableTop();
    renderOpponents();
    renderCenter();
    el('status-line').innerHTML = colorizeSuits(s.message || '') || '&nbsp;';
    renderControls();
    renderPlayer();
  }

  function renderTableTop() {
    const s = state();
    const cur = s.players[s.turnIndex];
    const who = cur ? (cur.isHuman ? 'Your turn' : `${cur.name}'s turn`) : '';
    el('turn-info').textContent = `Turn ${s.turnCounter}  •  ${who}`;
    const pill = el('turn-pill');
    if (pill) pill.dataset.turn = cur && cur.isHuman ? 'human' : 'other';
  }

  let openFlavorPlayerIdx = null;
  let flavorListenersBound = false;

  function ensureFlavorListeners() {
    if (flavorListenersBound) return;
    flavorListenersBound = true;
    document.addEventListener('click', (e) => {
      const opp = e.target.closest ? e.target.closest('.opponent') : null;
      if (!opp) {
        if (openFlavorPlayerIdx !== null) {
          openFlavorPlayerIdx = null;
          document.querySelectorAll('.opponent.is-info-open').forEach((el) => el.classList.remove('is-info-open'));
        }
        return;
      }
      const idx = opp.dataset.playerIdx;
      const willOpen = openFlavorPlayerIdx !== idx;
      document.querySelectorAll('.opponent.is-info-open').forEach((el) => el.classList.remove('is-info-open'));
      if (willOpen) {
        openFlavorPlayerIdx = idx;
        opp.classList.add('is-info-open');
      } else {
        openFlavorPlayerIdx = null;
      }
    });
  }

  function renderOpponents() {
    ensureFlavorListeners();
    const s = state();
    const row = el('opponents-row');
    const oppCount = Math.max(0, s.players.length - 1);
    row.dataset.count = String(oppCount);
    row.innerHTML = '';
    for (let i = 1; i < s.players.length; i++) {
      const p = s.players[i];
      const div = document.createElement('div');
      const idxStr = String(i);
      div.className =
        'opponent' +
        (s.turnIndex === i ? ' active' : '') +
        (s.winner === i ? ' winner' : '') +
        (openFlavorPlayerIdx === idxStr ? ' is-info-open' : '');
      div.dataset.playerIdx = idxStr;
      div.dataset.seat = String(i - 1);

      const showPct =
        s.config.aiMode === 'custom' &&
        s.config.showBotIntel &&
        p.personality &&
        typeof p.personality.intelligence === 'number';
      const flavorText =
        showPct && p.personality.tierLabel && p.personality.archetypeVibe
          ? `${p.personality.tierLabel} (${p.personality.intelligence}%) · ${p.personality.archetypeVibe}`
          : p.personality.vibe;
      div.dataset.flavor = flavorText;
      div.setAttribute('aria-label', `${p.name}, ${p.hand.length} card${p.hand.length === 1 ? '' : 's'}, ${flavorText}`);

      // Inner group hugs the card stack width so [dot + Name] and [XX% intelligence] align directly above the cards.
      const inner = document.createElement('div');
      inner.className = 'opp-inner';

      const nameRow = document.createElement('div');
      nameRow.className = 'name-row';

      const nameGroup = document.createElement('div');
      nameGroup.className = 'name-group';
      const dot = document.createElement('span');
      dot.className = 'opp-dot';
      dot.setAttribute('aria-hidden', 'true');
      nameGroup.appendChild(dot);

      const nameEl = document.createElement('span');
      nameEl.className = 'name';
      nameEl.textContent = p.name;
      nameGroup.appendChild(nameEl);
      nameRow.appendChild(nameGroup);

      if (showPct) {
        const pctBadge = document.createElement('span');
        pctBadge.className = 'intel-pct-badge';
        const fullTxt = document.createElement('span');
        fullTxt.className = 'intel-pct-full';
        fullTxt.textContent = `${p.personality.intelligence}% intelligence`;
        const shortTxt = document.createElement('span');
        shortTxt.className = 'intel-pct-short';
        shortTxt.textContent = `${p.personality.intelligence}% intel`;
        pctBadge.appendChild(fullTxt);
        pctBadge.appendChild(shortTxt);
        nameRow.appendChild(pctBadge);
      }
      inner.appendChild(nameRow);

      // Wrapper holds .mini-stack (pure card children for animations) + floating count pill.
      const stackWrap = document.createElement('div');
      stackWrap.className = 'mini-stack-wrap';

      const stack = document.createElement('div');
      stack.className = 'mini-stack';
      const shown = Math.min(p.hand.length, 6);
      for (let k = 0; k < shown; k++) {
        const back = makeCardEl(null, { faceDown: true });
        back.style.left = k * 5 + 'px';
        stack.appendChild(back);
      }
      stackWrap.appendChild(stack);

      const countBadge = document.createElement('span');
      countBadge.className = 'stack-count-badge';
      countBadge.textContent = String(p.hand.length);
      stackWrap.appendChild(countBadge);
      inner.appendChild(stackWrap);
      div.appendChild(inner);

      const badges = document.createElement('div');
      badges.className = 'badges';
      if (s.winner === i) {
        badges.appendChild(mkBadge('won', 'WINNER'));
      } else if (p._caught) {
        badges.appendChild(mkBadge('caught', 'CAUGHT!'));
      } else if (s.turnIndex === i && s.phase === 'aiThinking') {
        badges.appendChild(mkBadge('thinking', 'thinking…'));
      } else if (s.lastPlay && s.lastPlay.playerIndex === i) {
        badges.appendChild(mkBadge('claimed', `claimed ${s.lastPlay.count}`));
      }
      div.appendChild(badges);

      const quip = document.createElement('div');
      quip.className = 'quip';
      quip.textContent = p._quip || '';
      div.appendChild(quip);

      row.appendChild(div);
    }
  }

  function renderCenter() {
    const s = state();
    const rr = el('required-rank');
    if (s.phase === 'gameOver') {
      rr.innerHTML = '&nbsp;';
    } else {
      rr.innerHTML = `<span class="req-prefix">Required rank:</span> <b>${RANK_SINGULAR[s.currentRank]}</b>`;
    }

    const stack = el('discard-stack');
    stack.innerHTML = '';
    if (s.pile.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-slot';
      stack.appendChild(empty);
    } else {
      const shown = Math.min(s.pile.length, 3);
      for (let k = 0; k < shown; k++) {
        stack.appendChild(makeCardEl(null, { faceDown: true }));
      }
    }
    el('pile-count').textContent =
      s.pile.length === 0
        ? 'empty'
        : `${s.pile.length} card${s.pile.length === 1 ? '' : 's'} in the pile`;

    const claim = el('claim-label');
    if (s.lastPlay) {
      const pl = s.players[s.lastPlay.playerIndex];
      const name = pl.isHuman ? 'You' : pl.name;
      claim.innerHTML = `${name} claim${pl.isHuman ? '' : 's'}: <b>${claimText(
        s.lastPlay.count,
        s.lastPlay.claimedRank
      )}</b>`;
      claim.classList.add('claim-active');
    } else {
      claim.innerHTML = '&nbsp;';
      claim.classList.remove('claim-active');
    }

    const rev = el('reveal-area');
    rev.innerHTML = '';
    if (s.reveal) {
      const cardsWrap = document.createElement('div');
      cardsWrap.className = 'reveal-cards';
      for (const c of s.reveal.cards) {
        cardsWrap.appendChild(makeCardEl(c, { faceDown: false }));
      }
      rev.appendChild(cardsWrap);
      const v = document.createElement('div');
      v.className = 'verdict ' + (s.reveal.lie ? 'bluff' : 'truth');
      v.textContent = s.reveal.lie ? 'BLUFF!' : 'THE TRUTH!';
      rev.appendChild(v);
    }

    const ch = el('challenge-ui');
    ch.innerHTML = '';
    if (s.challenge && !s.challenge.resolved) {
      const label = document.createElement('div');
      label.className = 'cd-label';
      label.textContent =
        s.lastPlay && s.lastPlay.playerIndex === 0
          ? 'Will anyone call your bluff?'
          : 'Challenge window — call it or let it ride';
      ch.appendChild(label);
      const wrap = document.createElement('div');
      wrap.id = 'cd-bar-wrap';
      const bar = document.createElement('div');
      bar.id = 'cd-bar';
      wrap.appendChild(bar);
      ch.appendChild(wrap);
    }
  }

  function renderControls() {
    const s = state();
    const bar = el('control-bar');
    bar.innerHTML = '';

    if (s.phase === 'humanPlay' && s.turnIndex === 0 && s.winner === null) {
      const n = s.selected ? s.selected.size : 0;
      const prompt = document.createElement('div');
      prompt.className = 'control-prompt';
      prompt.innerHTML = `Select 1&ndash;4 cards to play as <b>${RANK_PLURAL[s.currentRank]}</b> (bluffing allowed).`;
      bar.appendChild(prompt);

      const btnRow = document.createElement('div');
      btnRow.id = 'action-buttons';
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'action';
      play.textContent =
        n >= 1 && n <= 4
          ? `Play ${claimText(n, s.currentRank)}`
          : 'Select cards to play';
      play.disabled = !(n >= 1 && n <= 4);
      play.onclick = BG.engine.onHumanPlay;
      btnRow.appendChild(play);
      bar.appendChild(btnRow);
    }

    if (
      s.challenge &&
      !s.challenge.resolved &&
      s.lastPlay &&
      s.lastPlay.playerIndex !== 0
    ) {
      const btnRow = document.createElement('div');
      btnRow.id = 'action-buttons';
      const bs = document.createElement('button');
      bs.type = 'button';
      bs.className = 'action danger';
      bs.textContent = 'BULLSHIT!';
      bs.onclick = BG.engine.onHumanChallenge;
      btnRow.appendChild(bs);
      bar.appendChild(btnRow);
    }
  }

  /* Next `count` ranks the human will be required to claim (one full lap apart). */
  function humanUpcomingRanks(count) {
    const s = state();
    const N = s.players.length || 1;
    let steps = (0 - s.turnIndex + N) % N;
    if (steps === 0) steps = N;
    let r = s.currentRank;
    for (let i = 0; i < steps; i++) r = nextRank(r);
    const out = [r];
    for (let i = 1; i < count; i++) {
      for (let k = 0; k < N; k++) r = nextRank(r);
      out.push(r);
    }
    return out;
  }

  function renderPlayer() {
    const s = state();
    const h = BG.engine.humanPlayer();
    if (!h) return;

    const count = h.hand.length;
    el('player-count-val').textContent = String(count);
    const unitEl = el('player-count-unit');
    if (unitEl) unitEl.textContent = count === 1 ? 'card' : 'cards';
    el('player-upcoming-val').innerHTML = humanUpcomingRanks(3)
      .map((r) => `<span class="rank-chip">${RANK_SINGULAR[r]}</span>`)
      .join('');

    const area = el('player-area');
    const myTurn = s.phase === 'humanPlay' && s.turnIndex === 0 && s.winner === null;
    area.classList.toggle('active', s.turnIndex === 0);
    area.classList.toggle('myturn', myTurn);

    const showMatch = myTurn && s.config.highlightMatches;
    const handEl = el('player-hand');
    handEl.innerHTML = '';
    const cardEls = [];
    for (const c of h.hand) {
      const cardEl = makeCardEl(c, { faceDown: false });
      const isMatch = showMatch && c.rank === s.currentRank;
      if (isMatch) cardEl.classList.add('match');
      if (s.selected && s.selected.has(cid(c))) cardEl.classList.add('selected');
      if (myTurn) cardEl.onclick = () => toggleSelect(c);
      cardEl.style.zIndex = String((isMatch ? 300 : 0) + cardEls.length + 1);
      handEl.appendChild(cardEl);
      cardEls.push(cardEl);
    }
    layoutHand(handEl, cardEls);
  }

  /* Overlap cards just enough so the full hand stays on one row. */
  function layoutHand(handEl, cardEls) {
    const n = cardEls.length;
    if (n === 0) return;
    const cs = getComputedStyle(document.body);
    const cardWVal = (cs.getPropertyValue('--card-w-big') || '').trim();
    let cardW = parseFloat(cardWVal) || 96;
    if (cardWVal.endsWith('rem')) {
      cardW *= parseFloat(getComputedStyle(document.documentElement).fontSize);
    }
    const gap = 8;
    let available = handEl.clientWidth;
    if (!available || available < cardW) {
      available = Math.max(cardW, Math.floor(window.innerWidth * 0.7));
    }
    const fullWidth = n * cardW + (n - 1) * gap;
    const marginBetween =
      fullWidth <= available ? gap : (available - cardW) / (n - 1) - cardW;
    cardEls.forEach((cEl, i) => {
      cEl.style.marginLeft = (i === 0 ? 0 : marginBetween) + 'px';
    });
  }

  function toggleSelect(card) {
    const s = state();
    if (!s.selected) s.selected = new Set();
    const id = cid(card);
    if (s.selected.has(id)) {
      s.selected.delete(id);
    } else {
      if (s.selected.size >= 4) {
        toast('You can play at most 4 cards.');
        return;
      }
      s.selected.add(id);
    }
    render();
  }

  function toast(msg) {
    const t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    window.clearTimeout(t._to);
    t._to = window.setTimeout(() => t.classList.remove('show'), 1600);
  }

  function showGameOver(winner, summary) {
    el('winner-name').textContent = winner.isHuman ? 'You Win!' : `${winner.name} Wins`;
    el('winner-flavor').textContent = winner.isHuman
      ? 'You bluffed, called, and shed your way to victory.'
      : `${winner.name} (${winner.personality.vibe}) cleared out first. Better luck next deal.`;
    const sumEl = el('match-summary');
    if (sumEl) {
      if (summary) {
        sumEl.hidden = false;
        sumEl.innerHTML =
          `<div class="ms-item"><span class="ms-lbl">Turns</span><b>${summary.turns}</b></div>` +
          `<div class="ms-item"><span class="ms-lbl">Bluffs</span><b>${summary.bluffsSucceeded}✓ / ${summary.bluffsFailed}✗</b></div>` +
          `<div class="ms-item"><span class="ms-lbl">Calls</span><b>${summary.callsCorrect}✓ / ${summary.callsWrong}✗</b></div>` +
          `<div class="ms-item"><span class="ms-lbl">Cards</span><b>+${summary.cardsForced} / -${summary.cardsPickedUp}</b></div>`;
      } else {
        sumEl.hidden = true;
        sumEl.innerHTML = '';
      }
    }
    el('game-over-overlay').hidden = false;
  }

  /* =============================================================
     Profile & Stats Modal
     ============================================================= */
  let modalUiState = {
    newAvatar: 'spade',
    newColor: '#d4af37',
    editAvatar: 'spade',
    editColor: '#d4af37',
    lbTab: 'overall',
    lbSort: 'wins',
    lbIncludeAi: true,
  };

  function renderSwatchPickers(avatarContainerId, colorContainerId, selectedAvatar, selectedColor, onSelectAvatar, onSelectColor) {
    if (!BG.stats) return;
    const avWrap = el(avatarContainerId);
    if (avWrap) {
      avWrap.innerHTML = '';
      for (const a of BG.stats.AVATARS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch-btn' + (a.key === selectedAvatar ? ' active' : '');
        b.title = a.label;
        b.textContent = a.symbol;
        b.onclick = () => onSelectAvatar(a.key);
        avWrap.appendChild(b);
      }
    }
    const colWrap = el(colorContainerId);
    if (colWrap) {
      colWrap.innerHTML = '';
      for (const c of BG.stats.BADGE_COLORS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'swatch-btn color-swatch' + (c.hex === selectedColor ? ' active' : '');
        b.title = c.label;
        b.style.backgroundColor = c.hex;
        b.onclick = () => onSelectColor(c.hex);
        colWrap.appendChild(b);
      }
    }
  }

  function renderProfileModal() {
    if (!BG.stats) return;
    const active = BG.stats.getActiveProfile();
    const profiles = BG.stats.listProfiles();

    const listEl = el('profile-list');
    if (listEl) {
      listEl.innerHTML = '';
      for (const p of profiles) {
        const d = BG.stats.derivedMetrics(p.stats);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'profile-list-item' + (p.id === active.id ? ' active' : '');
        btn.innerHTML =
          `<span class="avatar-dot" style="background:${escHtml(p.color)}">${escHtml(BG.stats.avatarSymbol(p.avatar))}</span>` +
          `<span class="pli-meta">` +
          `<span class="pli-name">${escHtml(p.name)}</span>` +
          `<span class="pli-sub">${p.stats.wins}W–${p.stats.losses}L · ${d.winRate === null ? '—' : d.winRate + '%'}</span>` +
          `</span>` +
          (p.id === active.id ? '<span class="pli-active-tag">ACTIVE</span>' : '');
        btn.onclick = () => {
          BG.stats.switchProfile(p.id);
          const editForm = el('profile-edit-form');
          if (editForm) editForm.hidden = true;
          renderProfileBadges();
          renderProfileModal();
        };
        listEl.appendChild(btn);
      }
    }

    renderSwatchPickers(
      'new-avatar-picker',
      'new-color-picker',
      modalUiState.newAvatar,
      modalUiState.newColor,
      (av) => {
        modalUiState.newAvatar = av;
        renderProfileModal();
      },
      (col) => {
        modalUiState.newColor = col;
        renderProfileModal();
      }
    );

    renderSwatchPickers(
      'edit-avatar-picker',
      'edit-color-picker',
      modalUiState.editAvatar,
      modalUiState.editColor,
      (av) => {
        modalUiState.editAvatar = av;
        renderProfileModal();
      },
      (col) => {
        modalUiState.editColor = col;
        renderProfileModal();
      }
    );

    const banner = el('active-profile-banner');
    const st = active.stats;
    const dm = BG.stats.derivedMetrics(st);
    if (banner) {
      banner.innerHTML =
        `<span class="avatar-dot avatar-lg" style="background:${escHtml(active.color)}">${escHtml(BG.stats.avatarSymbol(active.avatar))}</span>` +
        `<div class="apb-text">` +
        `<div class="apb-name">${escHtml(active.name)}</div>` +
        `<div class="apb-sub">${st.gamesPlayed} game${st.gamesPlayed === 1 ? '' : 's'} played · Current streak: <b>${st.currentStreak}</b> · Best: <b>${st.bestStreak}</b></div>` +
        `</div>`;
    }

    const grid = el('profile-stats-grid');
    if (grid) {
      const cards = [
        { lbl: 'Record', val: `${st.wins}W – ${st.losses}L`, sub: `${dm.winRate === null ? '—' : dm.winRate + '%'} win rate` },
        { lbl: 'Win Streak', val: `${st.currentStreak}`, sub: `Best: ${st.bestStreak}` },
        { lbl: 'Bluffs', val: `${st.bluffsSucceeded}/${st.bluffsAttempted}`, sub: `${BG.stats.formatPct(st.bluffsSucceeded, st.bluffsAttempted)} success` },
        { lbl: 'Calls', val: `${st.callsCorrect}/${st.callsMade}`, sub: `${BG.stats.formatPct(st.callsCorrect, st.callsMade)} accuracy` },
        { lbl: 'Forced on AI', val: `${st.cardsForced}`, sub: 'Cards dumped on others' },
        { lbl: 'Picked Up', val: `${st.cardsPickedUp}`, sub: 'Cards eaten from pile' },
      ];
      grid.innerHTML = cards
        .map(
          (c) =>
            `<div class="stat-card">` +
            `<div class="stat-lbl">${c.lbl}</div>` +
            `<div class="stat-val">${c.val}</div>` +
            `<div class="stat-sub">${c.sub}</div>` +
            `</div>`
        )
        .join('');
    }

    const histWrap = el('match-history-wrap');
    if (histWrap) {
      if (!active.history || active.history.length === 0) {
        histWrap.innerHTML = '<div class="empty-note">No matches recorded yet for this profile. Finish a game to log it here!</div>';
      } else {
        const rows = active.history
          .map(
            (h) =>
              `<tr>` +
              `<td>${escHtml(formatMatchDate(h.date))}</td>` +
              `<td><span class="result-pill ${h.result === 'Win' ? 'win' : 'loss'}">${escHtml(h.result)}</span></td>` +
              `<td>${h.opponents} AI</td>` +
              `<td>${h.turns}</td>` +
              `<td>${h.bluffsSucceeded}✓ / ${h.bluffsFailed}✗</td>` +
              `<td>${h.callsCorrect}✓ / ${h.callsWrong}✗</td>` +
              `<td>${h.finalCards}</td>` +
              `</tr>`
          )
          .join('');
        histWrap.innerHTML =
          `<table class="data-table">` +
          `<thead><tr><th>Date</th><th>Result</th><th>Table</th><th>Turns</th><th>Bluffs</th><th>Calls</th><th>Left</th></tr></thead>` +
          `<tbody>${rows}</tbody>` +
          `</table>`;
      }
    }
  }

  /* =============================================================
     Leaderboard Modal
     ============================================================= */
  function renderLeaderboardModal() {
    if (!BG.stats) return;
    const tab = modalUiState.lbTab;
    const sortBy = modalUiState.lbSort;
    const includeAi = modalUiState.lbIncludeAi;

    document.querySelectorAll('.lb-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('.lb-sort-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.sort === sortBy);
    });
    const sortWrap = el('lb-sort-wrap');
    if (sortWrap) sortWrap.hidden = tab !== 'overall';
    const incBox = el('lb-include-ai');
    if (incBox) incBox.checked = includeAi;

    const rows = BG.stats.getLeaderboard(tab, sortBy, includeAi);
    const wrap = el('leaderboard-table-wrap');
    if (!wrap) return;

    if (rows.length === 0) {
      wrap.innerHTML = '<div class="empty-note">No records yet. Play a game to populate the rankings!</div>';
      return;
    }

    let head = '';
    let body = '';
    if (tab === 'bluff') {
      head = '<tr><th>#</th><th>Player</th><th>Bluff %</th><th>Succeeded</th><th>Attempted</th><th>Games</th></tr>';
      body = rows
        .map(
          (r, idx) =>
            `<tr class="${r.active ? 'row-active' : ''}${r.isAi ? ' row-ai' : ''}">` +
            `<td class="rank-col">${idx + 1}</td>` +
            `<td class="name-col"><span class="avatar-dot avatar-xs" style="background:${escHtml(r.color)}">${escHtml(r.avatar)}</span><span>${escHtml(r.name)}${r.isAi ? ' <span class="ai-tag">AI</span>' : ''}</span></td>` +
            `<td class="num-hi">${r.bluffRate === null ? '—' : r.bluffRate + '%'}</td>` +
            `<td>${r.bluffsSucceeded}</td>` +
            `<td>${r.bluffsAttempted}</td>` +
            `<td>${r.gamesPlayed}</td>` +
            `</tr>`
        )
        .join('');
    } else if (tab === 'detector') {
      head = '<tr><th>#</th><th>Player</th><th>Accuracy</th><th>Correct</th><th>Calls</th><th>Games</th></tr>';
      body = rows
        .map(
          (r, idx) =>
            `<tr class="${r.active ? 'row-active' : ''}${r.isAi ? ' row-ai' : ''}">` +
            `<td class="rank-col">${idx + 1}</td>` +
            `<td class="name-col"><span class="avatar-dot avatar-xs" style="background:${escHtml(r.color)}">${escHtml(r.avatar)}</span><span>${escHtml(r.name)}${r.isAi ? ' <span class="ai-tag">AI</span>' : ''}</span></td>` +
            `<td class="num-hi">${r.callAccuracy === null ? '—' : r.callAccuracy + '%'}</td>` +
            `<td>${r.callsCorrect}</td>` +
            `<td>${r.callsMade}</td>` +
            `<td>${r.gamesPlayed}</td>` +
            `</tr>`
        )
        .join('');
    } else {
      head = '<tr><th>#</th><th>Player</th><th>Games</th><th>Wins</th><th>Win %</th><th>Best Streak</th><th>Cards +/-</th></tr>';
      body = rows
        .map(
          (r, idx) =>
            `<tr class="${r.active ? 'row-active' : ''}${r.isAi ? ' row-ai' : ''}">` +
            `<td class="rank-col">${idx + 1}</td>` +
            `<td class="name-col"><span class="avatar-dot avatar-xs" style="background:${escHtml(r.color)}">${escHtml(r.avatar)}</span><span>${escHtml(r.name)}${r.isAi ? ' <span class="ai-tag">AI</span>' : ''}</span></td>` +
            `<td>${r.gamesPlayed}</td>` +
            `<td class="${sortBy === 'wins' ? 'num-hi' : ''}">${r.wins}</td>` +
            `<td class="${sortBy === 'winRate' ? 'num-hi' : ''}">${r.winRate === null ? '—' : r.winRate + '%'}</td>` +
            `<td class="${sortBy === 'bestStreak' ? 'num-hi' : ''}">${r.isAi ? '—' : r.bestStreak}</td>` +
            `<td>${r.isAi ? '—' : `+${r.cardsForced} / -${r.cardsPickedUp}`}</td>` +
            `</tr>`
        )
        .join('');
    }

    wrap.innerHTML = `<table class="data-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
  }

  function hideGameOver() {
    el('game-over-overlay').hidden = true;
  }

  /* =============================================================
     Theme & Deck Picker Persistence
     ============================================================= */
  function resolveDeckForTheme(theme) {
    try {
      const saved = localStorage.getItem(DECK_STORAGE_KEYS[theme] || DECK_STORAGE_KEYS.felt);
      if (saved && BG.decks.DECKS.some((d) => d.key === saved)) return saved;
    } catch (_) {
      // Ignore storage access errors in restricted contexts.
    }
    return DEFAULT_DECK_FOR_THEME[theme] || 'classic';
  }

  function persistDeck(key) {
    try {
      const theme = state().config.theme;
      localStorage.setItem(DECK_STORAGE_KEYS[theme] || DECK_STORAGE_KEYS.felt, key);
    } catch (_) {
      // Ignore storage errors.
    }
  }

  function applyDeckForTheme(theme) {
    const wanted = resolveDeckForTheme(theme);
    state().config.deckKey = wanted;
    const lbl = el('deck-picker-label');
    if (lbl) lbl.textContent = BG.decks.currentDeck().name;
    const modal = el('deck-modal');
    if (modal && !modal.hidden) renderDeckModal();
  }

  function loadSavedTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved && VALID_THEMES.includes(saved)) return saved;
    } catch (_) {
      // Ignore storage errors.
    }
    return state().config.theme || 'felt';
  }

  function persistTheme(theme) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (_) {
      // Ignore storage errors.
    }
  }

  function setTheme(theme, persist) {
    const shouldPersist = persist !== false;
    const chosen = VALID_THEMES.includes(theme) ? theme : 'felt';
    state().config.theme = chosen;
    applyDeckForTheme(chosen);
    document.body.className = `theme-${chosen} deck-${state().config.deckKey}`;
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === chosen);
    });
    const themeSeg = el('theme-seg');
    if (themeSeg) themeSeg.dataset.theme = chosen;
    if (shouldPersist) persistTheme(chosen);
  }

  function renderDeckModal() {
    const container = el('deck-options');
    container.innerHTML = '';
    const activeKey = state().config.deckKey;

    for (const deck of BG.decks.DECKS) {
      const opt = document.createElement('div');
      opt.className = 'deck-option' + (deck.key === activeKey ? ' selected' : '');
      opt.dataset.deckKey = deck.key;

      const info = document.createElement('div');
      info.className = 'deck-info';
      const nameLbl = document.createElement('div');
      nameLbl.className = 'deck-name-lbl';
      nameLbl.textContent = deck.name;
      info.appendChild(nameLbl);

      const desc = document.createElement('div');
      desc.className = 'deck-desc';
      desc.textContent = deck.desc;
      info.appendChild(desc);

      const badge = document.createElement('div');
      badge.className = 'deck-selected-badge';
      badge.textContent = '✓ SELECTED';
      info.appendChild(badge);

      if (deck.key === activeKey) {
        const choose = document.createElement('button');
        choose.type = 'button';
        choose.className = 'deck-choose-btn';
        choose.textContent = 'Choose Deck';
        choose.onclick = (e) => {
          e.stopPropagation();
          el('deck-modal').hidden = true;
        };
        info.appendChild(choose);
      }
      opt.appendChild(info);

      const preview = document.createElement('div');
      preview.className = 'deck-preview';
      const face = document.createElement('div');
      face.className = 'deck-sample';
      face.style.backgroundImage = `url("${deck.faceUrl({ rank: 'K', suit: 'S' })}")`;
      face.style.backgroundSize = deck.fit;
      face.title = 'Face — K♠';
      preview.appendChild(face);

      const back = document.createElement('div');
      back.className = 'deck-sample';
      back.style.backgroundImage = `url("${deck.backUrl}")`;
      back.style.backgroundSize = deck.fit;
      back.title = 'Back';
      preview.appendChild(back);
      opt.appendChild(preview);

      opt.onclick = () => {
        state().config.deckKey = deck.key;
        persistDeck(deck.key);
        el('deck-picker-label').textContent = deck.name;
        document.body.className = `theme-${state().config.theme} deck-${deck.key}`;
        renderDeckModal();
      };
      container.appendChild(opt);
    }
  }

  BG.ui = {
    el,
    findCardEl,
    findOpponentEl,
    rectOf,
    animateCard,
    clearFlyingCards,
    shuffleAnimation,
    dealAnimation,
    pickupPileAnimation,
    startCountdownBar,
    freezeCountdownBar,
    resumeCountdownBar,
    render,
    renderPlayer,
    layoutHand,
    toast,
    showGameOver,
    hideGameOver,
    renderProfileBadges,
    renderProfileModal,
    renderLeaderboardModal,
    modalUiState,
    loadSavedTheme,
    setTheme,
    applyDeckForTheme,
    renderDeckModal,
    humanUpcomingRanks,
  };
})(window);
