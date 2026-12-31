/* Violão 3D CCB — aplicação (interface 16:9, motor do Soprano e Acordes) */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const DH = window.DH; const mod = (a, n) => ((a % n) + n) % n;
  const st = { catalog: [], cur: null, sc: null, lines: null, har: null, arr: null, order: [], capoAuto: 0, lay: null, prevCol: -1, onEls: [], raf: 0, lastFrame: 0, busy: false };
  const player = new DH.Player(); const fb = new DH.Fretboard($('#fretboard'));
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('violao_3d_ccb_prefs') || '{}'); } catch (e) { return {}; } })();
  const savePrefs = () => { try { localStorage.setItem('violao_3d_ccb_prefs', JSON.stringify(prefs)); } catch (e) { } };
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const status = (m) => { $('#status').textContent = m || ''; };
  const fmt = s => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const isFsMode = m => m === 'fs_easy' || m === 'fs_adv';
  const KEYNAMES = { major: ['Dó', 'Réb', 'Ré', 'Mib', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Láb', 'Lá', 'Sib', 'Si'], minor: ['Dó', 'Dó♯', 'Ré', 'Mib', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Sib', 'Si'] };

  /* ---------- carregamento ---------- */
  /* No Android os hinos vêm direto dos assets pela ponte nativa (readAssetBase64),
     sem fetch e sem service worker: SW antigo em cache não consegue mais quebrar a biblioteca. */
  const nativeBridge = () => (window.AndroidApp && AndroidApp.readAssetBase64) ? AndroidApp : ((window.AndroidBridge && AndroidBridge.readAssetBase64) ? AndroidBridge : null);
  const saveBridge = () => (window.AndroidBridge && AndroidBridge.beginSave) ? AndroidBridge : ((window.AndroidApp && AndroidApp.beginSave) ? AndroidApp : null);
  function b64ToBuf(b64) { const bin = atob(String(b64)); const buf = new ArrayBuffer(bin.length); const u = new Uint8Array(buf); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return buf; }
  async function readAsset(path) {
    const br = nativeBridge();
    if (br) { const b64 = br.readAssetBase64(path); if (b64) return b64ToBuf(b64); throw new Error('arquivo não encontrado no aplicativo (' + path + ')'); }
    const r = await fetch(path); if (!r.ok) throw new Error('arquivo não encontrado (' + path + ')'); return r.arrayBuffer();
  }
  const fallbackCatalog = () => Array.from({ length: 480 }, (_, i) => ({ n: i + 1, file: String(i + 1).padStart(3, '0') + '.mxl', title: 'Hino ' + (i + 1), author: '' }));
  async function loadCatalog() {
    try { const buf = await readAsset('hinos/index.json'); const cat = JSON.parse(new TextDecoder('utf-8').decode(buf)); st.catalog = (Array.isArray(cat) && cat.length) ? cat : fallbackCatalog(); }
    catch (e) { console.warn('Catálogo:', e); st.catalog = fallbackCatalog(); }
    renderCatalog(($('#hymnSearch') && $('#hymnSearch').value.trim()) || '');
  }
  function renderCatalog(q) {
    const el = $('#hymnList'); el.innerHTML = ''; const nq = norm(q); const frag = document.createDocumentFragment();
    st.catalog.filter(h => !nq || String(h.n).includes(nq) || norm(h.title).includes(nq) || norm(h.author).includes(nq)).forEach(h => {
      const b = document.createElement('button'); b.className = 'hymnrow'; b.innerHTML = '<b>' + String(h.n).padStart(3, '0') + '</b><span>' + esc(h.title) + '</span><span class="a">' + esc(h.author || '') + '</span>'; b.onclick = () => { $('#hymnModal').classList.remove('show'); openHymn(h.n); }; frag.append(b);
    });
    el.append(frag);
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function openHymn(n) {
    const h = st.catalog.find(x => x.n === n) || { n, file: String(n).padStart(3, '0') + '.mxl', title: 'Hino ' + n };
    status('Carregando hino ' + n + '…');
    try { const buf = await readAsset('hinos/' + h.file); loadScore(buf, { n, title: h.title, author: h.author }); prefs.last = n; savePrefs(); }
    catch (e) { status('Não foi possível abrir o hino: ' + e.message); }
  }
  function loadScore(buf, meta) {
    pause(); let sc;
    try { sc = DH.mxl.parseScore(DH.xml.loadMusicXML(buf)); } catch (e) { status('Arquivo inválido: ' + e.message); return; }
    st.sc = sc; st.lines = DH.mxl.extractVoices(sc); st.order = DH.mxl.unroll(sc, { verseMode: $('#verseMode').value }); st.lyricsAll = DH.mxl.lyricEvents(sc); st.lyricTlFor = null;
    const title = meta.title || sc.title || 'Sem título'; const author = meta.author || sc.composer || '';
    st.cur = { n: meta.n, title, author, user: !!meta.user }; st.introDone = false;
    $('#hymnTitle').textContent = title; $('#hymnMeta').textContent = [meta.n ? 'Hino ' + meta.n : '', author || (meta.user ? 'Arquivo enviado por você' : '')].filter(Boolean).join(' · ');
    document.title = title + ' • Violão 3D CCB';
    st.har = DH.harmony.analyze(sc, st.lines);
    if (isFsMode($('#mode').value)) applyEasyKeyFingerstyle(); // fingerstyle sempre no tom mais fácil
    rebuild(true);
  }

  /* ---------- arranjo ---------- */
  function currentOpts() {
    const tr = Number($('#transpose').value); let mode = $('#mode').value;
    if (window.DHPro && !DHPro.isPro() && !DHPro.isFreeMode(mode)) { mode = 'sacordes'; $('#mode').value = mode; }
    let capo = $('#capoSel').value; const chords = st.har.chords.map(c => Object.assign({}, c, { root: mod(c.root + tr, 12) }));
    const mel = st.lines.S.map(x => x.p + tr);
    const auto = DH.harmony.chooseCapo(chords, Math.min(...mel), Math.max(...mel)).capo; st.capoAuto = auto;
    capo = capo === 'auto' ? auto : Number(capo);
    return { mode, capo, transpose: tr };
  }
  async function rebuild(reset) {
    if (!st.sc || st.busy) return; st.busy = true; const wasPlaying = player.playing; const keepT = reset ? 0 : (player.entries.length ? player.writtenT(player.beat) : 0);
    pause();
    try {
      const o = currentOpts(); status('Calculando digitação…'); await new Promise(r => setTimeout(r, 10));
      const arr = DH.arrange.build(st.sc, st.lines, st.har, o); st.arr = arr; st.opts = o;
      const single = ['S', 'A', 'T', 'B'].includes(o.mode); if (single) { arr.chords = []; arr.shapes = []; }
      updateBadges(arr, o); drawScoreAndChords(); fb.setNotes(arr.notes, { type: $('#guitar').value, capo: arr.capo, mode: o.mode });
      player.mode = o.mode; if (!isFsMode(o.mode) && DH.setVoiceSolo) DH.setVoiceSolo(null); player.setType($('#guitar').value); player.build(st.sc, arr.notes, st.order, st.sc.tempo, Number($('#speed').value) / 100);
      fb.resize(); frame(true); // tela do vídeo aparece já, enquanto o som prepara
      status('Preparando o som do violão…'); await player.prepare(arr.notes, p => status('Preparando o som do violão… ' + Math.round(p * 100) + '%')); status(info(arr, o));
      const beat = keepT ? player.entries.find(e => st.sc.measures[e.mi].start + st.sc.measures[e.mi].len > keepT) : null; player.seek(beat ? beat.tl0 + (keepT - st.sc.measures[beat.mi].start) : 0);
      frame(true); if (wasPlaying) play();
    } catch (e) { console.error(e); status('Erro ao montar o arranjo: ' + e.message); }
    st.busy = false;
  }
  function info(arr, o) {
    const p = []; if (arr.info.adaptedNotes) p.push(arr.info.adaptedNotes + ' nota(s) mudaram de oitava para caber no violão'); if (arr.info.dropped) p.push(arr.info.dropped + ' nota(s) omitida(s) por exigirem abertura de mão impossível');
    return p.length ? 'Adaptação: ' + p.join('; ') + '.' : 'Pronto. Todas as notas cabem no violão e na mão.';
  }
  function updateBadges(arr, o) {
    const k = st.har.key; const t = mod(k.tonic + o.transpose, 12); $('#keyBadge').textContent = 'Tom: ' + KEYNAMES[k.mode][t] + (k.mode === 'minor' ? ' menor' : ' maior');
    $('#capoBadge').textContent = arr.capo ? 'Capo: casa ' + arr.capo : 'Sem capo';
  }
  function drawScoreAndChords() {
    const arr = st.arr, sc = st.sc; const host = $('#scoreHost'); const wrap = $('#scoreWrap'); const W = Math.max(380, wrap.clientWidth - 2);
    const sp = Math.max(5.6, Math.min(9, W / 112)); const tabOnly = true; // só letra + tablatura, sem notas da partitura
    const r = DH.render.render(sc, arr, { W, sp, tabOnly, lyrics: $('#lyrics').value === 'on' });
    host.innerHTML = r.svg; st.lay = r; st.prevCol = -1; st.prevSys = -1; st.onEls = []; st.sp = sp;
    const ls = r.systems[r.systems.length - 1]; host.style.paddingBottom = Math.max(0, wrap.clientHeight - (ls.bottom - ls.top) - 24) + 'px';
    host.querySelector('svg').addEventListener('click', ev => {
      const svg = host.querySelector('svg'); const b = svg.getBoundingClientRect(); const x = (ev.clientX - b.left) * (W / b.width), y = (ev.clientY - b.top) * (W / b.width);
      const m = r.meas.find(m => x >= m.x0 && x <= m.x1 && y >= m.y0 - 40 && y <= m.y1 + 20); if (m) { player.seek(player.beatForMeasure(m.mi)); frame(true); }
    });
    const bar = $('#chordBar'); const modeChords = arr.shapes && arr.shapes.length;
    if (modeChords) { bar.classList.add('show'); bar.innerHTML = '<div class="t">Acordes usados' + (arr.capo ? ' — capotraste na casa ' + arr.capo + ' (formas abaixo; o som sobe ' + arr.capo + ' semiton' + (arr.capo > 1 ? 's' : '') + ')' : '') + '</div><div class="row">' + arr.shapes.map(s => DH.render.chordDiagram(s)).join('') + '</div>'; } else { bar.classList.remove('show'); bar.innerHTML = ''; }
    $('#scoreHeading').textContent = tabOnly ? 'Tablatura' : 'Partitura e tablatura';
    $('#scoreInfo').textContent = 'Violão escrito uma oitava acima do som real (convenção). Toque na partitura para ir a um compasso.';
  }

  /* ---------- reprodução / animação ---------- */
  let introTimer = 0, introRaf = 0;
  function play() { if (!st.arr) return; player.setVolume(Number($('#volume').value) / 100);
    if (player.beat < 0.01 && !st.introDone) { // abertura: título + braço deitado, câmera gira p/ a diagonal, só então toca
      st.introDone = true; $('#playBtn').textContent = 'Ⅱ'; setFsPlay('Ⅱ');
      document.getElementById('guitarStage').classList.add('introOn'); setTimeout(()=>document.getElementById('guitarStage').classList.remove('introOn'),4400); fb.startIntro(st.cur ? st.cur.title : '', '@FingerstyleCCB', st.cur && st.cur.n ? 'Hino ' + st.cur.n : '');
      const t0 = performance.now(); let last = t0;
      const step = () => { const t = performance.now(); frame(true, Math.min(.1, (t - last) / 1000 || .016)); last = t;
        if (t - t0 < 5200 && introTimer) introRaf = requestAnimationFrame(step); };
      introTimer = setTimeout(() => { introTimer = 0; cancelAnimationFrame(introRaf); if (st.arr) { player.play(); loop(); } }, 5200);
      introRaf = requestAnimationFrame(step); return;
    }
    player.play(); $('#playBtn').textContent = 'Ⅱ'; setFsPlay('Ⅱ'); loop(); }
  function pause() { document.getElementById('guitarStage').classList.remove('introOn'); if (introTimer) { clearTimeout(introTimer); introTimer = 0; cancelAnimationFrame(introRaf); st.introDone = false; fb.introT0 = 0; }
    if (player.playing) player.pause(); $('#playBtn').textContent = '▶'; setFsPlay('▶'); cancelAnimationFrame(st.raf); }
  player.onEnd = () => { $('#playBtn').textContent = '▶'; setFsPlay('▶'); frame(true); if (rec && !rec.ending) { rec.ending = true; rec.tail = setTimeout(() => stopRec(false), 600); } }; // só o rabo do som, sem pausa morta no fim do vídeo
  function loop() { cancelAnimationFrame(st.raf); const t = performance.now(); const dt = Math.min(.1, (t - st.lastFrame) / 1000 || .016); st.lastFrame = t; frame(false, dt); if (player.playing) st.raf = requestAnimationFrame(loop); }
  function frame(force, dt) {
    if (!st.arr) return; const beat = player.nowBeat(); player.beat = beat; const tw = player.writtenT(beat); // animação pelo relógio do áudio, sem atraso do timer
    const pv = player.total ? Math.round(beat / player.total * 1000) : 0;
    if (pv !== st.pv) { st.pv = pv; const ck = fmt(beat * player.spb) + ' / ' + fmt(player.total * player.spb);
      if (!st.domEls) st.domEls = { p: $('#progress'), c: $('#clock'), fp: [...document.querySelectorAll('.fsProg')], fc: [...document.querySelectorAll('.fsClock')] };
      st.domEls.p.value = pv; st.domEls.c.textContent = ck; st.domEls.fp.forEach(e => e.value = pv); st.domEls.fc.forEach(e => e.textContent = ck); }
    // cursor na partitura
    const cols = st.lay.cols; let lo = 0, hi = cols.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cols[mid].t <= tw + 1e-6) lo = mid; else hi = mid - 1; }
    const c = cols[lo]; if (c && (lo !== st.prevCol || force)) {
      st.prevCol = lo; const sy = st.lay.systems[c.sys]; const cur = $('#cursor'); const sp = st.sp;
      cur.setAttribute('x', c.x - 1.2 * sp); cur.setAttribute('width', 2.4 * sp); cur.setAttribute('y', sy.top + 0.8 * sp); cur.setAttribute('height', sy.bottom - sy.top - 1.6 * sp);
      st.onEls.forEach(e => e.classList.remove('on')); st.onEls = [...document.querySelectorAll('.c' + c.mi + '_' + c.i)]; st.onEls.forEach(e => e.classList.add('on'));
      if (c.sys !== st.prevSys || force) { st.prevSys = c.sys; const wrap = $('#scoreWrap'); const want = Math.max(0, sy.top - 1.2 * sp); if (Math.abs(wrap.scrollTop - want) > 2) wrap.scrollTop = want; }
    }
    fb.update(tw, dt || .016, player.spb); drawPanelCanvas(); if (fb.overlay) fb.overlay(); if (rec) drawRec(); // grava o quadro recém-desenhado
  }

  /* ---------- faixa contínua: só LETRA + TABLATURA, branco no preto ----------
     Sem partitura e sem trocar de linha: as notas andam da direita para a
     esquerda acompanhando a música; o que passou some à esquerda. */
  function curChordName() {
    if (!st.arr || !st.arr.chords || !st.arr.chords.length) return '';
    if (st.chordTlFor !== st.arr) { st.chordTlFor = st.arr; st.chordTl = [];
      for (const e of player.entries) for (const c of st.arr.chords) if (c.m === e.mi)
        st.chordTl.push({ tl: player.tlOf(e, c.t - st.sc.measures[e.mi].start), name: c.sound || c.name });
      st.chordTl.sort((a, b) => a.tl - b.tl); }
    const beat = player.beat, tl = st.chordTl; let lo = -1, hi = tl.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tl[mid].tl <= beat + 1e-6) lo = mid; else hi = mid - 1; }
    return lo >= 0 ? tl[lo].name : (tl[0] ? tl[0].name : '');
  }
  /* Letra completa na linha do tempo: sílabas de qualquer voz (inclusive as
     que só estão no contralto), repetidas a cada verso quando só há verso 1. */
  function lyricTimeline() {
    if (st.lyricTlFor === player.entries) return st.lyricTl;
    st.lyricTlFor = player.entries; const out = [];
    const byT = new Map();
    for (const ly of (st.lyricsAll || [])) { const k = ly.t.toFixed(3); if (!byT.has(k)) byT.set(k, []); byT.get(k).push(ly); }
    for (const e of player.entries) {
      const m = st.sc.measures[e.mi];
      for (const [k, list] of byT) {
        const t = parseFloat(k); if (t < m.start - 1e-6 || t >= m.start + m.len - 1e-6) continue;
        const ly = list.find(x => x.verse === e.verse) || (e.verse !== 1 ? list.find(x => x.verse === 1) : null);
        if (ly) out.push({ tl: player.tlOf(e, t - m.start), text: ly.text, syl: ly.syl });
      }
    }
    out.sort((a, b) => a.tl - b.tl);
    st.lyricTl = out; return out;
  }
  function drawStrip(g, x0, y0, W, H) {
    // Tablatura simples e legível: fundo liso, linhas e números brancos,
    // sem brilho/sombra. Só a nota atual e a linha do "agora" em laranja fino.
    g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip();
    g.fillStyle = 'rgba(20,23,30,.95)'; g.fillRect(x0, y0, W, H);
    const beat = player.beat, pxB = Math.max(64, W / 5.6);
    const headX = x0 + W * 0.30;
    const X = tl => headX + (tl - beat) * pxB;
    const tabTop = y0 + H * 0.26, gap = H * 0.095, tabBot = tabTop + gap * 5;
    let curEv = null;
    if (st.arr) for (const ev of player.events) { if (ev.n.role !== 'melody' && ev.n.role !== 'solo') continue; if (ev.tl <= beat + 1e-6) curEv = ev; else break; }
    g.shadowBlur = 0; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.moveTo(x0, tabTop + i * gap); g.lineTo(x0 + W, tabTop + i * gap); g.stroke(); }
    g.textBaseline = 'middle';
    if (st.arr) {
      const fs = Math.max(15, Math.round(H * .14)); let lastLyX = -999; const seen = new Set();
      for (const ev of player.events) { if (ev.n.role !== 'melody' && ev.n.role !== 'solo') continue;
        const x = X(ev.tl); if (x < x0 - 40 || x > x0 + W + 40) continue;
        const key = ev.tl.toFixed(3) + ':' + ev.n.s + ':' + ev.n.f; if (seen.has(key)) continue; seen.add(key);
        const n = ev.n, y = tabTop + n.s * gap, now = ev === curEv && beat - ev.tl < Math.max(n.d, .5);
        const past = ev.tl < beat - 1e-6;
        if (n.fin) { g.fillStyle = now ? DH.getAccent() : DH.getAccent(); g.font = '600 ' + Math.round(fs * .48) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(String(n.fin), x, y - gap * .72); }
        const tw = String(n.f).length > 1 ? fs * 1.12 : fs * .78;
        g.fillStyle = '#14171e'; g.fillRect(x - tw / 2, y - gap * .48, tw, gap * .96);
        g.fillStyle = now ? DH.getAccent() : (past ? 'rgba(255,255,255,.42)' : '#ffffff');
        g.font = (now ? '800 ' : '650 ') + fs + 'px system-ui,sans-serif'; g.textAlign = 'center';
        g.fillText(String(n.f), x, y + 1);
      }
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1;
      for (const e of player.entries) { const x = X(e.tl0); if (x > x0 && x < x0 + W) { g.beginPath(); g.moveTo(x, tabTop); g.lineTo(x, tabBot); g.stroke(); } }
      if ($('#lyrics').value === 'on') { const lt = lyricTimeline();
        lt.forEach((ly, i) => { const x = X(ly.tl); if (x < x0 - 40 || x > x0 + W + 40) return;
          const nx = lt[i + 1] ? X(lt[i + 1].tl) - x : 999, label = ly.text + ((ly.syl === 'begin' || ly.syl === 'middle') ? '-' : '');
          let fs2 = Math.round(H * .095); g.font = '600 ' + fs2 + 'px Georgia,serif';
          const wd = g.measureText(label).width; if (wd > nx - 4 && nx > 14) { fs2 = Math.max(10, Math.floor(fs2 * (nx - 4) / wd)); g.font = '600 ' + fs2 + 'px Georgia,serif'; }
          g.fillStyle = Math.abs(ly.tl - beat) < .3 ? '#ffffff' : 'rgba(255,255,255,.82)'; g.textAlign = 'center';
          g.fillText(label, x, Math.min(y0 + H * .94, tabBot + H * .16)); }); }
    }
    g.strokeStyle = DH.getAccent(); g.lineWidth = 2;
    g.beginPath(); g.moveTo(headX, y0 + H * .08); g.lineTo(headX, y0 + H * .94); g.stroke();
    g.restore();
    const cc = $('#curChord'); if (cc) { const nm = curChordName(); if (cc.textContent !== nm) cc.textContent = nm || '—'; }
  }
  function drawStripScreen() {
    const cv = $('#tabStrip'); if (!cv || !cv.clientWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    drawStrip(cv.getContext('2d'), 0, 0, w, h);
  }
  /* Painel 16:9 da amostra aprovada (X190 Y22 w900), com letra embaixo da
     tablatura e os modos do Soprano: baixo em rosa, fingerstyle por voz. */
  function drawPanelCanvas() {
    const cv = $('#fretboard'); if (!cv || !cv.width) return;
    const k = fb.panelK === undefined ? 1 : fb.panelK; if (k <= 0) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, S = W / 1280, ACC = DH.getAccent();
    const X = 190 * S, Y = 22 * S, w = 900 * S, h = 282 * S;
    const txt = (t, px, py, size, color, weight = 600, align = 'center') => { g.font = weight + ' ' + size * S + 'px "DM Sans",system-ui,sans-serif'; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, px, py); };
    g.save(); g.globalAlpha = k; g.translate(0, -(1 - k) * 60 * S);
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 30 * S; g.shadowOffsetY = 12 * S;
    g.beginPath(); g.roundRect(X, Y, w, h, 22 * S); g.fillStyle = 'rgba(20,23,30,.95)'; g.fill(); g.restore();
    g.strokeStyle = ACC + '88'; g.lineWidth = 1.5 * S; g.beginPath(); g.roundRect(X, Y, w, h, 22 * S); g.stroke();
    g.beginPath(); g.moveTo(X, Y + 42 * S); g.lineTo(X + w, Y + 42 * S); g.stroke();
    try { g.letterSpacing = (4 * S) + 'px'; } catch (e) { }
    const bassMode = st.opts && st.opts.mode === 'simple', fsMode = st.opts && isFsMode(st.opts.mode);
    const BC = DH.getBassColor ? DH.getBassColor() : '#ff4d7a';
    const voiceCol = n => DH.voiceColorOfNote ? DH.voiceColorOfNote(n) : ACC;
    txt(fsMode ? (st.opts.mode === 'fs_easy' ? 'FINGERSTYLE FÁCIL' : 'FINGERSTYLE AVANÇADO') : 'SOLO', X + 24 * S, Y + 22 * S, 15, ACC, 700, 'left');
    txt(bassMode ? 'BAIXO' : fsMode ? '3 VOZES' : 'ACORDES', X + w - 20 * S, Y + 22 * S, 15, bassMode ? BC : ACC, 700, 'right');
    try { g.letterSpacing = '0px'; } catch (e) { }
    const capoNow = st.arr ? st.arr.capo : 0;
    txt(capoNow ? 'CAPOTRASTE · casa ' + capoNow : '@FingerstyleCCB', X + w / 2, Y + 22 * S, capoNow ? 16 : 17, capoNow ? ACC : '#c9ced8', capoNow ? 800 : 400);
    const title = (st.cur && st.cur.title) || 'Violão 3D CCB';
    let ts = 30; g.font = '600 ' + ts * S + 'px "DM Sans",system-ui,sans-serif';
    while (g.measureText(title).width > w - 190 * S && ts > 18) { ts--; g.font = '600 ' + ts * S + 'px "DM Sans",system-ui,sans-serif'; }
    txt(title, X + 22 * S, Y + 68 * S, ts, '#fff', 600, 'left');
    txt(curChordName() || '—', X + w - 24 * S, Y + 68 * S, 36, ACC, 700, 'right');
    if (capoNow) txt('tablatura a partir do capo', X + 22 * S, Y + 96 * S, 12, 'rgba(255,255,255,.5)', 600, 'left');
    const beat = player.beat, spb = player.spb || 1;
    const sy = i => Y + (122 + i * 21) * S, PH = X + 200 * S, SPS = 120 * S, tx = tl => PH + (tl - beat) * spb * SPS;
    let curEv = null, curBassEv = null;
    if (st.arr) for (const ev of player.events) { if (ev.n.role !== 'melody' && ev.n.role !== 'solo') continue; if (ev.tl <= beat + 1e-6) curEv = ev; else break; }
    if (st.arr && bassMode) for (const ev of player.events) { if (ev.n.role !== 'bass') continue; if (ev.tl <= beat + 1e-6) curBassEv = ev; else break; }
    g.save(); g.beginPath(); g.rect(X + 8 * S, Y + 88 * S, w - 16 * S, h - 92 * S); g.clip();
    g.strokeStyle = 'rgba(255,255,255,.17)'; g.lineWidth = 1.2 * S;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(X + 14 * S, sy(i)); g.lineTo(X + w - 14 * S, sy(i)); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = S;
    for (const e of player.entries) { const bx = tx(e.tl0) - 24 * S; g.beginPath(); g.moveTo(bx, sy(0)); g.lineTo(bx, sy(5)); g.stroke(); }
    const lyrOn = $('#lyrics').value === 'on'; const seen = new Set();
    if (st.arr) for (const ev of player.events) { const isBass = bassMode && ev.n.role === 'bass';
      if (!fsMode && !isBass && ev.n.role !== 'melody' && ev.n.role !== 'solo') continue;
      const px = tx(ev.tl), py = sy(ev.n.s); if (px < X - 30 * S || px > X + w + 30 * S) continue;
      const key = ev.n.role + ':' + ev.tl.toFixed(3) + ':' + ev.n.s + ':' + ev.n.f; if (seen.has(key)) continue; seen.add(key);
      const cur = fsMode ? Math.abs(ev.tl - beat) < .26 : isBass ? ev === curBassEv : ev === curEv, past = ev.tl < beat - 1e-6;
      const fDim = fsMode && DH.voiceDim ? DH.voiceDim(ev.n) : 1;
      const prevDim = fsMode && !cur && !past ? .42 : 1;
      g.globalAlpha = k * Math.max(0, Math.min(1, Math.min(px - X - 10 * S, X + w - 10 * S - px) / (70 * S))) * (past && !cur ? .35 : 1) * fDim * prevDim;
      if (cur) { g.strokeStyle = fsMode ? voiceCol(ev.n) : isBass ? BC : ACC; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(px + 14 * S, py); g.lineTo(px + Math.max(14 * S, (ev.n.d * spb) * SPS - 16 * S), py); g.stroke(); }
      g.fillStyle = '#14171e'; g.fillRect(px - 11 * S, py - 10 * S, 22 * S, 20 * S);
      txt(String(ev.n.f), px, py + S, 23, fsMode ? (cur ? voiceCol(ev.n) : DH.desatColor(voiceCol(ev.n))) : isBass ? BC : cur ? ACC : '#fff', 700);
      if (!fsMode && !isBass && ev.n.fin) txt(String(ev.n.fin), px, Y + 100 * S, 14, ACC, 700);
    }
    if (lyrOn) { const lt = lyricTimeline();
      lt.forEach((ly, i) => { const px = tx(ly.tl); if (px < X - 30 * S || px > X + w + 30 * S) return;
        const nx = lt[i + 1] ? tx(lt[i + 1].tl) - px : 9999, label = ly.text + ((ly.syl === 'begin' || ly.syl === 'middle') ? '-' : '');
        let size = 20; g.font = '600 ' + size * S + 'px "DM Sans",system-ui,sans-serif';
        const wd = g.measureText(label).width; if (wd > nx - 4 * S && nx > 16 * S) size = Math.max(11, 20 * (nx - 4 * S) / wd);
        const past = ly.tl < beat - 1e-6;
        g.globalAlpha = k * Math.max(0, Math.min(1, Math.min(px - X - 10 * S, X + w - 10 * S - px) / (70 * S))) * (past ? .55 : 1);
        txt(label, px, Y + 258 * S, size, Math.abs(ly.tl - beat) < .3 ? '#fff' : 'rgba(255,255,255,.88)', 600); }); }
    g.restore();
    g.save(); g.shadowColor = ACC; g.shadowBlur = 14 * S; g.strokeStyle = ACC; g.lineWidth = 3 * S;
    g.beginPath(); g.moveTo(PH, Y + 92 * S); g.lineTo(PH, Y + h - 8 * S); g.stroke(); g.restore();
    g.restore();
    const cc = $('#curChord'); if (cc) { const nm = curChordName(); if (cc.textContent !== nm) cc.textContent = nm || '—'; }
  }
  fb.draw = (function (orig) { return function (n) { if ($('#leftHand').value === 'off') { const keep = this.fing.map(f => f.a); this.fing.forEach(f => f.a = 0); orig.call(this, n); this.fing.forEach((f, i) => f.a = keep[i]); } else orig.call(this, n); }; })(fb.draw);

  /* ---------- eventos de UI ---------- */
  $('#fretboard').addEventListener('click', ev => { // legenda clicável das cores por voz do fingerstyle
    if (!st.opts || !isFsMode(st.opts.mode) || !fb.voiceHit || !DH.setVoiceSolo) return;
    const cv = $('#fretboard'), r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
    const k = fb.voiceHit((ev.clientX - r.left) * cv.width / r.width, (ev.clientY - r.top) * cv.height / r.height);
    if (!k) return;
    const now = DH.setVoiceSolo(DH.getVoiceSolo() === k ? null : k); // de novo na mesma voz: volta todas
    const v = (DH.VOICE_FILTERS || []).find(x => x.key === k);
    status(now ? 'Destacando só ' + (k === 'soprano' ? 'o soprano' : k === 'bass' ? 'o baixo' : 'o acompanhamento') + ': as outras vozes ficam transparentes e com som mais baixo. Toque de novo para voltar todas.'
               : 'Todas as vozes destacadas de novo (baixo, soprano e acompanhamento).');
    frame(true);
  });
  $('#playBtn').onclick = () => { if (player.playing) pause(); else play(); };
  $('#stopBtn').onclick = () => { pause(); player.seek(0); fb.reset(); frame(true); };
  $('#restartBtn').onclick = () => { const was = player.playing; player.seek(0); fb.reset(); frame(true); if (was) { /* continua */ } };
  $('#progress').oninput = e => { player.seek(player.total * Number(e.target.value) / 1000); fb.reset(); fb.idx = 0; frame(true); };
  $('#speed').oninput = e => { $('#speedVal').textContent = e.target.value + '%'; };
  $('#speed').onchange = () => rebuild(false);
  $('#volume').oninput = e => player.setVolume(Number(e.target.value) / 100);
  ['guitar', 'capoSel'].forEach(id => $('#' + id).addEventListener('change', () => { prefs[id] = $('#' + id).value; savePrefs(); rebuild(false); }));
  $('#mode').addEventListener('change', () => { const v = $('#mode').value;
    if (window.DHPro && !DHPro.guard(v)) { $('#mode').value = DHPro.isFreeMode(prefs.mode) ? prefs.mode : 'sacordes'; return; }
    prefs.mode = v; savePrefs();
    if (isFsMode(v) && st.har) applyEasyKeyFingerstyle(); // entrar no fingerstyle: tom mais fácil
    rebuild(false); });
  $('#transpose').addEventListener('change', () => { prefs.transpose = $('#transpose').value; savePrefs(); st.manualKey = true; rebuild(false); });
  /* Fingerstyle: tom mais fácil automático (transposição + capotraste),
     reaplicado ao entrar no modo e ao trocar de hino; troca manual da
     transposição é respeitada até a próxima troca de hino/modo. */
  function applyEasyKeyFingerstyle() {
    if (!st.har || !st.lines) return;
    const best = DH.harmony.easyKeyFingerstyle(st.har, st.lines);
    $('#transpose').value = String(best.tr); $('#capoSel').value = 'auto';
    prefs.transpose = String(best.tr); prefs.capoSel = 'auto'; savePrefs(); st.manualKey = false;
    const k = st.har.key, t = mod(k.tonic + best.tr, 12);
    const msg = $('#easyKeyMsg');
    if (msg) msg.textContent = 'Tom mais fácil (fingerstyle): ' + KEYNAMES[k.mode][t] + (k.mode === 'minor' ? ' menor' : ' maior') +
      (best.tr ? ' (' + (best.tr > 0 ? '+' : '') + best.tr + ' semitons)' : ' (o original)') +
      (best.capo ? ', capo casa ' + best.capo : ', sem capo') + '.';
  }
  const ekb = $('#easyKeyBtn'); if (ekb) ekb.onclick = () => { // transpor para o tom de execução mais fácil (acordes + alcance da melodia)
    if (!st.har) return;
    if (isFsMode($('#mode').value)) { applyEasyKeyFingerstyle(); rebuild(false); return; }
    let best = null;
    for (let tr = -6; tr <= 6; tr++) {
      const chords = st.har.chords.map(c => Object.assign({}, c, { root: mod(c.root + tr, 12) }));
      const mel = st.lines.S.map(x => x.p + tr); const mn = Math.min(...mel), mx = Math.max(...mel);
      const cap = DH.harmony.chooseCapo(chords, mn, mx);
      let cost = cap.table.find(r => r.capo === cap.capo).total + Math.abs(tr) * 0.06;
      if (mn < 40) cost += (40 - mn) * 0.8; if (mx > 81) cost += (mx - 81) * 0.8;
      if (!best || cost < best.cost) best = { tr, cost, capo: cap.capo };
    }
    $('#transpose').value = String(best.tr); prefs.transpose = String(best.tr); savePrefs();
    const k = st.har.key, t = mod(k.tonic + best.tr, 12);
    const msg = $('#easyKeyMsg'); if (msg) msg.textContent = 'Tom mais fácil: ' + KEYNAMES[k.mode][t] + (k.mode === 'minor' ? ' menor' : ' maior') + (best.tr ? ' (' + (best.tr > 0 ? '+' : '') + best.tr + ' semitons)' : ' (o original)') + (best.capo ? ', capo casa ' + best.capo : ', sem capo') + '.';
    rebuild(false);
  };
  $('#verseMode').addEventListener('change', () => { prefs.verseMode = $('#verseMode').value; savePrefs();
    if (st.sc) { st.order = DH.mxl.unroll(st.sc, { verseMode: $('#verseMode').value }); st.lyricTlFor = null; st.chordTlFor = null; rebuild(true); } });
  ['notationMode', 'lyrics'].forEach(id => $('#' + id).addEventListener('change', () => { prefs[id] = $('#' + id).value; savePrefs(); if (st.arr) { drawScoreAndChords(); frame(true); } }));
  $('#leftHand').addEventListener('change', () => frame(true));
  /* visualização do violão: inteiro / mão direita / mão esquerda / as duas mãos */
  const camSels = document.querySelectorAll('.camSel');
  function applyCam(v, save) {
    if (save) { prefs.camMode = v; savePrefs(); } camSels.forEach(s => { s.value = v; });
    fb.setCamMode(v); fb.resize(); if (st.arr) frame(true);
  }
  camSels.forEach(s => s.addEventListener('change', () => applyCam(s.value, true)));
  $('#screenMode').addEventListener('change', () => { const v = $('#screenMode').value; $('#guitarStage').classList.toggle('hidden', v === 'score'); $('#scoreStage').classList.toggle('hidden', v === 'guitar'); $('#chordBar').style.display = v === 'guitar' ? 'none' : ''; fb.resize(); if (st.arr) frame(true); });
  /* modo 16:9 em tela cheia (violão ou partitura), útil no celular deitado */
  const setFsPlay = txt => document.querySelectorAll('.fsPlay').forEach(b => b.textContent = txt);
  function setPresent(id, on) {
    document.querySelectorAll('.stage.present').forEach(s => s.classList.remove('present'));
    const s = id && $('#' + id); if (on && s) s.classList.add('present'); document.body.style.overflow = on ? 'hidden' : '';
    try {
      if (on && s) { const rq = s.requestFullscreen || s.webkitRequestFullscreen; if (rq) Promise.resolve(rq.call(s)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { }); }
      else { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => { }); if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); }
    } catch (e) { }
    setTimeout(() => { fb.resize(); if (st.arr) { drawScoreAndChords(); frame(true); } }, 160);
  }
  document.querySelectorAll('.presentBtn').forEach(b => b.onclick = () => setPresent(b.dataset.target, true));
  document.querySelectorAll('.fsExit').forEach(b => b.onclick = () => setPresent(null, false));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.querySelector('.stage.present')) setPresent(null, false); });
  document.querySelectorAll('.fsPlay').forEach(b => b.onclick = () => $('#playBtn').click());
  document.querySelectorAll('.fsProg').forEach(b => b.oninput = e => { player.seek(player.total * Number(e.target.value) / 1000); fb.reset(); fb.idx = 0; frame(true); });
  $('#openHymns').onclick = () => { if (!st.catalog.length) st.catalog = fallbackCatalog(); renderCatalog($('#hymnSearch').value.trim()); $('#hymnModal').classList.add('show'); setTimeout(() => $('#hymnSearch').focus(), 50); };
  $('#hymnSearch').oninput = e => renderCatalog(e.target.value.trim());
  $('#settingsBtn').onclick = () => $('#options').classList.toggle('open');
  $('#uploadBtn').onclick = () => $('#fileIn').click();
  $('#fileIn').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { loadScore(await f.arrayBuffer(), { title: f.name.replace(/\.(mxl|musicxml|xml)$/i, ''), user: true }); } catch (err) { status('Não foi possível ler o arquivo: ' + err.message); } e.target.value = ''; };
  /* ---------- PDF da tablatura (arquivo de verdade, sem window.print:
     no Android/PWA instalado imprimir não baixa nada) ---------- */
  let pdfFile = null;
  const pdfShareBtn = $('#pdfShareBtn');
  async function sharePdf() {
    if (!pdfFile) return false;
    try {
      if (!(navigator.canShare && navigator.canShare({ files: [pdfFile] }))) return false;
      await navigator.share({ files: [pdfFile], title: pdfFile.name.replace(/\.pdf$/i, '') });
      status('PDF compartilhado.');
      return true;
    } catch (e) {
      if (e && e.name === 'AbortError') return true; // ela fechou a folha de compartilhar
      return false;
    }
  }
  if (pdfShareBtn) pdfShareBtn.onclick = async () => {
    if (!(await sharePdf())) status('Não foi possível compartilhar o PDF neste aparelho. Toque em ⬇ PDF para baixar de novo.');
  };
  $('#pdfBtn').onclick = async () => {
    const b = $('#pdfBtn');
    if (!st.sc || !st.arr || !st.cur) { status('Espere o hino carregar para gerar o PDF.'); return; }
    if (st.busy) { status('Espere o arranjo ficar pronto para gerar o PDF.'); return; }
    const old = b.textContent; b.disabled = true; b.textContent = 'Gerando…';
    try {
      const modeLabels = {
        sacordes: 'Soprano original + acordes ao fundo',
        sacordes_suave: 'Soprano original + acordes suaves (dedilhado)',
        simple: 'Solo + tônica/baixo',
        soponly: 'Só solo (soprano)',
        fs_easy: 'Fingerstyle fácil (baixo + 1 corda nos contratempos)',
        fs_adv: 'Fingerstyle avançado (baixo + 2 cordas nos contratempos)'
      };
      const k = st.har.key, t = mod(k.tonic + (st.opts ? st.opts.transpose : 0), 12);
      const blob = DH.pdf.generate({
        score: st.sc, arrangement: st.arr, order: st.order, lyrics: st.lyricsAll,
        meta: {
          number: st.cur.n, title: st.cur.title, author: st.cur.author,
          keyLabel: KEYNAMES[k.mode][t] + (k.mode === 'minor' ? ' menor' : ' maior'),
          modeLabel: modeLabels[st.opts ? st.opts.mode : 'sacordes'] || '',
          verseLabel: $('#verseMode').value === 'full' ? 'Hino inteiro' : 'Um verso com coro'
        }
      });
      const slug = st.cur.title.normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).join('-').slice(0, 60).replace(/-$/, '');
      const name = (st.cur.n ? 'Hino-' + String(st.cur.n).padStart(3, '0') + '-' : '') + (slug || 'Tablatura') + '.pdf';
      pdfFile = new File([blob], name, { type: 'application/pdf' });
      let canShare = false;
      try { canShare = !!(navigator.canShare && navigator.canShare({ files: [pdfFile] })); } catch (e) { }
      if (pdfShareBtn) pdfShareBtn.hidden = !canShare;
      const a = document.createElement('a');
      if (!('download' in a) || !URL.createObjectURL) throw new Error('download não suportado');
      const url = URL.createObjectURL(blob);
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status('PDF gerado (' + Math.max(1, Math.round(blob.size / 1024)) + ' KB): ' + name +
        '. Procure em Downloads.' + (canShare ? ' Se não baixar, toque em Compartilhar PDF.' : ''));
    } catch (e) {
      console.error(e);
      /* Download bloqueado/sem suporte: oferece compartilhar o arquivo. */
      if (pdfFile && await sharePdf()) { /* compartilhado */ }
      else status('Não foi possível gerar o PDF: ' + e.message);
    }
    b.textContent = old; b.disabled = false;
  };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => $('#' + b.dataset.close).classList.remove('show'));
  if(window.AndroidApp||location.hostname==='app.local'){const ib=$('#installBtn');if(ib)ib.remove();}
  /* ---------- exportar áudio (.wav) ---------- */
  let wavUrl = null;
  $('#wavBtn').onclick = async () => {
    if (!st.arr || st.busy) return; const b = $('#wavBtn'); const old = b.textContent; b.disabled = true; pause();
    try {
      player.init(); player.setVolume(Number($('#volume').value) / 100); b.textContent = 'Gerando…'; status('Gerando o áudio WAV (mesmo tom, andamento, violão e volume que você ouve)…'); await new Promise(r => setTimeout(r, 40));
      const buf = await player.renderOffline(); const blob = DH.Player.toWav(buf);
      const slug = norm(st.cur ? st.cur.title : 'partitura').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      const name = (st.cur && st.cur.n ? 'hino-' + String(st.cur.n).padStart(3, '0') + '-' : '') + slug + '.wav';
      if (wavUrl) URL.revokeObjectURL(wavUrl); wavUrl = URL.createObjectURL(blob);
      const a = $('#wavLink'); a.href = wavUrl; a.download = name; $('#wavAudio').src = wavUrl;
      $('#wavInfo').textContent = name + ' • ' + fmt(blob.size / (44100 * 4)) + ' • ' + (blob.size / 1048576).toFixed(1) + ' MB • ' + ($('#guitar').value === 'steel' ? 'aço' : 'nylon') + (st.arr.capo ? ' • capo ' + st.arr.capo : '');
      $('#wavModal').classList.add('show'); status('Áudio WAV gerado.');
      const cap = window.Capacitor, nat = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins;
      if (nat && nat.Filesystem) {   // app Android (APK): salva no cache e abre o menu de compartilhar/salvar
        try {
          const data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = no; fr.readAsDataURL(blob); });
          const r = await nat.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
          if (nat.Share) await nat.Share.share({ title: name, url: r.uri, dialogTitle: 'Salvar ou compartilhar o áudio' });
        } catch (e) { console.warn(e); a.click(); }
      } else a.click();
    } catch (e) { console.error(e); status('Não foi possível gerar o WAV: ' + e.message); }
    b.textContent = old; b.disabled = false;
  };
  $('#wavModal').addEventListener('click', e => { if (e.target.id === 'wavModal') { $('#wavAudio').pause(); } });
  document.querySelectorAll('[data-close="wavModal"]').forEach(x => x.addEventListener('click', () => $('#wavAudio').pause()));
  let deferred = null; window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  const installBtnEl = $('#installBtn'); if (installBtnEl) installBtnEl.onclick = async () => { if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; } else alert('Use o menu do navegador “Instalar aplicativo” ou “Adicionar à tela inicial”.'); };
  /* ---------- gravação de vídeo (igual ao Hinário Fingerstyle) ----------
     Clicar em Gravar começa sozinho do início: vídeo do canvas composto
     (título + braço do violão + progresso/tempo) + áudio do player (player.rec).
     Para no botão ou no fim do hino; depois abre a folha com prévia, Salvar e Compartilhar. */
  let rec = null, recBlob = null, recUrl = null, recExt = 'mp4';
  const recC = document.createElement('canvas');
  function pickMime() {
    const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (const m of c) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; } catch (e) { } }
    return '';
  }
  const recMsg = t => { const el = $('#recMsg'); if (el) el.textContent = t || ''; };
  function updateRecUi() { const b = $('#recordBtn'); if (b) { b.textContent = rec ? '■ Parar gravação' : '● Gravar'; b.classList.toggle('recording', !!rec); } }
  function drawRec() {
    if (!rec) return; const g = recC.getContext('2d'), W = recC.width, Hh = recC.height;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, Hh);
    try { g.drawImage($('#fretboard'), 0, 0, W, Hh); } catch (e) { }
    if (rec.vtrack && rec.vtrack.requestFrame) rec.vtrack.requestFrame(); // quadro com carimbo do momento certo
  }
  function recLoop() { if (!rec) return; drawRec(); rec.raf = requestAnimationFrame(recLoop); }
  function startRec() {
    if (rec) { stopRec(true); return; }
    if (!st.arr || st.busy) { status('Abra um hino antes de gravar.'); return; }
    if (!window.MediaRecorder || !recC.captureStream) { status('Este aparelho/navegador não consegue gravar vídeo.'); return; }
    player.init();
    if (!player.rec) { status('Áudio ainda não está pronto para gravar. Toque em ▶ uma vez e tente de novo.'); return; }
    pause(); player.seek(0); fb.reset(); st.introDone = false; frame(true);
    const W = 1280, Hh = 720; // horizontal 16:9, igual à tela do vídeo
    const top = 0, stripH = 0, bar = 0, nh = Hh;
    recC.width = W; recC.height = Hh;
    const mime = pickMime();
    rec = { mime, chunks: [], t0: performance.now(), ending: false, stopping: false, nh, top, stripH, raf: 0, tail: 0, mr: null };
    try {
      const vstream = recC.captureStream(0); rec.vtrack = vstream.getVideoTracks()[0]; const parts = [...vstream.getVideoTracks(), ...player.rec.stream.getAudioTracks()];
      const opts = { videoBitsPerSecond: 3500000, audioBitsPerSecond: 128000 }; if (mime) opts.mimeType = mime;
      rec.mr = new MediaRecorder(new MediaStream(parts), opts);
    } catch (e) { rec = null; status('Não foi possível iniciar a gravação neste aparelho: ' + e.message); return; }
    const r = rec;
    r.mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); };
    r.mr.onstop = () => finishRec(r);
    drawRec();
    try { r.mr.start(500); } catch (e) { cancelAnimationFrame(r.raf); rec = null; status('Não foi possível iniciar a gravação: ' + e.message); return; }
    r.t0 = performance.now();
    updateRecUi(); status('Gravando do início… toque em ■ Parar gravação para encerrar, ou deixe o hino terminar.');
    play();
  }
  function stopRec(manual) {
    if (!rec || rec.stopping) return; rec.stopping = true; clearTimeout(rec.tail);
    if (manual) pause();
    try { rec.mr.stop(); } catch (e) { finishRec(rec); }
  }
  async function fixMp4Duration(blob, sec) {
    try {
      const buf = new Uint8Array(await blob.arrayBuffer());
      const dv = new DataView(buf.buffer);
      const typeAt = o => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]); let movieTs = 1000; for (let i = 0; i + 24 < buf.length; i++) { if (typeAt(i + 4) === 'mvhd') { movieTs = buf[i + 8] === 0 ? dv.getUint32(i + 20) : dv.getUint32(i + 28); break; } }
      function walk(start, end) {
        let o = start;
        while (o + 8 <= end) {
          let size = dv.getUint32(o); const type = typeAt(o + 4);
          if (size === 1) size = Number(dv.getBigUint64(o + 8)); else if (size === 0) size = end - o;
          if (size < 8 || o + size > end + 8) break;
          if (type === 'mvhd' || type === 'mdhd') {
            const v = buf[o + 8];
            if (v === 0) { const ts = dv.getUint32(o + 20); if (ts) dv.setUint32(o + 24, Math.round(sec * ts)); }
            else { const ts = dv.getUint32(o + 28); if (ts) dv.setBigUint64(o + 32, BigInt(Math.round(sec * ts))); }
          } else if (type === 'tkhd') {
            const v = buf[o + 8];
            if (v === 0) dv.setUint32(o + 28, Math.round(sec * movieTs)); else dv.setBigUint64(o + 36, BigInt(Math.round(sec * movieTs)));
          } else if (['moov', 'trak', 'mdia'].includes(type)) {
            walk(o + 8, o + size);
          }
          o += size;
        }
      }
      walk(0, buf.length);
      return new Blob([buf], { type: blob.type });
    } catch (e) { return blob; }
  }
  async function finishRec(r) {
    if (rec !== r) return; rec = null; cancelAnimationFrame(r.raf); updateRecUi();
    pause(); player.seek(0); fb.reset(); frame(true);
    const type = ((r.mr && r.mr.mimeType) || r.mime || 'video/webm').split(';')[0];
    let blob = new Blob(r.chunks, { type }); const durSec = (performance.now() - r.t0) / 1000;
    if (type.indexOf('mp4') >= 0) blob = await fixMp4Duration(blob, durSec);
    if (!blob.size) { status('A gravação saiu vazia. Tente de novo.'); return; }
    recExt = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm'; recBlob = blob;
    if (recUrl) URL.revokeObjectURL(recUrl); recUrl = URL.createObjectURL(blob);
    const v = $('#recVid'); if (v) v.src = recUrl;
    const sec = Math.round(durSec);
    $('#recInfo').textContent = (st.cur && st.cur.n ? 'Hino ' + String(st.cur.n).padStart(3, '0') + ' · ' : '') + fmt(sec) + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB · ' + recExt.toUpperCase();
    recMsg(saveBridge() ? 'Toque em Salvar para guardar na galeria, em Filmes/Violão 3D CCB.' : '');
    let canShare = false;
    try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([blob], 'x.' + recExt, { type })] })); } catch (e) { }
    const sh = $('#recShare'); if (sh) sh.hidden = !canShare;
    $('#recModal').classList.add('show'); status('Gravação pronta.');
  }
  const recFileName = () => 'hino-' + String((st.cur && st.cur.n) || 0).padStart(3, '0') + '-violao-3d-ccb.' + recExt;
  async function saveVideo() {
    if (!recBlob) return;
    const name = recFileName(); const br = saveBridge();
    if (br) {
      try {
        recMsg('Salvando na galeria…');
        let r = String(br.beginSave(name, recBlob.type || 'video/mp4'));
        if (r.indexOf('ok') !== 0) throw new Error(r);
        const CH = 393216; // múltiplo de 3 para base64 sem preenchimento no meio
        for (let o = 0; o < recBlob.size; o += CH) {
          const buf = new Uint8Array(await recBlob.slice(o, o + CH).arrayBuffer()); let bin = '';
          for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          r = String(br.appendSave(btoa(bin))); if (r.indexOf('ok') !== 0) throw new Error(r);
        }
        r = String(br.endSave());
        recMsg(r.indexOf('ok') === 0 ? 'Vídeo salvo na galeria, em Filmes/Violão 3D CCB.' : 'Não foi possível salvar o vídeo.');
      } catch (e) { try { br.abortSave(); } catch (_) { } recMsg('Não foi possível salvar o vídeo neste aparelho.'); }
      return;
    }
    const a = document.createElement('a'); a.href = recUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    recMsg('Download iniciado. Procure em Downloads ou Arquivos. Se não aparecer, use Compartilhar.');
  }
  async function shareVideo() {
    if (!recBlob) return;
    try { await navigator.share({ files: [new File([recBlob], recFileName(), { type: recBlob.type })], title: 'Hino ' + ((st.cur && st.cur.n) || '') + ' no violão' }); }
    catch (e) { if (e && e.name !== 'AbortError') recMsg('Não foi possível compartilhar. Use Salvar.'); }
  }
  $('#recordBtn').onclick = () => startRec();
  const recSaveEl = $('#recSave'); if (recSaveEl) recSaveEl.onclick = saveVideo;
  const recShareEl = $('#recShare'); if (recShareEl) recShareEl.onclick = shareVideo;
  const recModalEl = $('#recModal'); if (recModalEl) recModalEl.addEventListener('click', e => { if (e.target.id === 'recModal') { const v = $('#recVid'); if (v) v.pause(); } });
  $('#offlineBtn').onclick = async () => { if (nativeBridge()) { $('#offlineMsg').textContent = 'Os 480 hinos e os sons já estão dentro do aplicativo, sem precisar de internet.'; return; }
    const b = $('#offlineBtn'); b.disabled = true; let ok = 0; const tot = st.catalog.length;
    for (const h of st.catalog) { try { const r = await fetch('hinos/' + h.file); if (r.ok) ok++; } catch (e) { } if (ok % 10 === 0) $('#offlineMsg').textContent = 'Hinos: ' + ok + ' / ' + tot; }
    let sok = 0; const stot = 84;
    for (const ins of ['nylon', 'steel']) for (let mm = 38; mm <= 79; mm++) { try { const r = await fetch('sounds/' + ins + '/' + mm + '.mp3'); if (r.ok) sok++; } catch (e) { } }
    $('#offlineMsg').textContent = ok + ' de ' + tot + ' hinos e ' + sok + ' de ' + stot + ' sons salvos para uso offline.'; b.disabled = false; };
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { fb.resize(); if (st.arr) { drawScoreAndChords(); frame(true); } }, 200); });
  fb.last = 0;

  const qSel = $('#qualitySel');
  if (qSel) { qSel.value = prefs.quality || 'auto'; if (DH.setQuality) DH.setQuality(qSel.value);
    qSel.addEventListener('change', () => { prefs.quality = qSel.value; savePrefs(); if (DH.setQuality) DH.setQuality(qSel.value); fb.resize(); if (st.arr) frame(true); }); }
  const accIn = $('#accentColor');
  const applyAccent = hex => { const c = DH.setAccent(hex); if (accIn) accIn.value = c; prefs.accent = c; savePrefs(); if (st.arr) frame(true); };
  if (accIn) accIn.addEventListener('input', e => applyAccent(e.target.value));
  document.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => applyAccent(b.dataset.accent));
  DH.setAccent(prefs.accent || '#a6f01e'); if (accIn) accIn.value = DH.getAccent();
  // restaura preferências
  ['guitar', 'capoSel', 'lyrics'].forEach(id => { if (prefs[id]) $('#' + id).value = prefs[id]; }); if (!prefs.guitar) $('#guitar').value = 'steel'; // folk de aço, como a referência
  $('#verseMode').value = prefs.verseMode === 'full' ? 'full' : 'one'; // padrão: um verso só, como W grava
  if (prefs.mode === 'full') { prefs.mode = 'fs_adv'; savePrefs(); } // migração: fingerstyle completo → avançado
  $('#mode').value = (['sacordes', 'sacordes_suave', 'simple', 'soponly', 'fs_easy', 'fs_adv'].includes(prefs.mode) && (!window.DHPro || DHPro.isPro() || DHPro.isFreeMode(prefs.mode))) ? prefs.mode : 'sacordes'; if (window.DHPro) DHPro.refresh();
  if (prefs.transpose !== undefined) $('#transpose').value = String(prefs.transpose);
  $('#screenMode').value = 'guitar'; $('#scoreStage').classList.add('hidden'); $('#chordBar').style.display = 'none';
  applyCam(['play','whole','body'].includes(prefs.camMode) ? prefs.camMode : 'play', false);
  window.__dh = { st, player, fb, openHymn, rebuild, frame };
  loadCatalog().then(() => openHymn(prefs.last || 1));
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && location.hostname !== 'app.local' && !window.AndroidApp) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.warn));
  if (location.hostname === 'app.local' || window.AndroidApp || window.AndroidBridge) {
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => { });
    if (window.caches && caches.keys) caches.keys().then(ks => ks.forEach(k => caches.delete(k))).catch(() => { });
  }
})();
