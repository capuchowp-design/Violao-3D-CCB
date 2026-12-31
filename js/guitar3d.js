/* Violão 3D CCB — cena 16:9 aprovada por W (amostra v3): violão folk inteiro
 * com corte meia-lua côncavo em C na metade inferior (lado da mizinha),
 * escudo vinho, cabeça/cravelhas à direita, caixa à esquerda, Mi grave por
 * cima e mizinha por baixo. Abertura: violão inteiro de costas gira para a
 * frente durante a aproximação e encaixa na posição de execução.
 * Motor de notas/modos reaproveitado do Soprano e Acordes CCB: acordes ao
 * fundo = segundo violão invisível (só o solo anima); baixo anima no modo
 * solo+baixo; fingerstyle com cores por voz e legenda clicável. */
(function (G) {
  'use strict';
  const DH = (G.DH = G.DH || {});
  const isSolo = n => n.role === 'melody' || n.role === 'solo';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = v => v * v * (3 - 2 * v);
  const now_s = () => (G.performance ? G.performance.now() : Date.now()) / 1000;

  /* ---------- cor de destaque e cores por voz (do Soprano v3.5) ---------- */
  let ACC = '#a6f01e', ACCV = [.65, .94, .12], RGB = '166,240,30', LIGHT = '219,249,165';
  DH.setAccent = hex => {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return ACC;
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    ACC = hex.toLowerCase(); ACCV = c.map(v => v / 255); RGB = c.join(',');
    LIGHT = c.map(v => Math.round(v + (255 - v) * .6)).join(',');
    if (G.document) G.document.documentElement.style.setProperty('--acc', ACC);
    return ACC;
  };
  DH.getAccent = () => ACC;
  const VOICE_PALETTE = ['#ff4d7a', '#2f9bff', '#f2b233', '#a56bff', '#19c98a', '#ff7a1a'];
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const dist2 = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return (x[0]-y[0])**2 + (x[1]-y[1])**2 + (x[2]-y[2])**2; };
  function voiceColors() {
    const pick = (pref, taken) => dist2(pref, ACC) > 9000 && !taken.includes(pref) ? pref
      : VOICE_PALETTE.filter(h => !taken.includes(h))
          .reduce((a, b) => Math.min(dist2(b, ACC), ...taken.map(x => dist2(b, x))) > Math.min(dist2(a, ACC), ...taken.map(x => dist2(a, x))) ? b : a);
    const bass = pick('#ff4d7a', []);
    const inner = pick('#2f9bff', [bass]);
    return { soprano: ACC, bass, inner };
  }
  DH.voiceColor = key => voiceColors()[key] || ACC;
  DH.getBassColor = () => voiceColors().bass;
  const VOICE_FILTERS = [
    { key: 'bass', label: 'Baixo' },
    { key: 'soprano', label: 'Soprano' },
    { key: 'inner', label: 'Acompanhamento' }];
  DH.VOICE_FILTERS = VOICE_FILTERS;
  const voiceOf = n => !n ? null : n.role === 'bass' ? 'bass' : isSolo(n) ? 'soprano' : 'inner';
  DH.voiceOfNote = voiceOf;
  DH.voiceColorOfNote = n => DH.voiceColor(voiceOf(n));
  let VOICE_SOLO = null;
  DH.getVoiceSolo = () => VOICE_SOLO;
  DH.setVoiceSolo = k => { VOICE_SOLO = VOICE_FILTERS.some(v => v.key === k) ? k : null; return VOICE_SOLO; };
  DH.voiceDim = n => (!VOICE_SOLO || VOICE_SOLO === voiceOf(n)) ? 1 : 0.14;
  DH.desatColor = (hex, amt) => { const c = hexRgb(hex), g = Math.round(.299 * c[0] + .587 * c[1] + .114 * c[2]);
    const m = c.map(v => Math.round(v + (g - v) * (amt === undefined ? .72 : amt)));
    return 'rgb(' + m.join(',') + ')'; };
  const voiceRgb = key => hexRgb(DH.voiceColor(key)).join(',');
  const voiceLight = key => hexRgb(DH.voiceColor(key)).map(v => Math.round(v + (255 - v) * .6)).join(',');
  const bassRgb = () => hexRgb(DH.voiceColor('bass')).join(',');
  const bassLight = () => hexRgb(DH.voiceColor('bass')).map(v => Math.round(v + (255 - v) * .6)).join(',');
  const bassVec = () => hexRgb(DH.voiceColor('bass')).map(v => v / 255);

  /* ---------- matemática / geometria da amostra aprovada ---------- */
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], mul = (a, s) => [a[0]*s, a[1]*s, a[2]*s];
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2], cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], nrm = a => mul(a, 1/Math.hypot(...a));
  function mmul(a, b) { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j*4+i] += a[k*4+i] * b[j*4+k]; return r; }
  function look(e, t, up) { const z = nrm(sub(e, t)), x = nrm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]); }
  function persp(fov, a, n, f) { const t = 1/Math.tan(fov/2); return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]); }
  function ortho(s, n, f) { return new Float32Array([1/s,0,0,0,0,1/s,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]); }
  const lerp = (a, b, u) => a + (b - a) * u, lerp3 = (a, b, u) => [lerp(a[0],b[0],u), lerp(a[1],b[1],u), lerp(a[2],b[2],u)];
  const L = 36, fx = n => L * (1 - Math.pow(2, -n/12)), XEND = fx(19);
  const neckHW = x => 1.62 + .030 * x;
  const strZ = (s, x) => (-1 + s * 0.4) * (neckHW(Math.min(Math.max(x, 0), 24)) - .22); // corda 0 = mizinha (-z, embaixo); corda 5 = Mi grave (+z, em cima)

  /* ---------- estado da cena (um canvas no aplicativo) ---------- */
  const W = 1280, H = 720;
  let RW = 1280, RH = 720, gl3 = null, gl = null, meshes = [], woodTex = null;
  let main = null, depth = null, post = null, tex = null, fb = null, msF = null, rsF = null, colT = null, depT = null;
  let VP = null, EYE = null, FDIST = 35, FRONTK = 1;
  let QUALITY = 'normal', MSAA = 2, SM = 1024, DOF_ON = true;
  const U = (p, n) => gl.getUniformLocation(p, n);

  function mesh(P, N, UV, mat, col, extra = {}) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    [[P,3],[N,3],[UV,2]].forEach(([d,n],i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
    const m = Object.assign({ vao, n: P.length/3, mat, col, glow: 0 }, extra); meshes.push(m); return m; }
  function builder() { const P = [], N = [], Uv = []; return { P, N, U: Uv,
    tri(a,b,c,na,nb,nc,ua=[0,0],ub=[0,0],uc=[0,0]) { P.push(...a,...b,...c); N.push(...na,...nb,...nc); Uv.push(...ua,...ub,...uc); },
    quad(a,b,c,d,n,u) { n = n || nrm(cross(sub(b,a), sub(c,a))); u = u || [[a[0],a[2]],[b[0],b[2]],[c[0],c[2]],[d[0],d[2]]]; this.tri(a,b,c,n,n,n,u[0],u[1],u[2]); this.tri(a,c,d,n,n,n,u[0],u[2],u[3]); } }; }
  function tube(B, pts, r, seg = 14, caps = true) { const rings = [];
    for (let i = 0; i < pts.length; i++) { const d = nrm(sub(pts[Math.min(i+1, pts.length-1)], pts[Math.max(i-1, 0)]));
      const a = nrm(cross(d, Math.abs(d[1]) > .9 ? [1,0,0] : [0,1,0])), b = cross(d, a), R = typeof r === 'function' ? r(i) : r, ring = [];
      for (let j = 0; j <= seg; j++) { const t = j/seg*Math.PI*2, n = add(mul(a, Math.cos(t)), mul(b, Math.sin(t))); ring.push([add(pts[i], mul(n, R)), n, [i, j/seg]]); } rings.push({ ring, d }); }
    for (let i = 0; i < rings.length-1; i++) for (let j = 0; j < seg; j++) { const a = rings[i].ring[j], b = rings[i+1].ring[j], c = rings[i+1].ring[j+1], d = rings[i].ring[j+1]; B.tri(a[0],b[0],c[0],a[1],b[1],c[1],a[2],b[2],c[2]); B.tri(a[0],c[0],d[0],a[1],c[1],d[1],a[2],c[2],d[2]); }
    if (caps) for (const [k,s] of [[0,-1],[rings.length-1,1]]) { const { ring, d } = rings[k], n = mul(d, s); for (let j = 0; j < seg; j++) B.tri(pts[k], ring[j][0], ring[j+1][0], n, n, n); } }
  function slab(B, poly, y0, y1, bev) { const n = poly.length, c = poly.reduce((a,p) => [a[0]+p[0]/n, a[1]+p[1]/n], [0,0]);
    const ins = poly.map(p => { const d = [c[0]-p[0], c[1]-p[1]], l = Math.hypot(...d); return [p[0]+d[0]/l*bev, p[1]+d[1]/l*bev]; });
    for (let i = 0; i < n; i++) { const j = (i+1)%n, a = poly[i], b = poly[j];
      B.tri([c[0],y1,c[1]], [ins[i][0],y1,ins[i][1]], [ins[j][0],y1,ins[j][1]], [0,1,0],[0,1,0],[0,1,0], c, ins[i], ins[j]);
      let en = nrm([b[1]-a[1], 0, a[0]-b[0]]); if ((a[0]+b[0])/2*en[0] + (a[1]+b[1])/2*en[2] < c[0]*en[0] + c[1]*en[2]) en = mul(en, -1);
      const m = nrm(add(en, [0,1,0]));
      B.quad([ins[i][0],y1,ins[i][1]], [a[0],y1-bev,a[1]], [b[0],y1-bev,b[1]], [ins[j][0],y1,ins[j][1]], m);
      B.quad([a[0],y1-bev,a[1]], [a[0],y0,a[1]], [b[0],y0,b[1]], [b[0],y1-bev,b[1]], en); } }
  const M = (B, mat, col, e) => mesh(B.P, B.N, B.U, mat, col, e);
  function disc(x, z, r, y, col, mat) { const B = builder(), p = []; for (let i = 0; i < 28; i++) { const a = i/28*Math.PI*2; p.push([x+r*Math.cos(a), z+r*Math.sin(a)]); } slab(B, p, y-.05, y, .02); M(B, mat, col); }

  function buildScene() {
const M=(B,mat,col,e)=>mesh(B.P,B.N,B.U,mat,col,e);
// fretboard (slightly radiused), binding and neck
{let B=builder();const nx=40,nz=16;const pt=(i,j)=>{const x=XEND*i/nx,w=neckHW(x),z=-w+2*w*j/nz;return[x,-.06*(z/w)**2,z]};
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)B.quad(pt(i,j),pt(i,j+1),pt(i+1,j+1),pt(i+1,j),[0,1,0]);M(B,1,[.012,.007,.005]);
 for(const s of [-1,1]){B=builder();tube(B,[[0,-.13,s*(neckHW(0)+.02)],[XEND,-.13,s*(neckHW(XEND)+.02)]],.085,10);M(B,0,[.55,.48,.38]);}
 B=builder();slab(B,[[0,-neckHW(0)],[XEND,-neckHW(XEND)],[XEND,neckHW(XEND)],[0,neckHW(0)]],-1.0,-.12,.3);M(B,1,[.10,.034,.018]);
 // costas do braco em perfil C arredondado (verso visivel na abertura)
 B=builder();const bk=(i,j)=>{const x=-.3+(XEND+.3)*i/36,w=neckHW(Math.max(x,0))*.985,z=-w+2*w*j/18;
  return[x,-.10-1.04*Math.sqrt(Math.max(0,1-(z/w)**2)),z]};
 for(let i=0;i<36;i++)for(let j=0;j<18;j++)B.quad(bk(i,j),bk(i+1,j),bk(i+1,j+1),bk(i,j+1));
 M(B,1,[.16,.055,.028])}
// frets, nut, dots
for(let n=1;n<=19;n++){const x=fx(n),w=neckHW(x),B=builder(),p=[];for(let j=0;j<=12;j++){const z=-w+2*w*j/12;p.push([x,.015-.06*(z/w)**2,z])}tube(B,p,.075,12);M(B,2,[.83,.76,.68])}
{const B=builder();slab(B,[[-.34,-neckHW(0)-.03],[0,-neckHW(0)-.03],[0,neckHW(0)+.03],[-.34,neckHW(0)+.03]],-.2,.2,.07);M(B,0,[.80,.70,.52])}
for(const n of [3,5,7,9,15,17])disc((fx(n-1)+fx(n))/2,0,.2,.012,[.50,.47,.40],0);
for(const z of [-.75,.75])disc((fx(11)+fx(12))/2,z,.2,.012,[.50,.47,.40],0);
// headstock
const HS=[[-.3,-1.66],[-1.6,-1.95],[-7.2,-2.45],[-7.7,-1.6],[-7.45,0],[-7.7,1.6],[-7.2,2.45],[-1.6,1.95],[-.3,1.66]];
{let B=builder();slab(B,HS,-.75,-.08,.16);M(B,1,[.025,.005,.005]);B=builder();slab(B,HS.map(p=>[p[0],p[1]*1.012]),-.95,-.76,.05);M(B,1,[.07,.018,.014]);
 // verso da cabeca fechado (sem marca/logotipo)
 B=builder();for(let i=0;i<HS.length;i++){const a=HS[i],b=HS[(i+1)%HS.length];
  B.tri([-4.1,-.96,0],[b[0],-.96,b[1]*1.012],[a[0],-.96,a[1]*1.012],[0,-1,0],[0,-1,0],[0,-1,0])}
 M(B,1,[.09,.022,.017])}
// tuners + strings
const posts=[[-2.0,-1.35],[-3.8,-1.55],[-5.6,-1.75],[-5.6,1.75],[-3.8,1.55],[-2.0,1.35]];
const strings=[];
for(let s=0;s<6;s++){const [px,pz]=posts[s],side=Math.sign(pz),chrome=[.72,.74,.76];
 disc(px,pz,.36,-.02,chrome,2);{const B=builder();tube(B,[[px,-1.20,pz],[px,-.80,pz]],.30,14);M(B,2,chrome)}let B=builder();tube(B,[[px,-.08,pz],[px,.55,pz],[px,.62,pz],[px,.95,pz],[px,1.0,pz]],i=>[.17,.17,.24,.19,.1][i],18);M(B,2,chrome);
 B=builder();const wound=s>1;
 if(wound){const c=[];for(let i=0;i<=80;i++){const a=i/80*Math.PI*2*4;c.push([px+.205*Math.cos(a),.18+.3*i/80,pz+.205*Math.sin(a)])}tube(B,c,.036,8);M(B,2,[.66,.45,.27]);B=builder()}
 // tuner button on the side of the headstock
 const edge=1.95+(-px-1.6)*.09;B=builder();tube(B,[[px,-.45,pz],[px,-.45,side*(edge+.75)]],.13,12);M(B,2,chrome);
 B=builder();const z0=side*(edge+.65),z1=side*(edge+1.55);tube(B,[[px,-.45,z0],[px,-.45,z0+side*.15],[px,-.45,z0+side*.35],[px,-.45,z1-side*.15],[px,-.45,z1]],i=>[.2,.4,.5,.46,.26][i],20);M(B,2,chrome);
 const r=[.021,.026,.036,.047,.060,.072][s],col=wound?(s>2?[.62,.43,.27]:[.66,.50,.32]):[.80,.80,.82];
 B=builder();const a=[px,.38,pz-side*.18],n=[-.14,.27,strZ(s,0)];tube(B,[a,n],r,8);M(B,wound?3:2,col);
 B=builder();tube(B,[n,[0,.27,strZ(s,0)],[12,.30,strZ(s,12)],[24,.34,strZ(s,24)],[36,.42,strZ(s,36)],[36.95,.30,strZ(s,36)]],r,10);strings[s]=M(B,wound?3:2,col,{str:s})}

// ---------- caixa folk/dreadnought com corte meia-lua (cutaway) do lado da
// mizinha (-z, metade inferior na tela): ombros largos, cintura rasa, bojo
// inferior grande. Juncao ~casa 14 (x=20), boca x=27.5, cavalete x=36 (=L),
// fundo x=47.4. Referencia de W: tampo natural dourado, escudo vinho em gota.
const BODY_TOP=-.32, HOLE=[27.5,0], HOLE_R=2.78;
function spline(pts,n){const out=[];for(let i=0;i<pts.length-1;i++){const p0=pts[Math.max(i-1,0)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(i+2,pts.length-1)];
 for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;out.push([0,1].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)))}}out.push(pts.at(-1));return out}
// lado do Mi grave (+z, metade superior na tela): ombro inteiro
const profPlus=[[19.5,0],[19.7,3.2],[20.4,5.6],[21.6,7.3],[23.2,8.15],[25.2,8.45],[27.5,8.25],[29.8,7.85],[32,7.65],[34.5,8.3],[37,9.7],[39.5,10.8],[41.5,11.25],[43.5,10.9],[45.3,9.6],[46.6,7.2],[47.2,4.2],[47.4,0]];
// lado da mizinha (-z): corte meia-lua em C junto a juncao (correcao de W:
// nao e diagonal — a borda sai da escala, escava o ombro em arco concavo
// com fundo em [24.45,-5.3], volta rumo ao braco formando a pontinha em
// [23.65,-7.25] e so entao desce para o ombro/bojo, como na referencia)
const profMinus=[[20.2,-2.30],[20.9,-2.40],[21.8,-2.62],[22.7,-3.08],[23.5,-3.75],[24.15,-4.55],[24.45,-5.30],[24.25,-6.05],[23.8,-6.70],[23.65,-7.25],[24.25,-7.80],[25.5,-8.15],[26.9,-8.35],[28.5,-8.22],[29.8,-8.05],[32,-7.65],[34.5,-8.3],[37,-9.7],[39.5,-10.8],[41.5,-11.25],[43.5,-10.9],[45.3,-9.6],[46.6,-7.2],[47.2,-4.2],[47.4,0]];
const sidePlus=spline(profPlus,10).map(p=>[p[0],Math.max(0,p[1])]);
const sideMinus=spline(profMinus,10).map(p=>[p[0],Math.min(0,p[1])]);
const outline=[...sidePlus,...sideMinus.slice(0,-1).reverse()];
const inset=(pts,cx,k)=>pts.map(p=>[cx+(p[0]-cx)*k,p[1]*k]);
{ // laterais + fundo (madeira escura), com chanfro no tampo e no fundo
 const levels=[[inset(outline,33.4,.988),BODY_TOP],[outline,BODY_TOP-.28],[outline,-4.85],[inset(outline,33.4,.965),-5.25]];
 let B=builder();const n=outline.length;
 for(let l=0;l<levels.length-1;l++){const[A,ya]=levels[l],[C,yb]=levels[l+1];
  for(let i=0;i<n;i++){const j=(i+1)%n;const a=[A[i][0],ya,A[i][1]],b=[A[j][0],ya,A[j][1]],c=[C[j][0],yb,C[j][1]],d=[C[i][0],yb,C[i][1]];
   let en=nrm(cross(sub(b,a),sub(d,a)));if((a[0]-33.4)*en[0]+a[2]*en[2]<0)en=mul(en,-1);B.quad(a,b,c,d,en)}}
 M(B,1,[.13,.042,.020]);
 B=builder();const[back,yb]=levels[3];for(let i=0;i<n;i++){const j=(i+1)%n;
  B.tri([33.4,yb,0],[back[j][0],yb,back[j][1]],[back[i][0],yb,back[i][1]],[0,-1,0],[0,-1,0],[0,-1,0])}
 M(B,1,[.12,.040,.020]);
 // tampo spruce claro com boca de verdade (grade polar da boca ate o contorno)
 B=builder();const NA=160,fr=[0,.06,.16,.32,.55,.8,1],R=[];
 for(let i=0;i<=NA;i++){const a=i/NA*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);let best=1e9;
  for(let k=0;k<n;k++){const p=outline[k],q=outline[(k+1)%n],ex=q[0]-p[0],ez=q[1]-p[1],den=dx*ez-dz*ex;if(!den)continue;
   const t=((p[0]-HOLE[0])*ez-(p[1]-HOLE[1])*ex)/den,u=((p[0]-HOLE[0])*dz-(p[1]-HOLE[1])*dx)/den;
   if(t>0&&u>=0&&u<=1)best=Math.min(best,t)}
  R.push(best)}
 const tp=(i,f)=>{const a=i/NA*Math.PI*2,r=HOLE_R+(R[i]-HOLE_R)*f;return[HOLE[0]+r*Math.cos(a),BODY_TOP,HOLE[1]+r*Math.sin(a)]};
 for(let i=0;i<NA;i++)for(let j=0;j<fr.length-1;j++)B.quad(tp(i,fr[j]),tp(i+1,fr[j]),tp(i+1,fr[j+1]),tp(i,fr[j+1]),[0,1,0]);
 M(B,1,[.27,.12,.034]);
 // parede interna da boca + fundo interno escuro
 B=builder();for(let i=0;i<64;i++){const a=i/64*Math.PI*2,b=(i+1)/64*Math.PI*2;
  B.quad([HOLE[0]+HOLE_R*Math.cos(a),BODY_TOP,HOLE_R*Math.sin(a)],[HOLE[0]+HOLE_R*Math.cos(b),BODY_TOP,HOLE_R*Math.sin(b)],
         [HOLE[0]+HOLE_R*Math.cos(b),-2.7,HOLE_R*Math.sin(b)],[HOLE[0]+HOLE_R*Math.cos(a),-2.7,HOLE_R*Math.sin(a)],
         nrm([-Math.cos((a+b)/2),0,-Math.sin((a+b)/2)]))}M(B,1,[.030,.015,.008]);
 disc(HOLE[0],0,HOLE_R+.02,-2.7,[.020,.010,.005],1);
 // roseta: aneis concentricos
 const ring=(r0,r1,y,col,mat)=>{const B=builder();for(let i=0;i<96;i++){const a=i/96*Math.PI*2,b=(i+1)/96*Math.PI*2;
   B.quad([HOLE[0]+r0*Math.cos(a),y,r0*Math.sin(a)],[HOLE[0]+r1*Math.cos(a),y,r1*Math.sin(a)],
          [HOLE[0]+r1*Math.cos(b),y,r1*Math.sin(b)],[HOLE[0]+r0*Math.cos(b),y,r0*Math.sin(b)],[0,1,0])}M(B,mat,col)};
 ring(2.78,2.86,BODY_TOP+.012,[.05,.025,.012],1);ring(2.86,2.94,BODY_TOP+.012,[.46,.37,.25],1);
 ring(2.94,3.06,BODY_TOP+.012,[.24,.11,.05],1);ring(3.06,3.14,BODY_TOP+.012,[.46,.37,.25],1);
 ring(3.14,3.22,BODY_TOP+.012,[.05,.025,.012],1);
 // escudo/pickguard vinho em gota, lado da mizinha (-z), sem cobrir boca/cordas
 {const pg=[[25.0,-3.35],[26.0,-5.00],[27.8,-6.40],[30.0,-7.15],[32.4,-6.90],[34.2,-5.70],[34.7,-4.30],[33.9,-3.35],[31.6,-3.12],[29.6,-3.50],[27.9,-3.62],[26.3,-3.55]];
  const sm=[];for(let i=0;i<pg.length;i++){const p0=pg[(i-1+pg.length)%pg.length],p1=pg[i],p2=pg[(i+1)%pg.length],p3=pg[(i+2)%pg.length];
   for(let j=0;j<8;j++){const t=j/8,t2=t*t,t3=t2*t;sm.push([0,1].map(k=>.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3)))}}
  B=builder();slab(B,sm,BODY_TOP+.015,BODY_TOP+.085,.05);M(B,1,[.04,.003,.006])}
 // filete/binding claro no contorno do tampo + filete escuro interno
 B=builder();tube(B,[...inset(outline,33.4,.994).map(p=>[p[0],BODY_TOP-.05,p[1]]),[outline[0][0],BODY_TOP-.05,outline[0][1]]],.17,10);M(B,0,[.42,.34,.23]);
 B=builder();tube(B,[...inset(outline,33.4,.972).map(p=>[p[0],BODY_TOP+.01,p[1]]),[inset(outline,33.4,.972)[0][0],BODY_TOP+.01,0]],.06,8);M(B,0,[.10,.05,.025]);
 // cavalete escuro com asas, rastilho claro e pinos (corda termina no pino)
 B=builder();slab(B,[[35.25,-2.5],[35.5,-3.95],[36.95,-3.95],[37.55,-2.6],[37.55,2.6],[36.95,3.95],[35.5,3.95],[35.25,2.5]],BODY_TOP,.20,.12);M(B,1,[.035,.018,.011]);
 B=builder();slab(B,[[35.88,-2.35],[36.12,-2.35],[36.12,2.35],[35.88,2.35]],.20,.40,.05);M(B,0,[.55,.47,.34]);
 for(let s2=0;s2<6;s2++){disc(36.95,strZ(s2,36),.17,.30,[.52,.44,.32],0);disc(36.95,strZ(s2,36),.07,.315,[.06,.03,.015],0)}
 // salto do braco na juncao com a caixa
 const heel=[[17.8,-.95],[19.6,-.95],[20.6,-2.2],[21.3,-4.7],[20.2,-4.95],[19.4,-3.4],[18.6,-1.7]];
 B=builder();const zh=1.58;
 for(let i=0;i<heel.length;i++){const a=heel[i],b=heel[(i+1)%heel.length];
  let en=nrm([b[1]-a[1],a[0]-b[0],0]);if((a[0]-19.6)*en[0]+(a[1]+2.6)*en[1]<0)en=mul(en,-1);
  B.quad([a[0],a[1],-zh],[b[0],b[1],-zh],[b[0],b[1],zh],[a[0],a[1],zh],en)}
 for(const sgn of[-1,1])for(let i=1;i<heel.length-1;i++)
  B.tri([heel[0][0],heel[0][1],sgn*zh],[heel[i][0],heel[i][1],sgn*zh],[heel[i+1][0],heel[i+1][1],sgn*zh],[0,0,sgn],[0,0,sgn],[0,0,sgn]);
 M(B,1,[.10,.034,.018]);
}
// ---------- procedural textures
    // capotraste 3D (um por casa 1-7; só o da casa escolhida é desenhado)
    for (let cp = 1; cp <= 7; cp++) {
      const cx = fx(cp) - .22, w = neckHW(cx);
      let B = builder(); tube(B, [[cx,.42,-w-.28],[cx,.50,-w*.5],[cx,.52,0],[cx,.50,w*.5],[cx,.42,w+.28]], .17, 14); M(B, 0, [.035,.035,.04], { capo: cp });
      B = builder(); tube(B, [[cx,.46,-w-.28],[cx,-.35,-w-.34],[cx,-.95,-w-.18]], .13, 12); M(B, 0, [.05,.05,.055], { capo: cp });
      B = builder(); tube(B, [[cx,.46,w+.28],[cx,-.30,w+.36]], .12, 12); M(B, 2, [.62,.64,.66], { capo: cp });
      B = builder(); tube(B, [[cx,-.95,-w-.18],[cx+.55,-1.35,-w-.05],[cx+1.25,-1.45,-w+.15]], i => [.14,.17,.10][i], 12); M(B, 0, [.04,.04,.045], { capo: cp });
      B = builder(); slab(B, [[cx-.16,-w-.05],[cx+.16,-w-.05],[cx+.16,w+.05],[cx-.16,w+.05]], .18, .34, .05); M(B, 0, [.16,.13,.10], { capo: cp });
    }
  }
  function prog(v, f) { const p = gl.createProgram(); for (const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); return p; }
  function allocTargets() {
    gl3.width = RW; gl3.height = RH;
    if (tex) gl.deleteTexture(tex);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    for (const [k,v] of [['MIN_FILTER',gl.LINEAR],['MAG_FILTER',gl.LINEAR],['COMPARE_MODE',gl.COMPARE_REF_TO_TEXTURE],['WRAP_S',gl.CLAMP_TO_EDGE],['WRAP_T',gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+k], v);
    if (!fb) fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    if (!msF) { msF = gl.createFramebuffer(); rsF = gl.createFramebuffer(); }
    const rb = (fmt, att) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      if (MSAA > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MSAA, fmt, RW, RH); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, RW, RH);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, r); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, msF); rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
    const rt = (int, att, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, int, RW, RH);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, att, gl.TEXTURE_2D, t, 0); return t; };
    gl.bindFramebuffer(gl.FRAMEBUFFER, rsF); colT = rt(gl.RGBA8, gl.COLOR_ATTACHMENT0, gl.LINEAR); depT = rt(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, gl.NEAREST);
  }
  function initGL() {
    if (gl) return true;
    gl3 = G.document.createElement('canvas');
    gl = gl3.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return false;
    buildScene();
function makeTex(w,h,paint){const c=G.document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.MIRRORED_REPEAT);
 const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8);return t}
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
woodTex=makeTex(2048,512,(g,w,h)=>{g.fillStyle='#808080';g.fillRect(0,0,w,h);
 const streak=(n,len,wid,al)=>{for(let i=0;i<n;i++){const y=rnd()*h,x=rnd()*w,l=len*(.3+rnd()),v=rnd()<.5?30:215,a=rnd()*6;g.strokeStyle=`rgba(${v},${v},${v},${al*(.3+rnd())})`;g.lineWidth=wid*(.4+rnd());g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+l*.33,y+a-3,x+l*.66,y+rnd()*6-3,x+l,y+rnd()*8-4);g.stroke()}};
 streak(260,900,16,.16);streak(1400,420,3,.3);streak(5000,60,1.2,.4);
 for(let i=0;i<14000;i++){g.fillStyle=`rgba(15,15,15,${.25+rnd()*.5})`;g.fillRect(rnd()*w,rnd()*h,2+rnd()*9,1)}});
// ---------- shaders
const VS=`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 u;uniform mat4 VP,SV;out vec3 P,N;out vec2 U;out vec4 S;
void main(){P=p;N=n;U=u;S=SV*vec4(p,1);gl_Position=VP*vec4(p,1);}`;
const FS=`#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 P,N;in vec2 U;in vec4 S;uniform vec3 eye,col,acc,gpos,bacc,bpos;uniform int mat;uniform float glow,glowB,gamt,bamt;uniform sampler2DShadow sm;uniform sampler2D wood;out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float box(vec3 r,vec3 d,float k){return pow(max(dot(r,normalize(d)),0.),k);}
vec3 env(vec3 r,float rough){float a=smoothstep(-.4,.9,r.y);vec3 c=mix(vec3(.035,.022,.015),vec3(.30,.32,.38),a);
 float k=mix(60.,5.,rough);c+=vec3(3.2,2.85,2.4)*box(r,vec3(-.45,.75,-.4),k);c+=vec3(.8,1.05,1.5)*box(r,vec3(.7,.35,.6),k*.6);c+=vec3(1.6,1.1,.7)*box(r,vec3(-.8,.2,.55),k);
 c+=vec3(1.1,1.05,1.0)*smoothstep(.09,0.,abs(r.y-.32+.08*sin(r.x*5.)))*(1.-rough);c*=1.-.6*smoothstep(.12,0.,abs(r.y-.08));return c;}
float D(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d+1e-5);}
const vec2 PD[16]=vec2[](vec2(-.94,-.4),vec2(.95,-.77),vec2(-.09,-.93),vec2(.34,.29),vec2(-.92,.46),vec2(-.82,-.88),vec2(-.38,.28),vec2(.97,.76),vec2(.44,-.98),vec2(.54,-.47),vec2(-.26,-.42),vec2(.79,.19),vec2(-.24,.99),vec2(-.81,.01),vec2(.2,.79),vec2(.14,-.14));
void main(){vec3 n=normalize(N),v=normalize(eye-P);if(dot(n,v)<0.)n=-n;vec3 base=col;float rough=.45,metal=0.,spec=.04,ao=1.,coat=0.;
 if(mat==1){vec2 uv=vec2(P.x/26.,(P.z+P.y*.7)/6.5);float g=texture(wood,uv).r,g2=texture(wood,uv*vec2(2.3,1.7)+.31).r;
  float gx=texture(wood,uv+vec2(0,.004)).r;float t=g*.7+g2*.3;base=col*(.25+1.5*t)+vec3(.012,.004,0.)*smoothstep(.55,.8,g2);
  n=normalize(n+vec3(0.,0.,(g-gx)*.5));rough=.68-.15*t;spec=.012;}
 if(mat==0){base=col*(.9+.16*nz(P.xz*9.)+.08*nz(P.xz*40.));rough=.2;coat=.25;}
 if(mat==2){metal=1.;rough=.14+.2*nz(P.xz*vec2(3.,30.));base*=.9+.15*nz(vec2(P.x*60.,P.z*4.));}
 if(mat==3){metal=1.;rough=.27;float w=sin(P.x*105.+atan(n.z,n.y)*1.);base*=.62+.5*w*.8;n=normalize(n+vec3(.45*w,0,0));}
 // contact occlusion beside frets and nut, edge darkening
 if(mat==1&&P.y>-.2&&P.x>-.1){float d=99.;for(int i=0;i<20;i++){float fx=36.*(1.-pow(2.,-float(i)/12.));d=min(d,abs(P.x-fx)-(i==0?0.:.07));}ao*=.45+.55*smoothstep(0.,.28,d);
  float hw=1.62+.030*P.x;ao*=1.-.45*smoothstep(hw-.3,hw,abs(P.z));}
 vec3 sc=S.xyz/S.w*.5+.5;float sh=0.,rot=h(gl_FragCoord.xy)*6.283;mat2 R=mat2(cos(rot),sin(rot),-sin(rot),cos(rot));
 for(int i=0;i<8;i++)sh+=texture(sm,vec3(sc.xy+R*PD[i*2]*.0026,sc.z-.0017));sh/=8.;
 float nv=max(dot(n,v),.001);vec3 F0=mix(vec3(spec),base,metal);vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(metal>0.?1.:.4);
 vec3 c=base*(1.-metal)*mix(vec3(.13,.09,.07),vec3(.30,.34,.44),n.y*.5+.5)*ao;
 // key (warm, shadowed), cool rim, warm fill
 vec3 LD[3]=vec3[](normalize(vec3(-.35,.85,-.4)),normalize(vec3(.75,.35,.55)),normalize(vec3(-.8,.3,.5)));
 vec3 LC[3]=vec3[](vec3(2.7,2.4,2.0),vec3(.45,.72,1.25),vec3(.75,.45,.25));
 for(int i=0;i<3;i++){float nl=max(dot(n,LD[i]),0.);vec3 hv=normalize(LD[i]+v);float s_=i==0?sh:mix(.6,1.,sh);
  c+=(base*(1.-metal)+F*min(D(max(dot(n,hv),0.),max(rough*rough,.03))*.55,9.))*LC[i]*nl*s_*ao;}
 c+=F*env(reflect(-v,n),rough)*(metal>0.?1.1:.5*(1.-rough))*mix(.55,1.,sh)*mix(1.,ao,.6);
 c+=coat*pow(1.-nv,3.)*env(reflect(-v,n),.05);
 // coloured light from the note being played
 vec3 tl=gpos+vec3(0,.7,0)-P;float dl=length(tl);c+=acc*gamt*(base*3.+F*.8)*max(dot(n,tl/dl),.1)/(1.+dl*dl*.9);
 vec3 tb=bpos+vec3(0,.7,0)-P;float db=length(tb);c+=bacc*bamt*(base*3.+F*.8)*max(dot(n,tb/db),.1)/(1.+db*db*.9);
 c+=glow*(acc*1.7+vec3(.6))+glowB*(bacc*1.7+vec3(.6));
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
 o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1);}`;
// depth of field + vignette pass
const PVS=`#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const PFS=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D ct,dt;uniform vec2 res;uniform float fd,dof;out vec4 o;
float lin(float d){return 240./(121.-(d*2.-1.)*119.);}
float coc(vec2 p){float d=texture(dt,p).r;return d>.9999?0.:clamp((abs(lin(d)-fd)-2.2)*.75,0.,6.5)*dof;}
void main(){float r=coc(uv);vec4 s=texture(ct,uv);float w=1.;
 for(int i=1;i<28;i++){float a=float(i)*2.39996,k=sqrt(float(i)/28.);vec2 q=uv+vec2(cos(a),sin(a))*k*max(r,1.)*1.5/res;
  float ww=smoothstep(0.,1.,max(r,coc(q))-.2);s+=texture(ct,q)*ww;w+=ww;}
 o=s/w;}`;
function prog(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);gl.attachShader(p,o)}gl.linkProgram(p);return p}
    main = prog(VS, FS); depth = prog(VS, `#version 300 es
precision highp float;void main(){}`); post = prog(PVS, PFS);
    allocTargets();
    return true;
  }
  /* Qualidade / modo leve: alta = 1920x1080 + MSAA4 + sombra 2048 + DOF;
     normal = 1280x720 + MSAA2 + sombra 1024 + DOF;
     leve = 960x540 sem MSAA, sombra 512, sem DOF/bloom. */
  function applyQuality(q) {
    QUALITY = q;
    if (q === 'high') { RW = 1920; RH = 1080; MSAA = 4; SM = 2048; DOF_ON = true; }
    else if (q === 'light') { RW = 960; RH = 540; MSAA = 0; SM = 512; DOF_ON = false; }
    else { QUALITY = 'normal'; RW = 1280; RH = 720; MSAA = 2; SM = 1024; DOF_ON = true; }
    if (gl) allocTargets();
  }
  DH.setQuality = q => {
    let r = q;
    if (q === 'auto' || !q) {
      const mem = G.navigator && G.navigator.deviceMemory, cores = (G.navigator && G.navigator.hardwareConcurrency) || 8;
      r = (mem && mem <= 3) || cores <= 4 ? 'light' : 'normal';
    }
    applyQuality(r); return QUALITY;
  };
  DH.getQuality = () => QUALITY;

  /* Câmera da amostra aprovada: u=0 violão inteiro de costas, u=1 execução.
     theta = ângulo na tela do eixo do braço (+x rumo à caixa): caixa à
     esquerda, cabeça à direita; na frente, +z (Mi grave) para cima. */
  function camera(focus, u, drift, span, camMode) {
    let th, dist, tgt, shU, shR, tR, tU, phi = 0;
    if (u >= .999 && camMode === 'body') { th = 195; dist = 44; tgt = [31,0,0]; shU = 0; shR = 0; tR = -.22; tU = .30; }
    else if (u >= .999 && camMode === 'whole') { th = 197; dist = 80; tgt = [19.6,0,0]; shU = 4.6; shR = 0; tR = -.30; tU = .30; }
    else { const uz = Math.pow(u, 1.35); // giro um pouco à frente do zoom
      th = lerp(201, 190, u); dist = lerp(68 - drift*3, 27.5 + Math.min(11, (span || 0) * 1.7), uz);
      tgt = lerp3([19.6,0,0], [focus + 3.2, 0, 0], Math.pow(u, 1.2)); shU = lerp(0, 3.1, uz); shR = lerp(0, -.3, u);
      tR = -.25; tU = .35; phi = (1 - u) * Math.PI; }
    FRONTK = Math.cos(phi);
    const a = th * Math.PI / 180, r = [Math.cos(a), 0, Math.sin(a)], up0 = [Math.sin(a), 0, -Math.cos(a)];
    const rotX = v => [v[0], v[1]*Math.cos(phi) - v[2]*Math.sin(phi), v[1]*Math.sin(phi) + v[2]*Math.cos(phi)];
    const up = rotX(up0);
    const tt = add(tgt, add(mul(up, shU), mul(r, shR)));
    const dir = rotX(nrm(add([0,1,0], add(mul(r, tR), mul(up0, tU)))));
    EYE = add(tt, mul(dir, dist)); FDIST = dist * .99;
    VP = mmul(persp(34 * Math.PI / 180, W / H, 1, 220), look(EYE, tt, up));
  }
  function project(p) { const v = [0,1,2,3].map(i => VP[i]*p[0] + VP[4+i]*p[1] + VP[8+i]*p[2] + VP[12+i]);
    return [(v[0]/v[3]*.5+.5)*W, (.5 - v[1]/v[3]*.5)*H, v[3]]; }
  function render3d(focus, glow, glowB, u, drift, gp, gamt, bp, bamt, span, camMode, capo) {
    camera(focus, u, drift, span, camMode);
    const c = (camMode === 'body' || camMode === 'whole') && u >= .999 ? 33 : lerp(19.6, focus + 2, u);
    const SV = mmul(ortho((camMode === 'body' || camMode === 'whole') && u >= .999 ? 22 : lerp(34, 16, u), 1, 90),
      look(add([c,0,0], mul(nrm([-.35,.85,-.4]), 42)), [c,0,0], [1,0,0]));
    gl.enable(gl.DEPTH_TEST);
    for (const [p, f, w, h] of [[depth, fb, SM, SM], [main, msF, RW, RH]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p);
      gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U(p,'VP'), false, p === depth ? SV : VP); gl.uniformMatrix4fv(U(p,'SV'), false, SV);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, p === main ? tex : null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p === main ? woodTex : null);
      if (p === main) { gl.uniform1i(U(p,'sm'), 0); gl.uniform1i(U(p,'wood'), 1);
        gl.uniform3fv(U(p,'eye'), EYE); gl.uniform3fv(U(p,'acc'), ACCV); gl.uniform3fv(U(p,'gpos'), gp); gl.uniform1f(U(p,'gamt'), gamt);
        gl.uniform3fv(U(p,'bacc'), bassVec()); gl.uniform3fv(U(p,'bpos'), bp || [0,0,0]); gl.uniform1f(U(p,'bamt'), bamt || 0); }
      for (const m of meshes) { if (m.capo && m.capo !== capo) continue;
        if (p === main) { gl.uniform3fv(U(p,'col'), m.col); gl.uniform1i(U(p,'mat'), m.mat);
          gl.uniform1f(U(p,'glow'), m.str === undefined ? 0 : glow[m.str]);
          gl.uniform1f(U(p,'glowB'), m.str === undefined ? 0 : (glowB[m.str] || 0)); }
        gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rsF);
    gl.blitFramebuffer(0, 0, RW, RH, 0, 0, RW, RH, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.useProgram(post); gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, colT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depT);
    gl.uniform1i(U(post,'ct'), 0); gl.uniform1i(U(post,'dt'), 1); gl.uniform2f(U(post,'res'), RW, RH);
    gl.uniform1f(U(post,'fd'), FDIST); gl.uniform1f(U(post,'dof'), DOF_ON ? lerp(.22, 1, u) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
  }

  class Guitar3D {
    constructor(canvas) {
      this.c = canvas; this.x = canvas.getContext('2d');
      this.notes = []; this.mel = []; this.bass = []; this.finger = null; this.mode = 'sacordes';
      this.type = 'steel'; this.capo = 0; this.camMode = 'play';
      this.fing = [1,2,3,4].map(() => ({ a: 0, on: false }));
      this.introT0 = 0; this.introTitle = ''; this.introSub = ''; this.idx = 0; this.spb = 1; this.now = 0;
      this.panelK = 1; this.coverA = 0; this.introT = 99;
      if (!initGL()) throw new Error('WebGL2 indisponível');
      this.resize();
    }
    resize() { if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; } this.W = W; this.H = H; }
    setCamMode(m) { this.camMode = ['play','whole','body'].includes(m) ? m : 'play'; }
    setNotes(notes, opts) { this.notes = notes.slice().sort((a,b) => a.t - b.t); this.mel = this.notes.filter(isSolo);
      this.mode = opts.mode || 'sacordes';
      this.bass = this.mode === 'simple' ? this.notes.filter(n => n.role === 'bass') : [];
      this.finger = (this.mode === 'fs_easy' || this.mode === 'fs_adv') ? VOICE_FILTERS.map(v => ({ key: v.key, list: [] })) : null;
      if (this.finger) for (const n of this.notes) this.finger.find(v => v.key === voiceOf(n)).list.push(n);
      this.type = opts.type; this.capo = opts.capo || 0; this.idx = 0; this.reset(); }
    startIntro(title, sub, num) { this.introT0 = now_s(); this.introTitle = title || ''; this.introSub = sub || '@FingerstyleCCB'; this.introNum = num || ''; }
    introElapsed() { return this.introT0 ? now_s() - this.introT0 : 99; }
    reset() { this.idx = 0; this.camFocus = null; this.camSpan = 0; this.camVel = 0; }
    absFret(n) { return this.capo + n.f; }
    notePos(n) { const f = this.absFret(n); const x = f === 0 ? -.85 : fx(f-1)*.28 + fx(f)*.72;
      return [x, .36, strZ(n.s, Math.max(x, 0))]; }
    focusAt(now) {
      let s = 0, w = 0, lo = 99, hi = 0;
      const addN = (n, kw) => { const d = (n.t - now) * this.spb; if (d < -1.2 || d > 3.2) return;
        const f = this.absFret(n), k = kw * (Math.exp(-Math.pow((d-.35)/1.15, 2)) + 1.2*Math.exp(-Math.pow((d-.7)/.85, 2)));
        s += k * fx(f); w += k; if (d >= -1.2 && d < 2.2) { lo = Math.min(lo, f); hi = Math.max(hi, f); } };
      for (const n of this.mel) addN(n, 1);
      const extra = this.finger ? this.notes.filter(n => !isSolo(n)) : this.bass;
      for (const n of extra) addN(n, .45);
      let focus = w > 1e-4 ? s / w : fx(3), span = 0;
      if (hi > 0) { focus = focus*.35 + fx((lo + 2*hi)/3)*.65; span = hi - lo; }
      this.spanTarget = span;
      return clamp(focus, fx(1.5), fx(14)) * .95 - .6;
    }
    update(now, dt, spb) {
      this.spb = spb || 1; this.now = now; this.resize();
      const x2 = this.x;
      const intro = this.introT0 ? this.introElapsed() : 99;
      const m = clamp((intro - 1.15) / 2.85, 0, 1), u = intro >= 99 ? 1 : m*m*m*(m*(m*6-15)+10);
      const drift = Math.min(intro, 1.15) / 1.15;
      this.panelK = intro >= 99 ? 1 : clamp((intro - 3.95) / .65, 0, 1);
      this.coverA = intro >= 99 ? 0 : clamp((2.7 - intro) / .9, 0, 1);
      this.introT = intro; this.u = u;
      let i = -1; while (i+1 < this.mel.length && this.mel[i+1].t <= now + 1e-6) i++;
      const n = this.mel[i], nx = this.mel[i+1];
      const glow = [0,0,0,0,0,0]; let en = 0, age = 0;
      if (n) { age = (now - n.t) * this.spb; en = age < Math.max(n.hold || 0, .3) * this.spb + .25 ? Math.exp(-age*.9) : 0; glow[n.s] = .75 * en; }
      let bi = -1; while (bi+1 < this.bass.length && this.bass[bi+1].t <= now + 1e-6) bi++;
      const bn = this.bass[bi], bnx = this.bass[bi+1];
      const glowB = [0,0,0,0,0,0]; let ben = 0, bage = 0;
      if (bn) { bage = (now - bn.t) * this.spb; ben = bage < Math.max(bn.hold || 0, .3) * this.spb + .25 ? Math.exp(-bage*.9) : 0; glowB[bn.s] = .75 * ben; }
      const BC = DH.voiceColor('bass'), BRGB = bassRgb(), BLIGHT = bassLight();
      this.fstate = null;
      if (this.finger) { this.fstate = this.finger.map(({ key, list }) => {
        let j = -1; while (j+1 < list.length && list[j+1].t <= now + 1e-6) j++;
        const cur = list[j], nxt = list[j+1];
        const a2 = cur ? (now - cur.t) * this.spb : 9;
        const e2 = cur && a2 < Math.max(cur.hold || 0, .3) * this.spb + .25 ? Math.exp(-a2*.9) : 0;
        if (cur && e2 > 0) glow[cur.s] = Math.max(glow[cur.s], .75 * e2 * DH.voiceDim(cur));
        return { key, list, j, cur, nxt, age: a2, en: e2 }; }); }
      const fT = this.focusAt(now), dtc = clamp(dt || .016, .001, .05);
      if (this.camFocus == null || u < .98) { this.camFocus = fT; this.camVel = 0; this.camSpan = this.spanTarget || 0; }
      else { const om = 3.2, e = Math.exp(-om * dtc);
        const d0 = this.camFocus - fT, tmp = (this.camVel + om * d0) * dtc;
        this.camFocus = fT + (d0 + tmp) * e; this.camVel = (this.camVel - om * tmp) * e;
        this.camSpan += ((this.spanTarget || 0) - this.camSpan) * (1 - Math.exp(-dtc / .45)); }
      this.focusSpan = this.camSpan;
      render3d(this.camFocus, glow, glowB, u, drift,
        n ? this.notePos(n) : [0,0,0], n ? en * clamp(FRONTK, 0, 1) : 0,
        bn ? this.notePos(bn) : [0,0,0], bn ? ben * clamp(FRONTK, 0, 1) : 0,
        this.focusSpan, this.camMode, this.capo);
      this.frontK = FRONTK;
      // fundo da amostra (gradiente + bokeh em cache) + violão composto
      if (!this.bgLayer || this.bgAcc !== ACC) {
        this.bgAcc = ACC; const bc = this.bgLayer = G.document.createElement('canvas'); bc.width = W; bc.height = H;
        const b = bc.getContext('2d');
        const bg = b.createRadialGradient(880, 330, 40, 640, 360, 900);
        bg.addColorStop(0, '#4d5262'); bg.addColorStop(.45, '#2b2e37'); bg.addColorStop(1, '#121319');
        b.fillStyle = bg; b.fillRect(0, 0, W, H);
        const wash = b.createRadialGradient(0, 700, 20, 0, 700, 700);
        wash.addColorStop(0, `rgba(${RGB},.16)`); wash.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = wash; b.fillRect(0, 0, W, H);
        let q = 11; const r2 = () => (q = (q*16807) % 2147483647) / 2147483647;
        for (let k = 0; k < 14; k++) { const bx = r2()*W, by = 240 + r2()*480, br = 14 + r2()*46;
          const g2 = b.createRadialGradient(bx, by, br*.55, bx, by, br);
          const c = k % 3 ? RGB : '255,190,120';
          g2.addColorStop(0, `rgba(${c},${.035 + r2()*.04})`); g2.addColorStop(1, `rgba(${c},0)`);
          b.fillStyle = g2; b.fillRect(bx-br-10, by-br, br*2+20, br*2); }
        const vg = b.createRadialGradient(640, 360, 380, 640, 360, 860);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); this.vig = vg;
      }
      x2.setTransform(1,0,0,1,0,0);
      x2.drawImage(this.bgLayer, 0, 0);
      if (QUALITY !== 'light') {
        if (!this.shC) { this.shC = G.document.createElement('canvas'); this.shC.width = 320; this.shC.height = 180; }
        const shx = this.shC.getContext('2d'); shx.clearRect(0,0,320,180); shx.drawImage(gl3, 0, 0, 320, 180);
        shx.globalCompositeOperation = 'source-in'; shx.fillStyle = 'rgba(0,0,0,.5)'; shx.fillRect(0,0,320,180);
        shx.globalCompositeOperation = 'source-over';
        x2.save(); x2.imageSmoothingQuality = 'high'; x2.drawImage(this.shC, -34, 48, W, H); x2.restore();
      }
      x2.drawImage(gl3, 0, 0, W, H);
      if (QUALITY !== 'light') {
        if (!this.bloom) { this.bloom = G.document.createElement('canvas'); this.bloom.width = 160; this.bloom.height = 90; }
        const bx2 = this.bloom.getContext('2d');
        bx2.clearRect(0,0,160,90); bx2.drawImage(gl3, 0, 0, 160, 90);
        bx2.globalCompositeOperation = 'multiply'; bx2.drawImage(this.bloom, 0, 0); bx2.drawImage(this.bloom, 0, 0);
        bx2.globalCompositeOperation = 'source-over';
        x2.save(); x2.globalCompositeOperation = 'lighter'; x2.globalAlpha = .3;
        x2.imageSmoothingQuality = 'high'; x2.drawImage(this.bloom, 0, 0, W, H); x2.restore();
      }
      const txt = (s, px, py, size, color, weight = 600, align = 'center') => {
        x2.font = `${weight} ${size}px "DM Sans",system-ui,sans-serif`; x2.fillStyle = color;
        x2.textAlign = align; x2.textBaseline = 'middle'; x2.fillText(s, px, py); };
      this._txt = txt;
      const frontA = clamp((FRONTK - .55) * 2.6, 0, 1);
      x2.save(); x2.globalCompositeOperation = 'lighter';
      const stringGlow = (note, e, a, col, rgb, light) => {
        if (!(e > .02 && u > .98 && note)) return;
        x2.shadowColor = col; x2.shadowBlur = 22; x2.strokeStyle = `rgba(${rgb},${.55*e})`; x2.lineWidth = 5;
        x2.beginPath(); const x0 = Math.max(0, this.notePos(note)[0]);
        for (let k = 0; k <= 16; k++) { const xx = x0 + (36-x0)*k/16;
          const p = project([xx, .3 + .12*Math.max(0, xx-24)/12, strZ(note.s, xx)]);
          k ? x2.lineTo(p[0], p[1]) : x2.moveTo(p[0], p[1]); }
        x2.stroke();
        const p = project(this.notePos(note)), g = x2.createRadialGradient(p[0], p[1], 4, p[0], p[1], 85);
        g.addColorStop(0, `rgba(${rgb},${.6*e})`); g.addColorStop(1, `rgba(${rgb},0)`);
        x2.fillStyle = g; x2.fillRect(p[0]-90, p[1]-90, 180, 180);
        const rp = (a*1.6) % 1;
        if (a < .62) { x2.strokeStyle = `rgba(${light},${1-a/.62})`; x2.lineWidth = 3; x2.beginPath();
          x2.ellipse(p[0], p[1], 24+rp*42, (24+rp*42)*.7, -.15, 0, 7); x2.stroke(); }
      };
      if (this.fstate) this.fstate.forEach(f => stringGlow(f.cur, f.en * DH.voiceDim(f.cur), f.age, DH.voiceColor(f.key), voiceRgb(f.key), voiceLight(f.key)));
      else { stringGlow(bn, ben, bage, BC, BRGB, BLIGHT); stringGlow(n, en, age, ACC, RGB, LIGHT); }
      x2.restore();
      // números das casas (lado da mizinha, embaixo do braço)
      x2.save(); x2.globalAlpha = frontA;
      for (let k = 1; k <= 14; k++) { const xx = (fx(k-1)+fx(k))/2, p = project([xx, 0, -neckHW(xx)-.85]);
        const on = n && this.absFret(n) === k && en > .1, onB = bn && this.absFret(bn) === k && ben > .1, isCapo = k === this.capo;
        if (isCapo) { x2.save(); x2.strokeStyle = ACC; x2.lineWidth = 3; x2.beginPath(); x2.arc(p[0], p[1], 26, 0, 7); x2.stroke(); x2.restore(); }
        txt(k, p[0], p[1], on || onB || isCapo ? 40 : 31,
          on || isCapo ? ACC : onB ? BC : (this.capo && k < this.capo ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.55)'), 700); }
      x2.restore();
      const marker = (mm, on, d, col, colPrev, alphaMul) => {
        const p = project(this.notePos(mm)), s = clamp(38 / p[2], .95, 1.3);
        x2.globalAlpha = (on ? 1 : clamp((4.5-d)/1.2, 0, 1)) * frontA * (alphaMul === undefined ? 1 : alphaMul);
        x2.beginPath(); x2.ellipse(p[0], p[1], 23*s, 17*s, -.15, 0, 7);
        x2.fillStyle = on ? col : '#10131a'; x2.fill(); x2.lineWidth = on ? 3 : 2.5;
        x2.strokeStyle = on ? '#fff' : (colPrev || '#fff'); x2.stroke();
        x2.save(); x2.translate(p[0], p[1]+1); x2.transform(1,0,-.18,1,0,0);
        txt(mm.f, 0, 0, 22*s, on ? '#0c1402' : (colPrev || '#fff'), 800); x2.restore();
        x2.globalAlpha = 1;
      };
      if (this.fstate) {
        const fseen = new Set(), flist = [];
        this.fstate.forEach(f => {
          if (f.cur && f.en > .05) { flist.push([f.cur, f.key, true, 0]); fseen.add(f.key+':'+f.cur.s+'_'+f.cur.f); }
          for (let j = f.j+1; j < f.list.length && (f.list[j].t-now)*this.spb < 4.5; j++) {
            const mm = f.list[j], key = f.key+':'+mm.s+'_'+mm.f;
            if (!fseen.has(key)) { fseen.add(key); flist.push([mm, f.key, false, (mm.t-now)*this.spb]); } }
        });
        for (const [mm, vkey, on, d] of flist.reverse())
          marker(mm, on, d, DH.voiceColor(vkey), on ? '#fff' : DH.desatColor(DH.voiceColor(vkey)),
            DH.voiceDim(mm) * (on ? 1 : .42));
      } else {
        if (this.bass.length) {
          const bseen = new Set(), blist = [];
          if (bn && ben > .05) { blist.push([bn, true, 0]); bseen.add(bn.s+'_'+bn.f); }
          for (let k = bi+1; k < this.bass.length && (this.bass[k].t-now)*this.spb < 4.5; k++) {
            const mm = this.bass[k], key = mm.s+'_'+mm.f;
            if (!bseen.has(key)) { bseen.add(key); blist.push([mm, false, (mm.t-now)*this.spb]); } }
          for (const [mm, on, d] of blist.reverse()) marker(mm, on, d, BC, BC, 1);
        }
        const seen = new Set(), list = [];
        if (n && en > .05) { list.push([n, true, 0]); seen.add(n.s+'_'+n.f); }
        for (let k = i+1; k < this.mel.length && (this.mel[k].t-now)*this.spb < 4.5; k++) {
          const mm = this.mel[k], key = mm.s+'_'+mm.f;
          if (!seen.has(key)) { seen.add(key); list.push([mm, false, (mm.t-now)*this.spb]); } }
        for (const [mm, on, d] of list.reverse()) marker(mm, on, d, ACC, '#fff', 1);
      }
      const ball = (cur, next, trailCol, shadowLight, fillCol, coreCol, durMax, alpha) => {
        if (!next || u <= .98) return;
        const a = cur || next, durB = clamp((next.t - (cur ? cur.t : next.t - .5/this.spb)) * this.spb, .2, durMax);
        const uu = clamp(((now - next.t) * this.spb + durB) / durB, 0, 1);
        if (!(uu > 0 && uu < 1)) return;
        const A = this.notePos(a), Bp = this.notePos(next);
        const pt = v => { const e = ease(v); const p = add(mul(A, 1-e), mul(Bp, e));
          p[1] += Math.sin(Math.PI*v) * (1.6 + Math.hypot(...sub(Bp, A))*.18); return project(p); };
        const tail = Math.max(0, uu-.4);
        x2.save(); x2.globalAlpha = alpha === undefined ? 1 : alpha;
        x2.shadowColor = `rgb(${shadowLight})`; x2.shadowBlur = 12; x2.lineCap = 'round';
        for (let k = 0; k < 24; k++) { const p = pt(tail+(uu-tail)*k/24), qq = pt(tail+(uu-tail)*(k+1)/24);
          x2.strokeStyle = trailCol; x2.lineWidth = 1.5 + 10*k/24;
          x2.beginPath(); x2.moveTo(p[0], p[1]); x2.lineTo(qq[0], qq[1]); x2.stroke(); }
        const hp = pt(uu); x2.fillStyle = fillCol; x2.beginPath(); x2.arc(hp[0], hp[1], 9, 0, 7); x2.fill();
        if (coreCol) { x2.fillStyle = coreCol; x2.beginPath(); x2.arc(hp[0]-2.5, hp[1]-2.5, 3.5, 0, 7); x2.fill(); }
        x2.restore();
      };
      // fingerstyle sem bolinha pulando (pedido de W): ficam marcadores por voz, prévias e brilho da corda
      if (!this.fstate) { ball(bn, bnx, BC, BLIGHT, BC, '#fff', .8); ball(n, nx, '#fff', LIGHT, '#fff', null, .55); }
      x2.fillStyle = this.vig; x2.fillRect(0, 0, W, H);
      // sonda p/ conferência (orientação) — usada nos testes de imagem
      this.probe = { head: project([-7.7,0,0]), nut: project([0,0,0]), hole: project([27.5,0,0]),
        bridge: project([36,.4,0]), bodyEnd: project([47.4,0,0]),
        lowE: project([10,.3,strZ(5,10)]), highE: project([10,.3,strZ(0,10)]),
        lowBridge: project([36,.42,strZ(5,36)]), highBridge: project([36,.42,strZ(0,36)]),
        cutaway: project([24.45,0,-5.3]), horn: project([23.65,0,-7.25]), frontK: FRONTK, u };
    }
    overlay() {
      const x2 = this.x;
      const txt = this._txt || ((s, px, py, size, color, weight = 600, align = 'center') => {
        x2.font = `${weight} ${size}px "DM Sans",system-ui,sans-serif`; x2.fillStyle = color;
        x2.textAlign = align; x2.textBaseline = 'middle'; x2.fillText(s, px, py); });
      if (this.capo > 0 && (this.panelK || 0) > .5 && this.camMode === 'play') {
        const cx = fx(this.capo) - .22, p = project([cx, .55, -neckHW(cx)-.3]);
        const label = 'CAPOTRASTE · casa ' + this.capo;
        x2.font = '800 21px "DM Sans",system-ui,sans-serif';
        const tw = x2.measureText(label).width, pw = tw + 34, ph = 40;
        const px = clamp(p[0] - pw/2, 12, W - pw - 12), py = clamp(p[1] + 34, 320, H - ph - 12);
        x2.save(); x2.shadowColor = 'rgba(0,0,0,.6)'; x2.shadowBlur = 12;
        x2.beginPath(); x2.roundRect(px, py, pw, ph, 20); x2.fillStyle = 'rgba(10,12,16,.92)'; x2.fill();
        x2.shadowBlur = 0; x2.strokeStyle = ACC; x2.lineWidth = 2; x2.stroke();
        x2.beginPath(); x2.moveTo(clamp(p[0], px+16, px+pw-16), py); x2.lineTo(p[0], p[1]); x2.stroke();
        x2.fillStyle = ACC; x2.beginPath(); x2.arc(p[0], p[1], 6, 0, 7); x2.fill();
        txt(label, px + pw/2, py + ph/2 + 1, 21, '#fff', 800); x2.restore();
      }
      this.legendHits = null; this.voiceHits = null;
      if ((this.mode === 'fs_easy' || this.mode === 'fs_adv') && (this.panelK || 0) > .5) {
        x2.font = '700 19px "DM Sans",system-ui,sans-serif';
        const vw = VOICE_FILTERS.map(v => x2.measureText(v.label).width + 46);
        const vtotal = vw.reduce((a,b) => a+b, 0) + 24;
        let vx = (W - vtotal) / 2 - 120; const vy = 676;
        x2.save(); this.voiceHits = [];
        VOICE_FILTERS.forEach((v, k) => {
          const col = DH.voiceColor(v.key), sel = VOICE_SOLO === v.key, dim = VOICE_SOLO && !sel;
          this.voiceHits.push({ key: v.key, x: vx, y: vy-26, w: vw[k], h: 52 });
          x2.save(); x2.globalAlpha = dim ? .4 : 1;
          x2.beginPath(); x2.roundRect(vx, vy-26, vw[k], 52, 26);
          x2.fillStyle = sel ? col + '33' : 'rgba(10,12,16,.88)'; x2.fill();
          x2.strokeStyle = sel ? col : 'rgba(255,255,255,.25)'; x2.lineWidth = sel ? 2.6 : 1.4; x2.stroke();
          x2.beginPath(); x2.arc(vx+22, vy, 11, 0, 7); x2.fillStyle = col; x2.fill();
          x2.lineWidth = 1.6; x2.strokeStyle = '#fff'; x2.stroke();
          txt(v.label, vx+40, vy+1, 19, sel ? col : '#fff', 700, 'left');
          x2.restore(); vx += vw[k] + 12;
        }); x2.restore();
      }
      // marca d'água @FingerstyleCCB (canto inferior direito, como na amostra)
      x2.save(); x2.globalAlpha = .85; x2.fillStyle = 'rgba(8,10,16,.55)';
      x2.beginPath(); x2.roundRect(W-306, 662, 288, 44, 22); x2.fill();
      x2.shadowColor = 'rgba(0,0,0,.8)'; x2.shadowBlur = 8;
      x2.fillStyle = ACC; x2.beginPath(); x2.arc(W-284, 684, 6, 0, 7); x2.fill();
      txt('@FingerstyleCCB', W-268, 685, 26, '#fff', 700, 'left'); x2.restore();
      // capa da abertura: título sobre o violão inteiro de costas, sai no giro
      const coverA = this.coverA || 0;
      if (this.introT0 && coverA > 0 && this.introTitle) {
        x2.save(); x2.globalAlpha = coverA;
        const g = x2.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(6,8,14,.30)'); g.addColorStop(.5, 'rgba(6,8,14,.46)'); g.addColorStop(1, 'rgba(6,8,14,.26)');
        x2.fillStyle = g; x2.fillRect(0, 0, W, H);
        let size = 104, lines; const words = this.introTitle.split(/\s+/);
        for (; size > 40; size -= 4) { x2.font = `800 ${size}px "DM Sans",system-ui,sans-serif`; lines = [''];
          for (const w of words) { const c = (lines[lines.length-1] + ' ' + w).trim();
            if (x2.measureText(c).width <= 1080 || !lines[lines.length-1]) lines[lines.length-1] = c; else lines.push(w); }
          if (lines.length <= 2 && lines.every(l => x2.measureText(l).width <= 1080)) break; }
        const lh = size * 1.08, y0 = 330 - (lines.length-1)*lh/2;
        const zoom = 1 + Math.min(this.introT || 0, 3.2) * .012;
        x2.translate(W/2, 330); x2.scale(zoom, zoom); x2.translate(-W/2, -330);
        x2.shadowColor = 'rgba(0,0,0,.7)'; x2.shadowBlur = 26; x2.shadowOffsetY = 8;
        lines.forEach((l, k) => txt(l, W/2, y0 + k*lh, size, '#fff', 800)); x2.shadowOffsetY = 0;
        x2.shadowColor = ACC; x2.shadowBlur = 18; x2.fillStyle = ACC;
        x2.fillRect(W/2-70, y0 + (lines.length-1)*lh + lh*.72, 140, 6); x2.shadowBlur = 0;
        try { x2.letterSpacing = '6px'; } catch (e) { }
        txt(this.mode === 'fs_easy' ? 'FINGERSTYLE FÁCIL NO VIOLÃO' : this.mode === 'fs_adv' ? 'FINGERSTYLE AVANÇADO NO VIOLÃO' : this.mode === 'simple' ? 'SOLO E BAIXO NO VIOLÃO' : 'SOLO NO VIOLÃO', W/2, y0 - lh*(this.introNum ? 1.55 : .95), 22, ACC, 700);
        try { x2.letterSpacing = '2px'; } catch (e) { }
        if (this.introNum) { x2.shadowColor = ACC; x2.shadowBlur = 16; txt(this.introNum, W/2, y0 - lh*.95, 42, ACC, 800); x2.shadowBlur = 0; }
        try { x2.letterSpacing = '0px'; } catch (e) { }
        if (this.introSub) txt(this.introSub, W/2, y0 + (lines.length-1)*lh + lh*.72 + 56, 24, ACC, 600);
        x2.restore();
      }
    }
    voiceHit(px, py) {
      if (!this.voiceHits) return null;
      for (const h of this.voiceHits) if (px >= h.x && px <= h.x+h.w && py >= h.y && py <= h.y+h.h) return h.key;
      return null;
    }
    draw() { /* compatibilidade: update() já desenha */ }
  }
  try {
    const probe = G.document.createElement('canvas');
    if (probe.getContext('webgl2')) { DH.Fretboard2D = DH.Fretboard; DH.Fretboard = Guitar3D; DH.guitar3d = true; }
  } catch (e) { console.warn('Violão 3D indisponível, usando 2D:', e); }
})(typeof window !== 'undefined' ? window : globalThis);
