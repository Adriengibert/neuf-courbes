/* L'atelier : on choisit une courbe, on la tire, le son suit. Le son vient de moteur.js, les pistes de sons.js, les dessins de dessin.js. */
{
  'use strict';
  const { analyser, Moteur } = creerMoteur(), $ = (id) => document.getElementById(id);
  const borner = (v, a, b) => Math.min(b, Math.max(a, v)), attendre = (ms) => new Promise((r) => setTimeout(r, ms)), NB = LANGUE.nombre;
  const nomNote = (n) => LANGUE.gamme[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  const ECARTS = ['la même note', 'seconde mineure', 'seconde', 'tierce mineure', 'tierce', 'quarte', 'triton : √2', 'quinte : presque 3/2', 'sixte mineure', 'sixte', 'septième mineure', 'septième', 'octave : 2'];
  const TOUT = [...PISTES, SORTIE], NP = PISTES.length, CLE = 'neuf-courbes/v1', LONG = 32, calme = matchMedia('(prefers-reduced-motion: reduce)');
  let S, sel = 0, motif = 0, mesure = 0, mode = 'motif', joue = false, depart = 0, suivre = true, survolG = -1, survolS = -1, survolP = null, survolR = -1;
  let choix = new Map(), outil = 'dessiner', plumeForce = 0.8, vue = 'gamme', cadreP = null, cadreG = null, reste = 0, spect = false; const vie = new WeakMap(), pinces = PISTES.map(() => []); let morts = []; // les notes choisies, et ce qui vient de naître ou de s'éteindre
  const etape = TOUT.map(() => 0), plume = PISTES.map((p) => p.base), bas = PISTES.map((p) => p.base - 12);

  // ------------------------------------------------------------ état, retour en arrière, mémoire
  const H = { avant: [], apres: [] }, photo = () => JSON.stringify(S);
  function noter() { const p = photo(); if (H.avant[H.avant.length - 1] !== p) { H.avant.push(p); if (H.avant.length > 120) H.avant.shift(); } H.apres = []; boutonsH(); }
  function boutonsH() { $('defaire').disabled = !H.avant.length; $('refaire').disabled = !H.apres.length; }
  function voyager(de, vers) { let p; do p = de.pop(); while (p && p === photo()); if (p) { vers.push(photo()); charger(JSON.parse(p)); } boutonsH(); }
  let tSauve, tAvis; const sauver = () => { repos.sale = true; clearTimeout(tSauve); tSauve = setTimeout(() => { try { localStorage.setItem(CLE, photo()); } catch (e) { /* le fichier projet reste possible */ } }, 400); };
  function avis(t) { const a = $('avis'); a.textContent = t; a.classList.add('vu'); clearTimeout(tAvis); tAvis = setTimeout(() => a.classList.remove('vu'), 3200); }
  // un projet ouvert vient de l'extérieur : on ne garde que ce qu'on reconnaît
  function propre(o) {
    if (!o || !Array.isArray(o.pistes) || !Array.isArray(o.motifs) || !o.motifs.length || !Array.isArray(o.code)) throw new Error(mot('Ce texte n’est pas un projet de Neuf courbes'));
    const nb = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? borner(v, a, b) : d), tx = (v, d, n) => (typeof v === 'string' && v.trim() ? v.slice(0, n) : d);
    const r = { v: 1, nom: tx(o.nom, 'Neuf courbes', 40), bpm: Math.round(nb(o.bpm, 140, 60, 220)), swing: nb(o.swing, 0, 0, 1), vol: nb(o.vol, 0.8, 0, 1), gain: nb(o.gain, 0, -12, 18), code: Array.from({ length: 16 }, (_, i) => (o.code[i] ? 1 : 0)) };
    r.pistes = PISTES.map((p, i) => { const q = o.pistes[i] || {}, P = q.p || {}; return { vol: nb(q.vol, p.vol, 0, 1), pan: nb(q.pan, p.pan || 0, -1, 1), muet: !!q.muet, solo: !!q.solo, p: Object.fromEntries(Object.entries(p.r).map(([k, x]) => [k, nb(P[k], x[1], x[2], x[3])])) }; });
    r.motifs = o.motifs.slice(0, 8).map((m, j) => { const mes = Math.round(nb(m && m.mes, 4, 1, 8)); return { nom: tx(m && m.nom, 'Motif ' + (j + 1), 16), mes, notes: PISTES.map((_, i) => { const pris = new Set(); return (Array.isArray(m.notes && m.notes[i]) ? m.notes[i] : []).slice(0, 200).map((x) => ({ s: Math.round(nb(x && x.s, 0, 0, mes * 16 - 1)), n: Math.round(nb(x && x.n, 48, 0, 127)), l: Math.round(nb(x && x.l, 1, 1, 128)), v: nb(x && x.v, 0.8, 0.05, 1) })).filter((x) => !pris.has(x.s) && pris.add(x.s)).sort((a, b) => a.s - b.s); }) }; });
    r.morceau = r.motifs.map((_, i) => Array.from({ length: LONG }, (_, b) => (o.morceau && o.morceau[i] && o.morceau[i][b] ? 1 : 0))); return r;
  }

  // ------------------------------------------------------------ réglages
  const regl = (i, k) => TOUT[i].r[k], lireR = (i, k) => (i < NP ? S.pistes[i].p[k] : S[k]);
  const place = (r, v) => { const [, , a, b] = r, log = r[7] === 'log'; return log && a > 0 ? Math.log(v / a) / Math.log(b / a) : log ? Math.cbrt(v / b) : (v - a) / (b - a); };
  const valeur = (r, p) => { const [, , a, b] = r, log = r[7] === 'log'; p = borner(p, 0, 1); const v = log && a > 0 ? a * Math.pow(b / a, p) : log ? b * p * p * p : a + (b - a) * p; return r[7] === 'entier' ? Math.round(v) : v; };
  function dit(k, r, v) {
    const u = r[6], un = (x) => NB(x.toFixed(1)).replace(/[,.]0$/, ''), avec = (t) => (LANGUE.code === 'en' && t === '1' ? `1 ${mot(u).replace(/s$/, '')}` : `${t} ${mot(u)}`); if (k === 'intervalle') return mot(ECARTS[v]); if (u === 's') return v < 0.1 ? NB((v * 1000).toFixed(v < 0.01 ? 1 : 0)) + ' ms' : NB(v.toFixed(2)) + ' s'; if (u === 'Hz') return NB(v < 10 ? v.toFixed(2) : v.toFixed(0)) + ' Hz';
    if (u === 'double-croche') return mot(v > 1 ? '{n} doubles-croches' : '{n} double-croche', { n: v }); if (u === 'dB') return (v > 0.04 ? '+' : '') + NB(v.toFixed(1)) + ' dB'; if (r[7] === 'entier') return u ? avec(String(v)) : String(v); if (u) return avec(u === 'harmoniques' ? v.toFixed(0) : un(v)); return r[2] >= 0 && r[3] <= 1 ? mot('{n} %', { n: Math.round(v * 100) }) : NB(v.toFixed(1));
  }
  function ecrireR(i, k, v) { const r = regl(i, k); v = borner(v, r[2], r[3]); if (r[7] === 'entier') v = Math.round(v); if (i < NP) { S.pistes[i].p[k] = v; direPiste(i); } else { S[k] = v; if (k === 'gain') direSortie(); else { regler({ bpm: S.bpm, swing: S.swing }); $('bpm').value = S.bpm; } } if (i === sel) valeurs(); if (i === NP && k === 'gain') majCase(NP); sauver(); }
  const remplir = (e) => e.style.setProperty('--p', ((e.value - e.min) / (e.max - e.min)) * 100 + '%');

  // ------------------------------------------------------------ formules -> son
  const effets = PISTES.map((p) => analyser(p.effet, { effet: true })), notesF = PISTES.map((p) => (p.id === 'acid' ? null : analyser(p.note))), sortieF = analyser(SORTIE.effet, { effet: true });
  const defPiste = (i) => { const p = PISTES[i], q = S.pistes[i]; return { note: notesF[i] || analyser(p.note.replace('CODE', S.code.join(', '))), effet: effets[i], params: { ...q.p }, vol: q.vol, pan: q.pan, muet: q.muet, solo: q.solo, mono: true, percu: !!p.percu, glisse: 0, fin: p.fin || 0.02 }; };
  let ctx = null, port = null, demarrage = null;
  function ouvrier() {
    const { Moteur } = globalThis.__M;
    class Studio extends AudioWorkletProcessor {
      constructor() { super(); this.m = new Moteur(sampleRate); this.k = 0; this.port.onmessage = (e) => { for (const [a, ...b] of e.data) { try { this.m[a](...b); } catch (x) { this.port.postMessage({ erreur: String(x && x.message) }); } } }; }
      process(_, O) {
        const s = O[0]; try { this.m.rendre(s[0], s[1] || s[0], s[0].length); } catch (x) { s[0].fill(0); if (s[1]) s[1].fill(0); }
        if (++this.k >= 8) { this.k = 0; const e = this.m.etat(1024); e.image = currentFrame + 128; e.t = e.image / sampleRate; this.port.postMessage(e, [e.avant.buffer, e.sortie.buffer, e.ecoute.buffer]); } return true;
      }
    }
    registerProcessor('studio', Studio);
  }
  function audio() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return demarrage; }
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume(); direct.sr = ctx.sampleRate;
    demarrage = (async () => {
      try {
        const url = URL.createObjectURL(new Blob([`globalThis.__M=(${creerMoteur})();(${ouvrier})();`], { type: 'text/javascript' })); await Promise.race([ctx.audioWorklet.addModule(url), attendre(4000).then(() => { throw new Error('lent'); })]);
        const n = new AudioWorkletNode(ctx, 'studio', { numberOfInputs: 0, outputChannelCount: [2] }); n.connect(ctx.destination); port = n.port; port.onmessage = (e) => recevoir(e.data);
      } catch (e) { // sans AudioWorklet : même moteur, sur la page
        const m = new Moteur(ctx.sampleRate), n = ctx.createScriptProcessor(1024, 0, 2); let im = 0; port = { postMessage(L) { for (const [a, ...b] of L) m[a](...b); } }; n.onaudioprocess = (e) => { m.rendre(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), 1024); im += 1024; const q = m.etat(1024); q.image = im; q.t = e.playbackTime + 1024 / ctx.sampleRate; recevoir(q); }; n.connect(ctx.destination); audio.n = n;
      } toutDire();
    })(); return demarrage;
  }
  const dire = (...m) => { if (port) port.postMessage([m]); }, regler = (o) => dire('regler', o), direPiste = (i) => dire('piste', i, defPiste(i)), defSortie = () => ({ effet: sortieF, params: { gain: S.gain } }), direSortie = () => dire('sortie', defSortie());
  const direNotes = () => dire('sequence', S.motifs.map((m) => ({ mes: m.mes, notes: m.notes })), S.morceau);
  function toutDire() { if (port) port.postMessage([['regler', { bpm: S.bpm, swing: S.swing, vol: S.vol, mode, courant: motif, ecoute: sel < NP ? sel : -1, boucleDe: depart }], ['pistes', PISTES.map((_, i) => defPiste(i))], ['sortie', defSortie()], ['sequence', S.motifs.map((m) => ({ mes: m.mes, notes: m.notes })), S.morceau]]); }
  async function lecture(on) { joue = on; const b = $('jouer'); b.setAttribute('aria-pressed', on); b.lastElementChild.textContent = mot(on ? 'Stop' : 'Lecture'); $('jouer-ic').setAttribute('d', on ? 'M3 3h10v10H3z' : 'M4 2.5v11l9-5.5z'); if (!on) { dire('arreter'); return; } suivre = true; await audio(); if (!joue) return; regler({ mode, courant: motif, boucleDe: depart }); msgs.length = 0; dire('jouer', mode === 'morceau' ? depart : 0); }
  let tEssai; async function essayer(i, n, v = 0.85) { if (joue || i >= NP) return; await audio(); dire('noteOn', i, n, v); clearTimeout(tEssai); tEssai = setTimeout(() => dire('noteOff', i), 420); }

  // ------------------------------------------------------------ ce que l'image sait du son
  class Histoire { constructor() { this.masque = (1 << 20) - 1; for (const k of ['avant', 'sortie', 'ecoute']) this[k] = new Float32Array(1 << 20); this.debut = this.fin = 0; this.sr = 44100; this.ref = { B: 0, image: 0 }; this.cache = new Map(); this.parTemps = 18900; } image(b) { return this.ref.image - (this.ref.B - b) * this.parTemps; } }
  const direct = new Histoire(), repos = new Histoire(), msgs = []; let tLisse = 0, tPerf = 0, dernierB = 0; repos.sale = true;
  function recevoir(e) {
    if (e.erreur) { console.error(e.erreur); return; } const h = direct, N = e.avant.length, pt = (h.sr * 60) / S.bpm; if (!e.joue) { msgs.length = 0; return; }
    if (e.B < dernierB || pt !== h.parTemps || !msgs.length) { if (e.B < dernierB || !msgs.length) { h.debut = e.image - N; msgs.length = 0; } h.cache.clear(); h.parTemps = pt; } dernierB = e.B;
    for (let i = 0; i < N; i++) { const j = (e.image - N + i) & h.masque; h.avant[j] = e.avant[i]; h.sortie[j] = e.sortie[i]; h.ecoute[j] = e.ecoute[i]; } h.fin = e.image; h.debut = Math.max(h.debut, h.fin - h.masque); h.ref = { B: e.B, image: e.image }; msgs.push(e); if (msgs.length > 30) msgs.shift();
  }
  // au repos, les mêmes courbes au ralenti, nourries par un rendu silencieux du motif
  let calcul = null; function nourrir() {
    if (joue) return; if (!calcul) { if (!repos.sale || performance.now() - (nourrir.t || 0) < 260) { return; } repos.sale = false; const m = new Moteur(44100), pt = (44100 * 60) / S.bpm, N = Math.round(4 * pt); m.regler({ bpm: S.bpm, swing: S.swing, vol: S.vol, mode: 'motif', courant: motif, ecoute: sel < NP ? sel : -1 }); m.vol.val = S.vol; m.pistes(PISTES.map((_, i) => defPiste(i))); m.sortie(defSortie()); m.sequence(S.motifs, S.morceau); m.jouer(0); m.pos = Math.min(mesure, S.motifs[motif].mes - 1) * 16; calcul = { m, N, o: 0, pt, L: new Float32Array(1024), R: new Float32Array(1024), A: [new Float32Array(N), new Float32Array(N), new Float32Array(N)] }; }
    const c = calcul, t0 = performance.now(); while (c.o < c.N && performance.now() - t0 < 7) { const k = Math.min(1024, c.N - c.o); c.m.rendre(c.L, c.R, k); const e = c.m.etat(k); c.A[0].set(e.avant, c.o); c.A[1].set(e.sortie, c.o); c.A[2].set(e.ecoute, c.o); c.o += k; }
    if (c.o >= c.N) { ['avant', 'sortie', 'ecoute'].forEach((k, i) => { for (let j = 0; j < 5; j++) repos[k].set(c.A[i], j * c.N); }); repos.fin = 5 * c.N; repos.parTemps = c.pt; repos.cache.clear(); calcul = null; nourrir.t = t0; }
  }
  const E0 = { attaque: TOUT.map(() => -1), graine: TOUT.map(() => 1), mem: new Float32Array(256), cle: new Int32Array(256).fill(-1) };
  function instant(tps) {
    const beat = 60 / S.bpm; if (joue && msgs.length) {
      const vu = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0); tLisse += (tps - tPerf) / 1000; if (Math.abs(vu - tLisse) > 0.08) tLisse = vu; else tLisse += (vu - tLisse) * 0.06; tPerf = tps; const t = Math.min(tLisse, msgs[msgs.length - 1].t);
      let m = msgs[0]; for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].t <= t) { m = msgs[i]; break; } const dt = t - m.t, tau = [], notes = []; for (let i = 0; i < NP; i++) { let q = 60, n = m.notes[i]; for (let j = msgs.length - 1; j >= 0; j--) { const a = msgs[j].t - msgs[j].depuis[i]; if (a <= t + 1e-4) { q = Math.max(0, t - a); n = msgs[j].notes[i]; break; } } tau.push(q); notes.push(n); }
      const L = m.motif >= 0 ? S.motifs[m.motif] : null; let f = m.pas + m.frac + dt / (beat / 4), ms = m.mesure, mo = m.motif; if (L) f = ((f % (L.mes * 16)) + L.mes * 16) % (L.mes * 16); else { while (f >= 16) { f -= 16; ms++; } while (f < 0) { f += 16; ms--; } } return { vif: true, b: Math.max(0, m.B + dt / beat), T: Math.max(0, m.T + dt), beat, H: direct, tau, notes, pas: f, mesure: ms, motif: mo, t };
    }
    tPerf = tps; const b = 8 + (calme.matches ? 0.62 : ((tps / 1000 / beat) * 0.2) % 8), p = ((b * 4) % 16) + mesure * 16, tau = [], notes = []; for (let i = 0; i < NP; i++) { const L = S.motifs[motif].notes[i]; let d = null; for (const x of L) if (x.s <= p && x.s >= mesure * 16) d = x; tau.push(d ? ((p - d.s) * beat) / 4 : (b % 1) * beat); notes.push(d ? d.n : PISTES[i].base); } return { vif: false, b, T: b * beat, beat, H: repos, tau, notes, pas: -1, mesure: -1, motif: -1, t: b * beat };
  }
  const E = { q: 1 };
  function preparer(I, i, q) {
    E.b = I.b; E.T = I.T; E.beat = I.beat; E.H = I.H; E.q = q; E.tau = i < NP ? I.tau[i] : 0; E.P = i < NP ? S.pistes[i].p : S; E.harm = HARM; E.code = S.code; E.kick = S.pistes[0].p; const at = I.t - E.tau; if (i < NP) { if (Math.abs(at - E0.attaque[i]) > 0.02) E0.graine[i]++; E0.attaque[i] = at; E.graine = E0.graine[i]; }
    if (PISTES[i] && PISTES[i].id === 'acid') { E.F = loiFiltre(E.P, S.code, I.b, I.T, E.tau); const k = Math.floor(I.b * 8 + 1e-6); E0.mem[k & 255] = E.F; E0.cle[k & 255] = k; E.memF = (j) => (E0.cle[j & 255] === j && I.vif ? E0.mem[j & 255] : loiFiltre(E.P, S.code, j / 8, I.T - (I.b - j / 8) * I.beat, 9)); }
    if (PISTES[i] && PISTES[i].id === 'melodie') E.ecart = ecartDe(I); const mo = I.motif >= 0 ? I.motif : motif, me = I.motif >= 0 ? Math.floor(I.pas / 16) : mesure; E.kicks = S.motifs[mo].notes[0].filter((x) => x.s >= me * 16 && x.s < me * 16 + 16).map((x) => x.s % 16); return E;
  }

  // l'intervalle montré : la note jouée contre le do ; ou la deuxième note, dès qu'on lui donne de la force
  const IM = PISTES.findIndex((p) => p.id === 'melodie'), ecartDe = (I) => { const P = S.pistes[IM].p; return P.seconde > 0.01 ? P.intervalle : ((Math.round(I.notes[IM]) % 12) + 12) % 12; };

  // ------------------------------------------------------------ l'image
  let ecran = null, crayon = null, dpr = 1, vol = null, quitte = null; const cases = [], icones = [];
  try { ecran = new Ecran($('toile')); crayon = new Crayon(140000); } catch (e) { avis(mot('Ce navigateur ne sait pas dessiner les courbes : il lui manque WebGL 2')); }
  const cadre = (el, [larg, haut] = [984, 624]) => { const r = el.getBoundingClientRect(); return r.width < 4 || r.bottom < 0 || r.top > innerHeight ? null : { x: r.left + r.width / 2, y: r.top + r.height / 2, e: Math.min(r.width / larg, r.height / haut) }; };
  const entre = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, e: Math.exp(Math.log(a.e) + (Math.log(b.e) - Math.log(a.e)) * u) });
  const viser = (p, al) => crayon.tr(p.x * dpr, p.y * dpr, p.e * dpr, al);
  function dessiner(tps) {
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.5e6 / (innerWidth * innerHeight))); const W = Math.round(innerWidth * dpr), Ht = Math.round(innerHeight * dpr); dpr = W / innerWidth; crayon.dpr = Math.max(1, dpr); const I = instant(tps), solo = S.pistes.some((p) => p.solo); crayon.vider();
    for (let i = 0; i <= NP; i++) { const r = cadre(cases[i].firstElementChild, boite(TOUT[i].etapes[0].courbe)); if (!r) continue; const p = S.pistes[i], tu = p && (p.muet || (solo && !p.solo)); viser(r, tu ? 0.3 : i === sel ? 1 : 0.86); COURBES[TOUT[i].etapes[0].courbe](crayon, preparer(I, i, 0.4)); }
    const et = TOUT[sel].etapes[etape[sel]], sc = cadre($('scene'), boite(et.courbe)); if (sc) {
      let p = sc, al = 1; if (vol) { const u = doux((tps - vol.t0) / 440); if (u >= 1) vol = null; else { p = entre(vol.de, sc, u); al = 0.5 + 0.5 * u; } } if (quitte) { const u = doux((tps - quitte.t0) / 380); if (u >= 1) quitte = null; else { viser(entre(sc, quitte.vers, u), 1 - u); COURBES[quitte.courbe](crayon, preparer(I, quitte.i, 0.5)); } }
      viser(p, al); COURBES[et.courbe](crayon, preparer(I, sel, 1)); if (icones.length > 1) icones.forEach((b, k) => { const r = cadre(b.firstElementChild, boite(TOUT[sel].etapes[k].courbe)); if (r) { viser(r, k === etape[sel] ? 1 : 0.62); COURBES[TOUT[sel].etapes[k].courbe](crayon, preparer(I, sel, 0.3)); } });
    }
    const ici = I.vif && place16(I); if (I.vif && suivre && ici && ici.mesure !== mesure) { mesure = ici.mesure; rendreMesures(); rendreGrille(); } dessinerNotes(I, ici, tps / 1000);
    const f = $('fil').getBoundingClientRect(); if (f.top < innerHeight && f.bottom > 0) { crayon.tr((f.left + f.width / 2) * dpr, (f.top + f.height / 2) * dpr, dpr, 1); filOnde(crayon, preparer(I, NP, 1), f.width, f.height * 0.46); }
    ecran.taille(W, Ht); ecran.montrer(crayon, I.vif && !calme.matches && !S.pistes[0].muet ? 0.5 * Math.exp(-I.tau[0] / 0.11) * S.pistes[0].vol : 0); direct_(I, ici, tps); if (spect && I.vif) defiler(I);
  }
  // les seize cases, la gamme, la roue et la partition
  let sommets = [], tRoue = 0; function dessinerNotes(I, ici, ts) {
    morts = morts.filter((x) => ts - x.t0 < 0.15); for (const P of pinces) while (P.length && ts - P[0].t0 > 0.8) P.shift();
    const age = (x) => { const v = vie.get(x); return v === undefined || calme.matches ? 9 : Math.max(0, ts - v); }, pasG = ici && ici.mesure === mesure ? ici.pas : -1, N = S.motifs[motif].notes, m0 = mesure * 16;
    if (sel < NP) {
      const L = N[sel], base = PISTES[sel].base, gr = $('grille'), gh = (944 * gr.clientHeight) / Math.max(1, gr.clientWidth), g = cadre(gr, [944, gh]); if (g) {
        const C = [], D = Array(16).fill(null); for (let s = 0; s < 16; s++) { const n = noteEn(L, m0 + s); C.push(n ? { s: n.s, l: n.l, v: n.v, d: n.n - base, a: vite(age(n) / 0.17), age: age(n), pris: choix.has(n) } : null); } for (const x of morts) if (x.i === sel && x.s >= m0 && x.s < m0 + 16) D[x.s - m0] = { s: x.s, l: x.l, v: x.v, d: x.n - base, a: 1 - vite((ts - x.t0) / 0.15) };
        viser(g, 1); grille(crayon, { cases: C, morts: D, s0: m0, pas: Math.floor(pasG), fin: pasG, beat: I.beat, id: PISTES[sel].id, marge: PISTES[sel].percu ? 0 : 46 / g.e, survol: outil === 'dessiner' ? survolG : -1, cadre: cadreG, q: 1, H: gh / 4 });
      }
      const sp = !$('spirale').hidden && cadre($('spirale'), [700, 700]); if (sp) { viser(sp, 1); const n0 = bas[sel]; spirale(crayon, { suite: L.filter((x) => x.n >= n0 && x.n <= n0 + 24).map((x) => x.n - n0).filter((v, i, A) => v !== A[i - 1]), survol: survolS, choisie: plume[sel] - n0, joue: I.vif && L.length ? Math.round(I.notes[sel]) - n0 : null, tau: I.tau[sel] }); }
      const ro = !$('bloc-roue').hidden && cadre($('roue'), [640, 640]); if (ro) { // chaque sommet rejoint sa note ; un sommet en trop rejoint son voisin et s'éteint
        const V = L.filter((x) => x.s >= m0 && x.s < m0 + 16), ec = (a, b) => ((((a - b) % 16) + 24) % 16) - 8, u = calme.matches ? 1 : 1 - Math.exp(-Math.min(0.1, Math.max(0, ts - tRoue)) / 0.055); tRoue = ts; const avant = sommets, pris = new Set(), S2 = [];
        for (const x of V) { let q = avant.find((o) => o.n === x); if (!q) { let m = null; for (const o of avant) if (!m || Math.abs(ec(o.x, x.s - m0)) < Math.abs(ec(m.x, x.s - m0))) m = o; q = { n: x, x: m ? m.x : x.s - m0 }; } pris.add(q); S2.push(q); } for (const o of avant) if (!pris.has(o) && V.length && !calme.matches) S2.push(o);
        sommets = S2.filter((q) => { const vif = V.includes(q.n); let but; if (vif) but = q.n.s - m0 + reste; else { const p = V.reduce((m, x) => (Math.abs(ec(x.s - m0, q.x)) < Math.abs(ec(m.s - m0, q.x)) ? x : m)); but = p.s - m0; } const e = ec(but, q.x); q.x = (((q.x + e * (vif && reste ? 1 : u)) % 16) + 16) % 16; q.v = vif ? q.n.v : 0; q.pris = vif && choix.has(q.n); return vif || Math.abs(e) > 0.06; }).sort((a, b) => a.x - b.x);
        viser(ro, 1); roue(crayon, { sommets, survol: survolR, pas: pasG, beat: I.beat });
      }
    }
    const g = plan(), solo = S.pistes.some((p) => p.solo); if (g.r.width > 4 && g.r.bottom > 0 && g.r.top < innerHeight) {
      const R = PISTES.map((p, i) => { let lo = 127, hi = 0; if (!p.percu) for (const x of N[i]) { lo = Math.min(lo, x.n); hi = Math.max(hi, x.n); } else lo = hi = 60; const q = S.pistes[i]; return { notes: N[i], al: q.muet || (solo && !q.solo) ? 0.32 : 1, sel: i === sel, lo, hi, pinces: calme.matches ? [] : pinces[i].map((k) => ({ s: k.s, age: Math.max(0, ts - k.t0), v: k.v })), morts: morts.filter((x) => x.i === i).map((x) => ({ s: x.s, n: x.n, v: x.v, a: 1 - vite((ts - x.t0) / 0.15) })) }; });
      crayon.tr(g.r.left * dpr, g.r.top * dpr, dpr, 1); partition(crayon, { w: g.r.width, h: g.r.height, x0: tete, n: g.n, s0: g.s0, pas: ici ? ici.mesure * 16 + ici.pas : -1, tour: S.motifs[motif].mes * 16, beat: I.beat, pistes: R, vibre: !calme.matches, vie: age, pris: choix, survol: survolP, gomme: false, cadre: cadreP });
    }
  }

  let dLent = 0, laM = -1, laB = -1; function direct_(I, ici, tps) { // ce qui s'écrit : quinze fois par seconde suffit
    if (tps - dLent < 66) return; dLent = tps; const f = $('valeurs').querySelector('.l-fc'); if (f && E0.mem) f.textContent = String(Math.round(loiFiltre(S.pistes[sel].p, S.code, I.b, I.T, I.tau[sel]) / 10) * 10); const ln = $('valeurs').querySelector('.l-n'); if (ln) { const n = ecartDe(I); ln.textContent = n; $('valeurs').querySelector('.l-rapport').textContent = NB(Math.pow(2, n / 12).toFixed(4)); }
    const m = ici ? ici.mesure : -1; if (m !== laM) { laM = m; [...$('mesures').querySelectorAll('[data-m]')].forEach((b, i) => b.classList.toggle('la', i === m)); } const b = I.vif && I.motif < 0 ? I.mesure : -1; if (b !== laB) { laB = b; $('plan').querySelectorAll('.num').forEach((x, i) => x.classList.toggle('la', i === b)); }
  }
  // où en est la lecture dans le motif affiché
  function place16(I) { if (I.motif >= 0) return I.motif === motif ? { mesure: Math.floor(I.pas / 16), pas: I.pas % 16 } : null; const L = S.morceau[motif]; if (!L || !L[I.mesure]) return null; let d = I.mesure; while (d > 0 && L[d - 1]) d--; return { mesure: (I.mesure - d) % S.motifs[motif].mes, pas: I.pas }; }
  function image(tps) { requestAnimationFrame(image); nourrir(); if (ecran && S) dessiner(tps); }

  // ------------------------------------------------------------ la mosaïque
  function construireMosaique() {
    $('mosaique').innerHTML = TOUT.map((p) => mot(p.nom)).map((x, i) => `<div class="case"><button class="courbe" aria-label="${x}"></button><div class="pied"><span>${x}</span>${i < NP ? `<i><button data-m aria-label="${mot('Couper {x}', { x })}" title="${mot('Couper')}">M</button><button data-s aria-label="${mot('{x} seule', { x })}" title="${mot('Écouter seule')}">S</button></i>` : ''}</div><input type="range" min="${i < NP ? 0 : -12}" max="${i < NP ? 1 : 18}" step="0.01" aria-label="${i < NP ? mot('Volume, {x}', { x }) : mot('Poussée dans l’écrêtage')}" title="${mot(i < NP ? 'Volume' : 'Poussée')}"></div>`).join('');
    cases.splice(0, cases.length, ...$('mosaique').children); cases.forEach((c, i) => { c.firstElementChild.onclick = () => choisir(i); const v = c.querySelector('input'); v.onpointerdown = noter; v.oninput = () => { if (i < NP) { S.pistes[i].vol = +v.value; direPiste(i); sauver(); remplir(v); } else { ecrireR(NP, 'gain', +v.value); rendreReglages(); } }; v.ondblclick = () => { v.value = i < NP ? TOUT[i].vol : 0; v.oninput(); }; if (i < NP) { c.querySelector('[data-m]').onclick = () => { noter(); S.pistes[i].muet = !S.pistes[i].muet; muets(); }; c.querySelector('[data-s]').onclick = () => { noter(); S.pistes[i].solo = !S.pistes[i].solo; muets(); }; } });
  }
  function muets() { if (port) port.postMessage([['pistes', PISTES.map((_, i) => defPiste(i))]]); for (let i = 0; i <= NP; i++) majCase(i); sauver(); }
  function majCase(i) { const c = cases[i], v = c.querySelector('input'); c.setAttribute('aria-current', i === sel); v.value = i < NP ? S.pistes[i].vol : S.gain; remplir(v); if (i < NP) { c.querySelector('[data-m]').setAttribute('aria-pressed', S.pistes[i].muet); c.querySelector('[data-s]').setAttribute('aria-pressed', S.pistes[i].solo); } }
  function choisir(i, garder) { if (i === sel) return; if (!garder) choix = new Map(); const a = sel, r = cadre(cases[a].firstElementChild, boite(TOUT[a].etapes[0].courbe)), d = cadre(cases[i].firstElementChild, boite(TOUT[i].etapes[0].courbe)), t0 = performance.now(); if (!calme.matches) { vol = d && { de: d, t0 }; quitte = r && { i: a, courbe: TOUT[a].etapes[etape[a]].courbe, vers: r, t0 }; } sel = i; ecouter(); majCase(a); majCase(i); rendreCentre(); rendreEcriture(); }
  function ecouter() { direct.ecoute.fill(0); direct.cache.clear(); regler({ ecoute: sel < NP ? sel : -1 }); repos.sale = true; }

  // ------------------------------------------------------------ la courbe, sa formule, ses réglages
  const kt = (t, d) => { if (window.katex) katex.render(t, d, { trust: true, strict: false, throwOnError: false, output: 'html' }); else d.textContent = ''; };
  const etapeC = () => TOUT[sel].etapes[etape[sel]];
  function rendreCentre() {
    const e = etapeC(); $('nom').textContent = mot(e.nom); for (const [id, t] of [['formule', e.f], ['valeurs', e.g]]) { const d = $(id); d.innerHTML = '<span></span>'; kt(LANGUE.formule(t), d.firstChild); d.classList.remove('neuf'); void d.offsetWidth; d.classList.add('neuf'); d.querySelectorAll('.v').forEach((n) => { const s = n.textContent, k = [...n.classList].find((c) => c.startsWith('v-')).slice(2); n.dataset.k = k; n.dataset.d = (s.split(/[,.]/)[1] || '').length; if (s.startsWith('±')) n.dataset.signe = 1; n.title = mot('Tire pour changer : {x}', { x: mot(regl(sel, k)[0]) }); }); }
    ajuster(); const [x, y] = e.tire.map((k) => mot(regl(sel, k)[0]).toLowerCase()); $('aide').textContent = x === y ? mot('Tire la courbe pour régler : {x}.', { x }) : mot('Tire la courbe. De côté : {x}. De haut en bas : {y}.', { x, y }); $('scene').setAttribute('aria-label', mot('{e}. Flèches gauche et droite : {x}, haut et bas : {y}', { e: mot(e.nom), x, y }));
    const T = TOUT[sel].etapes; $('etapes').hidden = T.length < 2; $('plateau').classList.toggle('seule', T.length < 2); $('etapes').innerHTML = T.map((q, k) => `<button role="radio" class="etape" aria-checked="${k === etape[sel]}"><i></i>${mot(q.nom)}</button>`).join(''); icones.length = 0; icones.push(...$('etapes').children); icones.forEach((b, k) => (b.onclick = () => { if (k === etape[sel]) return; const r = cadre(b.firstElementChild, boite(T[k].courbe)); if (!calme.matches && r) vol = { de: r, t0: performance.now() }; etape[sel] = k; rendreCentre(); }));
    $('codes').hidden = e.courbe !== 'relief'; rendreReglages(); valeurs(); placerCodes();
  }
  function ajuster() { for (const id of ['formule', 'valeurs']) { const d = $(id), s = d.firstChild; if (!s) continue; s.style.fontSize = ''; const w = s.getBoundingClientRect().width, W = d.clientWidth - 8; if (w > W && W > 50) s.style.fontSize = Math.max(38, (W / w) * 100) + '%'; } }
  function valeurs() { // les nombres ambre suivent
    for (const id of ['formule', 'valeurs']) $(id).querySelectorAll('.v').forEach((n) => { const v = lireR(sel, n.dataset.k); n.textContent = (n.dataset.signe && v >= -0.04 ? '+' : '') + NB(v.toFixed(+n.dataset.d)); });
    const q = $('valeurs'), L = (c, t) => { const n = q.querySelector(c); if (n) n.textContent = t; }; if (sel < NP) { L('.l-code', S.code.join('').replace(/(.{4})(?=.)/g, '$1\u2009')); } L('.l-T', NB((60 / S.bpm).toFixed(3)));
    $('reglages').querySelectorAll('.reglage').forEach((d) => { const k = d.dataset.k; if (k === 'pan') return; const r = regl(sel, k), v = lireR(sel, k), g = d.querySelector('input'); if (document.activeElement !== g || Math.abs(+g.value - place(r, v)) > 0.02) g.value = place(r, v); remplir(g); d.querySelector('output').textContent = dit(k, r, v); g.setAttribute('aria-valuetext', dit(k, r, v)); });
  }
  function rendreReglages() {
    const e = etapeC(), L = e.regle.map((k) => { const r = regl(sel, k), [a, b] = mot(`${r[4]} / ${r[5]}`).split(' / '); return `<div class="reglage" data-k="${k}"><label for="r-${k}">${mot(r[0])}</label><output></output><input id="r-${k}" type="range" min="0" max="1" step="0.001"><small>${a}</small><small>${b}</small></div>`; }); if (sel < NP && etape[sel] === 0) L.push(`<div class="reglage" data-k="pan"><label for="r-pan">${mot('Côté')}</label><output></output><input id="r-pan" type="range" min="-1" max="1" step="0.02"><small>${mot('gauche')}</small><small>${mot('droite')}</small></div>`); $('reglages').innerHTML = L.join('');
    $('reglages').querySelectorAll('.reglage').forEach((d) => { const k = d.dataset.k, g = d.querySelector('input'); g.onpointerdown = noter; g.onkeydown = (ev) => { if (ev.key.startsWith('Arrow') && !ev.repeat) noter(); }; if (k === 'pan') { const p = S.pistes[sel], o = () => { remplir(g); d.querySelector('output').textContent = Math.abs(p.pan) < 0.01 ? mot('milieu') : mot(p.pan < 0 ? '{n} % à gauche' : '{n} % à droite', { n: Math.round(Math.abs(p.pan) * 100) }); }; g.value = p.pan; o(); g.oninput = () => { p.pan = +g.value; direPiste(sel); o(); sauver(); }; g.ondblclick = () => { g.value = 0; g.oninput(); }; return; } g.oninput = () => ecrireR(sel, k, valeur(regl(sel, k), +g.value)); g.ondblclick = () => ecrireR(sel, k, regl(sel, k)[1]); });
    valeurs();
  }
  // tirer un nombre de la formule
  addEventListener('pointerdown', (ev) => { const n = ev.target.closest && ev.target.closest('.v'); if (!n || !n.dataset.k) return; ev.preventDefault(); noter(); const k = n.dataset.k, r = regl(sel, k), p0 = place(r, lireR(sel, k)), x0 = ev.clientX, y0 = ev.clientY, id = ev.pointerId; suivreDoigt(id, (e) => ecrireR(sel, k, valeur(r, p0 + (e.clientX - x0 - (e.clientY - y0)) / 260))); });
  addEventListener('dblclick', (ev) => { const n = ev.target.closest && ev.target.closest('.v'); if (n && n.dataset.k) ecrireR(sel, n.dataset.k, regl(sel, n.dataset.k)[1]); });
  function suivreDoigt(id, bouge, fini) { const m = (e) => { if (e.pointerId === id) bouge(e); }, f = (e) => { if (e.pointerId !== id) return; removeEventListener('pointermove', m); removeEventListener('pointerup', f); removeEventListener('pointercancel', f); if (fini) fini(e); }; addEventListener('pointermove', m); addEventListener('pointerup', f); addEventListener('pointercancel', f); }
  // tirer la courbe
  $('scene').addEventListener('pointerdown', (ev) => { if (ev.target.closest('#codes button')) return; ev.preventDefault(); $('scene').focus({ preventScroll: true }); noter(); const i = sel, [kx, ky] = etapeC().tire, rx = regl(i, kx), ry = regl(i, ky), px = place(rx, lireR(i, kx)), py = place(ry, lireR(i, ky)), x0 = ev.clientX, y0 = ev.clientY, r = $('scene').getBoundingClientRect(); suivreDoigt(ev.pointerId, (e) => { const dx = (e.clientX - x0) / r.width * 1.2, dy = (y0 - e.clientY) / r.height; if (kx === ky) ecrireR(i, kx, valeur(rx, px + dx + dy)); else { ecrireR(i, kx, valeur(rx, px + dx)); ecrireR(i, ky, valeur(ry, py + dy)); } }); });
  $('scene').addEventListener('dblclick', () => { for (const k of new Set(etapeC().tire)) ecrireR(sel, k, regl(sel, k)[1]); });
  $('scene').addEventListener('keydown', (ev) => { const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowDown: [1, -1], ArrowUp: [1, 1] }[ev.key]; if (!d || ev.target !== $('scene')) return; ev.preventDefault(); if (!ev.repeat) noter(); const k = etapeC().tire[d[0]], r = regl(sel, k), v = lireR(sel, k); ecrireR(sel, k, r[7] === 'entier' ? v + d[1] : valeur(r, place(r, v) + d[1] * 0.02)); });
  // le code du filtre : seize points à allumer
  $('codes').innerHTML = Array.from({ length: 16 }, (_, i) => `<button></button>`).join(''); [...$('codes').children].forEach((b, i) => (b.onclick = () => { noter(); S.code[i] ^= 1; direPiste(sel); valeurs(); placerCodes(); sauver(); }));
  function placerCodes() { if ($('codes').hidden) return; const r = $('scene').getBoundingClientRect(), e = Math.min(r.width / 984, r.height / 640); [...$('codes').children].forEach((b, i) => { b.style.left = r.width / 2 + (-441 + i * 58.8) * e + 'px'; b.style.top = r.height / 2 + 292 * e + 'px'; b.style.width = 58 * e + 'px'; b.setAttribute('aria-pressed', !!S.code[i]); }); }

  // ------------------------------------------------------------ les notes
  const M = () => S.motifs[motif], notesDe = (i = sel) => M().notes[i], noteEn = (L, s) => { for (let i = L.length - 1; i >= 0; i--) if (L[i].s <= s) return L[i].s + L[i].l > s ? L[i] : null; return null; };
  const parS = (a, b) => a.s - b.s, maintenant = () => performance.now() / 1000, accord = (n, un, des) => mot(`{n} ${(LANGUE.code === 'en' ? n !== 1 : n > 1) ? des : un}`, { n });
  function changerNotes() { for (const [x, i] of choix) if (!notesDe(i).includes(x)) choix.delete(x); direNotes(); rendreGrille(); majChoix(); sauver(); }
  function poser(i, s, n, l = 1, v = 0.8) { const L = notesDe(i), d = noteEn(L, s); if (d && d.s < s) d.l = s - d.s; const x = { s, n, l, v }; M().notes[i] = L.filter((y) => y.s !== s).concat(x).sort(parS); return x; }
  function oter(i, s) { M().notes[i] = notesDe(i).filter((y) => y.s !== s); }
  function net(i) { const L = notesDe(i), tout = M().mes * 16; L.forEach((x, k) => (x.l = Math.max(1, Math.min(x.l, (k + 1 < L.length ? L[k + 1].s : tout) - x.s)))); } // une note s'arrête où la suivante commence
  // base : les notes qui ne bougent pas, telles qu'au départ. mob : celles qu'on déplace de d cases
  const figer = (L) => L.map((x) => ({ x, s: x.s, l: x.l })); function placer(i, base, mob, d) { for (const b of base) { b.x.s = b.s; b.x.l = b.l; } for (const m of mob) { m.x.s = m.s + d; m.x.l = m.l; } const pris = new Set(mob.map((m) => m.x.s)); M().notes[i] = base.filter((b) => !pris.has(b.s)).concat(mob).map((b) => b.x).sort(parS); net(i); }
  // une note naît : elle se dessine et pince sa corde. Elle meurt : elle se replie
  function naitre(x, i) { vie.set(x, maintenant()); pinces[i].push({ s: x.s, t0: maintenant(), v: x.v }); } function mourir(x, i) { morts.push({ i, s: x.s, n: x.n, l: x.l, v: x.v, t0: maintenant() }); }

  // ------------------------------------------------------------ le choix de plusieurs notes
  function prendre(L) { choix = new Map(L); majChoix(); rendreGrille(); } const lacher = () => { if (choix.size) prendre([]); };
  const melodique = () => [...choix].some(([, i]) => !PISTES[i].percu);
  function majChoix() {
    const n = choix.size; $('actions').hidden = !n; $('geste').hidden = !!n; $('combien').textContent = accord(n, 'note', 'notes'); for (const a of ['haut', 'bas']) $('actions').querySelector(`[data-a=${a}]`).hidden = !melodique();
    const f = $('force'); if (!force) { f.value = n ? [...choix.keys()].reduce((a, x) => a + x.v, 0) / n : plumeForce; remplir(f); }
  }
  let presse = [], force = null; const copie = () => [...choix].map(([x, i]) => ({ i, s: x.s, n: x.n, l: x.l, v: x.v }));
  function inserer(L) { const tout = M().mes * 16; L = L.filter((x) => x.s >= 0 && x.s < tout); if (!L.length) return avis(mot('Plus de place ici : ajoute une mesure')); noter(); const N = []; for (const i of new Set(L.map((x) => x.i))) { const mob = L.filter((x) => x.i === i).map((q) => ({ x: { s: q.s, n: q.n, l: q.l, v: q.v }, s: q.s, l: q.l })); placer(i, figer(notesDe(i)), mob, 0); mob.forEach((m) => { naitre(m.x, i); N.push([m.x, i]); }); } prendre(N); changerNotes(); }
  function glisser(d) { const G = [...choix], s = G.map(([x]) => x.s); d = borner(d, -Math.min(...s), M().mes * 16 - 1 - Math.max(...s)); if (!d) return; for (const i of new Set(G.map((g) => g[1]))) placer(i, figer(notesDe(i).filter((x) => !choix.has(x))), figer(G.filter((g) => g[1] === i).map((g) => g[0])), d); changerNotes(); }
  function transposer(d) { let un = null; for (const [x, i] of choix) if (!PISTES[i].percu) { x.n = borner(x.n + d, 0, 127); un = un || [i, x]; if (i === sel) plume[i] = x.n; } if (un) { cadrerGamme(plume[sel]); essayer(un[0], un[1].n, un[1].v); changerNotes(); } }
  function agir(a) {
    if (a === 'tout') { const L = (i) => notesDe(i).map((x) => [x, i]), ici = sel < NP ? L(sel) : []; const plein = !ici.length || (choix.size >= ici.length && ici.every(([x]) => choix.has(x))); return prendre(plein ? PISTES.flatMap((_, i) => L(i)) : ici); }
    if (a === 'coller') { if (!presse.length) return; const s0 = Math.min(...presse.map((x) => x.s)), but = survolP ? survolP.s : mesure * 16 + (s0 % 16); let d = but - s0; if (!survolP && !d) d = 16; return inserer(presse.map((x) => ({ ...x, s: x.s + d }))); }
    if (!choix.size) return; if (a === 'lacher') return lacher(); if (a === 'copier') { presse = copie(); return avis(accord(presse.length, 'note copiée', 'notes copiées')); }
    if (a === 'dupliquer') { const L = copie(), de = Math.min(...L.map((x) => x.s)), n = Math.max(...L.map((x) => x.s + x.l)) - de, pas = n <= 4 ? 4 : n <= 8 ? 8 : Math.ceil(n / 16) * 16; return inserer(L.map((x) => ({ ...x, s: x.s + pas }))); }
    noter(); if (a === 'suppr') { for (const [x, i] of choix) { mourir(x, i); M().notes[i] = notesDe(i).filter((y) => y !== x); } choix = new Map(); changerNotes(); } else if (a === 'haut' || a === 'bas') transposer(a === 'haut' ? 1 : -1);
  }
  $('actions').onclick = (e) => { const b = e.target.closest('button'); if (b) agir(b.dataset.a); };
  const choisirOutil = (o) => { outil = o; $('o-dessiner').setAttribute('aria-checked', o === 'dessiner'); $('o-choisir').setAttribute('aria-checked', o === 'choisir'); $('geste').textContent = mot(o === 'choisir' ? 'Glisse pour encadrer des notes, puis tire-les ensemble.' : matchMedia('(pointer: coarse)').matches ? 'Glisse pour dessiner. « Choisir » prend plusieurs notes.' : 'Glisse pour dessiner. Clic droit glissé : efface. Ctrl glissé : choisit plusieurs notes.'); }; $('o-dessiner').onclick = () => choisirOutil('dessiner'); $('o-choisir').onclick = () => choisirOutil('choisir');

  // ------------------------------------------------------------ les gestes : les mêmes sur les seize cases et sur la partition
  const ouCase = (x, y) => { const r = $('grille').getBoundingClientRect(), c = ((x - r.left) / r.width) * 4, l = ((y - r.top) / r.height) * 4; if (c < 0 || c >= 4 || l < 0 || l >= 4) return null; return { i: sel, s: mesure * 16 + Math.floor(l) * 4 + Math.floor(c), u: c % 1, c: Math.floor(c), l: Math.floor(l) }; };
  let tete = 92; function plan() { const r = $('pistes').getBoundingClientRect(), tout = M().mes * 16, large = r.width - tete, une = M().mes > 1 && large / tout < (matchMedia('(pointer: coarse)').matches ? 18 : 8), n = une ? 16 : tout; return { r, n, s0: une ? mesure * 16 : 0, dx: large / n, dy: r.height / NP, une }; }
  const ouPiste = (x, y, borne, rang) => { const g = plan(); let i = rang === undefined ? Math.floor((y - g.r.top) / g.dy) : rang, q = (x - g.r.left - tete) / g.dx; if (!borne && (i < 0 || i >= NP || q < 0 || q >= g.n)) return null; i = borner(i, 0, NP - 1); q = borner(q, 0, g.n - 1e-6); return { i, s: g.s0 + Math.floor(q), u: q % 1, dx: g.dx }; };
  const auBord = (a, x) => x && !PISTES[a.i].percu && a.s === x.s + x.l - 1 && a.u > (a.dx ? Math.min(0.7, 1 - 7 / a.dx) : 0.72);
  function allerMesure(m) { if (m === mesure) return; mesure = m; rendreMesures(); rendreGrille(); }
  function geste(ev, ou, el, part) {
    if (ev.button === 1 || !ev.isPrimary) return; const a = ou(ev.clientX, ev.clientY); if (!a) return; ev.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); suivre = false;
    const ctrl = ev.ctrlKey || ev.metaKey, x = noteEn(notesDe(a.i), a.s), pris = !!x && choix.has(x), percu = PISTES[a.i].percu, id = ev.pointerId;
    if (ev.button !== 2 && (ctrl || (outil === 'choisir' && !pris))) return encadrer(ev, ou, a, x, part); if (a.i !== sel) choisir(a.i, pris); allerMesure(Math.floor(a.s / 16));
    if (ev.button === 2) return tracer(ev, ou, a, false, part); if (pris && auBord(a, x)) return etirer(id, ou, el, a, part); if (pris && (choix.size > 1 || !percu || outil === 'choisir')) return deplacer(ev, ou, el, a, x, part, choix.size === 1);
    if (x && percu) return tracer(ev, ou, a, false, part); if (x) { prendre([[x, a.i]]); plume[a.i] = x.n; cadrerGamme(x.n); rendreGrille(); essayer(a.i, x.n, x.v); return auBord(a, x) ? etirer(id, ou, el, a, part) : deplacer(ev, ou, el, a, x, part, false); }
    lacher(); tracer(ev, ou, a, true, part);
  }
  // dessiner ou effacer sur tout le trajet, sans sauter de case même si la main va vite. Sur la partition, le trait reste sur sa piste
  function tracer(ev, ou, a, mettre, part) {
    noter(); const i = a.i, N = []; let px = ev.clientX, py = ev.clientY, neuf = false;
    const passer = (q) => { if (!q || q.i !== i) return; const y = noteEn(notesDe(i), q.s); if (mettre === !!y) return; if (mettre) { const z = poser(i, q.s, plume[i], 1, plumeForce); naitre(z, i); N.push([z, i]); essayer(i, z.n, z.v); } else { mourir(y, i); oter(i, y.s); } neuf = true; }, montrer = () => { if (!neuf) return; neuf = false; if (mettre) choix = new Map(N); changerNotes(); };
    passer(a); montrer(); suivreDoigt(ev.pointerId, (e) => { const dx = e.clientX - px, dy = e.clientY - py, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 5)); for (let k = 1; k <= n; k++) passer(ou(px + (dx * k) / n, py + (dy * k) / n, part, i)); px = e.clientX; py = e.clientY; montrer(); });
  }
  function encadrer(ev, ou, a, x, part) {
    const avant = ev.shiftKey ? [...choix] : [], x0 = ev.clientX, y0 = ev.clientY; let bouge = false;
    suivreDoigt(ev.pointerId, (e) => {
      if (!bouge && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return; bouge = true; const r = !part && $('grille').getBoundingClientRect(), q = part ? ou(e.clientX, e.clientY, true) : ou(borner(e.clientX, r.left, r.right - 1), borner(e.clientY, r.top, r.bottom - 1)); if (!q) return; const L = [], mM = (p, q) => [Math.min(p, q), Math.max(p, q)];
      if (part) { const [i0, i1] = mM(a.i, q.i), [s0, s1] = mM(a.s, q.s); cadreP = { i0, i1, s0, s1 }; for (let i = i0; i <= i1; i++) for (const y of notesDe(i)) if (y.s <= s1 && y.s + y.l > s0) L.push([y, i]); }
      else { const [c0, c1] = mM(a.c, q.c), [l0, l1] = mM(a.l, q.l); cadreG = { c0, c1, l0, l1 }; for (let l = l0; l <= l1; l++) for (let c = c0; c <= c1; c++) { const y = noteEn(notesDe(), mesure * 16 + l * 4 + c); if (y) L.push([y, sel]); } }
      prendre([...avant, ...L]);
    }, () => { cadreP = cadreG = null; if (!bouge) { if (!x) lacher(); else { const m = new Map(choix); if (m.has(x)) m.delete(x); else { m.set(x, a.i); essayer(a.i, x.n, x.v); } prendre(m); } } const P = new Set(choix.values()); if (P.size === 1 && !P.has(sel)) choisir([...P][0], true); });
  }
  function deplacer(ev, ou, el, a, x, part, seule) {
    const maj = ev.shiftKey, tout = M().mes * 16; let mob = [...choix].map(([y, i]) => ({ x: y, i, s: y.s, l: y.l })), d0 = 0, fait = false; const P = [...new Set(mob.map((m) => m.i))], base = new Map(P.map((i) => [i, figer(notesDe(i).filter((y) => maj || !choix.has(y)))])), lo = Math.min(...mob.map((m) => m.s)), hi = Math.max(...mob.map((m) => m.s));
    suivreDoigt(ev.pointerId, (e) => { const q = ou(e.clientX, e.clientY, part, a.i); if (!q) return; const d = borner(q.s - a.s, -lo, tout - 1 - hi); if (d === d0) return; if (!fait) { fait = true; noter(); el.classList.add('tire'); if (maj) { mob = mob.map((m) => ({ ...m, x: { ...m.x } })); } } d0 = d; for (const i of P) placer(i, base.get(i), mob.filter((m) => m.i === i), d); choix = new Map(mob.map((m) => [m.x, m.i])); changerNotes(); if (part) allerMesure(Math.floor(x.s / 16)); },
      () => { el.classList.remove('tire'); if (fait) { for (const m of mob) pinces[m.i].push({ s: m.x.s, t0: maintenant(), v: m.x.v }); return; } if (outil === 'choisir') return prendre([[x, a.i]]); if (PISTES[a.i].percu || seule) { noter(); mourir(x, a.i); oter(a.i, x.s); changerNotes(); } else prendre([[x, a.i]]); });
  }
  function etirer(id, ou, el, a, part) {
    const G = [...choix].filter(([, i]) => !PISTES[i].percu).map(([x, i]) => ({ x, i, l: x.l })), P = [...new Set(G.map((g) => g.i))], base = new Map(P.map((i) => [i, figer(notesDe(i).filter((y) => !choix.has(y)))])), tout = M().mes * 16; let d0 = 0, fait = false;
    suivreDoigt(id, (e) => { const q = ou(e.clientX, e.clientY, part, a.i); if (!q || q.s - a.s === d0) return; if (!fait) { fait = true; noter(); } d0 = q.s - a.s; for (const g of G) g.x.l = borner(g.l + d0, 1, tout - g.x.s); for (const i of P) { const L = G.filter((g) => g.i === i).map((g) => g.x), B = base.get(i); for (const b of B) b.x.l = b.l; M().notes[i] = B.map((b) => b.x).filter((y) => G.length > 1 || !L.some((x) => y.s > x.s && y.s < x.s + x.l)).concat(L).sort(parS); net(i); } changerNotes(); });
  }
  for (const [id, ou, part] of [['grille', ouCase, false], ['pistes', ouPiste, true]]) {
    const el = $(id); el.addEventListener('pointerdown', (ev) => { if (!ev.target.closest('.nom')) geste(ev, ou, el, part); }); el.addEventListener('contextmenu', (ev) => ev.preventDefault());
    el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const q = ou(e.clientX, e.clientY), x = q && noteEn(notesDe(q.i), q.s); if (part) survolP = q; else survolG = q ? q.s % 16 : -1; const b = auBord(q, x); el.classList.toggle('bord', !!b); el.classList.toggle('main', !!x && !b && (choix.has(x) || (q && !PISTES[q.i].percu))); }); el.addEventListener('pointerleave', () => { if (part) survolP = null; else survolG = -1; });
  }

  // ------------------------------------------------------------ les seize cases, les motifs, les mesures
  function rendreEcriture() { const p = PISTES[sel]; $('ecriture').style.visibility = p ? '' : 'hidden'; if (p) { const roueVue = !!p.percu || vue === 'roue'; $('vue-gamme').hidden = !!p.percu; $('vue-gamme').setAttribute('aria-checked', !roueVue); $('vue-roue').setAttribute('aria-checked', roueVue); $('spirale').hidden = $('pour-gamme').hidden = roueVue; $('bloc-roue').hidden = $('pour-roue').hidden = !roueVue; } [...$('pistes').children].forEach((b, i) => b.setAttribute('aria-pressed', i === sel)); rendreMotifs(); rendreMesures(); rendreGrille(); majChoix(); placerNoms(); }
  $('vue-gamme').onclick = () => { vue = 'gamme'; rendreEcriture(); }; $('vue-roue').onclick = () => { vue = 'roue'; rendreEcriture(); };
  function rendreMotifs() { $('motifs').innerHTML = S.motifs.map((_, i) => `<button role="radio" aria-checked="${i === motif}"></button>`).join(''); [...$('motifs').children].forEach((b, i) => { b.textContent = LANGUE.nom(S.motifs[i].nom); b.onclick = () => choisirMotif(i); }); $('motif-plus').disabled = S.motifs.length > 7; $('motif-moins').disabled = S.motifs.length < 2; $('motif-nom').value = LANGUE.nom(M().nom); }
  function choisirMotif(i) { motif = i; mesure = Math.min(mesure, M().mes - 1); choix = new Map(); suivre = true; regler({ courant: i, enMesure: true }); repos.sale = true; rendreMotifs(); rendreMesures(); rendreGrille(); majChoix(); rendrePlan(); }
  function rendreMesures() { const n = M().mes; mesure = Math.min(mesure, n - 1); $('mes-n').textContent = n; $('mes-moins').disabled = n < 2; $('mes-plus').disabled = n > 7; $('mesures').style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`; $('mesures').innerHTML = Array.from({ length: n }, (_, i) => `<button role="radio" data-m aria-label="${mot('Mesure {n}', { n: i + 1 })}" aria-checked="${i === mesure}">${i + 1}</button>`).join(''); laM = -2; }
  $('mesures').onclick = (e) => { const b = e.target.closest('button'); if (b) { suivre = false; allerMesure([...$('mesures').children].indexOf(b)); } };
  $('mes-plus').onclick = () => { if (M().mes > 7) return; noter(); M().mes++; const a = 16 * (M().mes - 1); M().notes = M().notes.map((L, i) => L.concat(L.filter((x) => x.s < 16).map((x) => { const y = { ...x, s: x.s + a, l: Math.min(x.l, 16 - x.s) }; naitre(y, i); return y; }))); mesure = M().mes - 1; repos.sale = true; rendreMesures(); changerNotes(); };
  $('mes-moins').onclick = () => { if (M().mes < 2) return; noter(); M().mes--; M().notes = M().notes.map((L) => L.filter((x) => x.s < M().mes * 16)); repos.sale = true; rendreMesures(); PISTES.forEach((_, i) => net(i)); changerNotes(); };
  $('grille').innerHTML = Array.from({ length: 16 }, (_, s) => `<button></button>`).join('');
  function rendreGrille() {
    if (sel >= NP) return; const L = notesDe(), p = PISTES[sel]; $('grille-nom').textContent = mot('le rythme : mesure {n}', { n: mesure + 1 }); [...$('grille').children].forEach((b, s) => { const x = noteEn(L, mesure * 16 + s); b.textContent = x && x.s === mesure * 16 + s && !p.percu ? nomNote(x.n) : ''; b.setAttribute('aria-pressed', !!x); });
    if (!p.percu) { const n = plume[sel]; $('vue-gamme').textContent = mot('la gamme : {x}', { x: nomNote(n) }); $('spirale').setAttribute('aria-valuenow', n); $('spirale').setAttribute('aria-valuetext', nomNote(n)); [...$('spirale').children].forEach((e, i) => e.classList.toggle('la', i === n % 12)); } rendreRoue();
  }
  $('grille').addEventListener('click', (ev) => { if (ev.detail) return; const s = [...$('grille').children].indexOf(ev.target.closest('button')); if (s < 0) return; const a = mesure * 16 + s, x = noteEn(notesDe(), a); noter(); suivre = false; if (x) { mourir(x, sel); oter(sel, x.s); } else { const y = poser(sel, a, plume[sel], 1, plumeForce); naitre(y, sel); choix = new Map([[y, sel]]); essayer(sel, y.n, y.v); } changerNotes(); }); // au clavier
  // la force : celle des notes choisies, sinon celle du crayon
  const saisirForce = () => { noter(); force = { v0: +$('force').value, M: new Map([...choix.keys()].map((x) => [x, x.v])) }; }; $('force').onpointerdown = saisirForce; $('force').onkeydown = (e) => { if (e.key.startsWith('Arrow') && !force) saisirForce(); }; const finForce = () => { force = null; }; addEventListener('pointerup', finForce); addEventListener('pointercancel', finForce); $('force').onkeyup = finForce; $('force').onblur = finForce;
  $('force').oninput = () => { const f = $('force'), v = +f.value; remplir(f); if (!choix.size) { plumeForce = v; return; } if (!force) force = { v0: v, M: new Map([...choix.keys()].map((x) => [x, x.v])) }; for (const x of choix.keys()) x.v = borner((force.M.get(x) || 0.8) + v - force.v0, 0.05, 1); direNotes(); sauver(); };
  const dansMesure = () => notesDe().filter((x) => x.s >= mesure * 16 && x.s < mesure * 16 + 16);
  $('vider').onclick = () => { const L = dansMesure(); if (!L.length) return; noter(); L.forEach((x) => mourir(x, sel)); M().notes[sel] = notesDe().filter((x) => !L.includes(x)); changerNotes(); };
  $('partout').onclick = () => { noter(); const a = mesure * 16, L = dansMesure(); M().notes[sel] = Array.from({ length: M().mes }, (_, b) => L.map((x) => { if (b === mesure) return x; const y = { ...x, s: x.s - a + 16 * b, l: Math.min(x.l, 16 - (x.s - a)) }; naitre(y, sel); return y; })).flat(); net(sel); changerNotes(); avis(mot('Cette mesure est recopiée dans tout le motif')); };
  $('motif-plus').onclick = () => { noter(); const m = JSON.parse(JSON.stringify(M())); m.nom = 'Motif ' + (S.motifs.length + 1); S.motifs.push(m); S.morceau.push(Array(LONG).fill(0)); direNotes(); choisirMotif(S.motifs.length - 1); sauver(); };
  $('motif-moins').onclick = () => { if (S.motifs.length < 2) return; noter(); S.motifs.splice(motif, 1); S.morceau.splice(motif, 1); direNotes(); choisirMotif(Math.max(0, motif - 1)); sauver(); };
  $('motif-nom').onchange = (e) => { noter(); M().nom = e.target.value.trim() || 'Motif'; rendreMotifs(); rendrePlan(); sauver(); };
  $('pistes').innerHTML = PISTES.map(() => '<button class="nom" aria-pressed="false"></button>').join(''); [...$('pistes').children].forEach((b, i) => (b.onclick = () => choisir(i)));

  // ------------------------------------------------------------ la roue : n notes réparties sur seize cases, le plus régulièrement possible (Euclide)
  const euclide = (n, r) => Array.from({ length: n }, (_, k) => (Math.ceil((16 * k) / n) + r) % 16).sort((a, b) => a - b), NOMR = { 2: 'deux moitiés', 4: 'un carré', 5: 'la bossa-nova', 6: 'deux fois le tresillo', 7: 'la samba', 8: 'un octogone', 16: 'toutes les cases' };
  const lireRoue = () => { const P = dansMesure().map((x) => x.s % 16), n = P.length, c = P.join(); for (let r = 0; r < 16; r++) if (euclide(n, r).join() === c) return { P, n, r, eu: true }; return { P, n, r: P[0] || 0, eu: false }; };
  let cleRoue = ''; function rendreRoue() {
    if ($('bloc-roue').hidden) return; const q = lireRoue(), cle = q.P.join() + '|' + sel; if (cle === cleRoue) return; cleRoue = cle; const forme = q.eu && q.n ? 'e' : 'l', d = $('roue-loi'); $('roue').setAttribute('aria-valuenow', q.n);
    if (forme === 'e' && d.dataset.forme === 'e') { d.querySelector('.w-n').textContent = q.n; d.querySelector('.w-r').textContent = q.r; } else { d.dataset.forme = forme; d.innerHTML = '<span></span>'; kt(forme === 'e' ? `p_k=\\left\\lceil\\,16\\,k\\,/\\,\\htmlClass{w w-n}{${q.n}}\\,\\right\\rceil+\\htmlClass{w w-r}{${q.r}}` : q.n ? `p=\\{${q.P.join(',\\,')}\\}` : 'p=\\varnothing', d.firstChild); d.querySelectorAll('.w').forEach((e) => (e.title = mot(e.classList.contains('w-n') ? 'Tire : nombre de notes' : 'Tire : décalage'))); }
    const E = q.P.map((p, k) => (k + 1 < q.n ? q.P[k + 1] - p : 16 - p + q.P[0])); const a = accord(q.n, 'note', 'notes'), nr = NOMR[q.n] && mot(NOMR[q.n]); $('roue-dit').textContent = !q.n ? mot('Aucune note. Clique sur le cercle, ou tire le centre vers le haut.') : q.n > 10 ? (nr ? mot('{a} : {b}', { a, b: nr }) : a) : mot('{a} : {b}', { a, b: E.join(' + ') + (q.eu && nr ? ', ' + nr : '') }); $('roue').setAttribute('aria-valuetext', $('roue-dit').textContent);
  }
  const source = () => dansMesure().map((x) => ({ x, s: x.s % 16, l: x.l, n: x.n, v: x.v }));
  function repartir(n, r, src) { // les hauteurs et les forces d'origine se redistribuent dans l'ordre
    const a = mesure * 16, percu = PISTES[sel].percu, ici = dansMesure(), P = euclide(borner(n, 0, 16), ((r % 16) + 16) % 16), long = percu ? 1 : src.length ? Math.max(...src.map((x) => x.l)) : 2; const N = P.map((p, j) => { const q = src.length ? src[j % src.length] : { n: plume[sel], v: plumeForce }, g = P.length > 1 ? (P[(j + 1) % P.length] - p + 16) % 16 || 16 : 16, vieux = ici.find((x) => x.s === a + p); if (vieux) { vieux.l = Math.min(long, g); return vieux; } const y = { s: a + p, n: q.n, l: Math.min(long, g), v: q.v }; naitre(y, sel); return y; });
    for (const x of ici) if (!N.includes(x)) mourir(x, sel); M().notes[sel] = notesDe().filter((x) => !ici.includes(x)).concat(N).sort(parS); net(sel); changerNotes();
  }
  function tournerDe(d, src, hors) { const a = mesure * 16; for (const h of hors) h.x.l = h.l; for (const q of src) { q.x.s = a + ((((q.s + d) % 16) + 16) % 16); q.x.l = q.l; } M().notes[sel] = hors.map((h) => h.x).concat(src.map((q) => q.x)).sort(parS); net(sel); changerNotes(); }
  const horsMesure = () => figer(notesDe().filter((x) => x.s < mesure * 16 || x.s >= mesure * 16 + 16)), plusRoue = (d) => { const q = lireRoue(); if (q.n + d < 0 || q.n + d > 16) return; noter(); suivre = false; repartir(q.n + d, q.r, source()); if (d > 0) essayer(sel, plume[sel]); };
  $('roue-plus').onclick = () => plusRoue(1); $('roue-moins').onclick = () => plusRoue(-1);
  const surRoue = (e) => { const r = $('roue').getBoundingClientRect(), k = Math.min(r.width, r.height) / 640, x = (e.clientX - r.left - r.width / 2) / k, y = (e.clientY - r.top - r.height / 2) / k, u = ((((Math.atan2(y, x) + PI2) / TAU) * 16) % 16 + 16) % 16; return { d: Math.hypot(x, y), u, s: Math.round(u) % 16 }; };
  $('roue').addEventListener('contextmenu', (e) => e.preventDefault()); $('roue').addEventListener('pointermove', (e) => { const q = surRoue(e); survolR = e.pointerType === 'mouse' && Math.abs(q.d - 262) < 46 ? q.s : -1; }); $('roue').addEventListener('pointerleave', () => (survolR = -1));
  $('roue').addEventListener('pointerdown', (ev) => {
    if (sel >= NP || ev.button === 1) return; const q0 = surRoue(ev); if (q0.d > 330) return; ev.preventDefault(); $('roue').focus({ preventScroll: true }); suivre = false; const R = lireRoue(), src = source(), hors = horsMesure(), x0 = ev.clientX, y0 = ev.clientY; let fait = false, d0 = 0, u = 0, der = q0.u; $('roue').classList.add('prise');
    suivreDoigt(ev.pointerId, (e) => {
      if (q0.d < 150) { const d = borner(R.n + Math.round((y0 - e.clientY) / 15), 0, 16) - R.n; if (d === d0) return; if (!fait) { fait = true; noter(); } const monte = d > d0; d0 = d; repartir(R.n + d, R.r, src); if (monte) essayer(sel, plume[sel]); return; }
      if (!fait && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return; const q = surRoue(e); let k = q.u - der; if (k > 8) k -= 16; if (k < -8) k += 16; der = q.u; u += k; if (!src.length) return; if (!fait) { fait = true; noter(); } reste = u - Math.round(u); if (Math.round(u) !== d0) { d0 = Math.round(u); tournerDe(d0, src, hors); if (!joue) essayer(sel, src[0].n, 0.5); }
    }, () => { reste = 0; $('roue').classList.remove('prise'); if (fait || Math.abs(q0.d - 262) > 60) return; const a = mesure * 16 + q0.s, x = notesDe().find((y) => y.s === a); noter(); if (x) { mourir(x, sel); oter(sel, a); } else { const y = poser(sel, a, plume[sel], 1, plumeForce); naitre(y, sel); essayer(sel, y.n, y.v); } changerNotes(); });
  });
  $('roue').addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key], t = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d && !t) return; e.preventDefault(); if (d) return plusRoue(d); noter(); suivre = false; tournerDe(t, source(), horsMesure()); });
  addEventListener('pointerdown', (ev) => { const n = ev.target.closest && ev.target.closest('.w'); if (!n) return; ev.preventDefault(); const R = lireRoue(), src = source(), hors = horsMesure(), surN = n.classList.contains('w-n'), x0 = ev.clientX, y0 = ev.clientY; let d0 = 0, fait = false; suivre = false; suivreDoigt(ev.pointerId, (e) => { let d = Math.round((e.clientX - x0 - (e.clientY - y0)) / 14); if (surN) d = borner(R.n + d, 1, 16) - R.n; if (d === d0) return; if (!fait) { fait = true; noter(); } d0 = d; if (surN) repartir(R.n + d, R.r, src); else tournerDe(d, src, hors); }); });
  // varier : un ou deux détails changent, le reste ne bouge pas. Sur une mesure vide, un départ tiré au sort
  const DEPARTS = { kick: [[4, 0]], basse: [[8, 0], [6, 0], [5, 0], [3, 0]], melodie: [[5, 2], [6, 0], [7, 2], [3, 0]], fm: [[3, 3], [5, 0], [4, 2]], acid: [[6, 0], [7, 0], [9, 0], [11, 0]], charley: [[4, 2], [8, 0], [7, 2]], clap: [[2, 4], [3, 4]], bruit: [[1, 0], [2, 6]] }, tirer = (L) => L[Math.floor(Math.random() * L.length)];
  const gammeIci = () => { const c = new Set(); PISTES.forEach((p, i) => { if (!p.percu) notesDe(i).forEach((x) => c.add(x.n % 12)); }); if (c.size < 3) [0, 3, 5, 7, 10].forEach((d) => c.add((plume[sel] + d) % 12)); const L = []; for (let n = plume[sel] - 7; n <= plume[sel] + 12; n++) if (c.has(((n % 12) + 12) % 12)) L.push(n); return L; };
  $('varier').onclick = () => {
    noter(); suivre = false; const percu = PISTES[sel].percu, a = mesure * 16, G = percu ? null : gammeIci(); if (!dansMesure().length) { const [n, r] = tirer(DEPARTS[PISTES[sel].id]); repartir(n, r, []); if (G) dansMesure().forEach((x, k) => (x.n = k ? tirer(G) : plume[sel])); changerNotes(); return; }
    const touche = []; for (let k = 0; k < 2; k++) {
      const L = dansMesure(), vides = Array.from({ length: 16 }, (_, s) => a + s).filter((s) => !noteEn(notesDe(), s)), x = tirer(L), sorts = ['force']; if (vides.length) sorts.push('fantome', 'fantome'); if (L.length > 2) sorts.push('ote'); if (vides.includes(x.s + 1) && x.s % 4) sorts.push('avance'); if (G) sorts.push('note', 'note', 'note'); const c = tirer(sorts);
      if (c === 'force') { x.v = borner(x.v + (x.v > 0.6 ? -0.3 : 0.3), 0.25, 1); touche.push(x); } else if (c === 'fantome') { const s = tirer(vides.filter((s) => s % 4) .length ? vides.filter((s) => s % 4) : vides), y = poser(sel, s, G ? tirer(G) : plume[sel], 1, 0.45); touche.push(y); } else if (c === 'ote') { const y = L.reduce((m, y) => (y.v + (y.s % 4 ? 0 : 1) < m.v + (m.s % 4 ? 0 : 1) ? y : m)); mourir(y, sel); oter(sel, y.s); } else if (c === 'avance') { oter(sel, x.s); x.s++; M().notes[sel] = notesDe().concat(x).sort(parS); touche.push(x); } else { x.n = tirer(G.filter((n) => n !== x.n)); touche.push(x); }
    }
    net(sel); touche.forEach((x) => naitre(x, sel)); changerNotes(); if (touche[0]) essayer(sel, touche[0].n, touche[0].v);
  };

  // ------------------------------------------------------------ la spirale des notes
  $('spirale').innerHTML = '<span></span>'.repeat(12);
  function placerNoms() { const r = $('spirale').getBoundingClientRect(); if (r.width) { const e = Math.min(r.width / 700, r.height / 700); [...$('spirale').children].forEach((s, k) => { const u = (k / 12) * TAU - PI2; s.style.left = r.width / 2 + 326 * e * Math.cos(u) + 'px'; s.style.top = r.height / 2 + 324 * e * Math.sin(u) + 'px'; }); } placerCodes(); }
  const pointDe = (ev) => { const r = $('spirale').getBoundingClientRect(), e = Math.min(r.width / 700, r.height / 700), x = (ev.clientX - r.left - r.width / 2) / e, y = (ev.clientY - r.top - r.height / 2) / e; let m = -1, d = 1e9; for (let q = 0; q <= 24; q++) { const p = pSpi(q), k = Math.hypot(p[0] - x, p[1] - y); if (k < d) { d = k; m = q; } } return d < 70 ? m : -1; };
  function cadrerGamme(n) { while (n < bas[sel]) bas[sel] -= 12; while (n > bas[sel] + 24) bas[sel] += 12; }
  function mettreNote(n) { n = borner(n, 0, 127); const L = [...choix].filter(([, i]) => i === sel).map(([x]) => x), d = n - (L.length ? (L.some((x) => x.n === plume[sel]) ? plume[sel] : L[0].n) : 0); plume[sel] = n; cadrerGamme(n); if (L.length) { L.forEach((x) => (x.n = borner(x.n + d, 0, 127))); changerNotes(); } else rendreGrille(); essayer(sel, n); } // plusieurs notes choisies gardent leurs écarts
  $('spirale').addEventListener('pointerdown', (ev) => { let q = pointDe(ev); if (q < 0) return; ev.preventDefault(); $('spirale').focus({ preventScroll: true }); noter(); suivre = false; mettreNote(bas[sel] + q); suivreDoigt(ev.pointerId, (e) => { const k = pointDe(e); if (k >= 0 && k !== q) { q = k; mettreNote(bas[sel] + k); } }); });
  $('spirale').addEventListener('pointermove', (e) => (survolS = e.pointerType === 'mouse' ? pointDe(e) : -1)); $('spirale').addEventListener('pointerleave', () => (survolS = -1));
  $('spirale').addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 12, PageDown: -12 }[e.key]; if (!d) return; e.preventDefault(); if (!e.repeat) noter(); mettreNote(plume[sel] + d); });
  // tout le motif monte ou descend d'une octave si rien n'est choisi
  const octave = (d) => { noter(); if ([...choix.values()].includes(sel)) return transposer(d); notesDe().forEach((y) => (y.n = borner(y.n + d, 0, 127))); plume[sel] = borner(plume[sel] + d, 0, 127); bas[sel] = borner(bas[sel] + d, 0, 96); changerNotes(); essayer(sel, plume[sel]); }; $('oct-moins').onclick = () => octave(-12); $('oct-plus').onclick = () => octave(12);

  // ------------------------------------------------------------ le morceau
  function rendrePlan() {
    $('plan').innerHTML = `<div class="ligne"><span></span>${Array.from({ length: LONG }, (_, b) => `<button class="num${b === depart ? ' dep' : ''}" data-d="${b}" aria-label="${mot('Partir de la mesure {n}', { n: b + 1 })}">${b % 4 ? '·' : b + 1}</button>`).join('')}</div>` + S.motifs.map((_, i) => `<div class="ligne" data-i="${i}"><button class="tete" aria-pressed="${i === motif}"></button>${S.morceau[i].map((v, b) => `<button class="bar" data-b="${b}" aria-pressed="${!!v}" aria-label="${mot('Mesure {n}', { n: b + 1 })}"></button>`).join('')}</div>`).join(''); $('plan').querySelectorAll('.tete').forEach((t, i) => (t.textContent = LANGUE.nom(S.motifs[i].nom))); laB = -2;
  }
  $('plan').addEventListener('pointerdown', (ev) => { const b = ev.target.closest('.bar'); if (!b || ev.button) return; ev.preventDefault(); noter(); const met = (x) => { const i = +x.parentNode.dataset.i; if (S.morceau[i][+x.dataset.b] === v) return; S.morceau[i][+x.dataset.b] = v; x.setAttribute('aria-pressed', !!v); direNotes(); sauver(); }, v = b.getAttribute('aria-pressed') === 'true' ? 0 : 1; met(b); suivreDoigt(ev.pointerId, (e) => { const x = document.elementFromPoint(e.clientX, e.clientY), y = x && x.closest && x.closest('.bar'); if (y) met(y); }); });
  $('plan').addEventListener('click', (ev) => { const t = ev.target; if (t.dataset.d) { depart = +t.dataset.d; $('plan').querySelectorAll('.num').forEach((x, i) => x.classList.toggle('dep', i === depart)); changerMode('morceau'); if (joue) lecture(true); } else if (t.classList.contains('tete')) choisirMotif(+t.parentNode.dataset.i); else if (ev.detail === 0 && t.classList.contains('bar')) { noter(); const i = +t.parentNode.dataset.i, b = +t.dataset.b; S.morceau[i][b] ^= 1; t.setAttribute('aria-pressed', !!S.morceau[i][b]); direNotes(); sauver(); } });
  function changerMode(m) { mode = m; $('mode-motif').setAttribute('aria-checked', m === 'motif'); $('mode-morceau').setAttribute('aria-checked', m === 'morceau'); }
  $('mode-motif').onclick = () => { changerMode('motif'); if (joue) lecture(true); }; $('mode-morceau').onclick = () => { if (!S.morceau.some((l) => l.some(Boolean))) return avis(mot('Le morceau est vide : allume des mesures en bas de la page')); changerMode('morceau'); if (joue) lecture(true); };

  // ------------------------------------------------------------ la barre et le clavier
  $('jouer').onclick = () => lecture(!joue); $('bpm').onchange = (e) => { noter(); ecrireR(NP, 'bpm', +e.target.value || 140); $('bpm').value = S.bpm; }; $('volume').onpointerdown = noter; $('volume').oninput = (e) => { S.vol = +e.target.value; regler({ vol: S.vol }); remplir(e.target); sauver(); };
  $('defaire').onclick = () => voyager(H.avant, H.apres); $('refaire').onclick = () => voyager(H.apres, H.avant);
  $('zero').onclick = () => { noter(); if (joue) lecture(false); motif = mesure = depart = 0; changerMode('motif'); charger(propre({ nom: S.nom, bpm: S.bpm, vol: S.vol, code: [], pistes: [], motifs: [{ nom: 'Motif 1', mes: 1, notes: [] }] })); boutonsH(); avis(mot('Tout est à zéro. « Annuler » ramène ton travail.')); };
  const TOUCHES = { KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24 }, tenues = new Map();
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return; const ecrit = e.target.matches && e.target.matches('input:not([type=range]):not([type=checkbox]), textarea'); if ((e.ctrlKey || e.metaKey) && !e.altKey) { const k = e.key.toLowerCase(); if (ecrit && k !== 's') return; if (k === 'z' || k === 'y') { e.preventDefault(); (k === 'y' || e.shiftKey ? $('refaire') : $('defaire')).click(); } else if (k === 's') { e.preventDefault(); $('b-projet').click(); } else { const a = { a: 'tout', c: 'copier', v: 'coller', b: 'dupliquer', x: 'couper' }[k]; if (!a || (a === 'copier' && String(getSelection()))) return; e.preventDefault(); if (a === 'couper') { agir('copier'); agir('suppr'); } else agir(a); } return; }
    if (ecrit) { if (e.key === 'Escape' || e.key === 'Enter') e.target.blur(); return; } if (e.code === 'Space') { if (e.target.matches && e.target.matches('button') && e.target.matches(':focus-visible') && e.target.id !== 'jouer') return; e.preventDefault(); if (!e.repeat) lecture(!joue); return; } if (e.key === '?') return $('b-aide').click(); if (e.code === 'KeyF' && !e.repeat) return spectacle(!spect); if (e.key === 'Escape') { if (spect) return spectacle(false); if (choix.size) return lacher(); if (joue) return lecture(false); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && choix.size) { e.preventDefault(); return agir('suppr'); }
    const vers = { ArrowLeft: ['s', -1], ArrowRight: ['s', 1], ArrowUp: ['n', 1], ArrowDown: ['n', -1] }[e.key]; if (vers && choix.size && !(e.target.matches && e.target.matches('input, #scene, #spirale, #roue'))) { e.preventDefault(); if (!e.repeat) noter(); return vers[0] === 's' ? glisser(vers[1]) : transposer(vers[1] * (e.shiftKey ? 12 : 1)); } if (e.code in TOUCHES && sel < NP && !e.repeat && !e.altKey && !tenues.has(e.code)) { const n = bas[sel] + TOUCHES[e.code]; tenues.set(e.code, [sel, n]); audio().then(() => { if (tenues.has(e.code)) dire('noteOn', sel, n, 0.85); }); }
  });
  addEventListener('keyup', (e) => { const k = tenues.get(e.code); if (k) { tenues.delete(e.code); dire('noteOff', k[0], k[1]); } }); addEventListener('blur', () => { for (const [i, n] of tenues.values()) dire('noteOff', i, n); tenues.clear(); });
  addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && e.detail && !b.closest('dialog')) b.blur(); }); // l'espace reste à la lecture

  $('b-aide').onclick = () => $('d-aide').showModal();

  // ------------------------------------------------------------ le spectacle : la courbe en grand, toutes les deux mesures la suivante
  let vuTour = -1, tCalme; const reveiller = () => { document.body.classList.remove('calme'); clearTimeout(tCalme); if (spect) tCalme = setTimeout(() => document.body.classList.add('calme'), 1800); };
  function defiler(I) { const k = Math.floor(I.b / 8 + 1e-6); if (vuTour < 0) vuTour = k; if (k === vuTour) return; vuTour = k; const m = I.motif >= 0 ? I.motif : motif, solo = S.pistes.some((p) => p.solo), on = (i) => i === NP || (S.motifs[m].notes[i].length && !S.pistes[i].muet && (!solo || S.pistes[i].solo)); for (let j = 1; j <= NP; j++) { const i = (sel + j) % (NP + 1); if (on(i)) return choisir(i); } }
  async function spectacle(on) { if (on === spect) return; spect = on; vuTour = -1; document.body.classList.toggle('spectacle', on); reveiller(); if (on) { scrollTo(0, 0); if (!joue) lecture(true); if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen().catch(() => {}); } else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); ajuster(); placerNoms(); }
  $('b-spectacle').onclick = () => spectacle(true); $('quitter').onclick = () => spectacle(false); addEventListener('pointermove', () => spect && reveiller()); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) spectacle(false); });

  // ------------------------------------------------------------ export
  const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = (u) => { let c = ~0; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function wav(L, R, sr) { const n = L.length, b = new ArrayBuffer(44 + n * 8), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); d.setUint32(4, 36 + n * 8, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 3, true); d.setUint16(22, 2, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 8, true); d.setUint16(32, 8, true); d.setUint16(34, 32, true); s(36, 'data'); d.setUint32(40, n * 8, true); const f = new Float32Array(b, 44); for (let i = 0; i < n; i++) { f[i * 2] = L[i]; f[i * 2 + 1] = R[i]; } return new Uint8Array(b); }
  function zipper(F) { const te = new TextEncoder(), P = [], D = []; let o = 0; for (const [nom, u] of F) { const n = te.encode(nom), c = crc(u), e = (sig, t) => { const b = new DataView(new ArrayBuffer(t)); b.setUint32(0, sig, true); return b; }, h = e(0x04034b50, 30); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, u.length, true); h.setUint32(22, u.length, true); h.setUint16(26, n.length, true); const k = e(0x02014b50, 46); k.setUint16(4, 20, true); k.setUint16(6, 20, true); k.setUint16(8, 0x800, true); k.setUint16(14, 0x21, true); k.setUint32(16, c, true); k.setUint32(20, u.length, true); k.setUint32(24, u.length, true); k.setUint16(28, n.length, true); k.setUint32(42, o, true); P.push(h.buffer, n, u); D.push(k.buffer, n); o += 30 + n.length + u.length; } const t = D.reduce((a, x) => a + x.byteLength, 0), f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, F.length, true); f.setUint16(10, F.length, true); f.setUint32(12, t, true); f.setUint32(16, o, true); return new Blob([...P, ...D, f.buffer], { type: 'application/zip' }); }
  async function rendreFichiers(quoi, separees, avance) {
    const sr = 44100, m = new Moteur(sr); m.vol.val = S.vol; m.vol.b.fill(S.vol); m.regler({ bpm: S.bpm, swing: S.swing, vol: S.vol, mode: quoi, courant: motif, boucleDe: 0 }); m.pistes(PISTES.map((_, i) => defPiste(i))); m.sortie(defSortie()); m.sequence(S.motifs, S.morceau); const mes = quoi === 'morceau' ? m.longueur : M().mes; if (!mes) throw new Error(mot('Le morceau est vide : allume des mesures en bas de la page'));
    const n = Math.round(mes * 16 * m.dureePas()), queue = quoi === 'morceau' ? sr * 2 : 0, N = n + queue, f2 = () => [new Float32Array(N), new Float32Array(N)], mix = f2(), sep = separees ? PISTES.map(f2) : [], B = 4096, l = new Float32Array(B), r = new Float32Array(B); m.jouer(0); let prec = quoi === 'motif' ? n : 0, o = 0; // un tour à vide : les queues d'écho bouclent sans couture
    m.capture = (d, k) => { if (prec > 0) return; sep.forEach(([a, b], i) => { const p = m.P[i]; a.set(p.G.subarray(0, k), o + d); b.set(p.R.subarray(0, k), o + d); }); }; const tot = prec + N; let fait = 0, t = performance.now(); const souffler = async (k) => { fait += k; if (performance.now() - t > 40) { avance(fait / tot); await attendre(0); t = performance.now(); } };
    while (prec > 0) { const k = Math.min(B, prec); m.rendre(l, r, k); prec -= k; await souffler(k); } while (o < N) { if (queue && o >= n && m.joue) { m.joue = false; m.P.forEach((p) => p.relache()); } const k = Math.min(B, (o < n ? n : N) - o); m.rendre(l, r, k); mix[0].set(l.subarray(0, k), o); mix[1].set(r.subarray(0, k), o); o += k; await souffler(k); }
    const net = (s) => s.replace(/[\\/:*?"<>|]/g, ' ').trim() || mot('piste'), F = [[`${net(LANGUE.nom(S.nom))} mix ${S.bpm} bpm.wav`, wav(mix[0], mix[1], sr)]]; sep.forEach(([a, b], i) => { if (a.some((v) => Math.abs(v) > 1e-5) || b.some((v) => Math.abs(v) > 1e-5)) F.push([`${i + 1} ${net(mot(PISTES[i].nom))} ${S.bpm} bpm.wav`, wav(a, b, sr)]); }); return F;
  }
  const tel = window.claude && claude.use ? claude.use('downloads').catch(() => null) : null;
  async function enregistrer(nom, blob) { const d = tel && (await Promise.race([tel, attendre(8000).then(() => null)])); if (d) { try { await d.save({ filename: nom, data: blob }); avis(mot('Fichier enregistré')); } catch (e) { avis(mot(e && e.code === 'declined' ? 'Enregistrement annulé' : 'Le fichier n’a pas pu être enregistré ici')); } return; } if (window.claude) return avis(mot('Cette vue ne permet pas d’enregistrer un fichier')); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); avis(mot('Fichier enregistré')); }
  const titre = () => LANGUE.nom(S.nom).replace(/[\\/:*?"<>|]/g, ' '); $('b-export').onclick = () => $('d-export').showModal();
  $('ex-go').onclick = async () => { const b = $('ex-go'), p = $('ex-prog'), e = $('ex-etat'); b.disabled = true; p.hidden = false; e.textContent = mot('Calcul du son…'); try { const F = await rendreFichiers(document.querySelector('[name=quoi]:checked').value, $('separees').checked, (v) => (p.value = v)); e.textContent = mot(F.length > 1 ? '{n} fichiers WAV, 32 bits, 44,1 kHz.' : '{n} fichier WAV, 32 bits, 44,1 kHz.', { n: F.length }); await enregistrer(titre() + '.zip', zipper(F)); } catch (x) { e.textContent = x.message; } b.disabled = false; p.hidden = true; };
  $('b-projet').onclick = () => { $('pr-nom').value = LANGUE.nom(S.nom); $('pr-err').textContent = ''; $('d-projet').showModal(); }; $('pr-nom').onchange = (e) => { S.nom = e.target.value.trim() || 'Neuf courbes'; sauver(); }; $('pr-save').onclick = () => enregistrer(titre() + '.json', new Blob([photo()], { type: 'application/json' }));
  $('pr-copie').onclick = () => navigator.clipboard.writeText(photo()).then(() => avis(mot('Projet copié')), () => { $('pr-colle').value = photo(); $('pr-colle').select(); avis(mot('Copie refusée : le texte est sélectionné, fais Ctrl+C')); });
  const ouvrir = (t) => { try { const n = propre(JSON.parse(t)); noter(); if (joue) lecture(false); motif = mesure = 0; charger(n); $('d-projet').close(); avis(mot('Projet ouvert')); } catch (e) { $('pr-err').textContent = e instanceof SyntaxError ? mot('Ce texte n’est pas un projet de Neuf courbes') : e.message; } }; $('pr-open').onchange = async (e) => { const f = e.target.files[0]; if (f) ouvrir(await f.text()); e.target.value = ''; }; $('pr-coller').onclick = () => ouvrir($('pr-colle').value);
  $('pr-neuf').onclick = () => { noter(); if (joue) lecture(false); motif = mesure = depart = 0; charger(propre(SESSION)); $('d-projet').close(); avis(mot('Session de départ. « Annuler » ramène ton projet.')); };

  // ------------------------------------------------------------ la langue : tout se réécrit sur place, le son et le projet continuent
  function nommer() {
    [...$('pistes').children].forEach((b, i) => (b.textContent = mot(PISTES[i].nom))); [...$('spirale').children].forEach((s, i) => (s.textContent = LANGUE.gamme[i])); [...$('langue').children].forEach((b) => b.setAttribute('aria-checked', b.dataset.l === LANGUE.code));
    [...$('grille').children].forEach((b, i) => b.setAttribute('aria-label', mot('Case {n}', { n: i + 1 }))); [...$('codes').children].forEach((b, i) => { b.setAttribute('aria-label', mot('Saut, case {n}', { n: i + 1 })); b.title = mot('Allumer le saut ici'); });
  }
  $('langue').onclick = (e) => { const b = e.target.closest('button'); if (!b || !LANGUE.changer(b.dataset.l)) return; nommer(); $('jouer').lastElementChild.textContent = mot(joue ? 'Stop' : 'Lecture'); $('ex-etat').textContent = mot('WAV 32 bits, 44,1 kHz, rangés dans un zip.'); $('roue-loi').dataset.forme = cleRoue = ''; construireMosaique(); for (let i = 0; i <= NP; i++) majCase(i); choisirOutil(outil); rendreCentre(); rendreEcriture(); rendrePlan(); };

  // ------------------------------------------------------------ départ
  function charger(o) { S = o; motif = Math.min(motif, S.motifs.length - 1); mesure = Math.min(mesure, S.motifs[motif].mes - 1); choix = new Map(); morts = []; toutDire(); $('bpm').value = S.bpm; $('volume').value = S.vol; remplir($('volume')); for (let i = 0; i <= NP; i++) majCase(i); rendreCentre(); rendreEcriture(); rendrePlan(); sauver(); }
  function demarrer(d) {
    let o = d && d.S; if (!o) { try { o = JSON.parse(localStorage.getItem(CLE)); } catch (e) { o = null; } } try { o = propre(o); } catch (e) { o = propre(SESSION); } nommer(); construireMosaique(); charger(o); changerMode('motif'); choisirOutil('dessiner'); boutonsH(); requestAnimationFrame(image);
    const revoir = () => { tete = parseFloat(getComputedStyle($('partition')).getPropertyValue('--tete')) || 92; ajuster(); placerNoms(); }; revoir(); addEventListener('resize', revoir); if (document.fonts && document.fonts.ready) document.fonts.ready.then(revoir); const ro = new ResizeObserver(() => placerNoms()); ro.observe($('spirale')); ro.observe($('scene'));
  }
  const chaud = window.claude && window.claude.hot; if (chaud && chaud.snapshot) chaud.snapshot(() => ({ S })); if (chaud && chaud.ready) chaud.ready(demarrer); else demarrer((chaud && chaud.data) || {});
}
