/* DigitaHinos — violão folk animado (canvas).
 * Visto de frente para quem toca: corpo à esquerda, braço à direita, corda Mi grave (6ª) em cima.
 * Escala real das casas (650 mm), cordas que vibram, dedos da mão esquerda (1-4) descendo sobre o braço,
 * dedos da mão direita (p-i-m-a) que palhetam, capotraste e câmera (violão inteiro ou seguindo a mão). */
(function (G) {
  'use strict';
  const DH = (G.DH = G.DH || {});
  const NAMES = ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Acordes ao fundo são um SEGUNDO violão invisível: só o solo anima.
  // No modo solo + tônica/baixo, o baixo também anima (outra cor/bolinha).
  const isSolo = n => n.role === 'melody' || n.role === 'solo';
  const now_s = () => (G.performance ? G.performance.now() : Date.now()) / 1000;

  /* ---- geometria (mm). d = distância à pestana (nut); x do mundo = -d (corpo à esquerda) ---- */
  const SL = 650;
  const D = n => SL * (1 - Math.pow(2, -n / 12));          // posição da casa n
  const sh = d => 17.5 + 9.5 * d / SL;                      // meia-abertura entre as cordas
  const SY = (si, d) => sh(d) * (1 - 2 * si / 5);           // y da corda si (5 = Mi grave, em cima)
  const fbh = d => sh(d) + 5.4;                             // meia-largura do espelho
  const ANG = -0.125;                                       // inclinação (cabeça sobe, como ao tocar)
  const BRIDGE_D = SL, HOLE_D = 487, HOLE_R = 52, END_D = 830;
  const BODY = [[352, -29], [372, -50], [405, -95], [445, -133], [490, -147], [530, -139], [562, -124], [600, -137], [650, -170], [720, -195], [772, -186], [806, -150], [824, -92], [830, 0],
    [824, 92], [806, 150], [772, 186], [720, 195], [650, 170], [600, 137], [562, 126], [535, 127], [506, 121], [478, 106], [450, 84], [420, 66], [392, 50], [368, 38], [352, 29]];
  const RH_D = [572, 586, 600, 614], RH_NAME = ['p', 'i', 'm', 'a'], RH_REST = [3, 2, 1, 0];
  const GOLD = '#d8c18c', CREAM = '#efe6cc';
  const LH_COL = ['#ff8c1a', '#ff7a00', '#ffa53d', '#ff6a00'];     // dedos 1-4 (mão esquerda)
  const RH_COL = ['#ffb02e', '#ff8c1a', '#ff7a00', '#ffa53d'];     // p i m a (mão direita)

  function spline(x, P, k) {            // Catmull-Rom → Bézier, em coordenadas (d,y) mapeadas para o mundo (-d,y)
    const pt = i => { const p = P[clamp(i, 0, P.length - 1)]; return [-(p[0] * k[0] + k[2]), p[1] * k[1]]; };
    let a = pt(0); x.moveTo(a[0], a[1]);
    for (let i = 0; i < P.length - 1; i++) { const p0 = pt(i - 1), p1 = pt(i), p2 = pt(i + 1), p3 = pt(i + 2); x.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); }
  }

  class Fretboard {
    constructor(canvas) {
      this.c = canvas; this.x = canvas.getContext('2d'); this.notes = []; this.type = 'nylon'; this.capo = 0; this.camMode = 'full';
      this.fing = [1, 2, 3, 4].map(() => ({ s: 2, f: 3, a: 0, px: null, py: null, on: false }));
      this.str = [0, 0, 0, 0, 0, 0].map(() => ({ amp: 0, rt0: 0, freq: 9 }));
      this.ob = [0, 1, 2, 3, 4, 5].map(() => ({ a: 0, on: false })); this.rhN = [[], [], [], []];
      this.rh = RH_NAME.map((n, k) => ({ s: RH_REST[k], y: null, rt0: -9, pulse: 0 }));
      this.mel = []; this.bass = []; this.mode = 'sacordes'; this.introT0 = 0; this.introTitle = ''; this.introSub = ''; this.jump = null; this.lastMel = -1; this.last = -1; this.spb = 1; this.now = 0; this.idx = 0; this.cams = null; this.views = null; this.reg = null;
      this.resize();
    }
    resize() {
      const r = this.c.getBoundingClientRect(); const dpr = Math.min(2, G.devicePixelRatio || 1);
      const w = Math.max(320, Math.round(r.width || 1000)), h = Math.max(180, Math.round(r.height || 420));
      this.c.width = w * dpr; this.c.height = h * dpr; this.W = w; this.H = h; this.dpr = dpr; this.cams = null;
    }
    /** modos: full (inteiro), right (mão direita), left (mão esquerda), both (as duas mãos, tela dividida) */
    setCamMode(m) { m = m === 'follow' ? 'left' : m; this.camMode = ['full', 'right', 'left', 'both'].includes(m) ? m : 'full'; this.cams = null; }
    setNotes(notes, opts) { this.notes = notes.slice().sort((a, b) => a.t - b.t); this.mel = this.notes.filter(isSolo); this.mode = opts.mode || 'sacordes'; this.bass = this.mode === 'simple' ? this.notes.filter(n => n.role === 'bass') : []; this.finger = this.mode === 'full' ? this.notes : null; this.jump = null; this.lastMel = -1; this.type = opts.type; this.capo = opts.capo || 0; this.idx = 0;
      this.rhN = [[], [], [], []]; (this.finger || this.mel).forEach(n => this.rhN[n.s >= 3 ? 0 : n.s === 2 ? 1 : n.s === 1 ? 2 : 3].push(n)); this.reset(); }
    startIntro(title, sub) { this.introT0 = now_s(); this.introTitle = title || ''; this.introSub = sub || ''; this.cams = null; }
    introElapsed() { return this.introT0 ? now_s() - this.introT0 : 99; }
    reset() { this.jump = null; this.bidx = 0; this.ballB = null; this.lastMel = -1; this.fing.forEach(f => { f.a = 0; f.on = false; f.px = null; }); this.str.forEach(s => { s.amp = 0; }); this.ob.forEach(o => { o.a = 0; }); this.rh.forEach(r => { r.pulse = 0; }); this.reg = null; this.cams = null; this.rh.forEach(r => { r.y = null; }); }
    pluck(s, t, vel, note) {
      const st = this.str[s];
      const dim = this.mode === 'full' && DH.voiceDim && note ? DH.voiceDim(note) : 1; // voz não destacada: corda discreta
      st.amp = Math.min(1, .55 + vel * .7) * dim; st.rt0 = now_s(); st.freq = 8 + (5 - s) * .5;
      const k = s >= 3 ? 0 : s === 2 ? 1 : s === 1 ? 2 : 3; this.rh[k].rt0 = now_s();
    }
    /* câmera */
    fullCam(w, h) { w = w || this.W; h = h || this.H; return { cx: -318, cy: 22, s: Math.min(w * .96 / 1075, h * .95 / 545), a: ANG }; }
    /** Divide a tela em vistas: inteiro, uma mão, ou as duas mãos (lado a lado; empilhadas em telas estreitas). */
    layout() {
      const W = this.W, H = this.H, m = this.camMode, g = 2;
      if (m === 'both') return W < 520
        ? [{ x: 0, y: 0, w: W, h: H / 2 - g, k: 'right', two: 1 }, { x: 0, y: H / 2 + g, w: W, h: H / 2 - g, k: 'left', two: 1 }]
        : [{ x: 0, y: 0, w: W / 2 - g, h: H, k: 'right', two: 1 }, { x: W / 2 + g, y: 0, w: W / 2 - g, h: H, k: 'left', two: 1 }];
      return [{ x: 0, y: 0, w: W, h: H, k: m === 'right' ? 'right' : m === 'left' ? 'left' : 'full', two: 0 }];
    }
    target(v) {
      const full = this.fullCam(v.w, v.h); if (v.k === 'full') return full; const a = ANG * .5;
      if (v.k === 'right') { const vw = v.two ? 240 : 340; return { cx: -(v.two ? 582 : 566), cy: -2, s: clamp(v.w / vw, full.s, 5.2), a }; }
      let reg = this.reg || { lo: 1, hi: 5 }; if (reg.hi <= 6) reg = { lo: Math.min(reg.lo, 1), hi: Math.max(reg.hi, 5) }; const dLo = D(Math.max(0, reg.lo - 1.3)), dHi = D(reg.hi + .9);
      // diagonal dos prints: cabeça/tarraxas no topo-esquerda e o braço bem inclinado,
      // saindo pelo canto direito com o meio do braço na quina inferior direita
      const sc = clamp(v.w / 198, full.s, 3.3);
      return { cx: -(dLo + dHi) / 2 + 30, cy: -3, s: sc, a: -2.32 };
    }
    update(now, dt, spb) {
      this.spb = spb || 1; const N = this.mel; // visual: acordes nunca entram; baixo só no modo solo + tônica
      const animN = this.finger || N;
      while (this.idx < animN.length && animN[this.idx].t <= now + 1e-6) { const n = animN[this.idx++]; if (now - n.t < 0.6) this.pluck(n.s, now, .9, n); }
      if (this.bass.length) { if (this.bidx === undefined || this.bidx > this.bass.length) this.bidx = 0;
        while (this.bidx < this.bass.length && this.bass[this.bidx].t <= now + 1e-6) { const n = this.bass[this.bidx++]; if (now - n.t < 0.6) this.pluck(n.s, now, .8); } }
      const act = []; const lead = 0.14 / Math.max(.2, this.spb);
      for (const n of N) { if (n.t > now + 0.6) break; if (n.f > 0 && now >= n.t - lead && now < n.t + Math.max(n.hold, .3)) act.push(n); }
      const used = new Set();
      act.forEach(n => { const k = n.fin - 1; if (k < 0 || k > 3) return; const f = this.fing[k]; if (used.has(k)) return; used.add(k); f.s = n.s; f.f = n.f; f.on = true; });
      this.fing.forEach((f, k) => { if (!used.has(k)) f.on = false; });
      // região de casas das próximas notas (para a câmera de zoom)
      let lo = 99, hi = 0, cnt = 0, opn = false;
      for (const n of N) { if (n.t < now - 1.2) continue; if (n.t > now + 2.6 / Math.max(.4, this.spb)) break; if (n.f > 0) { lo = Math.min(lo, this.capo + n.f); hi = Math.max(hi, this.capo + n.f); cnt++; } else if (n.f === 0) opn = true; }
      if (cnt) this.reg = { lo, hi }; else if (opn) this.reg = { lo: this.capo + 1, hi: this.capo + 4 }; else if (!act.length && !opn && this.reg) this.reg = { lo: Math.max(1, this.reg.lo * .98), hi: Math.max(this.reg.lo + 3, this.reg.hi * .98) };
      const vs = this.layout(); const key = this.camMode + '|' + vs.map(v => v.w + 'x' + v.h).join('|');
      if (!this.cams || this.camKey !== key) { this.cams = vs.map(v => this.target(v)); this.camKey = key; }
      const k = 1 - Math.exp(-dt * 7.5); const ie = this.introElapsed(); // câmera não fica atrás da região
      vs.forEach((v, i) => { let tg = this.target(v); const c = this.cams[i];
        if (ie < 2.6 && v.k === 'left') { // abertura: inteiro deitado -> inclina e foca no braço
          const full = this.fullCam(v.w, v.h); const u = clamp((ie - 1.15) / 1.15, 0, 1), e = u * u * (3 - 2 * u);
          tg = { cx: full.cx + (tg.cx - full.cx) * e, cy: full.cy + (tg.cy - full.cy) * e, s: full.s + (tg.s - full.s) * e, a: full.a + (tg.a - full.a) * e };
          c.cx = tg.cx; c.cy = tg.cy; c.s = tg.s; c.a = tg.a;
        } else ['cx', 'cy', 's', 'a'].forEach(f => { c[f] += (tg[f] - c[f]) * k; }); }); this.views = vs;
      // posição suavizada das bolinhas (uma vez por quadro, igual em todas as vistas)
      const rt = now_s(), capo = this.capo;
      this.rh.forEach((r, i) => {   // cada dedo já fica EM CIMA da corda da sua próxima nota; ao tocar, só pulsa
        const arr = this.rhN[i]; let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m].t < now - 0.1) a = m + 1; else b = m; }
        const nx = arr[a] || arr[arr.length - 1]; if (nx) { r.s = nx.s; r.note = nx; }
        const ty = SY(r.s, RH_D[i]); if (r.y === null) r.y = ty; r.y += (ty - r.y) * (1 - Math.exp(-dt * 30));
        const ts = rt - r.rt0; r.pulse = ts >= 0 && ts < .3 ? Math.sin(Math.PI * Math.min(1, ts / .3)) : 0;
      });
      // cordas soltas (sem dedo) que estão soando
      const openOn = new Set(); for (const n of N) { if (n.t > now + 0.6) break; if (n.f === 0 && now >= n.t - lead && now < n.t + Math.max(.3, Math.min(n.hold, 1.5))) openOn.add(n.s); }
      this.ob.forEach((o, s) => { o.on = openOn.has(s); o.a += ((o.on ? 1 : 0) - o.a) * (1 - Math.exp(-dt * (o.on ? 22 : 9))); });
      this.fing.forEach(f => { if (f.a < .02) return; const af = capo + f.f, dp = D(af) - (D(af) - D(af - 1)) * .3, tx = -dp, ty = SY(f.s, dp); if (f.px === null) { f.px = tx; f.py = ty; } const kk = 1 - Math.exp(-dt * (f.on ? 30 : 8)); f.px += (tx - f.px) * kk; f.py += (ty - f.py) * kk; });
      this.fing.forEach(f => { f.a += ((f.on ? 1 : 0) - f.a) * (1 - Math.exp(-dt * (f.on ? 22 : 11))); });
      this.str.forEach(s => { s.amp *= Math.exp(-dt * 2.4); });
      this.now = now; this.act = act;
      // bolinha de pingue-pongue: salta em arco da nota anterior e POUSA na atual
      // exatamente quando o som toca (voo termina no onset da nota)
      {
        const pos = n => { const af = this.capo + Math.max(1, n.f); const dp = n.f > 0 ? D(af) - (D(af) - D(af - 1)) * .3 : (D(this.capo) - 14); return { x: -dp, y: SY(n.s, Math.max(0, dp)) }; };
        let ci = -1; for (let i = 0; i < this.mel.length; i++) { if (this.mel[i].t <= now + 1e-6) ci = i; else break; }
        this.ball = null;
        const spb = Math.max(.2, this.spb);
        if (ci >= 0 && ci + 1 < this.mel.length) {
          const prev = this.mel[ci], next = this.mel[ci + 1];
          const flight = Math.min(next.t - prev.t, 0.48 / spb); // duração do salto (em tempos)
          const startT = next.t - flight;
          if (flight > 0.02 && now >= startT && now < next.t)
            this.ball = { from: pos(prev), to: pos(next), u: (now - startT) / flight, landed: false };
        }
        if (!this.ball && ci >= 0) { // pousada na nota atual, com anel de impacto
          const cur = this.mel[ci], age = (now - cur.t) * spb; // segundos desde o pouso
          if (age < 0.5) this.ball = { from: pos(cur), to: pos(cur), u: 1, landed: true, age };
        }
        this.lastMel = ci;
        // bolinha do baixo (só modo solo + tônica), pousando no som dele
        this.ballB = null;
        if (this.bass.length) {
          let bj = -1; for (let i = 0; i < this.bass.length; i++) { if (this.bass[i].t <= now + 1e-6) bj = i; else break; }
          if (bj >= 0 && bj + 1 < this.bass.length) {
            const prev = this.bass[bj], next = this.bass[bj + 1];
            const flight = Math.min(next.t - prev.t, 0.7 / spb), startT = next.t - flight;
            if (flight > 0.02 && now >= startT && now < next.t)
              this.ballB = { from: pos(prev), to: pos(next), u: (now - startT) / flight, landed: false };
          }
          if (!this.ballB && bj >= 0) { const cur = this.bass[bj], age = (now - cur.t) * spb;
            if (age < 0.5) this.ballB = { from: pos(cur), to: pos(cur), u: 1, landed: true, age }; }
          this.curBass = bj >= 0 ? this.bass[bj] : null;
        }
      }
      const top = act[0] || null;
      const last = [...N].reverse().find(n => n.t <= now + 1e-6);
      this.cur = last || top; this.draw(now);
    }
    /* ---------- desenho ---------- */
    drawBody(x, s) {
      // Caixa com dimensão: lateral (profundidade) deslocada, sombra projetada,
      // tampo sunburst com veios de madeira, brilho especular e roseta trabalhada.
      const pathBody = (dx, dy, k) => { x.beginPath(); spline(x, BODY.map(q => [(q[0] - 590) * (k || 1) + 590 - dx, q[1] * (k || 1) + dy]), [1, 1, 0]); x.closePath(); };
      // sombra no fundo
      x.save(); x.translate(14, 20); pathBody(0, 0, 1.005); x.fillStyle = 'rgba(0,0,0,.55)'; x.fill(); x.restore();
      // lateral da caixa (madeira escura) — dá a espessura 3D
      { // lateral arredondada: silhueta única com degradê suave (sem degraus/quinas)
        const lg = x.createLinearGradient(-700, -190, -480, 210);
        lg.addColorStop(0, '#4a2c16'); lg.addColorStop(.45, '#33200f'); lg.addColorStop(.8, '#20130a'); lg.addColorStop(1, '#120b06');
        x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 9; x.shadowOffsetX = -5; x.shadowOffsetY = 7;
        pathBody(-11.5, 15.5, 1); x.fillStyle = lg; x.fill(); x.restore();
        pathBody(-5.5, 7.5, 1); x.strokeStyle = 'rgba(255,214,160,.10)'; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke();
      }
      // tampo: sunburst âmbar no centro -> bordas escuras
      pathBody(0, 0, 1);
      const bg = x.createRadialGradient(-590, 0, 40, -590, 0, 330);
      bg.addColorStop(0, '#c98a45'); bg.addColorStop(.38, '#a96a2e'); bg.addColorStop(.68, '#6f3f1a'); bg.addColorStop(.9, '#3c2010'); bg.addColorStop(1, '#241208');
      x.fillStyle = bg; x.fill();
      x.save(); pathBody(0, 0, 1); x.clip();
      // veios longitudinais do tampo
      for (let gy = -196; gy <= 196; gy += 5) {
        const wob = Math.sin(gy * .7) * 2.2;
        x.strokeStyle = (Math.abs(gy) % 15 < 5) ? 'rgba(70,38,14,.28)' : 'rgba(255,205,140,.10)';
        x.lineWidth = (Math.abs(gy) % 20 < 5) ? 1.15 : .65;
        x.beginPath(); x.moveTo(-838, gy + wob);
        x.bezierCurveTo(-720, gy - wob, -560, gy + wob * 1.4, -352, gy - wob); x.stroke();
      }
      // reflexo de verniz (faixa diagonal suave)
      const gl = x.createLinearGradient(-830, -210, -430, 210);
      gl.addColorStop(0, 'rgba(255,240,210,0)'); gl.addColorStop(.34, 'rgba(255,240,210,.20)'); gl.addColorStop(.5, 'rgba(255,255,255,.30)'); gl.addColorStop(.66, 'rgba(255,240,210,.10)'); gl.addColorStop(1, 'rgba(255,240,210,0)');
      x.fillStyle = gl; x.fillRect(-845, -215, 510, 430);
      // escurecimento junto às bordas (volume)
      const vg = x.createRadialGradient(-590, 0, 150, -590, 0, 345);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(.82, 'rgba(0,0,0,.12)'); vg.addColorStop(1, 'rgba(0,0,0,.5)');
      x.fillStyle = vg; x.fillRect(-845, -215, 510, 430);
      x.restore();
      // filetes (binding) em camadas
      pathBody(0, 0, 1); x.lineJoin = 'round'; x.strokeStyle = '#e9dcc0'; x.lineWidth = 3.2; x.stroke();
      pathBody(0, 0, .982); x.strokeStyle = 'rgba(60,32,14,.85)'; x.lineWidth = 1.6; x.stroke();
      pathBody(0, 0, .962); x.strokeStyle = 'rgba(233,220,192,.75)'; x.lineWidth = 1.1; x.stroke();
      // boca com profundidade + roseta em mosaico
      const hx = -HOLE_D;
      x.beginPath(); x.arc(hx, 0, HOLE_R + 13, 0, 7); x.fillStyle = '#2a170b'; x.fill();
      for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, r0 = HOLE_R + 3.5, r1 = HOLE_R + 11.5;
        x.strokeStyle = i % 3 === 0 ? '#e6d3a3' : (i % 3 === 1 ? '#8a4b22' : '#40240f'); x.lineWidth = 2.5;
        x.beginPath(); x.moveTo(hx + Math.cos(a) * r0, Math.sin(a) * r0); x.lineTo(hx + Math.cos(a) * r1, Math.sin(a) * r1); x.stroke(); }
      x.beginPath(); x.arc(hx, 0, HOLE_R + 13, 0, 7); x.strokeStyle = 'rgba(233,220,192,.9)'; x.lineWidth = 1.4; x.stroke();
      x.beginPath(); x.arc(hx, 0, HOLE_R, 0, 7);
      const hole = x.createRadialGradient(hx - 18, -20, 6, hx, 0, HOLE_R);
      hole.addColorStop(0, '#1c1108'); hole.addColorStop(.55, '#070403'); hole.addColorStop(1, '#000');
      x.fillStyle = hole; x.fill();
      x.beginPath(); x.arc(hx, 0, HOLE_R - 1, Math.PI * .15, Math.PI * .85); x.strokeStyle = 'rgba(255,220,170,.35)'; x.lineWidth = 3; x.stroke();
      // cavalete com chanfro, sombra e pinos
      const bx = -BRIDGE_D;
      const bridgePath = (dx, dy) => { x.beginPath(); x.moveTo(bx + 16 + dx, -74 + dy); x.lineTo(bx - 16 + dx, -78 + dy); x.quadraticCurveTo(bx - 22 + dx, dy, bx - 16 + dx, 78 + dy); x.lineTo(bx + 16 + dx, 74 + dy); x.quadraticCurveTo(bx + 22 + dx, dy, bx + 16 + dx, -74 + dy); x.closePath(); };
      bridgePath(4, 6); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill();
      bridgePath(0, 0); const brg = x.createLinearGradient(bx - 18, 0, bx + 18, 0);
      brg.addColorStop(0, '#17110c'); brg.addColorStop(.45, '#3a2a1c'); brg.addColorStop(.72, '#241910'); brg.addColorStop(1, '#0f0b08');
      x.fillStyle = brg; x.fill(); x.lineWidth = 1.2; x.strokeStyle = 'rgba(233,220,192,.55)'; x.stroke();
      x.fillStyle = CREAM; x.fillRect(bx - 1, SY(5, BRIDGE_D) - 5, 2.2, SY(0, BRIDGE_D) - SY(5, BRIDGE_D) + 10);
      for (let i = 0; i < 6; i++) { const py = SY(i, BRIDGE_D);
        x.beginPath(); x.arc(bx - 10, py + 1.4, 2.6, 0, 7); x.fillStyle = 'rgba(0,0,0,.55)'; x.fill();
        const pg = x.createRadialGradient(bx - 11, py - 1, .4, bx - 10, py, 2.8); pg.addColorStop(0, '#fff'); pg.addColorStop(1, '#b9ac8f');
        x.beginPath(); x.arc(bx - 10, py, 2.5, 0, 7); x.fillStyle = pg; x.fill(); }
    }
    drawNeck(x, s) {
      // cabeça com espessura: lateral deslocada + face com veio e verniz
      const hh = t => 31 + 6 * Math.min(1, t / 150);
      const HS = .55;
      // Cabeça arredondada inclusive onde o braço termina: em vez do degrau reto na
      // pestana, um CÔNCAVO (voluta) sobe do braço e abre suavemente para a parte
      // maior das cravelhas, dos dois lados — sem quina na transição.
      const headPath = (dx, dy) => { x.beginPath();
        x.moveTo(dx, -24.9 + dy);                                                        // largura do braço na pestana
        x.bezierCurveTo(9 + dx, -25.2 + dy, 15 + dx, -36.8 + dy, 30 + dx, -36.9 + dy);  // côncavo subindo
        x.lineTo(84 + dx, -37.2 + dy);
        x.bezierCurveTo(100 + dx, -37 + dy, 108 + dx, -24 + dy, 108 + dx, dy);           // topo arredondado
        x.bezierCurveTo(108 + dx, 24 + dy, 100 + dx, 37 + dy, 84 + dx, 37.2 + dy);
        x.lineTo(30 + dx, 36.9 + dy);
        x.bezierCurveTo(15 + dx, 36.8 + dy, 9 + dx, 25.2 + dy, dx, 24.9 + dy);           // côncavo do outro lado
        x.closePath(); };
      x.save(); x.translate(-4, 16); headPath(0, 0); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill(); x.restore();
      // parte de baixo da cabeça (underside): espessura visível abaixo da face
      { // underside arredondado: degradê contínuo + borda macia (perfil curvo, sem degraus)
        const ug = x.createLinearGradient(0, 34, -14, -52);
        ug.addColorStop(0, '#151009'); ug.addColorStop(.45, '#2c1e12'); ug.addColorStop(.78, '#45301c'); ug.addColorStop(1, '#5a3f24');
        headPath(-6.8, -10.1); x.fillStyle = ug; x.fill();
        // brilho curvo acompanhando a barriga da cabeça e o côncavo da voluta
        x.save(); x.lineCap = 'round'; x.shadowColor = 'rgba(255,205,150,.35)'; x.shadowBlur = 5;
        x.beginPath(); x.moveTo(-4, -32);
        x.bezierCurveTo(6, -43, 34, -47.5, 68, -46);
        x.bezierCurveTo(88, -45, 100, -34, 103, -18);
        x.strokeStyle = 'rgba(255,214,165,.28)'; x.lineWidth = 2.6; x.stroke(); x.restore();
      }
      headPath(0, 0);
      const hg = x.createLinearGradient(0, -42, 60, 42); hg.addColorStop(0, '#241a12'); hg.addColorStop(.45, '#17110c'); hg.addColorStop(1, '#0c0906');
      x.fillStyle = hg; x.fill();
      x.save(); headPath(0, 0); x.clip();
      for (let gy = -38; gy <= 38; gy += 4.2) { x.strokeStyle = Math.abs(gy) % 12 < 4.2 ? 'rgba(214,150,88,.07)' : 'rgba(0,0,0,.18)'; x.lineWidth = .8;
        x.beginPath(); x.moveTo(-4, gy); x.bezierCurveTo(34, gy + Math.sin(gy) * 2, 78, gy - Math.sin(gy) * 2, 110, gy * .72); x.stroke(); }
      const hgl = x.createLinearGradient(0, -45, 150, 45);
      hgl.addColorStop(0, 'rgba(255,240,210,0)'); hgl.addColorStop(.42, 'rgba(255,240,210,.07)'); hgl.addColorStop(.58, 'rgba(255,255,255,.04)'); hgl.addColorStop(1, 'rgba(255,240,210,0)');
      x.fillStyle = hgl; x.fillRect(-4, -46, 118, 92);
      x.restore();
      headPath(0, 0); x.lineWidth = 1.1; x.lineJoin = 'round'; x.strokeStyle = 'rgba(233,220,192,.42)'; x.stroke();
      headPath(0, 0); x.save(); x.translate(-3, 0); x.scale(.97, .94); x.lineWidth = 1; x.strokeStyle = 'rgba(233,220,192,.5)'; x.stroke(); x.restore();
      // braço (madeira) e espelho; a parte inferior 3D aparece SÓ do lado da câmera
      // (lado esquerdo da tela = borda -y do mundo), como no modelo
      const L = 462;
      // sem sombra projetada debaixo do braço (pedido da W): só a lateral 3D
      // lateral inferior ARREDONDADA (perfil em C): espessura aparente varia em curva
      // suave ao longo do braço e o sombreamento é um degradê contínuo — sem degraus,
      // sem quina dura entre o espelho e a parte de baixo.
      const thick = d => 3 + 8.6 * Math.pow(Math.sin(Math.PI * (0.045 + 0.91 * Math.min(1, d / L))), 0.62);
      const sideOuter = d => [-d - thick(d) * .52, -fbh(d) - 2 - thick(d)];
      const sidePath = () => { x.beginPath();
        let q = sideOuter(0); x.moveTo(q[0] + 6, q[1] + 3);
        x.quadraticCurveTo(q[0] - 2, q[1] - 1, q[0], q[1]);           // entrada arredondada junto à pestana
        for (let d = 14; d <= L; d += 14) { q = sideOuter(d); x.lineTo(q[0], q[1]); }
        q = sideOuter(L); x.quadraticCurveTo(q[0] - 4, q[1] + thick(L) * .5, -L, -fbh(L) - 2); // saída arredondada
        for (let d = L; d >= 0; d -= 14) x.lineTo(-d, -fbh(d) - 2);
        x.closePath(); };
      { const ng = x.createLinearGradient(0, -52, 0, -14);
        ng.addColorStop(0, '#140d07'); ng.addColorStop(.38, '#2b1c10'); ng.addColorStop(.68, '#4a3018');
        ng.addColorStop(.88, '#6b4826'); ng.addColorStop(1, '#7d5730');
        sidePath(); x.fillStyle = ng; x.fill(); }
      // veio discreto seguindo a curva do perfil
      x.save(); sidePath(); x.clip();
      for (const fr of [.3, .55, .8]) { x.strokeStyle = fr === .55 ? 'rgba(255,205,150,.10)' : 'rgba(0,0,0,.20)'; x.lineWidth = 1;
        x.beginPath(); for (let d = 0; d <= L; d += 16) { const t = thick(d);
          const px2 = -d - t * .52 * fr, py2 = -fbh(d) - 2 - t * fr; d ? x.lineTo(px2, py2) : x.moveTo(px2, py2); } x.stroke(); }
      x.restore();
      // luz macia na transição espelho -> lateral (substitui o filete duro)
      x.save(); x.lineCap = 'round'; x.shadowColor = 'rgba(255,220,170,.4)'; x.shadowBlur = 5;
      x.beginPath(); for (let d = 0; d <= L; d += 16) { const px2 = -d - 1.2, py2 = -fbh(d) - 3.4; d ? x.lineTo(px2, py2) : x.moveTo(px2, py2); }
      x.strokeStyle = 'rgba(245,230,200,.38)'; x.lineWidth = 2.4; x.stroke(); x.restore();
      // VOLUTA: côncavo subindo do braço para a cabeça das cravelhas — a lateral
      // inferior do braço engrossa em curva oca e encontra a parte de baixo da
      // cabeça sem degrau, como num violão de verdade.
      { const vg = x.createLinearGradient(-46, -24, 26, -48);
        vg.addColorStop(0, '#3a2614'); vg.addColorStop(.45, '#2b1c10'); vg.addColorStop(.8, '#1c1209'); vg.addColorStop(1, '#120b06');
        x.beginPath();
        let q = sideOuter(52); x.moveTo(q[0], q[1]);
        for (let d = 44; d >= 0; d -= 8) { q = sideOuter(d); x.lineTo(q[0], q[1]); }
        x.bezierCurveTo(4, -34.5, 9, -45, 24, -46.6);       // o côncavo (curva oca)
        x.lineTo(30, -36.9);                                 // sobe até a face da cabeça
        x.bezierCurveTo(15, -36.8, 9, -25.2, 0, -24.9);      // volta pelo côncavo da face
        x.lineTo(-52, -fbh(52) - 2);
        x.closePath(); x.fillStyle = vg; x.fill();
        // luz macia ao longo do côncavo, marcando a curva
        x.save(); x.lineCap = 'round'; x.shadowColor = 'rgba(255,220,170,.35)'; x.shadowBlur = 4;
        x.beginPath(); q = sideOuter(10); x.moveTo(q[0], q[1]);
        x.bezierCurveTo(4, -34.5, 9, -45, 24, -46.6);
        x.strokeStyle = 'rgba(245,230,200,.30)'; x.lineWidth = 2.2; x.stroke(); x.restore(); }
      // pontinhos laterais (side dots) no meio da curva
      x.fillStyle = 'rgba(240,232,214,.9)';
      for (const m of [3, 5, 7, 9, 12, 15, 17]) { const cd = (D(m - 1) + D(m)) / 2, t = thick(cd);
        x.beginPath(); x.arc(-cd - t * .26, -fbh(cd) - 2 - t * .5, 1.6, 0, 7); x.fill(); }
      x.beginPath(); x.moveTo(0, -fbh(0) - 2); for (let d = 0; d <= L; d += 20) x.lineTo(-d, -fbh(d) - 2); for (let d = L; d >= 0; d -= 20) x.lineTo(-d, fbh(d) + 2); x.closePath(); const wg = x.createLinearGradient(0, -34, 0, 34); wg.addColorStop(0, '#4a2c17'); wg.addColorStop(.5, '#33200f'); wg.addColorStop(1, '#1d1208'); x.fillStyle = wg; x.fill();
      x.beginPath(); x.moveTo(0, -fbh(0)); for (let d = 0; d <= L; d += 20) x.lineTo(-d, -fbh(d)); for (let d = L; d >= 0; d -= 20) x.lineTo(-d, fbh(d)); x.closePath(); const rg = x.createLinearGradient(0, -30, 0, 30); rg.addColorStop(0, '#2b1c11'); rg.addColorStop(.55, '#20130b'); rg.addColorStop(1, '#150d07'); x.fillStyle = rg; x.fill();
      for (let gy = -26; gy <= 26; gy += 4.6) { x.strokeStyle = gy % 9 < 4.6 ? 'rgba(190,125,70,.05)' : 'rgba(90,55,28,.05)'; x.lineWidth = .8; x.beginPath(); x.moveTo(0, gy); for (let d = 0; d <= L; d += 46) x.lineTo(-d, gy + Math.sin(d / 90 + gy) * 1.6); x.stroke(); }
      const sheen = x.createLinearGradient(0, -fbh(120), 0, fbh(120)); sheen.addColorStop(0,'rgba(255,214,150,0)'); sheen.addColorStop(.38,'rgba(255,214,150,.025)'); sheen.addColorStop(.55,'rgba(255,240,205,.035)'); sheen.addColorStop(.75,'rgba(255,214,150,.02)'); sheen.addColorStop(1,'rgba(0,0,0,.18)'); x.beginPath(); x.moveTo(0,-fbh(0)); for(let d=0;d<=L;d+=20)x.lineTo(-d,-fbh(d)); for(let d=L;d>=0;d-=20)x.lineTo(-d,fbh(d)); x.closePath(); x.fillStyle=sheen; x.fill();
      x.strokeStyle='rgba(245,230,200,.30)'; x.lineWidth=1.4; x.lineJoin='round'; x.beginPath(); for(let d=0;d<=L;d+=20){const px2=-d,py2=fbh(d); d?x.lineTo(px2,py2):x.moveTo(px2,py2);} x.stroke(); x.beginPath(); for(let d=0;d<=L;d+=20){const px2=-d,py2=-fbh(d); d?x.lineTo(px2,py2):x.moveTo(px2,py2);} x.stroke();
      x.lineWidth = 1.5; x.strokeStyle = GOLD; x.stroke();
      // marcadores
      x.fillStyle = 'rgba(232,218,178,.85)';
      for (const m of [3, 5, 7, 9, 12, 15, 17, 19]) { const cd = (D(m - 1) + D(m)) / 2; (m === 12 ? [-8, 8] : [0]).forEach(o => { x.beginPath(); x.arc(-cd, o * (1 + cd / SL * .3), 3.3, 0, 7); x.fill(); }); }
      // trastes e pestana
      for (let n = 1; n <= 20; n++) { const d = D(n); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(-d - .5, -fbh(d), 2.4, 2 * fbh(d)); x.fillStyle = 'rgba(239,230,204,.82)'; x.fillRect(-d - 1, -fbh(d), 1.6, 2 * fbh(d)); }
      x.fillStyle = '#efe6cc'; x.fillRect(-1.2, -fbh(0) - 1, 3.4, 2 * fbh(0) + 2);
      // tarraxas 3D: eixo metálico, engrenagem, parafuso e botão com chanfro/sombra
      const col = [[5, 0], [4, 1], [3, 2], [2, 2], [1, 1], [0, 0]];
      for (const [si, k] of col) { const top = si >= 3; const px = (40 + k * 42) * .55, py = (top ? -1 : 1) * (hh(px) - 7), dir = top ? -1 : 1;
        // haste até o botão
        x.save(); x.lineCap = 'round';
        x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 5.2; x.beginPath(); x.moveTo(px + 1.5, py + 2); x.lineTo(px - 9.5, py + (top ? 14 : -10)); x.stroke();
        const shaft = x.createLinearGradient(px - 3, 0, px + 5, 0); shaft.addColorStop(0, '#565b63'); shaft.addColorStop(.45, '#e8ebef'); shaft.addColorStop(1, '#6a6f78');
        x.strokeStyle = shaft; x.lineWidth = 4.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 11, py + (top ? 12 : -12)); x.stroke(); x.restore();
        // engrenagem (disco dentado) atrás do eixo
        x.save(); x.translate(px, py); x.fillStyle = '#5d626a';
        x.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? 5.2 : 6.2; const gx = Math.cos(a) * r, gy = Math.sin(a) * r; i ? x.lineTo(gx, gy) : x.moveTo(gx, gy); } x.closePath(); x.fill();
        x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = .7; x.stroke(); x.restore();
        // eixo da corda (cilindro com enrolamento)
        x.beginPath(); x.arc(px + 1.6, py + 2, 5, 0, 7); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill();
        const mg = x.createRadialGradient(px - 2, py - 2.4, .6, px, py, 5.6); mg.addColorStop(0, '#d8dade'); mg.addColorStop(.4, '#a8adb4'); mg.addColorStop(.78, '#767b83'); mg.addColorStop(1, '#454a51');
        x.beginPath(); x.arc(px, py, 5, 0, 7); x.fillStyle = mg; x.fill(); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = .9; x.stroke();
        x.beginPath(); x.arc(px, py, 3.1, 0, 7); x.strokeStyle = si >= 3 ? 'rgba(176,116,62,.9)' : 'rgba(70,74,82,.75)'; x.lineWidth = 1.3; x.stroke();
        if (si >= 3) { x.beginPath(); x.arc(px, py, 4.1, 0, 7); x.strokeStyle = 'rgba(150,94,48,.65)'; x.lineWidth = 1; x.stroke(); }
        x.beginPath(); x.arc(px, py, 1.25, 0, 7); x.fillStyle = '#2d3036'; x.fill();
        x.beginPath(); x.moveTo(px - 1, py); x.lineTo(px + 1, py); x.strokeStyle = '#cfd4db'; x.lineWidth = .9; x.stroke();
        // botão (pá) com profundidade
        x.save(); x.translate(px - 13, py + (top ? 14 : -14)); x.rotate(-.5);
        const btn = (dx, dy) => { x.beginPath(); if (x.roundRect) x.roundRect(-10 + dx, -5.6 + dy, 20, 11.2, 5); else x.rect(-10 + dx, -5.6 + dy, 20, 11.2); };
        btn(2.2, 3.4); x.fillStyle = 'rgba(0,0,0,.55)'; x.fill();
        btn(-1.2, 1.8); x.fillStyle = '#565b63'; x.fill();
        btn(0, 0); const tg = x.createLinearGradient(-10, -6, 10, 6); tg.addColorStop(0, '#c9ccd1'); tg.addColorStop(.4, '#9ba0a7'); tg.addColorStop(.75, '#6f747c'); tg.addColorStop(1, '#4c5057');
        x.fillStyle = tg; x.fill(); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1; x.stroke();
        btn(0, 0); x.save(); x.clip();
        const bgl = x.createLinearGradient(-10, -6, 8, 6); bgl.addColorStop(0, 'rgba(255,255,255,.32)'); bgl.addColorStop(.45, 'rgba(255,255,255,.04)'); bgl.addColorStop(1, 'rgba(0,0,0,.3)');
        x.fillStyle = bgl; x.fillRect(-11, -7, 22, 14);
        x.strokeStyle = 'rgba(90,96,106,.5)'; x.lineWidth = 1;
        for (let rx = -6; rx <= 6; rx += 3) { x.beginPath(); x.moveTo(rx, -4.4); x.lineTo(rx, 4.4); x.stroke(); }
        x.restore();
        x.beginPath(); x.moveTo(-6.5, -3.4); x.lineTo(5.5, -3.4); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.3; x.lineCap = 'round'; x.stroke();
        x.restore(); }
    }
    draw(now) {
      const x = this.x, dpr = this.dpr, W = this.W, H = this.H; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.fillStyle = '#0a0806'; x.fillRect(0, 0, W, H);
      const vs = this.views || this.layout(); const cams = this.cams || vs.map(v => this.target(v));
      vs.forEach((v, i) => this.scene(x, v, cams[i], now));
      if (vs.length > 1) { x.fillStyle = 'rgba(216,193,140,.55)'; if (vs[0].w === W) x.fillRect(0, vs[0].h, W, 2); else x.fillRect(vs[0].w, 0, 2, H); }
      const ie2 = this.introElapsed();
      if (ie2 < 1.7 && this.introTitle) { const al = ie2 < 1.15 ? Math.min(1, ie2 / .35) : Math.max(0, 1 - (ie2 - 1.15) / .55);
        x.save(); x.globalAlpha = al; x.textAlign = 'center';
        x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, H * .30, W, H * .24);
        x.fillStyle = '#ff8c1a'; x.font = '800 15px system-ui,sans-serif'; x.fillText(this.introSub, W / 2, H * .375);
        x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 12;
        let fs = 34; x.font = '800 ' + fs + 'px system-ui,sans-serif';
        while (x.measureText(this.introTitle).width > W - 36 && fs > 17) { fs -= 2; x.font = '800 ' + fs + 'px system-ui,sans-serif'; }
        x.fillText(this.introTitle, W / 2, H * .375 + fs + 12); x.restore(); }
      const c = null; if (c) { x.fillStyle = '#f1dfb8'; x.font = '600 15px system-ui,sans-serif'; x.textAlign = 'left'; const nm = NAMES[((c.p % 12) + 12) % 12] + (Math.floor(c.p / 12) - 1); x.fillText(`${nm} • corda ${c.s + 1} • ${c.f === 0 ? 'solta' : 'casa ' + c.f}${c.fin ? ' • dedo ' + c.fin : ''}`, 16, 24); }
      x.textAlign = 'left';
    }
    scene(x, v, cam, now) {
      const W = v.w, H = v.h;
      x.save(); x.beginPath(); x.rect(v.x, v.y, v.w, v.h); x.clip();
      const bgr = x.createRadialGradient(v.x + W * .62, v.y + H * .42, 20, v.x + W * .55, v.y + H * .5, Math.max(W, H) * .8); bgr.addColorStop(0, '#3b322a'); bgr.addColorStop(.5, '#282019'); bgr.addColorStop(1, '#0e0b09'); x.fillStyle = bgr; x.fillRect(v.x, v.y, W, H);
      const s = cam.s; const nylon = this.type === 'nylon'; const capo = this.capo, rt = now_s();
      x.save(); x.translate(v.x + W / 2, v.y + H / 2); x.scale(s, s); x.rotate(cam.a); x.translate(-cam.cx, -cam.cy);
      this.drawBody(x, s); this.drawNeck(x, s);
      // números das casas (relativos ao capotraste, como na "casa" da legenda)
      const introWide = this.introElapsed() < 1.3;
      x.font = `600 ${(30 / s).toFixed(2)}px system-ui,sans-serif`; x.textAlign = 'center'; x.fillStyle = 'rgba(196,188,176,.92)'; x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 6 / s;
      for (let n = capo + 1; !introWide && n <= 19; n++) { const cd = (D(n - 1) + D(n)) / 2; const gap = (D(n) - D(n - 1)) * s; const step = Math.max(1, Math.ceil(20 / gap)); if ((n - capo) % step) continue;
        x.save(); x.translate(-cd, fbh(cd) + 19 / s); x.rotate(-cam.a); x.fillText(String(n - capo), 0, 0); x.restore(); } x.shadowBlur = 0;
      // cordas
      const px = v => v / s; const base = [1.5, 1.8, 2.2, 2.7, 3.2, 3.7].map(w => w * (nylon ? 1 : .9)); const wk = .8 + .2 * clamp(s / 1.2, .5, 1.8);
      for (let si = 0; si < 6; si++) {
        const st = this.str[si]; const pr = this.fing.find(f => f.a > .5 && f.s === si); const fr = pr ? pr.f : 0; const w = px(base[si] * wk);
        const dStart = fr > 0 ? D(capo + fr) : (capo > 0 ? D(capo) - 3 : 0); const wound = si >= 3;
        const c0 = nylon ? (wound ? '#d4d4cc' : '#f1ead6') : (wound ? '#dcaa55' : '#ececec'), c1 = nylon ? (wound ? '#8e8e88' : '#bdb7a2') : (wound ? '#7a5522' : '#8d8d8d');
        const amp = st.amp * (nylon ? 4.2 : 3.4) * (1 - si * .05); const ph = (rt - st.rt0) * st.freq * 6.2832;
        const path = (dy, lw, style, dash) => { x.beginPath(); const n = 40; for (let i = 0; i <= n; i++) { const u = i / n; const d = dStart + (BRIDGE_D - dStart) * u; const y = SY(si, d) + dy + Math.sin(Math.PI * u) * Math.sin(ph) * amp; if (i) x.lineTo(-d, y); else x.moveTo(-d, y); } x.lineWidth = lw; x.strokeStyle = style; x.stroke(); };
        // trecho morto (pestana/capo → dedo) e trecho até a tarraxa
        x.lineCap = 'round'; const hd = 40 + (si >= 3 ? 5 - si : si) * 42 + 0; const postX = (si >= 3 ? 40 + (5 - si) * 42 : 40 + si * 42) * .55; const postY = (si >= 3 ? -1 : 1) * (31 + 6 * Math.min(1, postX / 150) - 7);
        x.beginPath(); x.moveTo(postX, postY); x.lineTo(0, SY(si, 0)); x.lineWidth = w * .8; x.strokeStyle = 'rgba(210,205,190,.55)'; x.stroke();
        if (dStart > 0) { x.beginPath(); x.moveTo(0, SY(si, 0)); x.lineTo(-dStart, SY(si, dStart)); x.lineWidth = w * .8; x.strokeStyle = 'rgba(200,196,182,.35)'; x.stroke(); }
        path(w * .9, w * 1.2, 'rgba(0,0,0,.45)');
        const gr = x.createLinearGradient(0, -30, 0, 30); gr.addColorStop(0, c0); gr.addColorStop(1, c1); path(0, w, gr);
        if (wound) { x.save(); x.setLineDash([px(1.2), px(1.6)]); path(0, w * .9, 'rgba(0,0,0,.35)'); x.restore(); }
        if (st.amp > .08) { x.globalAlpha = Math.min(.5, st.amp * .5); path(0, w * 2.6, nylon ? 'rgba(255,240,200,.4)' : 'rgba(255,225,160,.4)'); x.globalAlpha = 1; }
      }
      // capotraste
      if (capo > 0) {
        const d = D(capo) - 4.5, h = fbh(d) + 3.5; const g = x.createLinearGradient(-d - 8, 0, -d + 8, 0); g.addColorStop(0, '#101010'); g.addColorStop(.5, '#4a4a4a'); g.addColorStop(1, '#101010');
        x.fillStyle = g; x.beginPath(); x.roundRect ? x.roundRect(-d - 2.4, -h, 4.8, 2 * h, 2.4) : x.rect(-d - 2.4, -h, 4.8, 2 * h); x.fill();
        if (v.k !== 'left') { x.save(); x.translate(-d, -h - 6 / s); x.fillStyle = '#e8d9b0'; x.font = `700 ${(12 / s).toFixed(2)}px system-ui,sans-serif`; x.fillText('CAPO ' + capo, 0, 0); x.restore(); }
      }
      // mão direita (p i m a): bolinha centrada na corda; pulsa ao palhetar
      for (let k = 0; k < 4; k++) {
        const r = this.rh[k]; if (r.y === null) continue; const rr = clamp(9 / s, 6.2, 10);
        if (r.pulse > .02) { x.beginPath(); x.arc(-RH_D[k], r.y, rr * (1.15 + r.pulse * .9), 0, 7); x.lineWidth = Math.max(.8, rr * .12); x.strokeStyle = `rgba(255,255,255,${(.55 * r.pulse).toFixed(2)})`; x.stroke(); }
        this.bubble(x, -RH_D[k], r.y, rr * (1 + .22 * r.pulse), this.mode === 'full' && r.note && DH.voiceColorOfNote ? DH.voiceColorOfNote(r.note) : RH_COL[k], RH_NAME[k], this.mode === 'full' && r.note && DH.voiceDim ? DH.voiceDim(r.note) : 1); // cor da voz da nota
      }
      // mão esquerda (1 2 3 4)
      this.fing.forEach((f, k) => { if (v.k === 'left') return; if (f.a < .02 || f.px === null) return; this.bubble(x, f.px, f.py, clamp(11 / s, 7, 13), LH_COL[k], String(k + 1), Math.min(1, f.a * 1.05)); });
      // Marcadores do baixo só no modo solo + tônica (rosa); acordes seguem invisíveis.
      if (this.bass.length && v.k !== 'right' && !introWide) {
        const posOfB = n => { const af = capo + Math.max(1, n.f); const dp = n.f > 0 ? D(af) - (D(af) - D(af - 1)) * .3 : (D(capo) - 14); return { x: -dp, y: SY(n.s, Math.max(0, dp)) }; };
        let bj = -1; for (let i = 0; i < this.bass.length; i++) { if (this.bass[i].t <= now + 1e-6) bj = i; else break; }
        const curB = bj >= 0 ? this.bass[bj] : null, curBOn = curB && now - curB.t < Math.max(curB.hold || curB.d, .45);
        if (curBOn) { const cp = posOfB(curB); x.save(); x.strokeStyle = 'rgba(255,77,122,.95)'; x.lineWidth = Math.max(1.6, 3.4 / s);
          x.shadowColor = 'rgba(255,77,122,.55)'; x.shadowBlur = 7 / s; x.lineCap = 'round';
          x.beginPath(); x.moveTo(cp.x, cp.y); x.lineTo(-BRIDGE_D, SY(curB.s, BRIDGE_D)); x.stroke(); x.restore(); }
        const seenB = new Set();
        for (let i = Math.max(0, bj); i < this.bass.length && i <= bj + 4; i++) {
          const n = this.bass[i]; if (n.t > now + 3.2 / Math.max(.4, this.spb)) break;
          const key = n.s + ':' + n.f; if (i !== bj && seenB.has(key)) continue; seenB.add(key);
          const pp = posOfB(n), r = clamp(14 / s, 4.6, 7.2), isCur = i === bj && curBOn;
          x.save(); if (isCur) { x.shadowColor = 'rgba(255,77,122,.65)'; x.shadowBlur = 13 / s; }
          x.beginPath(); x.arc(pp.x, pp.y, r, 0, 7); x.fillStyle = isCur ? '#ff4d7a' : 'rgba(8,7,6,.92)'; x.fill();
          x.lineWidth = Math.max(1.4, 2.6 / s); x.strokeStyle = isCur ? '#fff' : '#ff4d7a'; x.stroke(); x.shadowBlur = 0;
          x.fillStyle = isCur ? '#1a1206' : '#ff4d7a'; x.font = `800 ${(r * 1.05).toFixed(2)}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.save(); x.translate(pp.x, pp.y); x.rotate(-cam.a); x.fillText(String(n.f), 0, r * .05); x.restore(); x.textBaseline = 'alphabetic'; x.restore();
        }
        if (this.ballB && this.introElapsed() >= 1.3) {
          const b = this.ballB, lift = 12 / Math.max(1, s * .5);
          const arcPt = u => { const h = Math.sin(Math.PI * u) * lift; return { x: b.from.x + (b.to.x - b.from.x) * u + h * .82, y: b.from.y + (b.to.y - b.from.y) * u + h * .57 }; };
          x.save(); x.lineCap = 'round';
          if (!b.landed && b.u > 0.02) { const SEG = 26;
            for (let i = 1; i <= SEG; i++) { const p0 = arcPt(b.u * (i - 1) / SEG), p1 = arcPt(b.u * i / SEG);
              x.strokeStyle = `rgba(255,77,122,${(0.08 + 0.85 * Math.pow(i / SEG, 1.6)).toFixed(2)})`;
              x.lineWidth = Math.max(1.2, (2 + 5.5 * (i / SEG)) / s);
              x.beginPath(); x.moveTo(p0.x, p0.y); x.lineTo(p1.x, p1.y); x.stroke(); } }
          const bp = b.landed ? b.to : arcPt(b.u), br = clamp(9 / s, 3.1, 4.8);
          if (b.landed && b.age < 0.45) { const pu = b.age / 0.45;
            x.beginPath(); x.arc(b.to.x, b.to.y, clamp(14 / s, 4.6, 7.2) * (1 + pu * 1.6), 0, 7);
            x.lineWidth = Math.max(1.2, 3.2 / s); x.strokeStyle = `rgba(255,77,122,${(.85 * (1 - pu)).toFixed(2)})`; x.stroke(); }
          x.shadowColor = 'rgba(255,77,122,.9)'; x.shadowBlur = 14 / s;
          x.beginPath(); x.arc(bp.x, bp.y, br, 0, 7); x.fillStyle = '#ff4d7a'; x.fill();
          x.shadowBlur = 0; x.beginPath(); x.arc(bp.x - br * .3, bp.y - br * .35, br * .35, 0, 7); x.fillStyle = '#fff'; x.fill();
          x.restore();
        }
      }
      // digitações do soprano como nos prints: próximas em círculos pretos de borda branca,
      // a atual laranja brilhando com o número da casa grande laranja ao lado e a corda dourada
      if (v.k !== 'right' && !introWide) {
        const posOf = n => { const af = capo + Math.max(1, n.f); const dp = n.f > 0 ? D(af) - (D(af) - D(af - 1)) * .3 : (D(capo) - 14); return { x: -dp, y: SY(n.s, Math.max(0, dp)), dp }; };
        let ci = -1; for (let i = 0; i < this.mel.length; i++) { if (this.mel[i].t <= now + 1e-6) ci = i; else break; }
        const cur = ci >= 0 ? this.mel[ci] : null;
        const curOn = cur && now - cur.t < Math.max(cur.hold || cur.d, .45);
        if (curOn) { // corda dourada brilhando da nota atual em direção ao corpo
          const cp = posOf(cur); x.save(); x.strokeStyle = 'rgba(255,205,90,.95)'; x.lineWidth = Math.max(1.6, 3.4 / s);
          x.shadowColor = 'rgba(255,190,60,.55)'; x.shadowBlur = 7 / s; x.lineCap = 'round';
          x.beginPath(); x.moveTo(cp.x, cp.y); x.lineTo(-BRIDGE_D, SY(cur.s, BRIDGE_D)); x.stroke(); x.restore();
        }
        const seen = new Set();
        for (let i = Math.max(0, ci); i < this.mel.length && i <= ci + 5; i++) {
          const n = this.mel[i]; if (n.t > now + 3.2 / Math.max(.4, this.spb)) break;
          const key = n.s + ':' + n.f; if (i !== ci && seen.has(key)) continue; seen.add(key);
          const pp = posOf(n), r = clamp(14 / s, 4.6, 7.2), isCur = i === ci && curOn;
          const vcol = this.mode === 'full' && DH.voiceColor ? DH.voiceColor('soprano') : '#ff8c1a';
          x.save(); x.globalAlpha = (isCur ? 1 : .42) * (this.mode === 'full' && DH.voiceDim ? DH.voiceDim(n) : 1); // prévia discreta; destaque só tocando
          if (isCur) { x.shadowColor = vcol; x.shadowBlur = 13 / s; }
          x.beginPath(); x.arc(pp.x, pp.y, r, 0, 7);
          x.fillStyle = isCur ? vcol : 'rgba(8,7,6,.92)'; x.fill();
          x.lineWidth = Math.max(1.4, 2.6 / s); x.strokeStyle = isCur ? '#fff' : (this.mode === 'full' && DH.desatColor ? DH.desatColor(vcol) : 'rgba(255,255,255,.92)'); x.stroke();
          x.shadowBlur = 0; x.fillStyle = isCur ? '#1a1206' : (this.mode === 'full' && DH.desatColor ? DH.desatColor(vcol) : '#fff');
          x.font = `800 ${(r * 1.05).toFixed(2)}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.save(); x.translate(pp.x, pp.y); x.rotate(-cam.a); x.fillText(n.f === 0 ? '0' : String(n.f), 0, r * .05); x.restore(); x.textBaseline = 'alphabetic';
          if (isCur && n.f > 0) { // número da casa grande, laranja, ao lado (lado dos números das casas)
            x.fillStyle = vcol; x.font = `900 ${(36 / s).toFixed(2)}px system-ui,sans-serif`;
            x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 5 / s;
            x.save(); x.translate(pp.x, pp.y + fbh(Math.max(0, pp.dp)) - SY(n.s, Math.max(0, pp.dp)) + 21 / s); x.rotate(-cam.a); x.fillText(String(n.f), 0, 0); x.restore();
          }
          x.restore();
        }
      }
      // FINGERSTYLE 2D: baixo e acompanhamento com marcadores e bolinha na cor da voz
      if (this.finger && v.k !== 'right' && !introWide) {
        const posOfV = n => { const af = capo + Math.max(1, n.f); const dp = n.f > 0 ? D(af) - (D(af) - D(af - 1)) * .3 : (D(capo) - 14); return { x: -dp, y: SY(n.s, Math.max(0, dp)) }; };
        for (const vkey of ['bass', 'inner']) {
          const list = this.notes.filter(n => DH.voiceOfNote && DH.voiceOfNote(n) === vkey);
          const col = DH.voiceColor ? DH.voiceColor(vkey) : '#fff', colPrev = DH.desatColor ? DH.desatColor(col) : col;
          let j = -1; for (let i = 0; i < list.length; i++) { if (list[i].t <= now + 1e-6) j = i; else break; }
          const seenV = new Set();
          for (let i = Math.max(0, j); i < list.length && i <= j + 4; i++) {
            const n = list[i]; if (n.t > now + 3.2 / Math.max(.4, this.spb)) break;
            const key = n.s + ':' + n.f; if (i !== j && seenV.has(key)) continue; seenV.add(key);
            const isCur = i === j && now - n.t < Math.max(n.hold || n.d, .45), pp = posOfV(n), r = clamp(14 / s, 4.6, 7.2);
            x.save(); x.globalAlpha = (isCur ? 1 : .42) * (DH.voiceDim ? DH.voiceDim(n) : 1);
            if (isCur) { x.shadowColor = col; x.shadowBlur = 13 / s; }
            x.beginPath(); x.arc(pp.x, pp.y, r, 0, 7); x.fillStyle = isCur ? col : 'rgba(8,7,6,.92)'; x.fill();
            x.lineWidth = Math.max(1.4, 2.6 / s); x.strokeStyle = isCur ? '#fff' : colPrev; x.stroke(); x.shadowBlur = 0;
            x.fillStyle = isCur ? '#1a1206' : colPrev; x.font = `800 ${(r * 1.05).toFixed(2)}px system-ui,sans-serif`;
            x.textAlign = 'center'; x.textBaseline = 'middle';
            x.save(); x.translate(pp.x, pp.y); x.rotate(-cam.a); x.fillText(String(n.f), 0, r * .05); x.restore();
            x.textBaseline = 'alphabetic'; x.restore();
          }
          // bolinha da voz saltando para a próxima nota dela
          const cur = list[j], nxt = list[j + 1];
          if (cur && nxt && this.introElapsed() >= 1.3) {
            const flight = Math.min(nxt.t - cur.t, 0.7 / Math.max(.2, this.spb)), startT = nxt.t - flight;
            if (flight > 0.02 && now >= startT && now < nxt.t) {
              const u = (now - startT) / flight, A = posOfV(cur), B = posOfV(nxt), lift = 12 / Math.max(1, s * .5);
              const arcPt = q => { const h = Math.sin(Math.PI * q) * lift; return { x: A.x + (B.x - A.x) * q + h * .82, y: A.y + (B.y - A.y) * q + h * .57 }; };
              x.save(); x.globalAlpha = (DH.voiceDim ? DH.voiceDim(nxt) : 1) * .85; x.lineCap = 'round'; x.strokeStyle = col;
              for (let i = 1; i <= 20; i++) { const p0 = arcPt(u * (i - 1) / 20), p1 = arcPt(u * i / 20);
                x.globalAlpha = (DH.voiceDim ? DH.voiceDim(nxt) : 1) * (0.08 + 0.8 * Math.pow(i / 20, 1.6));
                x.lineWidth = Math.max(1.2, (2 + 5.5 * (i / 20)) / s);
                x.beginPath(); x.moveTo(p0.x, p0.y); x.lineTo(p1.x, p1.y); x.stroke(); }
              const bp = arcPt(u), br = clamp(9 / s, 3.1, 4.8);
              x.globalAlpha = DH.voiceDim ? DH.voiceDim(nxt) : 1; x.shadowColor = col; x.shadowBlur = 14 / s;
              x.beginPath(); x.arc(bp.x, bp.y, br, 0, 7); x.fillStyle = col; x.fill();
              x.shadowBlur = 0; x.beginPath(); x.arc(bp.x - br * .3, bp.y - br * .35, br * .35, 0, 7); x.fillStyle = '#fff'; x.fill();
              x.restore();
            }
          }
        }
      }
      // bolinha do soprano de pingue-pongue + rastro + anel de impacto no pouso
      if (this.ball && v.k !== 'right' && this.introElapsed() >= 1.3) {
        const b = this.ball, lift = 12 / Math.max(1, s * .5);
        const arcPt = u => { const h = Math.sin(Math.PI * u) * lift; return { x: b.from.x + (b.to.x - b.from.x) * u + h * .82, y: b.from.y + (b.to.y - b.from.y) * u + h * .57 }; };
        x.save(); x.lineCap = 'round';
        if (!b.landed && b.u > 0.02) { // rastro: arco branco grosso que esmaece atrás da bolinha
          const SEG = 26;
          for (let i = 1; i <= SEG; i++) {
            const u0 = b.u * (i - 1) / SEG, u1 = b.u * i / SEG, p0 = arcPt(u0), p1 = arcPt(u1);
            x.strokeStyle = `rgba(255,255,255,${(0.08 + 0.85 * Math.pow(i / SEG, 1.6)).toFixed(2)})`;
            x.lineWidth = Math.max(1.2, (2 + 5.5 * (i / SEG)) / s);
            x.beginPath(); x.moveTo(p0.x, p0.y); x.lineTo(p1.x, p1.y); x.stroke();
          }
        }
        const bp = b.landed ? b.to : arcPt(b.u), br = clamp(9 / s, 3.1, 4.8);
        if (b.landed && b.age < 0.45) { const pu = b.age / 0.45; // anel de impacto
          x.beginPath(); x.arc(b.to.x, b.to.y, clamp(14 / s, 4.6, 7.2) * (1 + pu * 1.6), 0, 7);
          x.lineWidth = Math.max(1.2, 3.2 / s); x.strokeStyle = `rgba(255,170,70,${(.85 * (1 - pu)).toFixed(2)})`; x.stroke(); }
        x.shadowColor = 'rgba(255,255,255,.9)'; x.shadowBlur = 14 / s;
        const bg2 = x.createRadialGradient(bp.x - br * .35, bp.y - br * .4, br * .1, bp.x, bp.y, br * 1.05);
        bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(.7, '#f4f1ea'); bg2.addColorStop(1, '#cfc9bd');
        x.beginPath(); x.arc(bp.x, bp.y, br, 0, 7); x.fillStyle = bg2; x.fill();
        x.shadowBlur = 0; x.lineWidth = Math.max(.8, br * .1); x.strokeStyle = 'rgba(255,255,255,.95)'; x.stroke();
        x.restore();
      }
      // corda solta: anel "0" antes da pestana (como o "o" dos diagramas de acordes)
      const chips = [];
      if (v.k !== 'right' && v.k !== 'left') this.ob.forEach((o, si) => {
        if (o.a < .02) return; const rr = clamp(9.5 / s, 5.2, 9.5);
        // o "0" fica SEMPRE sobre a própria corda, na primeira casa livre; se a câmera estiver mais adiante, encosta na borda visível do braço
        const hw = Math.max(20, (W / 2 - 20) / s - rr); let d = D(capo) + (D(capo + 1) - D(capo)) * .5 + (si % 2) * rr * 2.1;
        d = Math.max(3, clamp(d, -cam.cx - hw, -cam.cx + hw)); const wx = -d, wy = SY(si, d);
        const dx = wx - cam.cx, dy = wy - cam.cy, ca = Math.cos(cam.a), sa = Math.sin(cam.a); const sx = v.x + W / 2 + s * (dx * ca - dy * sa), sy = v.y + H / 2 + s * (dx * sa + dy * ca);
        if (sx < v.x + 14 || sx > v.x + W - 14 || sy < v.y + 14 || sy > v.y + H - 14) { chips.push({ si, sx, sy, a: o.a }); return; }
        this.openRing(x, wx, wy, rr, o.a, s);
      });
      x.restore();
      // corda solta fora do quadro (ex.: câmera nas casas altas): aviso na borda
      chips.forEach((c, n) => { const right = c.sx > v.x + W / 2; const txt = right ? `corda ${c.si + 1} solta ○ ▶` : `◀ ○ corda ${c.si + 1} solta`; x.font = '700 12px system-ui,sans-serif'; const tw = x.measureText(txt).width + 14; const cx0 = right ? v.x + W - tw - 8 : v.x + 8, cy0 = v.y + 34 + n * 24; x.globalAlpha = Math.min(1, c.a * 1.2); x.fillStyle = 'rgba(20,17,12,.85)'; x.fillRect(cx0, cy0, tw, 20); x.strokeStyle = '#fff'; x.lineWidth = 1; x.strokeRect(cx0 + .5, cy0 + .5, tw - 1, 19); x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(txt, cx0 + 7, cy0 + 14.5); x.globalAlpha = 1; });
      // legenda da vista
      x.font = '700 12px system-ui,sans-serif'; x.textAlign = 'left'; x.fillStyle = 'rgba(216,193,140,.9)';
      if (this.camMode === 'both') x.fillText(v.k === 'right' ? 'MÃO DIREITA (p i m a)' : 'MÃO ESQUERDA (1 2 3 4)', v.x + 10, v.y + v.h - 10);
      
      x.restore();
    }
    /** Anel "0" = corda solta (toca sem apertar nenhuma casa). */
    openRing(x, px, py, r, alpha, s) {
      x.save(); x.globalAlpha = alpha; x.beginPath(); x.arc(px, py, r, 0, 7); x.fillStyle = 'rgba(15,13,10,.82)'; x.fill();
      x.lineWidth = Math.max(1.2, r * .2); x.strokeStyle = '#ffffff'; x.stroke();
      x.fillStyle = '#ffffff'; x.font = `800 ${(r * 1.15).toFixed(2)}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('0', px, py + r * .05); x.textBaseline = 'alphabetic';
      x.restore();
    }
    /** Bolinha colorida com o número do dedo (esquerda) ou a letra p-i-m-a (direita), sobre a corda. */
    bubble(x, px, py, r, col, label, alpha) {
      x.save(); x.globalAlpha = alpha; x.shadowColor = col; x.shadowBlur = r * 1.6;
      x.beginPath(); x.arc(px + r * .12, py + r * .16, r * 1.04, 0, 7); x.fillStyle = 'rgba(0,0,0,.45)'; x.fill();
      const g = x.createRadialGradient(px - r * .35, py - r * .4, r * .1, px, py, r * 1.05); g.addColorStop(0, '#ffffff'); g.addColorStop(.28, col); g.addColorStop(1, col);
      x.beginPath(); x.arc(px, py, r, 0, 7); x.fillStyle = g; x.fill(); x.lineWidth = Math.max(.8, r * .13); x.strokeStyle = 'rgba(255,255,255,.92)'; x.stroke();
      x.fillStyle = '#14110c'; x.font = `800 ${(r * 1.18).toFixed(2)}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, px, py + r * .06); x.textBaseline = 'alphabetic'; x.restore();
    }
  }
  Fretboard.prototype.voiceHit = function (px, py) {
    if (!this.voiceHits) return null;
    for (const h of this.voiceHits) if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h.key;
    return null;
  };
  Fretboard.prototype.overlay = function () { // legenda clicável das cores POR VOZ, também na reserva 2D
    this.legendHits = null; this.voiceHits = null; if (this.mode !== 'full') return;
    const x = this.x, W = this.c.width, H = this.c.height, S = W / 720;
    const rr = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
    const VF = DH.VOICE_FILTERS || [{ key: 'soprano', label: 'Soprano' }, { key: 'bass', label: 'Baixo' }, { key: 'inner', label: 'Acompanhamento' }];
    const solo = DH.getVoiceSolo ? DH.getVoiceSolo() : null;
    x.save(); x.font = `700 ${19 * S}px "DM Sans",system-ui,sans-serif`; x.textBaseline = 'middle';
    const vw = VF.map(v => x.measureText(v.label).width + 46 * S);
    const vtotal = vw.reduce((a, b) => a + b, 0) + 12 * S * 2;
    let vx = (W - vtotal) / 2; const vy = H * 1070 / 1280;
    this.voiceHits = [];
    VF.forEach((v, k) => {
      const col = DH.voiceColor ? DH.voiceColor(v.key) : '#fff', sel = solo === v.key, dim = solo && !sel;
      this.voiceHits.push({ key: v.key, x: vx, y: vy - 26 * S, w: vw[k], h: 52 * S });
      x.save(); x.globalAlpha = dim ? .4 : 1;
      rr(vx, vy - 26 * S, vw[k], 52 * S, 26 * S);
      x.fillStyle = sel ? col + '33' : 'rgba(10,12,16,.88)'; x.fill();
      x.strokeStyle = sel ? col : 'rgba(255,255,255,.25)'; x.lineWidth = (sel ? 2.6 : 1.4) * S; x.stroke();
      x.beginPath(); x.arc(vx + 22 * S, vy, 11 * S, 0, 7); x.fillStyle = col; x.fill();
      x.lineWidth = 1.6 * S; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = sel ? col : '#fff'; x.textAlign = 'left'; x.fillText(v.label, vx + 40 * S, vy + S);
      x.restore(); vx += vw[k] + 12 * S;
    }); x.restore();
  };
  DH.Fretboard = Fretboard;
})(typeof window !== 'undefined' ? window : globalThis);
