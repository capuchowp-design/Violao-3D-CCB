/* DigitaHinos — dados do violão: afinação, formas de acordes (diagramas) */
(function (G) {
  'use strict';
  const DH = (G.DH = G.DH || {});
  const OPEN = [64, 59, 55, 50, 45, 40];          // índice 0 = 1ª corda (mi agudo) … 5 = 6ª corda (mi grave)
  const STRING_NAMES = ['E', 'B', 'G', 'D', 'A', 'E'];
  const MAXFRET = 19;
  const mod = (a, n) => ((a % n) + n) % n;

  // Formas abertas. frets/fingers na ordem 6ª→1ª corda (como nos diagramas). -1 = não tocar
  const OPENSHAPES = {
    '0|maj': [[-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]],
    '2|maj': [[-1, -1, 0, 2, 3, 2], [0, 0, 0, 1, 3, 2]],
    '4|maj': [[0, 2, 2, 1, 0, 0], [0, 2, 3, 1, 0, 0]],
    '7|maj': [[3, 2, 0, 0, 0, 3], [2, 1, 0, 0, 0, 3]],
    '9|maj': [[-1, 0, 2, 2, 2, 0], [0, 0, 1, 2, 3, 0]],
    '5|maj': [[-1, -1, 3, 2, 1, 1], [0, 0, 3, 2, 1, 1]],
    '9|min': [[-1, 0, 2, 2, 1, 0], [0, 0, 2, 3, 1, 0]],
    '4|min': [[0, 2, 2, 0, 0, 0], [0, 2, 3, 0, 0, 0]],
    '2|min': [[-1, -1, 0, 2, 3, 1], [0, 0, 0, 2, 3, 1]],
    '0|7': [[-1, 3, 2, 3, 1, 0], [0, 3, 2, 4, 1, 0]],
    '2|7': [[-1, -1, 0, 2, 1, 2], [0, 0, 0, 2, 1, 3]],
    '4|7': [[0, 2, 0, 1, 0, 0], [0, 2, 0, 1, 0, 0]],
    '7|7': [[3, 2, 0, 0, 0, 1], [3, 2, 0, 0, 0, 1]],
    '9|7': [[-1, 0, 2, 0, 2, 0], [0, 0, 2, 0, 3, 0]],
    '11|7': [[-1, 2, 1, 2, 0, 2], [0, 2, 1, 3, 0, 4]],
    '4|min7': [[0, 2, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0]],
    '9|min7': [[-1, 0, 2, 0, 1, 0], [0, 0, 2, 0, 1, 0]],
    '2|min7': [[-1, -1, 0, 2, 1, 1], [0, 0, 0, 2, 1, 1]],
    '0|maj7': [[-1, 3, 2, 0, 0, 0], [0, 3, 2, 0, 0, 0]],
    '5|maj7': [[-1, -1, 3, 2, 1, 0], [0, 0, 3, 2, 1, 0]],
    '7|maj7': [[3, 2, 0, 0, 0, 2], [3, 2, 0, 0, 0, 1]],
    '9|maj7': [[-1, 0, 2, 1, 2, 0], [0, 0, 2, 1, 3, 0]],
    '2|maj7': [[-1, -1, 0, 2, 2, 2], [0, 0, 0, 1, 1, 1]],
    '4|maj7': [[0, 2, 1, 1, 0, 0], [0, 3, 2, 1, 0, 0]]
  };
  // Formas móveis (pestana). base = casa da pestana; frets relativos
  const E_FORM = {
    maj: [[0, 2, 2, 1, 0, 0], [1, 3, 4, 2, 1, 1]],
    min: [[0, 2, 2, 0, 0, 0], [1, 3, 4, 1, 1, 1]],
    '7': [[0, 2, 0, 1, 0, 0], [1, 3, 1, 2, 1, 1]],
    min7: [[0, 2, 0, 0, 0, 0], [1, 3, 1, 1, 1, 1]],
    maj7: [[0, 2, 1, 1, 0, 0], [1, 4, 2, 3, 1, 1]],
    dim: [[0, 1, 2, 0, -1, -1], [1, 2, 3, 0, 0, 0]]
  };
  const A_FORM = {
    maj: [[-1, 0, 2, 2, 2, 0], [0, 1, 2, 3, 4, 1]],
    min: [[-1, 0, 2, 2, 1, 0], [0, 1, 3, 4, 2, 1]],
    '7': [[-1, 0, 2, 0, 2, 0], [0, 1, 3, 1, 4, 1]],
    min7: [[-1, 0, 2, 0, 1, 0], [0, 1, 3, 1, 2, 1]],
    maj7: [[-1, 0, 2, 1, 2, 0], [0, 1, 3, 2, 4, 1]],
    dim: [[-1, 0, 1, 2, 1, -1], [0, 1, 2, 4, 3, 0]]
  };
  /** Forma de acordes para diagrama. root = classe de altura (0..11) no domínio do violão (sem capo). */
  function chordShape(root, type) {
    const k = root + '|' + type; let frets, fingers, base = 1, barre = null;
    if (OPENSHAPES[k]) { [frets, fingers] = OPENSHAPES[k]; frets = frets.slice(); fingers = fingers.slice(); }
    else {
      const eF = mod(root - 4, 12) || 12, aF = mod(root - 9, 12) || 12;
      const useA = A_FORM[type] && (aF < eF || !E_FORM[type]) ; const F = useA ? A_FORM[type] : E_FORM[type];
      const fr = useA ? aF : eF; const tf = F || E_FORM.maj;
      frets = tf[0].map(x => x < 0 ? -1 : x + fr); fingers = tf[1].slice(); base = fr;
      // pestana: cordas com dedo 1 na casa base
      const idx = frets.map((f, i) => (f === fr && fingers[i] === 1) ? i : -1).filter(i => i >= 0);
      if (idx.length >= 2) barre = { fret: fr, from: Math.min(...idx), to: Math.max(...idx) };
    }
    const played = frets.filter(f => f > 0); const minF = played.length ? Math.min(...played) : 1;
    const maxF = played.length ? Math.max(...played) : 1;
    const start = maxF <= 5 ? 1 : minF; // casa inicial do diagrama
    return { root, type, frets, fingers, barre, start };
  }

  /* Classe da forma para o padrão fingerstyle de W: 'open' = forma aberta de
     iniciante (C, G, D, A, E, Am, Em, Dm, G7, D7, A7, E7, B7, C7);
     'barre' = pestana inicial (F, Bm, F#m, B, Bb7...: pestana na casa 1-2,
     forma até a casa 4); 'other' = o resto (evitar/substituir). */
  const OPEN_KEYS = new Set(['0|maj', '2|maj', '4|maj', '7|maj', '9|maj', '9|min', '4|min', '2|min',
    '0|7', '2|7', '4|7', '7|7', '9|7', '11|7']);
  function shapeClass(root, type) {
    if (OPEN_KEYS.has(root + '|' + type)) return 'open';
    const sh = chordShape(root, type);
    const mx = Math.max(...sh.frets);
    const barreF = sh.barre ? sh.barre.fret : null;
    if (mx <= 4 && (barreF === null || barreF <= 2)) return 'barre';
    return 'other';
  }

  /** Forma móvel (pestana) do mesmo acorde, para acompanhar a região da
   * melodia quando o soprano sobe no braço (pedido de W, 2026-12-31):
   * form 'E' = desenho do Mi com pestana na casa da tônica na 6ª corda;
   * form 'A' = desenho do Lá com pestana na casa da tônica na 5ª corda.
   * Retorna null se a pestana cairia além da casa 12. */
  function movableShape(root, type, form) {
    const F = (form === 'E' ? E_FORM : A_FORM)[type];
    if (!F) return null;
    let base = mod(root - (form === 'E' ? 4 : 9), 12);
    if (base === 0) base = 12;
    if (base > 12) return null;
    const frets = F[0].map(x => x < 0 ? -1 : x + base);
    const fingers = F[1].slice();
    const idx = frets.map((f, i) => (f === base && fingers[i] === 1) ? i : -1).filter(i => i >= 0);
    const barre = idx.length >= 2 ? { fret: base, from: Math.min(...idx), to: Math.max(...idx) } : null;
    return { root, type, frets, fingers, barre, start: base, base, form };
  }

  /** Todas as posições utilizáveis de um acorde: a forma do começo do braço
   * (aberta/pestana inicial, cls de shapeClass) + formas móveis E/A mais à
   * frente, sem duplicar o mesmo desenho. pos = casa-base da posição
   * (0/1 no começo do braço; casa da pestana nas móveis). */
  function shapeVariants(root, type) {
    const out = [], seen = new Set();
    const push = (shape, cls, pos) => {
      const k = shape.frets.join(',');
      if (seen.has(k)) return; seen.add(k);
      out.push({ shape, cls, pos });
    };
    const initial = chordShape(root, type);
    const iCls = shapeClass(root, type);
    const iPlayed = initial.frets.filter(f => f > 0);
    push(initial, iCls, iPlayed.length ? Math.min(...iPlayed) : 0);
    for (const form of ['E', 'A']) {
      const sh = movableShape(root, type, form);
      if (sh) push(sh, sh.base <= 2 ? 'barre' : 'movable', sh.base);
    }
    return out;
  }

  /** Posições (corda, casa) possíveis para um tom MIDI. */
  const posCache = new Map();
  function positions(p) {
    let r = posCache.get(p); if (r) return r; r = [];
    for (let s = 0; s < 6; s++) { const f = p - OPEN[s]; if (f >= 0 && f <= MAXFRET) r.push({ s, f }); }
    posCache.set(p, r); return r;
  }
  DH.guitar = { OPEN, STRING_NAMES, MAXFRET, chordShape, shapeClass, movableShape, shapeVariants, positions, mod, LOW: 40, HIGH: 64 + MAXFRET };
})(typeof window !== 'undefined' ? window : globalThis);
