/* DigitaHinos — arranjos para violão: 1 voz (S/A/T/B), 4 vozes adaptadas, fingerstyle simples e completo */
(function (G) {
  'use strict';
  const DH = (G.DH = G.DH || {});
  const EPS = 1e-6;
  const mod = (a, n) => ((a % n) + n) % n;

  /** Ajusta a faixa de uma linha ao alcance do violão (oitavas), preservando o contorno. */
  function fitLine(line, lo, hi) {
    const viol = sh => line.reduce((a, n) => a + ((n.p + sh < lo || n.p + sh > hi) ? 1 : 0), 0);
    let best = 0, bv = viol(0);
    for (const sh of [12, -12, 24, -24]) { const v = viol(sh); if (v < bv) { bv = v; best = sh; } }
    return line.map(n => {
      let p = n.p + best; let ad = false;
      while (p < lo) { p += 12; ad = true; } while (p > hi) { p -= 12; ad = true; }
      return Object.assign({}, n, { p, orig: n.p, adapted: ad || undefined });
    });
  }

  function patternFor(info, mode) {
    const bar = info.bar, pulse = info.pulse, g = info.group; const P = [];
    if (mode === 'sacordes') { // batida de acorde: baixo + notas internas juntas a cada pulso
      const step = pulse === 1.5 ? 1.5 : g;
      for (let o = 0; o < bar - EPS; o += step) P.push({ o, k: o === 0 ? 'B' : 'b' }, { o, k: 'i1' }, { o, k: 'i2' });
      return P;
    }
    if (mode === 'simple' || mode === 'bassonly') {
      const step = pulse === 1.5 ? 1.5 : g;
      for (let o = 0; o < bar - EPS; o += step) P.push({ o, k: 'B' });
      return P;
    }
    if (pulse === 1.5) { // compostos 6/8, 9/8, 12/8
      const ng = Math.round(bar / 1.5);
      for (let i = 0; i < ng; i++) { const o = i * 1.5; P.push({ o, k: i % 2 ? 'b' : 'B' }, { o: o + .5, k: 'i1' }, { o: o + 1, k: 'i2' }); }
      return P;
    }
    const key = info.beats + '/' + info.type;
    const arr = (list) => list.map(([o, k]) => ({ o, k }));
    if (key === '4/4' || key === '2/2') return arr([[0, 'B'], [.5, 'i1'], [1, 'i2'], [1.5, 'i1'], [2, 'b'], [2.5, 'i1'], [3, 'i2'], [3.5, 'i1']]);
    if (key === '2/4') return arr([[0, 'B'], [.5, 'i1'], [1, 'i2'], [1.5, 'i1']]);
    if (key === '3/4') return arr([[0, 'B'], [1, 'i1'], [1.5, 'i2'], [2, 'i1'], [2.5, 'i2']]);
    if (key === '6/4' || key === '3/2') return arr([[0, 'B'], [1, 'i1'], [2, 'i2'], [3, 'b'], [4, 'i1'], [5, 'i2']]);
    if (key === '9/4') return arr([[0, 'B'], [1, 'i1'], [2, 'i2'], [3, 'b'], [4, 'i1'], [5, 'i2'], [6, 'B'], [7, 'i1'], [8, 'i2']]);
    for (let o = 0; o < bar - EPS; o += 0.5) P.push({ o, k: o === 0 ? 'B' : (Math.abs(o % g) < EPS ? 'b' : (o % 1 === 0 ? 'i2' : 'i1')) });
    return P;
  }


  /* ---------- Fingerstyle padronizado (pedido de W, 2026-12-31) ----------
   * Dois modos sobre as MESMAS formas de acorde simples do começo do braço
   * (abertas de iniciante e pestanas iniciais F/Bm etc.), com o acompanhamento
   * gerado da forma do acorde — não mais das vozes internas adaptadas:
   *  - fs_easy (fácil): baixo no tempo (tônica; quinta simples no 3º tempo
   *    do 4/4) e acompanhamento REPETINDO NA MESMA CORDA nos CONTRATEMPOS
   *    (o "e" entre tempos; nos compostos 6/8 etc., a 1ª subdivisão após o
   *    tempo pontuado). A corda é escolhida por trecho de acorde e mantida
   *    entre acordes sempre que a nota serve aos dois.
   *  - fs_adv (avançado): acompanhamento em DUAS CORDAS nos contratempos,
   *    alternando uma corda em cada contratempo (nos compostos, as duas
   *    subdivisões do tempo pontuado); dividir o contratempo em dois toques
   *    só em nota longa da melodia, quando cabe sem embolar. Baixo alterna
   *    tônica/quinta.
   * Toque que cairia na corda da melodia naquele instante, ou exigiria
   * abertura de mão impossível junto da melodia, é pulado (contado em
   * info.fs). Acompanhamento nunca antes da primeira nota do solo. */
  const isFs = mode => mode === 'fs_easy' || mode === 'fs_adv';

  function buildFingerstyle(sc, lines, har, opts, mode, capo, tr) {
    const adv = mode === 'fs_adv';
    const LO = DH.guitar.LOW + capo, HI = 81 + capo;
    const fifths = DH.harmony.normFifths(sc.fifths + 7 * tr);
    const measureOf = t => { const M = sc.measures; let lo = 0, hi = M.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (M[mid].start <= t + EPS) lo = mid; else hi = mid - 1; } return lo; };

    /* melodia íntegra no tom escolhido, digitada perto do começo do braço */
    const melRaw = lines.S.map(n => Object.assign({}, n, { p: n.p + tr }));
    const mel = fitLine(melRaw, LO, HI);
    const melItems = mel.map((n, i) => ({ id: i, t: n.t, d: n.d, hold: n.d, p: n.p, role: 'melody', voice: 1, pri: 0, drop: null, alts: [] }));
    const melRes = DH.fingering.solve(melItems, { capo, fsMelody: true });
    const notes = [];
    mel.forEach((n, i) => {
      const r = melRes.get(i);
      notes.push({ id: i, t: n.t, d: n.d, hold: n.d, ring: n.d, p: r.p, sp: r.p - capo, role: 'melody', voice: 1,
        s: r.s, f: r.f, fin: r.fin, pos: r.pos, m: measureOf(n.t), lyr: n.lyr, lyrs: n.lyrs, fm: n.fm,
        rel: true, adapted: n.adapted || r.adapted || undefined,
        st: (n.st && r.p === n.p && !tr) ? n.st : undefined, al: (n.st && r.p === n.p && !tr) ? n.al : undefined });
    });
    const melNotes = notes.slice();
    const firstMelT = melNotes.length ? melNotes[0].t : 0;
    const lastMelEnd = melNotes.length ? Math.max(...melNotes.map(n => n.t + n.d)) : 0;
    const melAt = t => melNotes.find(n => n.t <= t + EPS && n.t + n.d > t + EPS) || null;

    /* acordes simplificados + forma simples (substitui forma fora do padrão) */
    const spans = har.chords.map((c, idx) => {
      const simp = DH.harmony.simplifyChord(mod(c.root + tr, 12), c.type);
      let shapeRoot = mod(simp.root - capo, 12), type = simp.type, substituted = false;
      if (DH.guitar.shapeClass(shapeRoot, type) === 'other') {
        const melW = new Array(12).fill(0);
        for (const n of melNotes) {
          const ov = Math.min(n.t + n.d, c.t + c.d) - Math.max(n.t, c.t);
          if (ov > EPS) melW[mod(n.p - capo, 12)] += ov;
        }
        const sub = DH.harmony.substituteSimple(shapeRoot, type, melW);
        shapeRoot = sub.root; type = sub.type; substituted = true;
      }
      const soundRoot = mod(shapeRoot + capo, 12);
      return { idx, t: c.t, d: c.d, m: c.m, root: soundRoot, type, shapeRoot,
        name: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][shapeRoot] + DH.harmony.TYPES[type].suf,
        sound: DH.harmony.chordName(soundRoot, type, fifths),
        shape: DH.guitar.chordShape(shapeRoot, type),
        cls: DH.guitar.shapeClass(shapeRoot, type), substituted };
    });
    const spanAt = t => { let lo = 0, hi = spans.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (spans[mid].t <= t + EPS) lo = mid; else hi = mid - 1; } return spans[lo]; };

    /* cordas da forma: s 0=1ª … 5=6ª; shape.frets/fingers vêm 6ª→1ª */
    const shapeStrings = sp => {
      const out = [];
      for (let s = 0; s < 6; s++) {
        const f = sp.shape.frets[5 - s]; if (f < 0) continue;
        out.push({ s, f, fin: sp.shape.fingers[5 - s] || 0, p: DH.guitar.OPEN[s] + f + capo });
      }
      return out;
    };
    const innerCands = sp => shapeStrings(sp).filter(x => x.s >= 1 && x.s <= 3 && x.f <= 4)
      .sort((a, b) => ({ 2: 0, 3: 1, 1: 2 }[a.s] - { 2: 0, 3: 1, 1: 2 }[b.s]));
    const bassCands = (sp, pc) => {
      const cands = shapeStrings(sp).filter(x => x.s >= 3 && mod(x.p, 12) === pc)
        .map(x => Object.assign({ inShape: true }, x));
      for (const s of [5, 4]) { // baixo comum fora da forma (ex.: C com baixo Sol na 6ª casa 3)
        const f = mod(pc - DH.guitar.OPEN[s] - capo, 12);
        if (f <= 3 && !cands.some(x => x.s === s)) cands.push({ s, f, fin: f === 0 ? 0 : (s === 5 ? 3 : 2), p: DH.guitar.OPEN[s] + f + capo, inShape: false });
      }
      cands.sort((a, b) => ((a.f === 0 ? 0 : 1) - (b.f === 0 ? 0 : 1)) || (b.s - a.s) || ((b.inShape ? 1 : 0) - (a.inShape ? 1 : 0)) || (Math.abs(a.f - 3) - Math.abs(b.f - 3)));
      return cands;
    };
    const bassCand = (sp, pc) => bassCands(sp, pc)[0] || null;

    /* grade de ataques: baixo nos tempos, acompanhamento nos contratempos */
    const attacks = []; // {t, kind:'bass'|'inner', beatIdx, offbeat, split, mi}
    sc.measures.forEach((M, mi) => {
      const inf = DH.mxl.meterInfo(M.beatsEff, M.beatTypeEff);
      const shift = (mi === 0 && M.len < inf.bar - EPS) ? inf.bar - M.len : 0;
      const beatOffs = [];
      if (inf.pulse === 1.5) for (let o = 0; o < inf.bar - EPS; o += 1.5) beatOffs.push(o);
      else for (let o = 0; o < inf.bar - EPS; o += 1) beatOffs.push(o);
      beatOffs.forEach((o, bi) => {
        const bo = o - shift;
        if (bo >= -EPS && bo < M.len - EPS) attacks.push({ t: M.start + Math.max(0, bo), kind: 'bass', beatIdx: bi, offbeat: false, mi, pulse: inf.pulse });
        const offs = inf.pulse === 1.5 ? (adv ? [0.5, 1.0] : [0.5]) : [0.5];
        for (const d of offs) {
          const oo = o + d - shift;
          if (oo >= -EPS && oo < M.len - EPS) attacks.push({ t: M.start + Math.max(0, oo), kind: 'inner', beatIdx: bi, offbeat: true, mi, pulse: inf.pulse });
        }
      });
    });
    attacks.sort((a, b) => a.t - b.t || (a.kind === 'bass' ? -1 : 1));
    /* avançado: dividir o contratempo só em nota longa da melodia */
    if (adv) {
      const splits = [];
      for (const a of attacks) {
        if (a.kind !== 'inner' || a.pulse === 1.5) continue; // composto já tem as duas subdivisões
        const m = melAt(a.t);
        if (!m || m.d < 2 || m.t + m.d < a.t + 0.5 - EPS) continue;
        if (melNotes.some(n => n.t > a.t + EPS && n.t < a.t + 0.5 - EPS)) continue;
        if (splits.some(x => x.mi === a.mi)) continue; // no máximo uma divisão por compasso
        splits.push({ t: a.t + 0.25, kind: 'inner', beatIdx: a.beatIdx, offbeat: true, split: true, mi: a.mi });
      }
      attacks.push(...splits); attacks.sort((a, b) => a.t - b.t);
    }

    /* escolha das cordas de acompanhamento por trecho de acorde */
    const innerAttacks = attacks.filter(a => a.kind === 'inner');
    const collides = (t, s) => { const m = melAt(t); return !!m && m.s === s; };
    const spanInner = new Map(); let prevEasy = null, prevPair = null;
    for (const sp of spans) {
      const atts = innerAttacks.filter(a => spanAt(a.t) === sp);
      const cands = innerCands(sp);
      if (!cands.length) { spanInner.set(sp.idx, []); continue; }
      const score = x => atts.filter(a => collides(a.t, x.s)).length * 10
        + ({ 2: 0, 3: 0.3, 1: 0.6 }[x.s] || 1) + (x.f === 0 ? -0.9 : x.f * 0.12);
      if (!adv) {
        let best = null;
        for (const x of cands) {
          const sc2 = score(x) + (prevEasy !== null && x.s !== prevEasy ? 0.8 : 0);
          if (!best || sc2 < best.sc2) best = { x, sc2 };
        }
        spanInner.set(sp.idx, [best.x]); prevEasy = best.x.s;
      } else {
        let best = null;
        const combos = [];
        for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) combos.push([cands[i], cands[j]]);
        if (!combos.length) combos.push([cands[0]]);
        for (const pair of combos) {
          let sc2 = pair.reduce((a, x) => a + score(x), 0);
          if (prevPair) sc2 += pair.filter(x => !prevPair.includes(x.s)).length * 0.5;
          if (!best || sc2 < best.sc2) best = { pair, sc2 };
        }
        spanInner.set(sp.idx, best.pair); prevPair = best.pair.map(x => x.s);
      }
    }

    /* monta baixo + acompanhamento, pulando toque inviável/colidindo */
    const info = { mode, capo, adapted: 0, dropped: 0, tr,
      fs: { bass: 0, inner: 0, innerOffbeat: 0, splits: 0, skipped: 0, skippedCollision: 0, skippedSpan: 0,
        substitutedSpans: spans.filter(s => s.substituted).length } };
    let nextId = melNotes.length;
    const handOk = (t, x) => {
      const m = melAt(t);
      const pressed = [];
      if (x.f > 0) pressed.push({ s: x.s, f: x.f });
      const openS = x.f === 0 ? [x.s] : [];
      if (m && m.f > 0) pressed.push({ s: m.s, f: m.f });
      if (m && m.f === 0) openS.push(m.s);
      if (!pressed.length) return true;
      const fs2 = pressed.map(p => p.f);
      if (Math.max(...fs2) - Math.min(...fs2) > 4) return false;
      return DH.fingering.neededFingers(pressed, openS, Math.min(...fs2)) <= 4;
    };
    const innerCountByMeasure = new Map();
    attacks.forEach((a, ai) => {
      if (a.t < firstMelT - EPS || a.t >= lastMelEnd - EPS) { info.fs.skipped++; return; }
      const sp = spanAt(a.t); if (!sp) { info.fs.skipped++; return; }
      let x = null, role = a.kind === 'bass' ? 'bass' : 'inner';
      const m = melAt(a.t);
      const melEnding = m && a.kind === 'inner' && (m.t + m.d - a.t) <= 0.5 + EPS;
      const usable = cand => cand && !(m && (m.s === cand.s || m.p === cand.p)) && (handOk(a.t, cand) || melEnding);
      if (a.kind === 'bass') {
        const chordStart = Math.abs(sp.t - a.t) < 0.26;
        const fifth = !chordStart && (adv ? a.beatIdx % 2 === 1 : a.beatIdx === 2);
        const list = [...bassCands(sp, mod(sp.root + (fifth ? 7 : 0), 12)), ...bassCands(sp, sp.root)];
        x = list.find(usable) || list[0] || null;
      } else {
        const pair = spanInner.get(sp.idx) || [];
        if (!pair.length) { info.fs.skipped++; return; }
        if (!adv) {
          x = usable(pair[0]) ? pair[0] : (innerCands(sp).find(usable) || pair[0]);
        } else {
          const k = innerCountByMeasure.get(a.mi) || 0;
          innerCountByMeasure.set(a.mi, k + 1);
          const ordered = pair.map((_, i) => pair[(k + i) % pair.length]);
          x = ordered.find(usable) || innerCands(sp).find(usable) || ordered[0];
        }
      }
      if (!x) { info.fs.skipped++; return; }
      if (m && (m.s === x.s || m.p === x.p)) { info.fs.skipped++; info.fs.skippedCollision++; return; }
      if (!handOk(a.t, x) && !melEnding) { info.fs.skipped++; info.fs.skippedSpan++; return; }
      const nxt = attacks.slice(ai + 1).find(y => y.kind === a.kind && y.t > a.t + EPS);
      const iv = nxt ? Math.min(nxt.t - a.t, 2) : 1;
      notes.push({ id: nextId++, t: a.t, d: Math.max(0.25, iv), hold: Math.min(iv, 1), ring: Math.min(2, iv + 0.5),
        p: x.p, sp: x.p - capo, role, voice: 2, s: x.s, f: x.f, fin: x.f > 0 ? Math.max(1, x.fin || 1) : 0,
        pos: Math.max(1, x.f || 1), m: measureOf(a.t), rel: false,
        accKind: a.kind, offbeat: !!a.offbeat, split: !!a.split, spanIdx: sp.idx, shapeName: sp.name });
      if (a.kind === 'bass') info.fs.bass++;
      else { info.fs.inner++; if (a.offbeat) info.fs.innerOffbeat++; if (a.split) info.fs.splits++; }
    });
    notes.sort((a, b) => a.t - b.t || b.p - a.p);
    info.adaptedNotes = notes.filter(n => n.adapted).length;
    info.dropped = info.fs.skipped;
    const used = new Map();
    spans.forEach(s => { const k = s.shapeRoot + '|' + s.type; if (!used.has(k)) used.set(k, { name: s.name, sound: s.sound, shape: s.shape, cls: s.cls, count: 0 }); used.get(k).count++; });
    return { notes, chords: spans, shapes: [...used.values()], capo, fifths, info, stats: melRes.stats };
  }

  function build(sc, lines, har, opts) {
    const mode = opts.mode === 'full' ? 'fs_adv' : (opts.mode || 'fs_adv'); const capo = opts.capo || 0; const tr = opts.transpose || 0;
    if (isFs(mode)) return buildFingerstyle(sc, lines, har, opts, mode, capo, tr);
    const LO = DH.guitar.LOW + capo, HI = 81 + capo; // faixa SONORA
    const tp = n => Object.assign({}, n, { p: n.p + tr }, tr ? { st: undefined, al: undefined } : {});
    const L = {}; for (const v of ['S', 'A', 'T', 'B']) L[v] = lines[v].map(tp);
    const chords = har.chords.map(c => ({ t: c.t, d: c.d, m: c.m, root: mod(c.root + tr, 12), type: c.type }));
    const fifths = DH.harmony.normFifths(sc.fifths + 7 * tr);
    const items = []; let id = 0; const meta = new Map();
    const add = (o) => { o.id = id++; items.push(o); meta.set(o.id, o); return o; };
    const measureOf = t => { const M = sc.measures; let lo = 0, hi = M.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (M[mid].start <= t + EPS) lo = mid; else hi = mid - 1; } return lo; };
    const alts = c => [{ p: -12, cost: c }, { p: 12, cost: c }];
    const mk = (n, role, extra) => Object.assign({ t: n.t, d: n.d, hold: n.d, p: n.p, ring: n.d, role, voice: 1, pri: 0, drop: null, alts: [], orig: n.orig, lyr: n.lyr, lyrs: n.lyrs, fm: n.fm, adapted: n.adapted, rel: true, st: n.st, al: n.al }, extra || {});
    const info = { mode, capo, adapted: 0, dropped: 0, tr };

    if (['S', 'A', 'T', 'B'].includes(mode)) {
      fitLine(L[mode], LO, HI).forEach(n => add(mk(n, 'solo', { voice: 1 })));
    } else if (mode === 'satb') {
      const F = {}; for (const v of ['S', 'A', 'T', 'B']) F[v] = fitLine(L[v], LO, HI);
      F.S.forEach(n => add(mk(n, 'melody', { voice: 1, pri: 0, voiceName: 'S' })));
      F.B.forEach(n => { const o = mk(n, 'bass', { voice: 2, pri: 1, drop: 9, voiceName: 'B' }); o.alts = []; add(o); });
      F.A.forEach(n => add(mk(n, 'inner', { voice: 1, pri: 2, drop: 5, voiceName: 'A' })));
      F.T.forEach(n => add(mk(n, 'inner', { voice: 2, pri: 3, drop: 5, voiceName: 'T' })));
      // alternativas de oitava (somente se necessário): calculadas por nota, dentro da faixa
      items.forEach(o => { if (o.role === 'melody') return; o.alts = [{ p: o.p - 12, cost: 1.4 }, { p: o.p + 12, cost: 1.4 }].filter(a => a.p >= LO && a.p <= HI); });
      items.forEach(o => { o.alts.forEach(a => { a.p = a.p; }); });
    } else {
      const mel = (mode === 'sacordes' || mode === 'sacordes_suave' || mode === 'simple' || mode === 'soponly')
        ? L.S.map(n => { let p = n.p, ad = false; while (p < LO) { p += 12; ad = true; } while (p > HI) { p -= 12; ad = true; } return Object.assign({}, n, { p, orig: n.p, adapted: ad || undefined }); })
        : fitLine(L.S, LO, HI);
      if (mode !== 'bassonly') mel.forEach(n => add(mk(n, 'melody', { voice: 1, pri: 0 })));
      // melodia: faixa de referência para o acompanhamento
      const melAt = t => { let cur = null; for (const n of mel) { if (n.t <= t + EPS && n.t + n.d > t + EPS) { cur = n; break; } } if (cur) return cur.p; const nx = mel.find(n => n.t > t); return nx && nx.t - t < 1.01 ? nx.p : null; };
      const spans = chords.slice();
      const chordAt = t => { let lo = 0, hi = spans.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (spans[mid].t <= t + EPS) lo = mid; else hi = mid - 1; } return spans[lo]; };
      // registro do baixo (domínio sonoro: soma o capo)
      const rootP = r => 40 + mod(r - capo - 40, 12) + capo;      // E2..Eb3 (+capo)
      const fifthP = (r) => { const rp = rootP(r); let q = rp - 5; if (q < LO) q = rp + 7; return q; };
      // acompanhamento interno por trecho de acorde
      let prevPair = null;
      spans.forEach(sp => {
        const mpAll = mel.filter(n => n.t < sp.t + sp.d - EPS && n.t + n.d > sp.t + EPS).map(n => n.p);
        const ceil = (mpAll.length ? Math.min(...mpAll) : 76 + capo) - 3;
        const T = DH.harmony.TYPES[sp.type]; const pcs = T.iv.map(i => mod(sp.root + i, 12));
        const bp = rootP(sp.root); const lo = bp + 5; const hi = Math.min(ceil, 70 + capo);
        const pool = []; for (let p = lo; p <= hi; p++) if (pcs.includes(mod(p, 12))) pool.push(p);
        const third = pcs[1], fifth = pcs[2], sev = pcs[3];
        const sc2 = (a, b) => {
          const have = new Set([mod(bp, 12), mod(a, 12), b !== null ? mod(b, 12) : -1, ...mpAll.map(x => mod(x, 12))]);
          let s = Math.abs(a - (55 + capo)) * .08 + (b !== null ? Math.abs(b - (62 + capo)) * .08 : .6);
          if (have.has(third)) s -= 1.5; if (have.has(fifth)) s -= .7; if (sev !== undefined && have.has(sev)) s -= .6;
          if (a - bp < 7) s += .3; if (b !== null && b - a > 12) s += .5;
          if (prevPair) s += (Math.abs(a - prevPair[0]) + (b !== null && prevPair[1] !== null ? Math.abs(b - prevPair[1]) : 0)) * .03;
          return s;
        };
        let best = null;
        for (let i = 0; i < pool.length; i++) { for (let j = i + 1; j < pool.length; j++) { if (pool[j] - pool[i] < 3) continue; const s = sc2(pool[i], pool[j]); if (!best || s < best.s) best = { s, i1: pool[i], i2: pool[j] }; } }
        if (!best) for (const a of pool) { const s = sc2(a, null); if (!best || s < best.s) best = { s, i1: a, i2: null }; }
        sp.inner = best ? [best.i1, best.i2] : [null, null]; prevPair = sp.inner;
        sp.bass = bp; sp.alt = fifthP(sp.root);
      });
      // padrão de ataques por compasso
      const att = []; // {t,k}
      sc.measures.forEach((M, mi) => {
        const inf = DH.mxl.meterInfo(M.beatsEff, M.beatTypeEff);
        const P = patternFor(inf, mode);
        const shift = (mi === 0 && M.len < inf.bar - EPS) ? inf.bar - M.len : 0;
        for (const x of P) { const o = x.o - shift; if (o < -EPS || o >= M.len - EPS) continue; att.push({ t: M.start + Math.max(0, o), k: x.k }); }
      });
      // garante baixo no início de cada acorde
      spans.forEach(sp => { if (!att.some(a => Math.abs(a.t - sp.t) < 0.26 && (a.k === 'B' || a.k === 'b'))) att.push({ t: sp.t, k: 'B' }); else { /* ajusta ataque mais próximo para tônica */ const a = att.find(a => Math.abs(a.t - sp.t) < EPS && (a.k === 'b')); if (a) a.k = 'B'; } });
      att.sort((a, b) => a.t - b.t);
      const bassAtt = att.filter(a => a.k === 'B' || a.k === 'b'); const inAtt = att.filter(a => a.k === 'i1' || a.k === 'i2');
      const endOfSpan = sp => sp.t + sp.d;
      if (mode !== 'soponly') bassAtt.forEach((a, i) => {
        const sp = chordAt(a.t); const nxt = bassAtt[i + 1]; const iv = nxt ? nxt.t - a.t : Math.min(2, endOfSpan(sp) - a.t);
        let p = a.k === 'b' && sp.t < a.t - EPS ? sp.alt : sp.bass; if (a.k === 'b' && Math.abs(sp.t - a.t) < EPS) p = sp.bass;
        const e = add({ t: a.t, d: Math.min(iv, 4), hold: Math.min(iv, 2), ring: Math.min(iv * 1.0, 3), p, role: 'bass', voice: 2, pri: 1, drop: 8, alts: alts(1.6).map(x => ({ p: p + x.p, cost: x.cost })).filter(x => x.p >= LO && x.p <= HI), rel: false });
      });
      if (mode === 'sacordes' || mode === 'sacordes_suave') {
        inAtt.forEach((a, i) => {
          const sp = chordAt(a.t); const p = sp.inner[a.k === 'i1' ? 0 : 1]; if (p === null || p === undefined) return;
          // não colide com a melodia: se a nota da melodia agora for menor que p+3, descarta
          const mp = melAt(a.t); if (mp !== null && p > mp - 2) return;
          const nxt = inAtt.slice(i + 1).find(x => x.t > a.t + EPS); const iv = nxt ? Math.min(nxt.t - a.t, 1.5) : 0.5; const rem = Math.max(.25, endOfSpan(sp) - a.t); // batida: i1/i2 no mesmo instante do baixo — duração até o próximo ataque distinto (não zero)
          add({ t: a.t, d: Math.min(iv, rem), hold: Math.min(iv, rem), ring: Math.min(2, rem), p, role: 'inner', voice: 2, pri: 2, drop: mode === 'sacordes' ? 9 : 5, alts: [], rel: false });
        });
      }
    }
    // --- digitação ---
    const res = DH.fingering.solve(items, { capo, roleWeight: (mode === 'S' || mode === 'A' || mode === 'T' || mode === 'B') ? 0 : 1 });
    const notes = [];
    items.forEach(o => {
      const r = res.get(o.id); if (!r || r.dropped) { if (r && r.dropped) info.dropped++; return; }
      const sp = r.p; if (sp !== o.p) info.adapted++;
      notes.push({ id: o.id, t: o.t, d: o.d, hold: o.hold, ring: o.ring, p: sp, sp: sp - capo, role: o.role, voice: o.voice, s: r.s, f: r.f, fin: r.fin, pos: r.pos, m: measureOf(o.t), lyr: o.lyr, lyrs: o.lyrs, fm: o.fm, rel: o.rel, adapted: o.adapted || r.adapted, voiceName: o.voiceName, st: (o.st && r.p === o.p) ? o.st : undefined, al: (o.st && r.p === o.p) ? o.al : undefined });
    });
    notes.sort((a, b) => a.t - b.t || b.p - a.p);
    info.adapted += notes.filter(n => n.adapted).length * 0; // (contagem via notas marcadas)
    info.adaptedNotes = notes.filter(n => n.adapted).length;
    // acordes com formas (domínio do violão com capo)
    const spans = chords.map(c => { const sr = mod(c.root - capo, 12); return Object.assign({}, c, { name: DH.harmony.chordName(sr, c.type, DH.harmony.normFifths(fifths - 7 * capo)), sound: DH.harmony.chordName(c.root, c.type, fifths), shapeRoot: sr, shape: DH.guitar.chordShape(sr, c.type) }); });
    const used = new Map(); spans.forEach(s => { const k = s.shapeRoot + '|' + s.type; if (!used.has(k)) used.set(k, { name: s.name, sound: s.sound, shape: s.shape, count: 0 }); used.get(k).count++; });
    return { notes, chords: spans, shapes: [...used.values()], capo, fifths, info, stats: res.stats };
  }

  DH.arrange = { build, fitLine, patternFor, isFs };
})(typeof window !== 'undefined' ? window : globalThis);
