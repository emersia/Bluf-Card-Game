(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});

  // 140 x 196 (5:7) canonical card viewBox.
  const W = 140;
  const H = 196;

  // Standard playing-card pip positions inside the face box.
  // [x, y, inverted] where inverted=true rotates the pip 180deg.
  const PIP_LAYOUTS = {
    2:  [[70, 48, false], [70, 148, true]],
    3:  [[70, 46, false], [70, 98, false], [70, 150, true]],
    4:  [[46, 48, false], [94, 48, false], [46, 148, true], [94, 148, true]],
    5:  [[46, 48, false], [94, 48, false], [70, 98, false], [46, 148, true], [94, 148, true]],
    6:  [[46, 46, false], [94, 46, false], [46, 98, false], [94, 98, false], [46, 150, true], [94, 150, true]],
    7:  [[46, 46, false], [94, 46, false], [70, 72, false], [46, 98, false], [94, 98, false], [46, 150, true], [94, 150, true]],
    8:  [[46, 46, false], [94, 46, false], [70, 72, false], [46, 98, false], [94, 98, false], [70, 124, true], [46, 150, true], [94, 150, true]],
    9:  [[46, 42, false], [94, 42, false], [46, 79, false], [94, 79, false], [70, 98, false], [46, 117, true], [94, 117, true], [46, 154, true], [94, 154, true]],
    10: [[46, 40, false], [94, 40, false], [70, 58, false], [46, 78, false], [94, 78, false], [46, 118, true], [94, 118, true], [70, 138, true], [46, 156, true], [94, 156, true]],
  };

  // Vector suit paths centered at (0, 0) in a ~[-12, 12] box.
  const SUIT_PATHS = {
    S: 'M0,-12 C3,-6 11,-2 11,4 C11,8.5 7,10.5 3.5,8.5 C2.2,7.7 1.3,6.6 1.2,5.8 L3.6,12 L-3.6,12 L-1.2,5.8 C-1.3,6.6 -2.2,7.7 -3.5,8.5 C-7,10.5 -11,8.5 -11,4 C-11,-2 -3,-6 0,-12 Z',
    H: 'M0,11.5 C-2,9.2 -11.5,2.8 -11.5,-4 C-11.5,-8.5 -8.1,-11.5 -4.6,-11.5 C-2.2,-11.5 -0.8,-9.9 0,-8.2 C0.8,-9.9 2.2,-11.5 4.6,-11.5 C8.1,-11.5 11.5,-8.5 11.5,-4 C11.5,2.8 2,9.2 0,11.5 Z',
    D: 'M0,-12 L10,0 L0,12 L-10,0 Z',
    C: 'M0,-12 C3.4,-12 6,-9.4 6,-6 C6,-4.4 5.4,-3 4.4,-2 C5.1,-2.2 5.9,-2.3 6.6,-2.2 C9.8,-1.8 12,0.8 12,3.8 C12,7 9.4,9.4 6.1,9.4 C4.1,9.4 2.4,8.4 1.3,7 L3.6,12 L-3.6,12 L-1.3,7 C-2.4,8.4 -4.1,9.4 -6.1,9.4 C-9.4,9.4 -12,7 -12,3.8 C-12,0.8 -9.8,-1.8 -6.6,-2.2 C-5.9,-2.3 -5.1,-2.2 -4.4,-2 C-5.4,-3 -6,-4.4 -6,-6 C-6,-9.4 -3.4,-12 0,-12 Z',
  };

  function pipSvg(suit, x, y, scale, color, inverted) {
    const rot = inverted ? ' rotate(180)' : '';
    return `<path d="${SUIT_PATHS[suit]}" fill="${color}" transform="translate(${x},${y}) scale(${scale})${rot}" />`;
  }

  function svgToDataUri(inner) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${inner}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function isRed(suit) {
    return suit === 'H' || suit === 'D';
  }

  function cornerIndex(rank, suit, color, font, opts) {
    const o = opts || {};
    const fs = o.fontSize || 21;
    const pipS = o.pipScale || 0.56;
    const x = o.x || 17;
    const yR = o.yRank || 25;
    const yP = o.yPip || 42;
    const track = rank === '10' ? ' letter-spacing="-1.6"' : '';
    const top = `
      <text x="${x}" y="${yR}" text-anchor="middle" font-family="${font}" font-size="${fs}" font-weight="${o.weight || 700}" fill="${color}"${track}>${rank}</text>
      ${pipSvg(suit, x, yP, pipS, color, false)}
    `;
    if (o.noBottom) return top;
    return `
      ${top}
      <g transform="rotate(180 70 98)">
        <text x="${x}" y="${yR}" text-anchor="middle" font-family="${font}" font-size="${fs}" font-weight="${o.weight || 700}" fill="${color}"${track}>${rank}</text>
        ${pipSvg(suit, x, yP, pipS, color, false)}
      </g>
    `;
  }

  function courtGlyph(rank, suit, color, accent, bgTint, styleKey) {
    // Stylized geometric heraldic emblems for J, Q, K.
    const cx = 70;
    const cy = 98;
    let crown = '';
    if (rank === 'K') {
      crown = `
        <path d="M-24,-10 L-20,-34 L-8,-20 L0,-39 L8,-20 L20,-34 L24,-10 Z" fill="${accent}" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" />
        <rect x="-25" y="-12" width="50" height="8" rx="2" fill="${color}" />
        <circle cx="-12" cy="-8" r="2.1" fill="${accent}" />
        <circle cx="0" cy="-8" r="2.4" fill="${accent}" />
        <circle cx="12" cy="-8" r="2.1" fill="${accent}" />
        <line x1="0" y1="-44" x2="0" y2="-36" stroke="${color}" stroke-width="2.4" stroke-linecap="round" />
        <line x1="-4" y1="-41" x2="4" y2="-41" stroke="${color}" stroke-width="2.4" stroke-linecap="round" />
      `;
    } else if (rank === 'Q') {
      crown = `
        <path d="M-21,-10 L-22,-27 L-10,-16 L0,-33 L10,-16 L22,-27 L21,-10 Z" fill="${accent}" stroke="${color}" stroke-width="2" stroke-linejoin="round" />
        <circle cx="-22" cy="-29" r="3" fill="${color}" />
        <circle cx="0" cy="-35" r="3.4" fill="${color}" />
        <circle cx="22" cy="-29" r="3" fill="${color}" />
        <rect x="-22" y="-12" width="44" height="7" rx="3" fill="${color}" />
      `;
    } else {
      // Jack: feathered beret / chevron crest
      crown = `
        <path d="M-24,-12 Q0,-36 24,-12 Z" fill="${color}" />
        <path d="M8,-20 Q28,-38 30,-20 Q22,-16 10,-12 Z" fill="${accent}" stroke="${color}" stroke-width="1.6" />
        <rect x="-26" y="-13" width="52" height="7" rx="3" fill="${accent}" stroke="${color}" stroke-width="1.8" />
      `;
    }

    const r = styleKey === 'retro' ? 2 : 8;
    const frameW = styleKey === 'retro' ? 3 : 1.8;
    const dash = styleKey === 'retro' ? ' stroke-dasharray="5,3"' : '';
    const emblemText = styleKey === 'bold' ? '' :
      `<text x="0" y="34" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-weight="700" fill="${color}" opacity="0.92">${rank}</text>`;

    return `
      <rect x="29" y="30" width="82" height="136" rx="${r}" fill="${bgTint}" stroke="${color}" stroke-width="${frameW}"${dash} />
      <rect x="34" y="35" width="72" height="126" rx="${Math.max(0, r - 3)}" fill="none" stroke="${accent}" stroke-width="1.2" opacity="0.85" />
      <g transform="translate(${cx},${cy + 4})">
        ${crown}
        <path d="M-19,2 L19,2 L16,32 Q0,44 -16,32 Z" fill="${styleKey === 'classic' ? '#fff' : bgTint}" stroke="${color}" stroke-width="2" />
        ${pipSvg(suit, 0, 18, 0.85, color, false)}
        ${emblemText ? '' : ''}
      </g>
      <text x="70" y="154" text-anchor="middle" font-family="${styleKey === 'minimal' ? 'Arial, sans-serif' : styleKey === 'retro' ? "'Courier New', monospace" : 'Georgia, serif'}" font-size="14" font-weight="700" letter-spacing="2" fill="${color}" opacity="0.82">${rank === 'K' ? 'KING' : rank === 'Q' ? 'QUEEN' : 'JACK'}</text>
    `;
  }

  // ---- Deck Style 1: CLASSIC ----
  function renderClassicFace(card) {
    const red = isRed(card.suit);
    const color = red ? '#b91c1c' : '#18181b';
    const gold = '#b88b2e';
    const bgTint = red ? '#fdf3f2' : '#f4f4f1';
    const font = "Georgia, 'Times New Roman', serif";
    let body = `
      <rect x="1" y="1" width="138" height="194" rx="10" fill="#fdfcf7" stroke="#c8bfa8" stroke-width="1.5" />
      <rect x="7" y="7" width="126" height="182" rx="6" fill="none" stroke="${gold}" stroke-width="0.9" opacity="0.45" />
      ${cornerIndex(card.rank, card.suit, color, font)}
    `;
    if (card.rank === 'A') {
      if (card.suit === 'S') {
        body += `
          <circle cx="70" cy="98" r="34" fill="none" stroke="${gold}" stroke-width="2" stroke-dasharray="3,3" />
          <circle cx="70" cy="98" r="29" fill="none" stroke="${color}" stroke-width="1.2" opacity="0.5" />
          ${pipSvg('S', 70, 96, 2.35, color, false)}
          <path d="M44,132 Q70,144 96,132" fill="none" stroke="${gold}" stroke-width="1.8" stroke-linecap="round" />
        `;
      } else {
        body += pipSvg(card.suit, 70, 98, 2.5, color, false);
      }
    } else if (PIP_LAYOUTS[card.rank]) {
      for (const [x, y, inv] of PIP_LAYOUTS[card.rank]) {
        body += pipSvg(card.suit, x, y, card.rank === '10' ? 0.86 : 0.96, color, inv);
      }
    } else {
      body += courtGlyph(card.rank, card.suit, color, gold, bgTint, 'classic');
    }
    return svgToDataUri(body);
  }

  function renderClassicBack() {
    const inner = `
      <defs>
        <pattern id="clsPat" width="14" height="14" patternUnits="userSpaceOnUse">
          <path d="M7,0 L14,7 L7,14 L0,7 Z" fill="none" stroke="#f3d999" stroke-width="1" opacity="0.45" />
          <circle cx="7" cy="7" r="1.4" fill="#f3d999" opacity="0.5" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="140" height="196" rx="10" fill="#fdfcf7" />
      <rect x="8" y="8" width="124" height="180" rx="6" fill="#7c1d23" stroke="#b88b2e" stroke-width="2.5" />
      <rect x="14" y="14" width="112" height="168" rx="4" fill="url(#clsPat)" stroke="#f3d999" stroke-width="1.2" opacity="0.9" />
      <g transform="translate(70,98)">
        <path d="M0,-36 L26,0 L0,36 L-26,0 Z" fill="#5e1318" stroke="#e4c36d" stroke-width="2.2" />
        <path d="M0,-24 L16,0 L0,24 L-16,0 Z" fill="none" stroke="#f3d999" stroke-width="1.2" />
        <circle cx="0" cy="0" r="6" fill="#e4c36d" />
      </g>
    `;
    return svgToDataUri(inner);
  }

  // ---- Deck Style 2: BOLD ----
  function renderBoldFace(card) {
    const palette = {
      S: { fg: '#1e293b', tint: '#e8edf5', ring: '#334155' },
      H: { fg: '#dc2626', tint: '#fee2e2', ring: '#ef4444' },
      D: { fg: '#ea580c', tint: '#ffedd5', ring: '#f97316' },
      C: { fg: '#0f766e', tint: '#ccfbf1', ring: '#14b8a6' },
    }[card.suit];
    const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif";
    let body = `
      <rect x="1" y="1" width="138" height="194" rx="12" fill="#ffffff" stroke="${palette.ring}" stroke-width="5" />
      <rect x="10" y="10" width="120" height="176" rx="7" fill="${palette.tint}" opacity="0.48" />
      ${cornerIndex(card.rank, card.suit, palette.fg, font, { fontSize: 27, weight: 800, x: 24, yRank: 34, yPip: 55, pipScale: 0.65, noBottom: true })}
    `;
    if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') {
      body += `
        <circle cx="74" cy="112" r="44" fill="#ffffff" stroke="${palette.ring}" stroke-width="4" />
        <text x="74" y="128" text-anchor="middle" font-family="${font}" font-size="48" font-weight="900" fill="${palette.fg}">${card.rank}</text>
        ${pipSvg(card.suit, 74, 168, 0.9, palette.fg, false)}
      `;
    } else if (card.rank === 'A') {
      body += `
        <circle cx="72" cy="116" r="46" fill="#ffffff" stroke="${palette.ring}" stroke-width="4" />
        ${pipSvg(card.suit, 72, 115, 2.35, palette.fg, false)}
      `;
    } else {
      body += `
        <text x="76" y="130" text-anchor="middle" font-family="${font}" font-size="56" font-weight="900" fill="${palette.fg}" opacity="0.16">${card.rank}</text>
        ${pipSvg(card.suit, 74, 118, 2.6, palette.fg, false)}
        ${pipSvg(card.suit, 112, 34, 0.9, palette.fg, false)}
      `;
    }
    return svgToDataUri(body);
  }

  function renderBoldBack() {
    const inner = `
      <defs>
        <pattern id="bldPat" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="10" r="6" fill="none" stroke="#93c5fd" stroke-width="2" opacity="0.45" />
          <circle cx="10" cy="10" r="2" fill="#fbbf24" opacity="0.7" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="140" height="196" rx="12" fill="#ffffff" />
      <rect x="6" y="6" width="128" height="184" rx="8" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="3" />
      <rect x="13" y="13" width="114" height="170" rx="5" fill="url(#bldPat)" />
      <circle cx="70" cy="98" r="30" fill="#1e3a8a" stroke="#fbbf24" stroke-width="4" />
      <path d="M70,74 L77,91 L95,91 L80,102 L86,119 L70,108 L54,119 L60,102 L45,91 L63,91 Z" fill="#fbbf24" />
    `;
    return svgToDataUri(inner);
  }

  // ---- Deck Style 3: MINIMAL ----
  function renderMinimalFace(card) {
    const red = isRed(card.suit);
    const color = red ? '#d43e3e' : '#141414';
    const line = red ? '#f1baba' : '#d6d6d6';
    const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
    let body = `
      <rect x="1" y="1" width="138" height="194" rx="8" fill="#ffffff" stroke="#d0d0ce" stroke-width="1.5" />
      ${cornerIndex(card.rank, card.suit, color, font, { fontSize: 20, weight: 600, x: 18, yRank: 27, yPip: 43, pipScale: 0.48 })}
      <line x1="36" y1="28" x2="104" y2="28" stroke="${line}" stroke-width="1.2" />
      <line x1="36" y1="168" x2="104" y2="168" stroke="${line}" stroke-width="1.2" />
    `;
    if (card.rank === 'A') {
      body += `
        <rect x="38" y="66" width="64" height="64" rx="32" fill="none" stroke="${line}" stroke-width="1.8" />
        ${pipSvg(card.suit, 70, 98, 2.0, color, false)}
      `;
    } else if (PIP_LAYOUTS[card.rank]) {
      for (const [x, y, inv] of PIP_LAYOUTS[card.rank]) {
        body += pipSvg(card.suit, x, y, 0.72, color, inv);
      }
    } else {
      body += `
        <rect x="34" y="42" width="72" height="112" rx="4" fill="none" stroke="${color}" stroke-width="1.6" />
        <text x="70" y="96" text-anchor="middle" font-family="${font}" font-size="42" font-weight="300" fill="${color}">${card.rank}</text>
        ${pipSvg(card.suit, 70, 126, 0.9, color, false)}
      `;
    }
    return svgToDataUri(body);
  }

  function renderMinimalBack() {
    const inner = `
      <defs>
        <pattern id="minPat" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#52525b" stroke-width="1.4" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="140" height="196" rx="8" fill="#ffffff" />
      <rect x="9" y="9" width="122" height="178" rx="4" fill="#18181b" />
      <rect x="16" y="16" width="108" height="164" rx="2" fill="url(#minPat)" />
      <rect x="52" y="80" width="36" height="36" transform="rotate(45 70 98)" fill="#18181b" stroke="#f4f4f5" stroke-width="2" />
      <rect x="61" y="89" width="18" height="18" transform="rotate(45 70 98)" fill="#f4f4f5" />
    `;
    return svgToDataUri(inner);
  }

  // ---- Deck Style 4: RETRO ----
  function renderRetroFace(card) {
    const red = isRed(card.suit);
    const color = red ? '#b12b1b' : '#2d1a0f';
    const accent = '#8b3a1f';
    const bgTint = red ? '#f5dfc8' : '#eadbb4';
    const font = "'Courier New', Consolas, monospace";
    let body = `
      <rect x="2" y="2" width="136" height="192" rx="2" fill="#fdf6e0" stroke="${color}" stroke-width="3" />
      <rect x="7" y="7" width="126" height="182" fill="none" stroke="${accent}" stroke-width="1.4" stroke-dasharray="6,3" />
      ${cornerIndex(card.rank, card.suit, color, font, { fontSize: 21, weight: 700, x: 19, yRank: 26, yPip: 42, pipScale: 0.52 })}
    `;
    if (card.rank === 'A') {
      body += `
        <rect x="34" y="62" width="72" height="72" fill="${bgTint}" stroke="${accent}" stroke-width="2" />
        ${pipSvg(card.suit, 70, 98, 2.1, color, false)}
      `;
    } else if (PIP_LAYOUTS[card.rank]) {
      for (const [x, y, inv] of PIP_LAYOUTS[card.rank]) {
        body += pipSvg(card.suit, x, y, card.rank === '10' ? 0.8 : 0.9, color, inv);
      }
    } else {
      body += courtGlyph(card.rank, card.suit, color, accent, bgTint, 'retro');
    }
    return svgToDataUri(body);
  }

  function renderRetroBack() {
    const inner = `
      <defs>
        <pattern id="retPat" width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="#8b3a1f" />
          <rect x="0" y="0" width="6" height="6" fill="#a84c2c" />
          <rect x="6" y="6" width="6" height="6" fill="#a84c2c" />
          <rect x="2" y="2" width="2" height="2" fill="#f2e2b8" opacity="0.65" />
          <rect x="8" y="8" width="2" height="2" fill="#f2e2b8" opacity="0.65" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="140" height="196" rx="2" fill="#fdf6e0" stroke="#6b2914" stroke-width="3" />
      <rect x="10" y="10" width="120" height="176" fill="url(#retPat)" stroke="#3d2313" stroke-width="2" />
      <rect x="34" y="62" width="72" height="72" fill="#f2e2b8" stroke="#3d2313" stroke-width="2.5" />
      <rect x="42" y="70" width="56" height="56" fill="#8b3a1f" stroke="#f2e2b8" stroke-width="2" stroke-dasharray="4,2" />
      <rect x="58" y="86" width="24" height="24" fill="#f2e2b8" transform="rotate(45 70 98)" />
    `;
    return svgToDataUri(inner);
  }

  const faceCache = new Map();
  const backCache = new Map();

  function makeDeck(key, name, desc, faceFn, backFn) {
    return {
      key,
      name,
      desc,
      fit: 'cover',
      faceUrl(card) {
        const cacheKey = `${key}:${card.rank}${card.suit}`;
        let url = faceCache.get(cacheKey);
        if (!url) {
          url = faceFn(card);
          faceCache.set(cacheKey, url);
        }
        return url;
      },
      get backUrl() {
        let url = backCache.get(key);
        if (!url) {
          url = backFn();
          backCache.set(key, url);
        }
        return url;
      },
    };
  }

  const DECKS = [
    {
      key: 'illustrated',
      name: 'Classic Illustrated',
      desc: 'Authentic Anglo-American court cards (Byron Knoll, public domain) with an ornate black filigree back.',
      fit: 'contain',
      faceUrl(card) {
        return `assets/cards/classic/${card.rank}${card.suit}.svg`;
      },
      backUrl: 'assets/cards/classic/back.svg',
    },
    makeDeck(
      'classic',
      'Classic',
      'Procedural ivory cards with crisp serif indices, geometric courts, and a crimson-gold back.',
      renderClassicFace,
      renderClassicBack
    ),
    makeDeck(
      'bold',
      'Bold',
      'High-contrast suit-colored frames with oversized indices and big readable pips.',
      renderBoldFace,
      renderBoldBack
    ),
    makeDeck(
      'minimal',
      'Minimal',
      'Clean geometric deck with hairline accents, designed for the Minimalist theme.',
      renderMinimalFace,
      renderMinimalBack
    ),
    makeDeck(
      'retro',
      'Retro',
      'Aged parchment faces with dashed ink framing and a checkered vintage back.',
      renderRetroFace,
      renderRetroBack
    ),
  ];

  function currentDeck() {
    const wanted = BG.state && BG.state.config ? BG.state.config.deckKey : 'classic';
    return DECKS.find((d) => d.key === wanted) || DECKS[0];
  }

  function cardImgUrl(card) {
    return currentDeck().faceUrl(card);
  }

  function cardBackUrl() {
    return currentDeck().backUrl;
  }

  BG.decks = {
    DECKS,
    currentDeck,
    cardImgUrl,
    cardBackUrl,
  };
})(window);
