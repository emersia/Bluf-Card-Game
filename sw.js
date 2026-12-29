'use strict';

const CACHE_NAME = 'bluf-card-game-v11';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const CLASSIC_CARD_ASSETS = ['assets/cards/classic/back.svg'];
for (const suit of SUITS) {
  for (const rank of RANKS) {
    CLASSIC_CARD_ASSETS.push(`assets/cards/classic/${rank}${suit}.svg`);
  }
}

const PRECACHE_ASSETS = [
  './',
  'index.html',
  'manifest.json',
  'css/styles.css',
  'js/constants.js',
  'js/stats.js',
  'js/deck-art.js',
  'js/ai.js',
  'js/ai-custom.js',
  'js/engine.js',
  'js/ui.js',
  'js/main.js',
  'assets/bluf-card-game-icon.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  ...CLASSIC_CARD_ASSETS,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (!res || res.status !== 200 || res.type !== 'basic') return res;
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') {
            return caches.match('index.html');
          }
          return undefined;
        });
    })
  );
});
