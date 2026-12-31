/* Violão 3D CCB — PDF da tablatura gerado no próprio navegador, sem
   biblioteca externa: PDF vetorial A4 em preto e branco, com acordes,
   letra e os números de casa do MESMO arranjo que anima a tela.
   Convenção padrão da tablatura: linha de cima = 1ª corda (mizinha),
   linha de baixo = 6ª corda (Mi grave). As vozes são distinguidas sem
   depender de cor: soprano em preto/negrito, baixo em branco dentro de
   caixa preta e acompanhamento em cinza. A ordem dos compassos segue
   a execução atual (um verso com coro ou hino inteiro, com repetições
   já desdobradas), para a letra acompanhar cada passagem. */
(function (G) {
  'use strict';
  const DH = (G.DH = G.DH || {});
  const EPS = 1e-6;

  /* Texto para WinAnsiEncoding (Helvetica padrão do PDF). */
  function win(s) {
    return String(s == null ? '' : s)
      .replace(/♯/g, '#').replace(/♭/g, 'b').replace(/♮/g, '')
      .replace(/[—–]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/…/g, '...').replace(/•/g, '-')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
  }
  const esc = s => win(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  /* Largura aproximada da Helvetica (unidades de 1/1000 em). */
  function textW(s, size, bold) {
    let w = 0;
    for (const ch of win(s)) {
      if ("ilj.,:;!|' ".includes(ch)) w += 278;
      else if ('mwMW'.includes(ch)) w += 889;
      else if (ch >= 'A' && ch <= 'Z') w += 667;
      else if (ch >= '0' && ch <= '9') w += 556;
      else if ('-()[]'.includes(ch)) w += 333;
      else w += 500;
    }
    return w * size / 1000 * (bold ? 1.04 : 1);
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const keyOf = t => Math.round(t * 1000);

  function generate(input) {
    const sc = input.score, arr = input.arrangement, meta = input.meta || {};
    if (!sc || !arr || !arr.notes || !arr.notes.length) throw new Error('o arranjo ainda não está pronto');
    const order = (input.order && input.order.length)
      ? input.order
      : sc.measures.map((m, mi) => ({ mi, verse: 1 }));
    const lyricsAll = input.lyrics || [];

    /* ---------- monta os compassos na ordem de execução ---------- */
    const notesByMeasure = sc.measures.map(() => []);
    arr.notes.forEach(n => { if (notesByMeasure[n.m]) notesByMeasure[n.m].push(n); });
    const chordsByMeasure = sc.measures.map(() => []);
    (arr.chords || []).forEach(c => { if (chordsByMeasure[c.m]) chordsByMeasure[c.m].push(c); });
    const lyricsByMeasure = sc.measures.map(() => []);
    lyricsAll.forEach(ly => { if (lyricsByMeasure[ly.m]) lyricsByMeasure[ly.m].push(ly); });

    const prio = n => (n.role === 'melody' || n.role === 'solo') ? 0 : n.role === 'bass' ? 1 : 2;
    const measures = [];
    for (const entry of order) {
      const mi = typeof entry === 'object' ? entry.mi : entry;
      const verse = (typeof entry === 'object' && entry.verse) || 1;
      const m = sc.measures[mi];
      if (!m) continue;
      /* Uma casa por corda em cada instante: se o acompanhamento cair
         na mesma corda/tempo do soprano ou do baixo, vale a voz mais
         importante (é o que dá para tocar e ler). */
      const byStringTime = new Map();
      for (const n of notesByMeasure[mi]) {
        const off = n.t - m.start;
        if (off < -EPS || off >= m.len - EPS) continue;
        const k = keyOf(off) + '|' + n.s;
        const old = byStringTime.get(k);
        if (!old || prio(n) < prio(old)) byStringTime.set(k, n);
      }
      const notes = [...byStringTime.values()]
        .map(n => ({ off: Math.max(0, n.t - m.start), s: n.s, f: n.f, role: n.role }))
        .sort((a, b) => a.off - b.off || a.s - b.s);
      const chordByTime = new Map();
      for (const c of chordsByMeasure[mi]) {
        const off = c.t - m.start;
        if (off < -EPS || off >= m.len - EPS) continue;
        const k = keyOf(off);
        if (!chordByTime.has(k)) chordByTime.set(k, { off: Math.max(0, off), name: c.name || c.sound || '' });
      }
      const chords = [...chordByTime.values()].filter(c => c.name).sort((a, b) => a.off - b.off);
      /* Letra da passagem: verso atual; sem letra própria, repete o 1º
         (mesma regra da letra rolando na tela). */
      const lyricByTime = new Map();
      for (const ly of lyricsByMeasure[mi]) {
        const off = ly.t - m.start;
        if (off < -EPS || off >= m.len - EPS) continue;
        const k = keyOf(off);
        if (!lyricByTime.has(k)) lyricByTime.set(k, []);
        lyricByTime.get(k).push(ly);
      }
      const lyrics = [];
      for (const list of lyricByTime.values()) {
        const ly = list.find(x => x.verse === verse) || (verse !== 1 ? list.find(x => x.verse === 1) : null);
        if (ly && ly.text) lyrics.push({
          off: Math.max(0, ly.t - m.start),
          text: ly.text + ((ly.syl === 'begin' || ly.syl === 'middle') ? '-' : '')
        });
      }
      lyrics.sort((a, b) => a.off - b.off);

      /* Colunas = instantes com nota, acorde ou sílaba. A largura segue
         a duração até o próximo instante, com mínimo para a sílaba e o
         acorde caberem sem encostar no vizinho. */
      const times = new Set([0]);
      notes.forEach(n => times.add(keyOf(n.off)));
      chords.forEach(c => times.add(keyOf(c.off)));
      lyrics.forEach(l => times.add(keyOf(l.off)));
      const cols = [...times].map(k => k / 1000).filter(t => t < m.len - EPS).sort((a, b) => a - b)
        .map(t => ({ t, w: 24 }));
      if (!cols.length) cols.push({ t: 0, w: 36 });
      cols.forEach((col, i) => {
        const dur = Math.max(0.125, (i + 1 < cols.length ? cols[i + 1].t : m.len) - col.t);
        col.w = clamp(15 + 24 * Math.sqrt(dur), 23, 58);
        const ly = lyrics.find(l => keyOf(l.off) === keyOf(col.t));
        if (ly) col.w = Math.max(col.w, textW(ly.text, 10.5, false) + 9);
        const ch = chords.find(c => keyOf(c.off) === keyOf(col.t));
        if (ch) col.w = Math.max(col.w, textW(ch.name, 12, true) + 8);
      });
      measures.push({ mi, number: m.number, len: m.len, notes, chords, lyrics, cols });
    }
    if (!measures.length) throw new Error('nenhum compasso para imprimir');

    /* ---------- sistemas (linhas da tablatura) ---------- */
    const PW = 595, PH = 842, MX = 42;
    const LABEL_W = 26;                       // nomes das cordas à esquerda
    const TAB_X = MX + LABEL_W, TAB_W = PW - MX - TAB_X;
    const SEG_PAD = 26;                       // respiro nas bordas do compasso
    /* Compasso largo demais é partido entre colunas; a barra final só
       aparece no pedaço que termina o compasso de verdade. */
    const segments = [];
    for (const ms of measures) {
      let chunk = [], chunkW = 0;
      const flush = endBar => {
        if (!chunk.length) return;
        segments.push({ ms, cols: chunk, w: SEG_PAD + chunkW, endBar });
        chunk = []; chunkW = 0;
      };
      for (const col of ms.cols) {
        if (chunk.length && SEG_PAD + chunkW + col.w > TAB_W) flush(false);
        chunk.push(col); chunkW += col.w;
      }
      flush(true);
    }
    const systems = [];
    let cur = [], curW = 0;
    for (const seg of segments) {
      if (cur.length && curW + seg.w > TAB_W) { systems.push(cur); cur = []; curW = 0; }
      cur.push(seg); curW += seg.w;
      /* pedaço de compasso partido ocupa a linha sozinho, para não
         confundir onde o compasso continua */
      if (!seg.endBar) { systems.push(cur); cur = []; curW = 0; }
    }
    if (cur.length) systems.push(cur);

    /* ---------- desenho ---------- */
    const pages = [[]];
    const line = (c, x1, y1, x2, y2, w, gray) => c.push(
      `${gray == null ? 0 : gray} G ${w || 0.7} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
    const rect = (c, x, y, w, h, gray, strokeGray) => c.push(
      `${gray} g ${strokeGray == null ? gray : strokeGray} G 0.7 w ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${strokeGray == null ? 'f' : 'B'}`);
    const text = (c, s, x, y, size, bold, align, gray) => {
      const w = textW(s, size, bold);
      const tx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      c.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${gray || 0} g ${tx.toFixed(1)} ${y.toFixed(1)} Td (${esc(s)}) Tj ET`);
    };
    const fitSize = (s, maxW, start, bold) => {
      let size = start;
      while (size > 9 && textW(s, size, bold) > maxW) size -= 0.5;
      return size;
    };

    const hasBass = arr.notes.some(n => n.role === 'bass');
    const hasInner = arr.notes.some(n => n.role !== 'melody' && n.role !== 'solo' && n.role !== 'bass');

    /* Cabeçalho da primeira página */
    const head = pages[0];
    const title = (meta.number ? 'Hino ' + String(meta.number).padStart(3, '0') + ' - ' : '') +
      (meta.title || 'Sem título');
    text(head, title, PW / 2, PH - 50, fitSize(title, PW - MX * 2, 19, true), true, 'center');
    if (meta.author) text(head, meta.author, PW / 2, PH - 68, 10.5, false, 'center', 0.25);
    const metaLine = [
      meta.keyLabel ? 'Tom: ' + meta.keyLabel : '',
      arr.capo ? 'Capotraste na casa ' + arr.capo : 'Sem capotraste',
      meta.modeLabel || '',
      meta.verseLabel || ''
    ].filter(Boolean).join('  ·  ');
    text(head, metaLine, PW / 2, PH - 86, fitSize(metaLine, PW - MX * 2, 10.5, true), true, 'center');

    /* Legenda de leitura (primeira página) */
    let ly = PH - 112;
    text(head, 'Como ler:', MX, ly, 10.5, true, 'left');
    text(head, 'linha de cima = 1a corda (mizinha) · linha de baixo = 6a corda (Mi grave)' +
      (arr.capo ? ' · casas contadas a partir do capotraste' : ''),
      MX + 58, ly, 9.5, false, 'left', 0.2);
    ly -= 20;
    const sample = (x, label, kind) => {
      const yy = ly + 3.5;
      if (kind === 'bass') { rect(head, x - 7, yy - 6, 14, 13, 0); text(head, '3', x, yy - 3.5, 10.5, true, 'center', 1); }
      else {
        rect(head, x - 7, yy - 6, 14, 13, 1, 0.75);
        text(head, kind === 'inner' ? '2' : '5', x, yy - 3.5, 10.5, kind !== 'inner', 'center', kind === 'inner' ? 0.42 : 0);
      }
      text(head, label, x + 12, ly, 9.5, false, 'left', 0.2);
      return x + 12 + textW(label, 9.5, false) + 22;
    };
    let sx = MX + 7;
    sx = sample(sx, 'soprano (melodia)', 'melody');
    if (hasBass) sx = sample(sx, 'baixo', 'bass');
    if (hasInner) sx = sample(sx, 'acompanhamento', 'inner');
    if (arr.capo) {
      ly -= 17;
      text(head, 'Os acordes acima da tablatura são as formas tocadas com o capotraste (o som sobe ' +
        arr.capo + (arr.capo > 1 ? ' semitons).' : ' semitom).'), MX, ly, 9.5, false, 'left', 0.2);
    }

    const SYS_H = 128, GAP = 12.5;
    let top = ly - 30;
    const newPage = () => { pages.push([]); top = PH - 58; };

    systems.forEach((sys, sysIdx) => {
      if (top - 116 < 58) newPage();
      const c = pages[pages.length - 1];
      const natural = sys.reduce((a, s) => a + s.w, 0);
      const last = sysIdx === systems.length - 1;
      const scale = clamp(TAB_W / natural, 1, last ? 1.06 : 1.18);
      const tabTop = top - 34, tabBot = tabTop - GAP * 5;
      /* nomes das cordas e linhas */
      const names = ['E', 'B', 'G', 'D', 'A', 'E'];
      for (let i = 0; i < 6; i++) {
        const yy = tabTop - i * GAP;
        text(c, names[i], TAB_X - 9, yy - 3, 8.5, true, 'right', 0.35);
        line(c, TAB_X, yy, TAB_X + natural * scale, yy, 0.6, 0.45);
      }
      line(c, TAB_X, tabTop, TAB_X, tabBot, 1.4, 0);
      let x = TAB_X;
      sys.forEach((seg, segIdx) => {
        const segW = seg.w * scale, segEnd = x + segW;
        const colX = new Map();
        let cx = x + 14 * scale;
        for (const col of seg.cols) { colX.set(keyOf(col.t), cx); cx += col.w * scale; }
        const X = off => {
          const exact = colX.get(keyOf(off));
          if (exact != null) return exact;
          /* instante sem coluna própria (não deveria acontecer): interpola */
          let px = x + 14 * scale;
          for (const col of seg.cols) { if (col.t >= off) break; px += col.w * scale; }
          return px;
        };
        const inSeg = off => seg.cols.some(col => keyOf(col.t) === keyOf(off));
        if (segIdx === 0 || seg.cols[0] === seg.ms.cols[0])
          text(c, String(seg.ms.number), x + 2, top - 8, 7.5, false, 'left', 0.55);
        for (const ch of seg.ms.chords) {
          if (!inSeg(ch.off)) continue;
          const half = textW(ch.name, 12, true) / 2;
          text(c, ch.name, clamp(X(ch.off), x + half + 2, segEnd - half - 2), top - 16, 12, true, 'center');
        }
        for (const n of seg.ms.notes) {
          if (!inSeg(n.off)) continue;
          const px = X(n.off), py = tabTop - n.s * GAP, label = String(n.f);
          const bw = label.length > 1 ? 16 : 11;
          if (n.role === 'bass') {
            rect(c, px - bw / 2 - 1, py - 6.5, bw + 2, 13, 0);
            text(c, label, px, py - 3.8, 11, true, 'center', 1);
          } else if (n.role === 'melody' || n.role === 'solo') {
            rect(c, px - bw / 2, py - 6, bw, 12, 1);
            text(c, label, px, py - 3.8, 11, true, 'center', 0);
          } else {
            rect(c, px - bw / 2, py - 6, bw, 12, 1);
            text(c, label, px, py - 3.8, 10.5, false, 'center', 0.42);
          }
        }
        for (const l of seg.ms.lyrics) {
          if (!inSeg(l.off)) continue;
          text(c, l.text, X(l.off), tabBot - 20, 10.5, false, 'center', 0.1);
        }
        /* barra do compasso (dupla no fim do hino) */
        const isFinal = seg.endBar && sysIdx === systems.length - 1 && segIdx === sys.length - 1;
        if (seg.endBar) {
          line(c, segEnd, tabTop, segEnd, tabBot, isFinal ? 2.2 : 0.9, 0);
          if (isFinal) line(c, segEnd - 4, tabTop, segEnd - 4, tabBot, 0.8, 0);
        } else {
          /* continuação do mesmo compasso na linha seguinte */
          for (let yy = tabTop; yy >= tabBot; yy -= 7) line(c, segEnd, yy, segEnd, Math.max(tabBot, yy - 3.5), 0.8, 0.4);
        }
        x = segEnd;
      });
      top -= SYS_H;
    });

    pages.forEach((c, i) => {
      text(c, 'Violão 3D CCB - @FingerstyleCCB', MX, 34, 8.5, false, 'left', 0.35);
      text(c, 'página ' + (i + 1) + ' de ' + pages.length, PW - MX, 34, 8.5, false, 'right', 0.35);
    });

    /* ---------- monta o arquivo PDF ---------- */
    const objs = [];
    const addObj = body => { objs.push(body); return objs.length; };
    const font1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const font2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const pageIds = [];
    for (const c of pages) {
      const stream = c.join('\n');
      const contentId = addObj('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      pageIds.push(addObj('<< /Type /Page /Parent PAGES /MediaBox [0 0 ' + PW + ' ' + PH + '] ' +
        '/Resources << /Font << /F1 ' + font1 + ' 0 R /F2 ' + font2 + ' 0 R >> >> /Contents ' + contentId + ' 0 R >>'));
    }
    const pagesId = addObj('<< /Type /Pages /Kids [' + pageIds.map(id => id + ' 0 R').join(' ') +
      '] /Count ' + pageIds.length + ' >>');
    const catalogId = addObj('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
    const infoId = addObj('<< /Title (' + esc(title + ' - tablatura') + ') /Author (' +
      esc(meta.author || 'Violão 3D CCB') + ') /Creator (Violao 3D CCB) >>');
    for (const id of pageIds) objs[id - 1] = objs[id - 1].replace('PAGES', pagesId + ' 0 R');

    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objs.forEach((body, i) => {
      offsets.push(pdf.length);
      pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n';
    });
    const xref = pdf.length;
    pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    for (const off of offsets) pdf += String(off).padStart(10, '0') + ' 00000 n \n';
    pdf += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalogId + ' 0 R /Info ' + infoId +
      ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xFF;
    return new Blob([bytes], { type: 'application/pdf' });
  }

  DH.pdf = { generate };
})(typeof window !== 'undefined' ? window : globalThis);
