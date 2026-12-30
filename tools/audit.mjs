#!/usr/bin/env node
/* Violão 3D CCB — auditoria musical dos 480 hinos × 5 modos (Node, sem dependências).
 *
 * Como rodar (da raiz do repositório ou de qualquer lugar):
 *   node ~/workspace/violao-3d-repo/tools/audit.mjs
 * Opções: --out=<arquivo.json>  --hinos=<pasta>  --quiet
 * Saída: resumo legível no stdout, progresso no stderr e o relatório completo
 * em tools/audit-report.json (ao lado deste arquivo). Código de saída 1 se
 * houver exceção de arranjo, violação de nota ou erro de catálogo.
 *
 * Reproduz o app (js/app.js do Soprano e Acordes):
 *   sc    = DH.mxl.parseScore(DH.xml.loadMusicXML(buf))
 *   lines = DH.mxl.extractVoices(sc)
 *   order = DH.mxl.unroll(sc, { verseMode: 'one' })
 *   har   = DH.harmony.analyze(sc, lines)
 *   capo  = DH.harmony.chooseCapo(acordes transpostos 0, min/max de lines.S).capo
 *   arr   = DH.arrange.build(sc, lines, har, { mode, capo, transpose: 0 })
 *
 * Semântica das notas do arranjo (conferida em arrange.js/fingering.js/guitar.js):
 *   n.s  corda 0..5 (0 = 1ª corda, mi agudo; 5 = 6ª corda, mi grave)
 *   n.f  casa RELATIVA ao capotraste (0 = corda solta / presa só pelo capo)
 *   n.p  altura MIDI SONORA; n.sp = n.p - capo (domínio do violão sem capo)
 *   afinação padrão OPEN = [64, 59, 55, 50, 45, 40]
 *   => n.p === OPEN[n.s] + n.f + capo   e   casa absoluta = capo + n.f
 *      (fingering.js chama DH.guitar.positions(p - capo); guitar.js limita
 *       f <= MAXFRET=19 RELATIVO, sem descontar o capo — por isso a casa
 *       absoluta capo+f é conferida aqui contra a região desenhada, <= 19.)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(TOOLS_DIR, '..');
const SOPRANO = path.resolve(REPO, '..', 'soprano-acordes-repo');
const MODULES = ['xml', 'mxl', 'harmony', 'guitar', 'fingering', 'arrange'];
const MODES = ['sacordes', 'sacordes_suave', 'simple', 'soponly', 'full'];
const OPEN = [64, 59, 55, 50, 45, 40];
const MAX_ABS_FRET = 19;

const args = process.argv.slice(2);
const opt = (name) => { const a = args.find(x => x.startsWith('--' + name + '=')); return a ? a.slice(name.length + 3) : null; };
const QUIET = args.includes('--quiet');
const OUT = opt('out') ? path.resolve(opt('out')) : path.join(TOOLS_DIR, 'audit-report.json');

/* ---------- módulos: usa os do destino; copia da base se faltarem ---------- */
const moduleSources = {};
for (const m of MODULES) {
  const dest = path.join(REPO, 'js', m + '.js');
  const base = path.join(SOPRANO, 'js', m + '.js');
  if (!fs.existsSync(dest) && fs.existsSync(base)) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(base, dest);
    moduleSources[m] = 'copiado da base (soprano-acordes-repo)';
  } else {
    moduleSources[m] = fs.existsSync(dest) ? 'violao-3d-repo/js' : 'AUSENTE';
  }
  if (!fs.existsSync(dest)) { console.error(`Módulo ausente: ${dest} (e sem base em ${base})`); process.exit(2); }
  vm.runInThisContext(fs.readFileSync(dest, 'utf8'), { filename: dest });
}
const DH = globalThis.DH;
if (!DH || !DH.xml || !DH.mxl || !DH.harmony || !DH.guitar || !DH.fingering || !DH.arrange) {
  console.error('Motor DH incompleto após carregar os módulos.'); process.exit(2);
}
if (JSON.stringify(DH.guitar.OPEN) !== JSON.stringify(OPEN)) {
  console.error(`Afinação inesperada no motor: ${DH.guitar.OPEN} (esperado ${OPEN})`); process.exit(2);
}

/* ---------- hinos: destino se já copiados, senão a base ---------- */
function pickHinosDir() {
  const forced = opt('hinos');
  if (forced) return path.resolve(forced);
  for (const d of [path.join(REPO, 'hinos'), path.join(SOPRANO, 'hinos')]) {
    if (fs.existsSync(path.join(d, 'index.json')) && fs.existsSync(path.join(d, '001.mxl'))) return d;
  }
  return path.join(REPO, 'hinos');
}
const HINOS = pickHinosDir();
const indexPath = path.join(HINOS, 'index.json');
const catalog = JSON.parse(fs.readFileSync(indexPath, 'utf8'));

const normTitle = s => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ');
const looseTitle = s => normTitle(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ---------- estruturas do relatório ---------- */
const report = {
  generatedAt: new Date().toISOString(),
  tool: 'tools/audit.mjs',
  sources: { repo: REPO, modules: moduleSources, hinosDir: HINOS, index: indexPath },
  modes: MODES,
  semantics: {
    openTuning: OPEN, stringIndex: '0=1ª corda (mi agudo) … 5=6ª corda (mi grave)',
    fret: 'n.f é relativo ao capotraste (0 = solta/presa pelo capo); casa absoluta = capo + n.f',
    pitch: 'n.p é MIDI sonoro; n.sp = n.p - capo; esperado n.p = OPEN[n.s] + n.f + capo',
    maxAbsoluteFret: MAX_ABS_FRET,
    adapted: 'info.adapted = notas cuja altura mudou na digitação (alternativa de oitava); info.adaptedNotes = notas marcadas adapted no arranjo (inclui melodia ajustada de oitava antes da digitação); info.dropped = notas omitidas',
  },
  catalog: { entries: catalog.length, errors: [], titleExactMatches: 0, titleLooseMatches: 0, titleMismatches: [], authorMismatches: [] },
  summary: null,
  failures: [],       // exceções (hino/modo/fase)
  violations: [],     // notas fora da regra, uma a uma
  warnings: [],       // ex.: duas notas na mesma corda no mesmo instante
  perHymn: [],
};

/* integridade do catálogo */
{
  const seen = new Set();
  catalog.forEach((h, i) => {
    if (h.n !== i + 1) report.catalog.errors.push(`posição ${i}: n=${h.n}, esperado ${i + 1}`);
    if (seen.has(h.n)) report.catalog.errors.push(`n duplicado: ${h.n}`);
    seen.add(h.n);
    const expectedFile = String(h.n).padStart(3, '0') + '.mxl';
    if (h.file !== expectedFile) report.catalog.errors.push(`hino ${h.n}: file=${h.file}, esperado ${expectedFile}`);
    if (!fs.existsSync(path.join(HINOS, h.file))) report.catalog.errors.push(`hino ${h.n}: arquivo ausente ${h.file}`);
    if (!normTitle(h.title)) report.catalog.errors.push(`hino ${h.n}: título vazio no index.json`);
  });
  if (catalog.length !== 480) report.catalog.errors.push(`catálogo com ${catalog.length} entradas, esperado 480`);
}

const blankModeStats = () => ({
  arrangementsOk: 0, arrangementsFailed: 0, notes: 0, roles: {},
  adapted: 0, adaptedNotes: 0, dropped: 0,
  hymnsWithAdaptedNotes: 0, hymnsWithDropped: 0, maxDroppedInOneHymn: 0,
  maxAbsoluteFret: 0, maxRelativeFret: 0, minPitch: Infinity, maxPitch: -Infinity,
  melodyNotes: 0, melodyOctaveShifted: 0, melodyCountMismatches: [],
  violations: 0,
});
const perMode = Object.fromEntries(MODES.map(m => [m, blankModeStats()]));
const capoDist = {};
const absFretHist = {};
const hymnsWithoutLyrics = [];
let totalNotes = 0, arrangementsOk = 0, arrangementsFailed = 0;
let lyricEventsTotal = 0, suaveFullIdentical = 0, suaveFullDifferent = [];
const t0 = Date.now();

const noteBrief = n => ({ id: n.id, t: n.t, d: n.d, p: n.p, sp: n.sp, s: n.s, f: n.f, fin: n.fin, pos: n.pos, role: n.role, m: n.m });

for (const h of catalog) {
  const entry = {
    n: h.n, file: h.file, title: h.title, author: h.author || '',
    scTitle: null, scComposer: null, titleMatch: null, authorMatch: null,
    capo: null, sopranoNotes: null, sopranoMin: null, sopranoMax: null,
    measures: null, orderLength: null, lyricEvents: null, lyricVerses: null,
    modes: {},
  };
  report.perHymn.push(entry);
  let sc, lines, har, capo;
  try {
    const buf = fs.readFileSync(path.join(HINOS, h.file));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    sc = DH.mxl.parseScore(DH.xml.loadMusicXML(ab));
    lines = DH.mxl.extractVoices(sc);
    const order = DH.mxl.unroll(sc, { verseMode: 'one' });
    har = DH.harmony.analyze(sc, lines);
    if (!lines.S.length) throw new Error('lines.S vazio (sem melodia/soprano)');
    const mel = lines.S.map(x => x.p); // transposição 0, como no app
    const chords0 = har.chords.map(c => Object.assign({}, c, { root: ((c.root % 12) + 12) % 12 }));
    capo = DH.harmony.chooseCapo(chords0, Math.min(...mel), Math.max(...mel)).capo;

    entry.scTitle = sc.title; entry.scComposer = sc.composer;
    entry.titleMatch = normTitle(sc.title) === normTitle(h.title) ? 'exact'
      : (looseTitle(sc.title) === looseTitle(h.title) ? 'loose' : 'mismatch');
    if (entry.titleMatch === 'exact') report.catalog.titleExactMatches++;
    else if (entry.titleMatch === 'loose') { report.catalog.titleLooseMatches++; report.catalog.titleMismatches.push({ n: h.n, index: h.title, mxl: sc.title, kind: 'só pontuação/acentos/caixa' }); }
    else report.catalog.titleMismatches.push({ n: h.n, index: h.title, mxl: sc.title, kind: 'título diferente' });
    entry.authorMatch = normTitle(sc.composer) === normTitle(h.author);
    if (!entry.authorMatch) report.catalog.authorMismatches.push({ n: h.n, index: h.author || '', mxl: sc.composer || '' });

    entry.capo = capo;
    entry.sopranoNotes = lines.S.length;
    entry.sopranoMin = Math.min(...mel); entry.sopranoMax = Math.max(...mel);
    entry.measures = sc.measures.length;
    entry.orderLength = order.length;
    if (!order.length) report.warnings.push({ hymn: h.n, type: 'unroll-vazio', detail: "DH.mxl.unroll(sc,{verseMode:'one'}) devolveu []" });
    for (const o of order) if (!(o.mi >= 0 && o.mi < sc.measures.length)) {
      report.warnings.push({ hymn: h.n, type: 'unroll-fora-do-intervalo', detail: `mi=${o.mi} com ${sc.measures.length} compassos` });
    }
    const lyr = DH.mxl.lyricEvents(sc);
    entry.lyricEvents = lyr.length;
    entry.lyricVerses = [...new Set(lyr.map(x => x.verse))].sort((a, b) => a - b);
    lyricEventsTotal += lyr.length;
    if (!lyr.length) hymnsWithoutLyrics.push(h.n);
    capoDist[capo] = (capoDist[capo] || 0) + 1;
  } catch (e) {
    report.failures.push({ hymn: h.n, mode: null, phase: 'parse/analyze/capo', error: String(e && e.message || e), stack: String(e && e.stack || '').split('\n').slice(0, 4).join('\n') });
    arrangementsFailed += MODES.length;
    for (const m of MODES) { perMode[m].arrangementsFailed++; entry.modes[m] = { error: 'não montado: falha anterior' }; }
    continue;
  }

  let suaveSig = null, fullSig = null;
  for (const mode of MODES) {
    const st = perMode[mode];
    let arr;
    try {
      arr = DH.arrange.build(sc, lines, har, { mode, capo, transpose: 0 });
    } catch (e) {
      arrangementsFailed++; st.arrangementsFailed++;
      report.failures.push({ hymn: h.n, mode, phase: 'arrange.build', error: String(e && e.message || e), stack: String(e && e.stack || '').split('\n').slice(0, 4).join('\n') });
      entry.modes[mode] = { error: String(e && e.message || e) };
      continue;
    }
    arrangementsOk++; st.arrangementsOk++;
    const notes = arr.notes || [];
    const mStats = {
      notes: notes.length, roles: {},
      adapted: arr.info?.adapted ?? null, adaptedNotes: arr.info?.adaptedNotes ?? null, dropped: arr.info?.dropped ?? null,
      maxAbsoluteFret: 0, maxRelativeFret: 0, violations: 0,
    };
    entry.modes[mode] = mStats;
    if (arr.capo !== capo) report.violations.push({ hymn: h.n, mode, type: 'capo-divergente', detail: `arr.capo=${arr.capo}, esperado ${capo}` });
    if (!notes.length) report.violations.push({ hymn: h.n, mode, type: 'arranjo-sem-notas', detail: 'arr.notes vazio' });

    const seenStringTime = new Map();
    let melodyCount = 0;
    for (const n of notes) {
      totalNotes++; st.notes++;
      mStats.roles[n.role] = (mStats.roles[n.role] || 0) + 1;
      st.roles[n.role] = (st.roles[n.role] || 0) + 1;
      const bad = (type, detail) => { mStats.violations++; st.violations++; report.violations.push({ hymn: h.n, mode, type, note: noteBrief(n), capo, detail }); };

      if (n.s === undefined || n.s === null || n.f === undefined || n.f === null) { bad('sem-corda-ou-casa', `s=${n.s} f=${n.f}`); continue; }
      if (!Number.isInteger(n.s) || n.s < 0 || n.s > 5) bad('corda-fora-de-0..5', `s=${n.s}`);
      if (!Number.isInteger(n.f) || n.f < 0) bad('casa-negativa-ou-nao-inteira', `f=${n.f}`);
      const abs = capo + n.f;
      if (abs > MAX_ABS_FRET) bad('casa-absoluta-acima-de-19', `capo ${capo} + f ${n.f} = ${abs} > ${MAX_ABS_FRET} (fora do braço desenhado)`);
      if (Number.isInteger(n.s) && n.s >= 0 && n.s <= 5) {
        const expectedP = OPEN[n.s] + n.f + capo;
        if (n.p !== expectedP) bad('altura-incoerente', `p=${n.p}, esperado OPEN[${n.s}]=${OPEN[n.s]} + f ${n.f} + capo ${capo} = ${expectedP}`);
      }
      if (n.sp !== n.p - capo) bad('sp-incoerente', `sp=${n.sp}, esperado p-capo=${n.p - capo}`);
      if (!Number.isFinite(n.t) || n.t < 0) bad('tempo-invalido', `t=${n.t}`);
      if (!Number.isFinite(n.d) || n.d <= 0) bad('duracao-invalida', `d=${n.d}`);
      if (!(n.m >= 0 && n.m < sc.measures.length)) bad('compasso-fora-do-intervalo', `m=${n.m}, compassos=${sc.measures.length}`);
      if (!Number.isInteger(n.fin) || n.fin < 0 || n.fin > 4) bad('dedo-fora-de-0..4', `fin=${n.fin}`);
      else if (n.f === 0 && n.fin !== 0) bad('dedo-em-corda-solta', `f=0 mas fin=${n.fin}`);
      else if (n.f > 0 && n.fin === 0) bad('casa-pressionada-sem-dedo', `f=${n.f} mas fin=0`);

      if (abs > mStats.maxAbsoluteFret) mStats.maxAbsoluteFret = abs;
      if (n.f > mStats.maxRelativeFret) mStats.maxRelativeFret = n.f;
      if (abs > st.maxAbsoluteFret) st.maxAbsoluteFret = abs;
      if (n.f > st.maxRelativeFret) st.maxRelativeFret = n.f;
      absFretHist[abs] = (absFretHist[abs] || 0) + 1;
      if (n.p < st.minPitch) st.minPitch = n.p;
      if (n.p > st.maxPitch) st.maxPitch = n.p;

      const key = n.t.toFixed(3) + '|' + n.s;
      if (seenStringTime.has(key)) {
        report.warnings.push({ hymn: h.n, mode, type: 'mesma-corda-mesmo-instante', detail: `t=${n.t} corda=${n.s}: notas id ${seenStringTime.get(key)} e ${n.id} (p=${n.p}, f=${n.f})` });
      } else seenStringTime.set(key, n.id);

      if (n.role === 'melody') {
        melodyCount++; st.melodyNotes++;
        // melodia é adicionada primeiro, na ordem de lines.S: id < nº de notas do soprano
        const orig = lines.S[n.id];
        if (orig && n.p !== orig.p) st.melodyOctaveShifted++;
      }
    }
    if (melodyCount !== lines.S.length) st.melodyCountMismatches.push({ hymn: h.n, melodyNotes: melodyCount, sopranoNotes: lines.S.length });

    st.adapted += arr.info?.adapted || 0;
    st.adaptedNotes += arr.info?.adaptedNotes || 0;
    st.dropped += arr.info?.dropped || 0;
    if ((arr.info?.adaptedNotes || 0) > 0) st.hymnsWithAdaptedNotes++;
    if ((arr.info?.dropped || 0) > 0) { st.hymnsWithDropped++; st.maxDroppedInOneHymn = Math.max(st.maxDroppedInOneHymn, arr.info.dropped); }

    const sig = notes.map(n => `${n.t}|${n.p}|${n.s}|${n.f}|${n.role}`).join(';');
    if (mode === 'sacordes_suave') suaveSig = sig;
    if (mode === 'full') fullSig = sig;
  }
  if (suaveSig !== null && fullSig !== null) {
    if (suaveSig === fullSig) suaveFullIdentical++;
    else suaveFullDifferent.push(h.n);
  }
  if (!QUIET && h.n % 40 === 0) console.error(`… ${h.n}/${catalog.length} hinos (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

/* ---------- resumo ---------- */
const violationsByType = {};
for (const v of report.violations) violationsByType[v.type] = (violationsByType[v.type] || 0) + 1;
const warningsByType = {};
for (const w of report.warnings) warningsByType[w.type] = (warningsByType[w.type] || 0) + 1;
const maxAbsOverall = Math.max(0, ...MODES.map(m => perMode[m].maxAbsoluteFret));
const hymnsAtMaxAbs = report.perHymn
  .filter(e => MODES.some(m => e.modes[m] && e.modes[m].maxAbsoluteFret === maxAbsOverall))
  .map(e => e.n);

report.summary = {
  hymns: catalog.length,
  arrangementsAttempted: catalog.length * MODES.length,
  arrangementsOk, arrangementsFailed,
  totalNotes,
  notesPerMode: Object.fromEntries(MODES.map(m => [m, perMode[m].notes])),
  perMode: Object.fromEntries(MODES.map(m => [m, {
    ...perMode[m],
    minPitch: perMode[m].minPitch === Infinity ? null : perMode[m].minPitch,
    maxPitch: perMode[m].maxPitch === -Infinity ? null : perMode[m].maxPitch,
  }])),
  capoDistribution: Object.fromEntries(Object.entries(capoDist).sort((a, b) => a[0] - b[0])),
  maxAbsoluteFret: maxAbsOverall,
  hymnsAtMaxAbsoluteFret: hymnsAtMaxAbs,
  absoluteFretHistogram: Object.fromEntries(Object.entries(absFretHist).sort((a, b) => a[0] - b[0])),
  hymnsWithoutLyrics,
  lyricEventsTotal,
  suaveVsFull: { identicalArrangements: suaveFullIdentical, differentHymns: suaveFullDifferent },
  violationsTotal: report.violations.length,
  violationsByType,
  warningsTotal: report.warnings.length,
  warningsByType,
  failuresTotal: report.failures.length,
  elapsedSeconds: Math.round((Date.now() - t0) / 100) / 10,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');

/* ---------- resumo legível ---------- */
const S = report.summary;
console.log('=== Auditoria musical — Violão 3D CCB (480 hinos × 5 modos) ===');
console.log(`Motor: ${Object.entries(moduleSources).map(([k, v]) => `${k} (${v})`).join(', ')}`);
console.log(`Hinos: ${HINOS}`);
console.log(`Arranjos: ${S.arrangementsOk}/${S.arrangementsAttempted} ok, ${S.arrangementsFailed} com falha (exceção) — ${S.elapsedSeconds}s`);
console.log(`Notas no total: ${S.totalNotes}`);
for (const m of MODES) {
  const p = S.perMode[m];
  console.log(`  ${m.padEnd(15)} notas=${String(p.notes).padStart(6)}  papéis=${JSON.stringify(p.roles)}  adaptadas(info.adapted)=${p.adapted}  marcadas(adaptedNotes)=${p.adaptedNotes} em ${p.hymnsWithAdaptedNotes} hinos  omitidas(dropped)=${p.dropped} em ${p.hymnsWithDropped} hinos (máx ${p.maxDroppedInOneHymn}/hino)  casaAbsMáx=${p.maxAbsoluteFret}  casaRelMáx=${p.maxRelativeFret}  p=${p.minPitch}..${p.maxPitch}  melodia=${p.melodyNotes} (oitava mudada: ${p.melodyOctaveShifted}; contagem≠soprano em ${p.melodyCountMismatches.length} hinos)  violações=${p.violations}`);
}
console.log(`Capotraste automático (distribuição por hino): ${JSON.stringify(S.capoDistribution)}`);
console.log(`Casa absoluta máxima: ${S.maxAbsoluteFret} (hinos: ${hymnsAtMaxAbs.join(', ') || '—'})`);
console.log(`Histograma de casa absoluta (todas as notas): ${JSON.stringify(S.absoluteFretHistogram)}`);
console.log(`Letra: ${S.lyricEventsTotal} eventos no total; hinos sem letra: ${hymnsWithoutLyrics.length ? hymnsWithoutLyrics.join(', ') : 'nenhum'}`);
console.log(`Catálogo: ${report.catalog.entries} entradas, erros=${report.catalog.errors.length}` +
  (report.catalog.errors.length ? ' -> ' + report.catalog.errors.join('; ') : '') +
  `; título MXL = index.json exato em ${report.catalog.titleExactMatches}, só pontuação/acentos em ${report.catalog.titleLooseMatches}, diferente em ${report.catalog.titleMismatches.length - report.catalog.titleLooseMatches}` +
  `; autor divergente em ${report.catalog.authorMismatches.length}`);
if (report.catalog.titleMismatches.length) console.log('  Divergências de título: ' + report.catalog.titleMismatches.map(x => `#${x.n} index="${x.index}" mxl="${x.mxl}" (${x.kind})`).join(' | '));
if (report.catalog.authorMismatches.length) console.log('  Divergências de autor: ' + report.catalog.authorMismatches.map(x => `#${x.n} index="${x.index}" mxl="${x.mxl}"`).join(' | '));
console.log(`sacordes_suave × full: arranjos idênticos em ${suaveFullIdentical} hinos; diferentes em ${suaveFullDifferent.length}${suaveFullDifferent.length ? ' (' + suaveFullDifferent.join(', ') + ')' : ''}`);
console.log(`Violações de nota: ${S.violationsTotal} ${JSON.stringify(violationsByType)}`);
for (const v of report.violations.slice(0, 50)) console.log(`  VIOLAÇÃO hino ${v.hymn} ${v.mode} ${v.type}: ${v.detail}${v.note ? ' nota=' + JSON.stringify(v.note) : ''}`);
if (report.violations.length > 50) console.log(`  … e mais ${report.violations.length - 50} violações (todas no JSON)`);
console.log(`Avisos: ${S.warningsTotal} ${JSON.stringify(warningsByType)}`);
for (const w of report.warnings.slice(0, 20)) console.log(`  AVISO hino ${w.hymn}${w.mode ? ' ' + w.mode : ''} ${w.type}: ${w.detail}`);
if (report.warnings.length > 20) console.log(`  … e mais ${report.warnings.length - 20} avisos (todos no JSON)`);
console.log(`Falhas (exceções): ${report.failures.length}`);
for (const f of report.failures) console.log(`  FALHA hino ${f.hymn} modo=${f.mode} fase=${f.phase}: ${f.error}`);
console.log(`Relatório completo: ${OUT}`);

if (report.failures.length || report.violations.length || report.catalog.errors.length) process.exitCode = 1;
