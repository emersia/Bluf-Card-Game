(function (root) {
  'use strict';

  const BG = (root.BullshitGame = root.BullshitGame || {});

  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_SYMBOLS = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const RANK_VAL = {
    '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
    '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14,
  };
  const RANK_SINGULAR = {
    '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five', '6': 'Six', '7': 'Seven',
    '8': 'Eight', '9': 'Nine', '10': 'Ten', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace',
  };
  const RANK_PLURAL = {
    '2': 'Twos', '3': 'Threes', '4': 'Fours', '5': 'Fives', '6': 'Sixes', '7': 'Sevens',
    '8': 'Eights', '9': 'Nines', '10': 'Tens', J: 'Jacks', Q: 'Queens', K: 'Kings', A: 'Aces',
  };

  // Claimed-rank cycle: Ace first, ascending, wrapping K -> A.
  const RANK_CYCLE = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  function nextRank(r) {
    return RANK_CYCLE[(RANK_CYCLE.indexOf(r) + 1) % RANK_CYCLE.length];
  }

  const COUNT_WORD = { 1: 'one', 2: 'two', 3: 'three', 4: 'four' };

  const SPEED_LABELS = ['Slower', 'Slow', 'Normal', 'Fast', 'Faster'];
  const SPEED_MULT = [0.5, 0.75, 1.0, 1.5, 2.0];

  const VALID_THEMES = ['felt', 'minimal', 'retro'];
  const VALID_AI_MODES = ['classic', 'custom'];
  const AI_MODE_STORAGE_KEY = 'bullshitAiMode';
  const CUSTOM_INTEL_STORAGE_KEY = 'bullshitCustomIntel';
  const SHOW_BOT_INTEL_STORAGE_KEY = 'bullshitShowBotIntel';
  const THEME_STORAGE_KEY = 'bullshitTheme';
  const DECK_STORAGE_KEYS = {
    felt: 'bullshitDeck:felt',
    minimal: 'bullshitDeck:minimal',
    retro: 'bullshitDeck:retro',
  };

  const DEFAULT_DECK_FOR_THEME = {
    felt: 'illustrated',
    minimal: 'minimal',
    retro: 'retro',
  };

  const CHIP_COLORS = [
    { name: 'red', hex: '#dd2e44' },
    { name: 'blue', hex: '#55acee' },
    { name: 'green', hex: '#78b159' },
    { name: 'purple', hex: '#aa8ed6' },
    { name: 'orange', hex: '#f4900c' },
    { name: 'yellow', hex: '#fdcb58' },
    { name: 'teal', hex: '#2aa79b' },
    { name: 'pink', hex: '#e0709f' },
    { name: 'slate', hex: '#8899a6' },
  ];

  const NAMES_POOL = [
    'Alex', 'Anya', 'Asher', 'Astrid', 'Atlas', 'Aurora', 'Beatrix', 'Beck', 'Bianca', 'Bruno',
    'Byron', 'Callum', 'Camila', 'Cassius', 'Celeste', 'Cleo', 'Cora', 'Cormac', 'Cyrus', 'Declan',
    'Delia', 'Duncan', 'Ellis', 'Ember', 'Emmett', 'Esme', 'Everett', 'Ezra', 'Felix', 'Finn',
    'Freya', 'Gideon', 'Greta', 'Griffin', 'Hazel', 'Hugo', 'Imogen', 'Iris', 'Isaac', 'Ivy',
    'Jasper', 'Julian', 'Juno', 'Kai', 'Kieran', 'Knox', 'Lark', 'Leo', 'Levi', 'Livia',
    'Lyra', 'Maeve', 'Magnus', 'Marcus', 'Margot', 'Miles', 'Nadia', 'Naomi', 'Nell', 'Nova',
    'Ophelia', 'Oscar', 'Otto', 'Piper', 'Poppy', 'Priya', 'Quinn', 'Rafael', 'Ramona', 'Remy',
    'Ronan', 'Ruby', 'Rufus', 'Scarlet', 'Selene', 'Silas', 'Sloane', 'Soren', 'Sylvie', 'Theo',
  ];

  // bluffFreq: tendency to pad truthful plays / dump extra cards on forced bluffs.
  // challengeFreq: baseline suspicion when deciding whether to call Bullshit.
  // caution: aversion to eating a big pile on an incorrect call.
  const ARCHETYPES = [
    { key: 'honest',    vibe: 'plays it straight',    bluffFreq: 0.15, challengeFreq: 0.30, caution: 0.70 },
    { key: 'trickster', vibe: 'lies for sport',       bluffFreq: 0.80, challengeFreq: 0.45, caution: 0.30 },
    { key: 'hawk',      vibe: 'trusts no one',        bluffFreq: 0.40, challengeFreq: 0.80, caution: 0.25 },
    { key: 'rock',      vibe: 'cautious and steady',  bluffFreq: 0.30, challengeFreq: 0.35, caution: 0.85 },
    { key: 'wildcard',  vibe: 'wildly unpredictable', bluffFreq: 0.60, challengeFreq: 0.55, caution: 0.40 },
    { key: 'shark',     vibe: 'reads the table',      bluffFreq: 0.45, challengeFreq: 0.50, caution: 0.50 },
  ];

  const SKILL_TIERS = [
    { max: 0.25, label: 'Novice' },
    { max: 0.55, label: 'Steady' },
    { max: 0.80, label: 'Sharp' },
    { max: 1.01, label: 'Ruthless' },
  ];

  function skillLabel(skill) {
    const tier = SKILL_TIERS.find((t) => skill < t.max);
    return tier ? tier.label : 'Ruthless';
  }

  // Play-time quips never leak whether a play was truthful.
  const QUIPS = {
    play: [
      'There you go.',
      'Easy.',
      "Read 'em and weep.",
      'Trust me.',
      'Nothing to see here.',
      'Clean as a whistle.',
      'Would I lie to you?',
      'Take it or leave it.',
      'Boom.',
      'All day long.',
    ],
    playBig: [
      'Big drop, deal with it.',
      'Clearing house.',
      'Getting rid of these.',
      'Watch this.',
    ],
    challenge: [
      'Bullshit!',
      'No way — Bullshit!',
      "I'm calling it.",
      'Nope, liar.',
      'Not buying that.',
      "You're bluffing!",
    ],
    caught: [
      'Ugh, you got me.',
      'Fine, it was a lie.',
      'Worth a shot.',
      'Curses.',
      "How'd you know?!",
    ],
    vindicated: [
      'Told you. Read the cards.',
      'Ha! Enjoy the pile.',
      'Never doubt me.',
      "That's on you.",
    ],
    wrongCall: [
      'Oof, bad call.',
      "That one's on me.",
      "Should've believed you.",
      'Yikes.',
    ],
  };

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function buildDeck() {
    const deck = [];
    for (const s of SUITS) {
      for (const r of RANKS) {
        deck.push({ rank: r, suit: s });
      }
    }
    return deck;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function cid(card) {
    return `${card.rank}${card.suit}`;
  }

  function cardLabel(card) {
    return `${card.rank}${SUIT_SYMBOLS[card.suit]}`;
  }

  function claimText(count, rank) {
    const word = COUNT_WORD[count] || String(count);
    const label = count === 1 ? RANK_SINGULAR[rank] : RANK_PLURAL[rank];
    return `${word} ${label}`;
  }

  function colorizeSuits(str) {
    if (!str) return '&nbsp;';
    const escaped = String(str)
      .replace(/&(?!\w+;|#\d+;)/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return escaped.replace(/(10|[AKQJ2-9])([♥♦♣♠])/g, (m, rank, suit) => {
      const cls = suit === '♥' || suit === '♦' ? 'red-suit' : 'black-suit';
      return `<span class="${cls}">${rank}${suit}</span>`;
    });
  }

  function createInitialState() {
    return {
      phase: 'setup', // setup | dealing | humanPlay | aiThinking | resolving | gameOver
      config: {
        numOpponents: 3,
        aiSpeed: 3,
        aiMode: 'classic',
        customIntel: 65,
        showBotIntel: false,
        highlightMatches: true,
        theme: 'felt',
        deckKey: 'illustrated',
      },
      players: [],      // players[0] is always the human
      pile: [],         // face-down cards in center, order preserved
      lastPlay: null,   // { playerIndex, claimedRank, cards, count }
      currentRank: 'A',
      turnIndex: 0,
      dealerIndex: 0,
      turnCounter: 0,
      challenge: null,  // { resolved, timers, dur, startedAt, remainingAtPause }
      reveal: null,     // { cards, claimedRank, lie }
      selected: null,   // Set of card ids on human turn
      message: '',
      winner: null,     // winning player index or null
      inFlightCards: new Set(),
      epoch: 0,         // bumped on quit / new game to cancel stale async work
    };
  }

  BG.constants = {
    SUITS,
    SUIT_SYMBOLS,
    RANKS,
    RANK_VAL,
    RANK_SINGULAR,
    RANK_PLURAL,
    RANK_CYCLE,
    COUNT_WORD,
    SPEED_LABELS,
    SPEED_MULT,
    VALID_THEMES,
    VALID_AI_MODES,
    AI_MODE_STORAGE_KEY,
    CUSTOM_INTEL_STORAGE_KEY,
    SHOW_BOT_INTEL_STORAGE_KEY,
    THEME_STORAGE_KEY,
    DECK_STORAGE_KEYS,
    DEFAULT_DECK_FOR_THEME,
    CHIP_COLORS,
    NAMES_POOL,
    ARCHETYPES,
    SKILL_TIERS,
    QUIPS,
  };

  BG.utils = {
    nextRank,
    skillLabel,
    pick,
    buildDeck,
    shuffle,
    cid,
    cardLabel,
    claimText,
    colorizeSuits,
  };

  BG.state = createInitialState();
})(window);
