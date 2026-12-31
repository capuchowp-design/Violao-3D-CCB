#!/usr/bin/env node
/* Violão 3D CCB — auditoria do Fingerstyle padronizado (fácil × avançado),
 * 480 hinos × 2 modos, sempre no tom mais fácil (easyKeyFingerstyle).
 * Inclui a correção de digitação de 2026-12-31 (prints de W): janela de mão
 * ≤3 casas entre notas pressionadas simultâneas (4 só exceção auditada),
 * posição do acorde acompanhando a região do soprano (formas móveis) e
 * corda solta primeiro em todas as vozes (salvo corda ocupada ou de outra voz).
 * Rodar: node ~/workspace/violao-3d-repo/tools/audit-fingerstyle.mjs
 * Relatório completo em tools/audit-fingerstyle-report.json.
 * Sai com código 1 se houver colisão, acompanhamento antes do solo, melodia
 * incompleta, abertura >4 casas ou corda solta perdida dentro da voz. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(TOOLS, '..');
for (const m of ['xml', 'mxl', 'harmony', 'guitar', 'fingering', 'arrange'])
  vm.runInThisContext(fs.readFileSync(path.join(REPO, 'js', m + '.js'), 'utf8'), { filename: m + '.js' });
const DH = globalThis.DH;
const mod = (a, n) => ((a % n) + n) % n;
const catalog = JSON.parse(fs.readFileSync(path.join(REPO, 'hinos/index.json'), 'utf8'));
const MODES = ['fs_easy', 'fs_adv'];

const blank = () => ({
  arrangements: 0, notes: 0, melody: 0, bass: 0, inner: 0, innerOffbeat: 0, splits: 0,
  skipped: 0, skippedCollision: 0, skippedSpan: 0, substitutedSpans: 0,
  collisions: 0, accBeforeSolo: 0, melodyMismatch: [], melodyOctaveShifted: 0,
  maxHandSpan: 0, maxFingers: 0, spanViolations: 0,
  spansWithInner: 0, innerStringsPerSpan: {}, spansBothStrings: 0, spansEligibleBoth: 0,
  innerStringChanges: 0, innerRepeats: 0, bassRoot: 0, bassFifth: 0, bassOther: 0,
  forms: {}, formClassSpans: {}, formClassDur: {}, maxShapeFret: 0,
  spanDist: {}, span4Examples: [], distSopranoAcc: {}, distSum: 0, distCount: 0,
  openMissedInVoice: 0, openMissedExamples: [], openOccupied: 0, openCrossVoice: 0, eB5: 0,
  melodyFretDist: {}, melodyOpen: 0, positionNotes: {}, movableSpans: new Set(),
  overlapSpanDist: {},
});
const perMode = Object.fromEntries(MODES.map(m => [m, blank()]));
const trDist = {}, capoDist = {};
const failures = [], otherHymns = new Set(), substitutedHymns = new Set();
const t0 = Date.now();

for (const h of catalog) {
  let sc, lines, har, easy;
  try {
    const buf = fs.readFileSync(path.join(REPO, 'hinos', h.file));
    sc = DH.mxl.parseScore(DH.xml.loadMusicXML(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
    lines = DH.mxl.extractVoices(sc);
    har = DH.harmony.analyze(sc, lines);
    easy = DH.harmony.easyKeyFingerstyle(har, lines);
  } catch (e) { failures.push({ hymn: h.n, phase: 'parse/easy', error: String(e && e.message || e) }); continue; }
  trDist[easy.tr] = (trDist[easy.tr] || 0) + 1;
  capoDist[easy.capo] = (capoDist[easy.capo] || 0) + 1;

  for (const mode of MODES) {
    const st = perMode[mode];
    let arr;
    try { arr = DH.arrange.build(sc, lines, har, { mode, capo: easy.capo, transpose: easy.tr }); }
    catch (e) { failures.push({ hymn: h.n, mode, phase: 'arrange', error: String(e && e.message || e) }); continue; }
    st.arrangements++;
    const notes = arr.notes;
    st.notes += notes.length;
    st.skipped += arr.info.fs.skipped; st.skippedCollision += arr.info.fs.skippedCollision;
    st.skippedSpan += arr.info.fs.skippedSpan; st.substitutedSpans += arr.info.fs.substitutedSpans;
    if (arr.info.fs.substitutedSpans) substitutedHymns.add(h.n);

    for (const sp of arr.chords) {
      st.formClassSpans[sp.cls] = (st.formClassSpans[sp.cls] || 0) + 1;
      st.formClassDur[sp.cls] = (st.formClassDur[sp.cls] || 0) + sp.d;
      if (sp.cls === 'other') otherHymns.add(h.n);
    }
    for (const n of notes) {
      if (n.role === 'melody') {
        st.melodyFretDist[n.f] = (st.melodyFretDist[n.f] || 0) + 1;
        if (n.f === 0) st.melodyOpen++;
        continue;
      }
      st.forms[n.shapeName] = (st.forms[n.shapeName] || 0) + 1;
      st.positionNotes[n.shapeCls] = (st.positionNotes[n.shapeCls] || 0) + 1;
      if (n.shapeCls === 'movable') st.movableSpans.add(h.n + ':' + n.spanIdx);
      st.maxShapeFret = Math.max(st.maxShapeFret, ...n.shapeFrets.split(',').map(Number));
    }

    const mel = notes.filter(n => n.role === 'melody');
    const bass = notes.filter(n => n.role === 'bass');
    const inner = notes.filter(n => n.role === 'inner');
    st.melody += mel.length; st.bass += bass.length; st.inner += inner.length;
    st.innerOffbeat += inner.filter(n => n.offbeat).length;
    st.splits += inner.filter(n => n.split).length;
    if (mel.length !== lines.S.length) st.melodyMismatch.push(h.n);
    mel.forEach((n, i) => { if (lines.S[i] && mod(n.p - lines.S[i].p - easy.tr, 12) !== 0) st.melodyOctaveShifted++; });
    const firstMel = mel.length ? mel[0].t : 0;
    st.accBeforeSolo += notes.filter(n => n.role !== 'melody' && n.t < firstMel - 1e-6).length;

    /* colisões: mesma corda no mesmo instante (ataque) */
    const seen = new Map();
    for (const n of notes) {
      const k = n.t.toFixed(3) + '|' + n.s;
      if (seen.has(k)) st.collisions++; else seen.set(k, n.id);
    }
    /* mão: abertura entre notas pressionadas simultâneas (ataque do
     * acompanhamento + soprano soando), sem exceção; distância soprano×acc */
    for (const n of notes) {
      if (n.role === 'melody') continue;
      const m = mel.find(x => x.t <= n.t + 1e-6 && x.t + x.d > n.t + 1e-6);
      const pressed = [];
      if (n.f > 0) pressed.push({ s: n.s, f: n.f });
      if (m && m.f > 0) pressed.push({ s: m.s, f: m.f });
      if (m && m.f > 0 && n.f > 0) {
        const d = Math.abs(m.f - n.f);
        st.distSopranoAcc[d] = (st.distSopranoAcc[d] || 0) + 1;
        st.distSum += d; st.distCount++;
      }
      if (pressed.length >= 2) {
        const fs2 = pressed.map(x => x.f);
        const span = Math.max(...fs2) - Math.min(...fs2);
        st.spanDist[span] = (st.spanDist[span] || 0) + 1;
        st.maxHandSpan = Math.max(st.maxHandSpan, span);
        if (span === 4 && st.span4Examples.length < 20)
          st.span4Examples.push({ hymn: h.n, t: n.t, role: n.role, shape: n.shapeName, accFret: n.f, melFret: m.f });
        const openS = [n, m].filter(x => x && x.f === 0).map(x => x.s);
        const fingers = DH.fingering.neededFingers(pressed, openS, Math.min(...fs2));
        st.maxFingers = Math.max(st.maxFingers, fingers);
        if (span > 4 || fingers > 4) st.spanViolations++;
      }
      if (m && m.s === n.s) st.collisions++; // ataque na corda da melodia soando
      /* sobreposição: acompanhamento pressionado × soprano pressionado
       * enquanto o acompanhamento segura (hold) */
      if (n.f > 0) for (const mm of mel) {
        if (mm.f === 0 || mm.t >= n.t + n.hold - 1e-6 || mm.t + mm.d <= n.t + 1e-6) continue;
        const d = Math.abs(mm.f - n.f);
        st.overlapSpanDist[d] = (st.overlapSpanDist[d] || 0) + 1;
      }
    }
    /* corda solta primeiro: nota pressionada cuja altura é de corda solta.
     * Dentro da voz e com a corda livre = oportunidade perdida (meta 0);
     * corda ocupada por outra nota soando = exceção justificada; corda
     * solta de outra voz (ex.: baixo Sol em posição móvel × corda Sol) =
     * exceção de voz, contada à parte. */
    for (const n of notes) {
      if (n.f === 0) continue;
      const os = DH.guitar.OPEN.indexOf(n.p - easy.capo);
      if (os < 0 || os === n.s) continue;
      const inVoice = n.role === 'melody' ? true : n.role === 'bass' ? os >= 3 : os <= 3;
      const occupied = notes.some(x => x !== n && x.s === os && x.t <= n.t + 1e-6 && x.t + x.d > n.t + 1e-6);
      if (n.p - easy.capo === 64 && n.s === 1 && n.f === 5 && !occupied) st.eB5++; // Mi casa 5 corda Si com mizinha livre
      if (!inVoice) st.openCrossVoice++;
      else if (occupied) st.openOccupied++;
      else {
        st.openMissedInVoice++;
        if (st.openMissedExamples.length < 20)
          st.openMissedExamples.push({ hymn: h.n, t: n.t, role: n.role, p: n.p, s: n.s + 1, f: n.f, openString: os + 1 });
      }
    }
    /* cordas do acompanhamento por trecho de acorde */
    const bySpan = new Map();
    for (const n of inner) {
      if (!bySpan.has(n.spanIdx)) bySpan.set(n.spanIdx, []);
      bySpan.get(n.spanIdx).push(n);
    }
    for (const [, list] of bySpan) {
      const strings = new Set(list.map(n => n.s));
      st.spansWithInner++;
      st.innerStringsPerSpan[strings.size] = (st.innerStringsPerSpan[strings.size] || 0) + 1;
      if (list.length >= 2) { st.spansEligibleBoth++; if (strings.size >= 2) st.spansBothStrings++; }
    }
    const innerSorted = inner.slice().sort((a, b) => a.t - b.t);
    for (let i = 1; i < innerSorted.length; i++)
      if (innerSorted[i].s === innerSorted[i - 1].s) st.innerRepeats++; else st.innerStringChanges++;
    for (const n of bass) {
      const sp = arr.chords[n.spanIdx];
      const pc = mod(n.p, 12);
      if (pc === sp.root) st.bassRoot++;
      else if (pc === mod(sp.root + 7, 12)) st.bassFifth++;
      else st.bassOther++;
    }
  }
  if (h.n % 80 === 0) console.error(`… ${h.n}/480 (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : 0;
const summary = { hymns: catalog.length, trDist, capoDist, failures,
  hymnsWithOtherForm: [...otherHymns], hymnsWithSubstitution: substitutedHymns.size, modes: {} };
let bad = failures.length + otherHymns.size;
for (const mode of MODES) {
  const st = perMode[mode];
  const totalSpans = Object.values(st.formClassSpans).reduce((a, b) => a + b, 0);
  const totalDur = Object.values(st.formClassDur).reduce((a, b) => a + b, 0);
  const posTotal = Object.values(st.positionNotes).reduce((a, b) => a + b, 0);
  summary.modes[mode] = { ...st,
    movableSpans: st.movableSpans.size,
    positionNotePct: Object.fromEntries(Object.entries(st.positionNotes).map(([k, v]) => [k, pct(v, posTotal)])),
    distSopranoAccMean: st.distCount ? Math.round(100 * st.distSum / st.distCount) / 100 : 0,
    innerOffbeatPct: pct(st.innerOffbeat, st.inner),
    formClassSpanPct: Object.fromEntries(Object.entries(st.formClassSpans).map(([k, v]) => [k, pct(v, totalSpans)])),
    formClassDurPct: Object.fromEntries(Object.entries(st.formClassDur).map(([k, v]) => [k, pct(v, totalDur)])),
    bothStringsPct: pct(st.spansBothStrings, st.spansEligibleBoth),
    sameStringRepeatPct: pct(st.innerRepeats, st.innerRepeats + st.innerStringChanges),
    formsSorted: Object.entries(st.forms).sort((a, b) => b[1] - a[1]),
  };
  delete summary.modes[mode].forms;
  bad += st.collisions + st.accBeforeSolo + st.melodyMismatch.length + st.spanViolations + st.bassOther + st.openMissedInVoice + st.eB5;
}
fs.writeFileSync(path.join(TOOLS, 'audit-fingerstyle-report.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), ...summary }, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
console.error(bad ? `AUDITORIA FINGERSTYLE: ${bad} problema(s)` : 'AUDITORIA FINGERSTYLE: OK');
process.exit(bad ? 1 : 0);
