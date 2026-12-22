/* Les huit pistes et la sortie. Chaque piste a une formule fixe ; les réglages sont ses nombres.
   Les lois viennent des mesures faites sur Playa Wo, Playa Czar et Playa Loze.
   r : { réglage: [nom, valeur, min, max, bout gauche, bout droit, unité, façon] }
   façon : 'log' (glissière en proportion), 'entier'. etapes : une courbe, sa formule, ses réglages. */
const HARM = [0, -9, -15, -20, -22, -23, -23, -22, -22, -23, -23, -24, -24, -23, -24, -25, -27, -27, -28, -29, -29, -30, -31, -32].map((d) => Math.pow(10, d / 20)); // Zenology, relevé sur Playa Czar
const VOIX = [0, -9, -15, -16, -18.5, -20, -24, -25, -26, -28, -30, -31].map((d) => Math.pow(10, d / 20)); // la voix de Playa Loze
const liste = (L) => L.map((v) => +v.toFixed(4)).join(', ');
const V = (cle, g) => `\\htmlClass{v v-${cle}}{${g.replace(/,/g, '{,}')}}`;

const R_PORTE = { hache: ['Hachage', 1, 0, 1, 'tenu', 'haché'], ouvert: ['Ouverture', 0.62, 0.1, 1, 'fin', 'plein'], silence: ['Silence sur les temps', 0.85, 0, 1, 'aucun', 'total'] };
const F_PORTE = 'a = 4B mod 1\nh = min(1, a/0.05)*min(1, max(0, (ouvert - a)/0.08))\nc = min(1, max(0, (0.54 - abs((4B + 1.5) mod 4 - 2))/0.06))\nx = x*(1 - hache*(1 - h))*(1 - silence*c)';
const E_PORTE = { id: 'hachage', nom: 'le hachage', courbe: 'hachage', f: 'p_n=1-d\\,\\left[\\,n\\bmod 4=0\\,\\right]', g: `d=${V('silence', '0,00')}\\qquad \\text{ouvert}=${V('ouvert', '0,00')}`, regle: ['hache', 'ouvert', 'silence'], tire: ['ouvert', 'silence'] };
const R_ECHO = { dose: ['Dose', 0.25, 0, 1, 'sec', 'noyé'], retour: ['Répétitions', 0.45, 0, 0.9, 'une', 'sans fin'], pas: ['Écart', 3, 1, 8, 'serré', 'large', 'double-croche', 'entier'] };
const F_ECHO = 'x = x + dose*echo(x, pas/4*temps, retour)';
const E_ECHO = { id: 'echo', nom: 'l’écho', courbe: 'echo', f: 'y(t)=x(t)+m\\sum_{k\\geq 1}r^{\\,k-1}\\,x(t-kD)', g: `m=${V('dose', '0,00')}\\qquad r=${V('retour', '0,00')}\\qquad D=${V('pas', '0')}\\ \\text{doubles-croches}`, regle: ['dose', 'retour', 'pas'], tire: ['dose', 'retour'] };

const PISTES = [
  { id: 'kick', nom: 'Kick', percu: true, base: 36, vol: 0.86,
    note: 'h = grave + claque*(e^(-t/0.00705) + 0.276 e^(-t/0.0381))\nx = v*tanh(grain*sin(2π ∫(h)))/tanh(grain)*min(1, t/0.0006)*e^(-t/longueur)', effet: 'x',
    r: { grave: ['Grave', 48, 30, 90, 'profond', 'haut', 'Hz'], claque: ['Claque', 1336, 0, 3200, 'mou', 'sec', 'Hz'], longueur: ['Durée', 0.4, 0.04, 1.2, 'court', 'long', 's', 'log'], grain: ['Grain', 1.4, 0.4, 14, 'propre', 'écrasé', '', 'log'] },
    etapes: [
      { id: 'chute', nom: 'la chute', courbe: 'chute', f: 'k(\\tau)=e^{-\\tau/a}\\,\\sin\\varphi(\\tau)', g: `\\frac{\\varphi'}{2\\pi}=${V('grave', '00')}\\,+\\,${V('claque', '0000')}\\,e^{-\\tau/0{,}007}+\\ldots\\qquad a=${V('longueur', '0,00')}\\ \\text{s}`, regle: ['claque', 'longueur', 'grave'], tire: ['claque', 'longueur'] },
      { id: 'saturation', nom: 'la saturation', courbe: 'saturation', f: 'y=\\frac{\\tanh\\left(g\\,x\\right)}{\\tanh\\left(g\\right)}', g: `g=${V('grain', '0,0')}`, regle: ['grain'], tire: ['grain', 'grain'] }] },
  { id: 'basse', nom: 'Basse', base: 36, vol: 0.34, fin: 0.02,
    note: `x = v*Σ(k=1, brillance, suite(k - 1, ${liste(HARM)})*(sin(k φ) + sin(k φ + 2π k battement T)))`,
    effet: `${F_PORTE}\nx = x*(1 - creux*min(1, τ(1)/0.003)*e^(-τ(1)/reprise))`,
    r: { brillance: ['Brillance', 16, 1, 24, 'rond', 'brillant', 'harmoniques'], battement: ['Battement', 0.117, 0, 3, 'fixe', 'vivant', 'Hz', 'log'], ...R_PORTE, creux: ['Esquive', 0.6, 0, 1, 'aucune', 'totale'], reprise: ['Retour', 0.09, 0.02, 0.4, 'vite', 'lent', 's', 'log'] },
    etapes: [
      { id: 'corde', nom: 'la note', courbe: 'corde', f: 'b(t)=\\sum_{h=1}^{H}a_h\\,\\sin\\left(h\\,\\omega t\\right)', g: `H=${V('brillance', '00')}`, regle: ['brillance'], tire: ['brillance', 'brillance'] },
      { id: 'battement', nom: 'le battement', courbe: 'battement', f: 'A_h(t)=2\\,\\left|\\cos\\left(\\pi\\,h\\,\\delta\\,t\\right)\\right|', g: `\\delta=${V('battement', '0,000')}\\ \\text{Hz}`, regle: ['battement', 'brillance'], tire: ['battement', 'brillance'] },
      E_PORTE,
      { id: 'esquive', nom: 'l’esquive', courbe: 'esquive', f: "a'=a\\,\\left(1-d\\,e^{-\\tau/r}\\right)", g: `d=${V('creux', '0,00')}\\qquad r=${V('reprise', '0,00')}\\ \\text{s}`, regle: ['creux', 'reprise'], tire: ['reprise', 'creux'] }] },
  { id: 'melodie', nom: 'Mélodie', base: 60, vol: 0.27, fin: 0.02,
    note: `x = v*Σ(k=1, brillance, suite(k - 1, ${liste(VOIX)})*(sin(k φ) + seconde*sin(k φ 2^(intervalle/12))))`, effet: `${F_PORTE}\n${F_ECHO}`,
    r: { intervalle: ['Deuxième note', 6, 0, 12, 'même', 'octave', 'demi-tons', 'entier'], seconde: ['Force de la deuxième', 0, 0, 1, 'seule', 'à deux'], brillance: ['Brillance', 12, 1, 12, 'rond', 'brillant', 'harmoniques'], ...R_PORTE, ...R_ECHO, dose: ['Dose', 0.15, 0, 1, 'sec', 'noyé'] },
    etapes: [{ id: 'intervalle', nom: 'l’intervalle', courbe: 'intervalle', f: `\\frac{f_n}{f_0}=2^{\\,n/12}`, g: `n=\\htmlClass{l-n}{00}\\qquad 2^{\\,n/12}=\\htmlClass{l-rapport}{0{,}0000}`, regle: ['intervalle', 'seconde', 'brillance'], tire: ['intervalle', 'seconde'] }, E_PORTE, E_ECHO] },
  { id: 'fm', nom: 'FM', base: 36, vol: 0.3, fin: 0.02,
    note: 'x = v*tanh(1.5 sin(φ + indice*sin(φ) + éclat*sin(rapport*φ)))', effet: `x = hp(x, 55, 0.7)\n${F_PORTE}\n${F_ECHO}`,
    r: { indice: ['Grain', 3, 0, 8, 'pur', 'râpeux'], 'éclat': ['Éclat', 4.5, 0, 9, 'mat', 'strident'], rapport: ['Rapport', 10, 2, 16, 'grave', 'aigu', '', 'entier'], ...R_PORTE, ...R_ECHO, dose: ['Dose', 0, 0, 1, 'sec', 'noyé'] },
    etapes: [{ id: 'rosace', nom: 'la FM', courbe: 'rosace', f: 'p(t)=\\sin\\left(\\omega t+I\\sin\\omega t+J\\sin R\\,\\omega t\\right)', g: `I=${V('indice', '0,0')}\\qquad J=${V('éclat', '0,0')}\\qquad R=${V('rapport', '00')}`, regle: ['indice', 'éclat', 'rapport'], tire: ['indice', 'éclat'] }, E_PORTE, E_ECHO] },
  { id: 'acid', nom: 'Acid', base: 48, vol: 0.54, fin: 0.03,
    note: 's = lp(suite(4B, CODE), 45, 0.7)\np = min(1, max(0, (0.19 - t)/0.15))\nh = coupure*2^(max(saut*s, 12p)/12 + vague/12*sin(2π T/10.87))\nz = bp(scie(φ) + 0.2 bruit(), h, résonance)\nx = v*(tanh(4.5z + 0.45) - 0.42)', effet: `x = hp(x, 110, 0.7)\n${F_PORTE}\n${F_ECHO}`,
    r: { coupure: ['Brillance', 430, 120, 2400, 'sourd', 'brillant', 'Hz', 'log'], 'résonance': ['Résonance', 18, 1, 30, 'lisse', 'siffle', '', 'log'], saut: ['Saut', 12, 0, 24, 'aucun', 'deux octaves', 'demi-tons'], vague: ['Vague', 4.5, 0, 14, 'immobile', 'ample', 'demi-tons'], ...R_PORTE, hache: ['Hachage', 0.65, 0, 1, 'tenu', 'haché'], ouvert: ['Ouverture', 0.95, 0.1, 1, 'fin', 'plein'], silence: ['Silence sur les temps', 0.4, 0, 1, 'aucun', 'total'], ...R_ECHO, dose: ['Dose', 0.1, 0, 1, 'sec', 'noyé'] },
    etapes: [{ id: 'relief', nom: 'le filtre', courbe: 'relief', f: `f_c=${V('coupure', '0000')}\\;\\cdot\\;2^{\\,s_n+\\,\\frac{${V('vague', '0,0')}}{12}\\,\\sin\\Omega t}`, g: `s=\\htmlClass{l-code}{0000\\,0000\\,0000\\,0000}\\qquad f_c=\\htmlClass{l-fc}{0000}\\ \\text{Hz}`, regle: ['coupure', 'résonance', 'saut', 'vague'], tire: ['coupure', 'résonance'] }, E_PORTE, E_ECHO] },
  { id: 'charley', nom: 'Charley', percu: true, base: 60, vol: 0.27, pan: 0.1,
    note: 'x = v*lp(delta(bruit()), couleur, 0.7)*e^(-t/longueur)', effet: 'x',
    r: { longueur: ['Durée', 0.09, 0.008, 0.6, 'sec', 'ouvert', 's', 'log'], couleur: ['Couleur', 11000, 2500, 18000, 'sombre', 'brillant', 'Hz', 'log'] },
    etapes: [{ id: 'points', nom: 'le charley', courbe: 'points', f: 'h_i=\\left(x_i-x_{i-1}\\right)e^{-\\tau/a}', g: `a=${V('longueur', '0,00')}\\ \\text{s}`, regle: ['longueur', 'couleur'], tire: ['couleur', 'longueur'] }] },
  { id: 'clap', nom: 'Clap', percu: true, base: 60, vol: 0.62, pan: -0.06,
    note: 'x = v*bp(bruit(), couleur, 0.55)*Σ(k=0, salves - 1, (t > k écart/1000)*e^(-(t - k écart/1000)/queue))', effet: F_ECHO,
    r: { salves: ['Mains', 4, 1, 6, 'une', 'six', '', 'entier'], 'écart': ['Écart', 10, 3, 40, 'serré', 'large', 'ms'], queue: ['Queue', 0.022, 0.005, 0.25, 'sèche', 'longue', 's', 'log'], couleur: ['Couleur', 1800, 500, 7000, 'sombre', 'brillant', 'Hz', 'log'], ...R_ECHO, dose: ['Dose', 0, 0, 1, 'sec', 'noyé'], pas: ['Écart de l’écho', 3, 1, 8, 'serré', 'large', 'double-croche', 'entier'] },
    etapes: [{ id: 'salves', nom: 'le clap', courbe: 'salves', f: 'c(\\tau)=x\\sum_{j\\Delta\\,\\leq\\,\\tau}^{j\\,<\\,J}e^{-(\\tau-j\\Delta)/a}', g: `J=${V('salves', '0')}\\qquad \\Delta=${V('écart', '00')}\\ \\text{ms}\\qquad a=${V('queue', '0,000')}\\ \\text{s}`, regle: ['salves', 'écart', 'queue', 'couleur'], tire: ['écart', 'queue'] }, E_ECHO] },
  { id: 'bruit', nom: 'Bruit', percu: true, base: 60, vol: 0.4,
    note: 'x = v*bp(bruit(), couleur, 0.6)*min(1, t/montée)*e^(-t/longueur)', effet: 'x',
    r: { longueur: ['Durée', 0.35, 0.02, 4, 'sec', 'long', 's', 'log'], 'montée': ['Montée', 0.001, 0.001, 4, 'directe', 'lente', 's', 'log'], couleur: ['Couleur', 5200, 200, 12000, 'sombre', 'brillant', 'Hz', 'log'] },
    etapes: [{ id: 'marches', nom: 'le bruit', courbe: 'marches', f: 'h_n=\\left(S_n-S_{n-1}\\right)\\min\\left(1,\\tfrac{\\tau}{m}\\right)e^{-\\tau/a}', g: `a=${V('longueur', '0,00')}\\ \\text{s}\\qquad m=${V('montée', '0,000')}\\ \\text{s}\\qquad |S_n|\\sim\\sqrt{n}`, regle: ['longueur', 'montée', 'couleur'], tire: ['montée', 'longueur'] }] },
];
const SORTIE = { id: 'sortie', nom: 'Sortie',
  effet: 'a = 10^(gain/20)*abs(x)\nx = signe(x)*min(a, 0.6 + 0.4*tanh((a - 0.6)/0.4))',
  r: { gain: ['Poussée', 0, -12, 18, 'douce', 'écrasée', 'dB'], bpm: ['Tempo', 140, 60, 220, 'lent', 'rapide', 'BPM', 'entier'], swing: ['Swing', 0, 0, 1, 'droit', 'décalé'] },
  etapes: [
    { id: 'soleil', nom: 'l’écrêtage', courbe: 'soleil', f: 'z=\\mathrm{clip}\\,\\big(G\\,(k+b+m+p+r+h+c+n)\\big)', g: `G=${V('gain', '±0,0')}\\ \\text{dB}`, regle: ['gain'], tire: ['gain', 'gain'] },
    { id: 'anneaux', nom: 'le tempo', courbe: 'anneaux', f: '\\theta(t)=2\\pi\\,\\frac{t}{T}', g: `T=\\frac{60}{${V('bpm', '000')}}=\\htmlClass{l-T}{0{,}000}\\ \\text{s}`, regle: ['bpm', 'swing'], tire: ['bpm', 'swing'] }] };

// ---------------------------------------------------------------- la session de départ : ses deux derniers morceaux, notes lues dans ses projets
const SESSION = (() => {
  const n = (s, h, l, v = 0.8) => ({ s, n: h, l, v }), mes = 4, tous = (L, m = mes) => Array.from({ length: m }, (_, b) => L.map((x) => ({ ...x, s: x.s + 16 * b }))).flat();
  const K = tous([0, 4, 8, 12].map((s) => n(s, 36, 1, 1))), H = tous([2, 6, 10, 14].map((s) => n(s, 60, 1, 0.9))), C = tous([4, 12].map((s) => n(s, 60, 1, 0.9)));
  const loze = [K, tous([n(0, 36, 16)]), [67, 61, 60, 66].map((h, b) => n(16 * b, h, 16)), [], [n(0, 48, 16), n(16, 55, 8), n(24, 51, 8), n(32, 48, 16), n(48, 51, 8), n(56, 50, 8)], H, C, [n(0, 60, 1, 0.7)]];
  const pas = [0, 6, 12, 22, 30], deux = pas.map((s, i) => n(s, 48, (pas[i + 1] || 32) - s)), czar = [K, tous([n(0, 36, 16)]), [], tous([n(0, 36, 16)]), deux.concat(deux.map((x) => ({ ...x, s: x.s + 32 }))), H, C, []];
  const batterie = [K, tous([n(0, 36, 16)]), [], [], [], H, [], [n(0, 60, 1, 0.7)]], pause = [[], tous([n(0, 36, 16)]), loze[2], [], loze[4], [], [], [n(32, 60, 1, 0.5)]];
  const ligne = (...L) => Array.from({ length: 32 }, (_, b) => (L.some(([a, z]) => b >= a && b < z) ? 1 : 0));
  return { v: 1, nom: 'Neuf courbes', bpm: 140, swing: 0, vol: 0.8, code: [...'0010010010100101'].map(Number), gain: 0,
    pistes: PISTES.map((p) => ({ vol: p.vol, pan: p.pan || 0, muet: false, solo: false, p: Object.fromEntries(Object.entries(p.r).map(([k, x]) => [k, x[1]])) })),
    motifs: [{ nom: 'Loze', mes, notes: loze }, { nom: 'Czar', mes, notes: czar }, { nom: 'Départ', mes, notes: batterie }, { nom: 'Pause', mes, notes: pause }],
    morceau: [ligne([4, 12]), ligne([16, 24]), ligne([0, 4]), ligne([12, 16])] };
})();
if (typeof module !== 'undefined') module.exports = { PISTES, SORTIE, SESSION };
