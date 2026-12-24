/* Les deux langues. La page et le code sont écrits en français ; ici, les mêmes textes en anglais.
   mot('texte français') rend le texte à afficher. Un texte absent de la liste reste tel quel.
   Le projet enregistré ne dépend jamais de la langue : seuls les noms donnés d'office sont traduits, à l'affichage. */
const LANGUE = (() => {
  const a = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const EN = {
    // la page
    'Neuf courbes': 'Nine curves',
    'Un petit studio de techno dans le navigateur, où chaque son est une équation que l\'on tire à la souris.': 'A small techno studio in your browser, where every sound is an equation you pull with the mouse.',
    'Langue': 'Language',
    // la barre
    'Lecture': 'Play', 'Stop': 'Stop', 'Tempo': 'Tempo', 'Volume': 'Volume', 'Ce que joue la lecture': 'What plays', 'Motif': 'Pattern', 'Morceau': 'Song',
    'Annuler': 'Undo', 'Rétablir': 'Redo', 'Tout à zéro': 'Clear all', 'Gestes': 'Controls', 'Touche ?': '? key', 'Projet': 'Project', 'Exporter': 'Export', 'Spectacle': 'Visuals', 'Touche F': 'F key', 'Quitter': 'Exit',
    // les pistes et leurs courbes
    'Les neuf courbes : huit pistes et la sortie': 'The nine curves: eight tracks and the output', 'La courbe choisie': 'The selected curve', 'Les étapes de ce son': 'The stages of this sound',
    'Kick': 'Kick', 'Basse': 'Bass', 'Mélodie': 'Melody', 'FM': 'FM', 'Acid': 'Acid', 'Charley': 'Hats', 'Clap': 'Clap', 'Bruit': 'Noise', 'Sortie': 'Output',
    'Couper': 'Mute', 'Couper {x}': 'Mute {x}', 'Écouter seule': 'Solo', '{x} seule': 'Solo {x}', 'Volume, {x}': 'Volume, {x}', 'Poussée dans l’écrêtage': 'Drive into the clipping',
    'la chute': 'the drop', 'la saturation': 'saturation', 'la note': 'the note', 'le battement': 'the beating', 'le hachage': 'the gate', 'l’esquive': 'the ducking', 'l’intervalle': 'the interval', 'l’écho': 'the echo', 'la FM': 'the FM',
    'le filtre': 'the filter', 'le charley': 'the hats', 'le clap': 'the clap', 'le bruit': 'the noise', 'l’écrêtage': 'the clipping', 'le tempo': 'the tempo',
    'doubles-croches': 'sixteenths', 'ouvert': 'open',
    'Tire pour changer : {x}': 'Pull to change: {x}', 'Tire la courbe pour régler : {x}.': 'Pull the curve to set the {x}.', 'Tire la courbe. De côté : {x}. De haut en bas : {y}.': 'Pull the curve. Sideways: {x}. Up and down: {y}.',
    '{e}. Flèches gauche et droite : {x}, haut et bas : {y}': '{e}. Left and right arrows: {x}, up and down: {y}', 'Saut, case {n}': 'Jump, step {n}', 'Allumer le saut ici': 'Turn the jump on here',
    // les réglages, et ce qu'on lit à leurs deux bouts
    'Hachage': 'Gate', 'tenu / haché': 'held / chopped', 'Ouverture': 'Opening', 'fin / plein': 'thin / full', 'Silence sur les temps': 'Silence on the beat', 'aucun / total': 'none / full',
    'Dose': 'Amount', 'sec / noyé': 'dry / wet', 'Répétitions': 'Repeats', 'une / sans fin': 'one / endless', 'Écart': 'Spacing', 'serré / large': 'tight / wide', 'Écart de l’écho': 'Echo spacing',
    'Grave': 'Low end', 'profond / haut': 'deep / high', 'Claque': 'Punch', 'mou / sec': 'soft / tight', 'Durée': 'Length', 'court / long': 'short / long', 'Grain': 'Grit', 'propre / écrasé': 'clean / crushed',
    'Brillance': 'Tone', 'rond / brillant': 'round / bright', 'sourd / brillant': 'dull / bright', 'Battement': 'Beating', 'fixe / vivant': 'still / alive', 'Esquive': 'Ducking', 'aucune / totale': 'none / full', 'Retour': 'Release', 'vite / lent': 'fast / slow',
    'Deuxième note': 'Second note', 'même / octave': 'same / octave', 'Force de la deuxième': 'Second note level', 'seule / à deux': 'alone / together',
    'pur / râpeux': 'pure / rough', 'Éclat': 'Edge', 'mat / strident': 'dull / shrill', 'Rapport': 'Ratio', 'grave / aigu': 'low / high',
    'Résonance': 'Resonance', 'lisse / siffle': 'smooth / whistling', 'Saut': 'Jump', 'aucun / deux octaves': 'none / two octaves', 'Vague': 'Wave', 'immobile / ample': 'still / wide',
    'sec / ouvert': 'tight / open', 'Couleur': 'Colour', 'sombre / brillant': 'dark / bright', 'Mains': 'Hands', 'une / six': 'one / six', 'Queue': 'Tail', 'sèche / longue': 'tight / long',
    'sec / long': 'short / long', 'Montée': 'Rise', 'directe / lente': 'instant / slow', 'Poussée': 'Drive', 'douce / écrasée': 'gentle / crushed', 'lent / rapide': 'slow / fast', 'Swing': 'Swing', 'droit / décalé': 'straight / shifted',
    'Côté': 'Pan', 'gauche': 'left', 'droite': 'right', 'milieu': 'centre', '{n} % à gauche': '{n}% left', '{n} % à droite': '{n}% right', '{n} %': '{n}%',
    'harmoniques': 'harmonics', 'demi-tons': 'semitones', '{n} double-croche': '{n} sixteenth', '{n} doubles-croches': '{n} sixteenths',
    'la même note': 'the same note', 'seconde mineure': 'minor second', 'seconde': 'major second', 'tierce mineure': 'minor third', 'tierce': 'major third', 'quarte': 'fourth', 'triton : √2': 'tritone: √2', 'quinte : presque 3/2': 'fifth: almost 3/2',
    'sixte mineure': 'minor sixth', 'sixte': 'major sixth', 'septième mineure': 'minor seventh', 'septième': 'major seventh', 'octave : 2': 'octave: 2',
    // le rythme et les notes
    'Le rythme et les notes de la piste choisie': 'The rhythm and notes of the selected track', 'le rythme : mesure {n}': 'the rhythm: bar {n}', 'Varier': 'Vary', 'Change un petit détail au hasard. Annuler revient en arrière.': 'Changes one small detail at random. Undo takes it back.',
    'Partout': 'Every bar', 'Recopie cette mesure dans les autres': 'Copies this bar into the others', 'Vider': 'Clear', 'Les seize cases de la mesure': 'The sixteen steps of the bar', 'Case {n}': 'Step {n}', 'Force': 'Velocity', 'Ce qu’on règle': 'What you are setting',
    'la gamme : {x}': 'the pitch: {x}', 'la roue': 'the wheel', 'Plus grave': 'Lower', 'Plus aigu': 'Higher', 'Moins': 'Fewer', 'Plus': 'More', 'Note': 'Note', 'Nombre de notes dans la mesure': 'Number of notes in the bar',
    'Tire : nombre de notes': 'Pull: number of notes', 'Tire : décalage': 'Pull: shift', 'Aucune note. Clique sur le cercle, ou tire le centre vers le haut.': 'No notes yet. Pull the centre up.', '{a} : {b}': '{a}: {b}',
    'deux moitiés': 'two halves', 'un carré': 'a square', 'la bossa-nova': 'bossa nova', 'deux fois le tresillo': 'tresillo, twice', 'la samba': 'samba', 'un octogone': 'an octagon', 'toutes les cases': 'every step',
    '{n} note': '{n} note', '{n} notes': '{n} notes', '{n} note copiée': '{n} note copied', '{n} notes copiées': '{n} notes copied',
    // la partition
    'La partition : toutes les pistes': 'The score: every track', 'Copier': 'Copy', 'Copie ce motif dans un nouveau': 'Copies this pattern into a new one', 'Ce que fait la souris': 'What the mouse does', 'Dessiner': 'Draw', 'Choisir': 'Select', 'Ou garde Ctrl appuyé': 'Or hold Ctrl',
    'Dupliquer': 'Duplicate', 'Plus bas': 'Lower', 'Flèche bas': 'Down arrow', 'Plus haut': 'Higher', 'Flèche haut': 'Up arrow', 'Supprimer': 'Delete', 'Suppr': 'Del', 'Lâcher': 'Deselect', 'Échap': 'Esc',
    'Mesures': 'Bars', 'Enlever la dernière mesure': 'Remove the last bar', 'Ajouter une mesure': 'Add a bar', 'Mesure': 'Bar', 'Mesure {n}': 'Bar {n}', 'Toutes les notes du motif. Au clavier, utilise les seize cases.': 'Every note of the pattern. With the keyboard, use the sixteen steps.',
    'Glisse pour encadrer des notes, puis tire-les ensemble.': 'Drag to box several notes, then move them together.', 'Glisse pour dessiner. « Choisir » prend plusieurs notes.': 'Drag to draw. “Select” takes several notes.',
    'Glisse pour dessiner. Clic droit glissé : efface. Ctrl glissé : choisit plusieurs notes.': 'Drag to draw. Right-drag: erase. Ctrl-drag: select several notes.',
    'L’onde qu’on entend': 'The wave you hear',
    // le morceau
    'le morceau': 'the song', 'Une case = une mesure. Clique sur un numéro pour partir de là.': 'One box = one bar. Click a number to start from there.', 'Nom du motif choisi': 'Name of the selected pattern', 'Supprimer ce motif': 'Delete this pattern', 'Partir de la mesure {n}': 'Start from bar {n}',
    // les gestes
    'Les gestes': 'Controls', 'Les mêmes que dans FL Studio, sur la partition comme sur les seize cases.': 'The same as in FL Studio, on the score and on the sixteen steps.',
    'Glisser': 'Drag', 'dessine des notes sur tout le trajet': 'draws notes all along the way', 'Clic droit, glisser': 'Right-click, drag', 'efface': 'erases', 'Ctrl, glisser': 'Ctrl, drag', 'choisit toutes les notes du cadre': 'selects every note in the box',
    'Tirer une note choisie': 'Pull a selected note', 'déplace tout le groupe': 'moves the whole group', 'Maj, tirer': 'Shift, pull', 'en laisse une copie sur place': 'leaves a copy behind', 'Tirer le bord droit': 'Pull the right edge', 'allonge la note': 'makes the note longer',
    'Ctrl B': 'Ctrl B', 'duplique juste après': 'duplicates right after', 'Ctrl C, Ctrl V': 'Ctrl C, Ctrl V', 'copie, puis colle sous la souris': 'copies, then pastes under the mouse', 'Ctrl A': 'Ctrl A', 'choisit toute la piste, puis tout le motif': 'selects the whole track, then the whole pattern',
    'Flèches': 'Arrows', 'déplacent le groupe, ou changent sa note': 'move the group, or change its pitch', 'Double-clic': 'Double-click', 'remet un réglage à sa valeur d’origine': 'puts a setting back to its original value', 'Espace': 'Space', 'lecture ou stop': 'play or stop', 'F': 'F', 'spectacle : la courbe en grand': 'visuals: the curve, full screen',
    'Les lettres du clavier jouent la piste choisie.': 'The letter keys play the selected track.', 'Compris': 'Got it',
    // l'export
    'Le motif, en boucle parfaite': 'The pattern, as a perfect loop', 'Le morceau entier': 'The whole song', 'Ajouter chaque piste séparée, pour FL Studio': 'Add each track on its own, for FL Studio', 'WAV 32 bits, 44,1 kHz, rangés dans un zip.': '32-bit WAV, 44.1 kHz, in one zip.',
    'Fabriquer le zip': 'Make the zip', 'Fermer': 'Close', 'Calcul du son…': 'Computing the sound…', '{n} fichier WAV, 32 bits, 44,1 kHz.': '{n} WAV file, 32-bit, 44.1 kHz.', '{n} fichiers WAV, 32 bits, 44,1 kHz.': '{n} WAV files, 32-bit, 44.1 kHz.', 'piste': 'track',
    // le projet
    'Ce navigateur garde ton travail tout seul. Pour l’avoir ailleurs, enregistre un fichier.': 'This browser keeps your work by itself. To use it elsewhere, save a file.', 'Nom': 'Name', 'Enregistrer un fichier': 'Save a file', 'Copier le texte': 'Copy as text', 'Ouvrir un fichier': 'Open a file',
    'ou coller un projet copié': 'or paste a copied project', 'Ouvrir le texte collé': 'Open the pasted text', 'Revenir à la session de départ': 'Back to the starting session',
    // les messages
    'Ce texte n’est pas un projet de Neuf courbes': 'This text is not a Nine curves project', 'Ce navigateur ne sait pas dessiner les courbes : il lui manque WebGL 2': 'This browser cannot draw the curves: it has no WebGL 2', 'Plus de place ici : ajoute une mesure': 'No room left here: add a bar',
    'Cette mesure est recopiée dans tout le motif': 'This bar is now copied across the whole pattern', 'Le morceau est vide : allume des mesures en bas de la page': 'The song is empty: turn some bars on at the bottom of the page', 'Tout est à zéro. « Annuler » ramène ton travail.': 'Everything is cleared. “Undo” brings your work back.',
    'Fichier enregistré': 'File saved', 'Enregistrement annulé': 'Save cancelled', 'Le fichier n’a pas pu être enregistré ici': 'The file could not be saved here', 'Cette vue ne permet pas d’enregistrer un fichier': 'This view cannot save files',
    'Projet copié': 'Project copied', 'Copie refusée : le texte est sélectionné, fais Ctrl+C': 'Copy blocked: the text is selected, press Ctrl+C', 'Projet ouvert': 'Project opened', 'Session de départ. « Annuler » ramène ton projet.': 'Starting session. “Undo” brings your project back.',
  };
  const NOMS = { 'Neuf courbes': 'Nine curves', 'Départ': 'Intro', 'Pause': 'Break' }; // les noms donnés d'office aux projets et aux motifs ; « Motif 2 » devient « Pattern 2 »
  const GAMME = { fr: ['do', 'do♯', 'ré', 'ré♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si'], en: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] };

  // la langue choisie ici la dernière fois, sinon celle du navigateur
  const CLE = 'neuf-courbes/langue', connue = (c) => c === 'fr' || c === 'en'; let code = null;
  try { code = localStorage.getItem(CLE); } catch (e) { /* pas de mémoire : on suit le navigateur */ }
  if (!connue(code)) code = /^fr\b/i.test(navigator.language || '') ? 'fr' : 'en';

  const mot = (t, v) => { const s = code === 'en' && a(EN, t) ? EN[t] : t; return v ? s.replace(/\{(\w+)\}/g, (_, k) => v[k]) : s; };
  const nom = (n) => (code !== 'en' ? n : a(NOMS, n) ? NOMS[n] : n.replace(/^Motif(?=$| \d+$)/, 'Pattern'));
  const nombre = (s) => (code === 'en' ? String(s) : String(s).replace('.', ',')).replace('-', '−');
  const formule = (t) => (code === 'en' ? t.replace(/\{,\}/g, '.').replace(/\\text\{([^}]+)\}/g, (_, x) => `\\text{${mot(x)}}`) : t);

  // les textes écrits dans index.html : relevés une fois en français, puis remis dans la langue voulue
  let releve = null;
  function page() {
    document.documentElement.lang = code; document.title = mot('Neuf courbes');
    if (!releve) {
      releve = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), suivre = (lit, ecrit) => { const brut = lit(), t = brut.trim(); if (a(EN, t)) releve.push(() => ecrit(brut.replace(t, () => mot(t)))); };
      while (w.nextNode()) { const n = w.currentNode; suivre(() => n.data, (t) => (n.data = t)); }
      for (const k of ['title', 'aria-label']) document.body.querySelectorAll(`[${k}]`).forEach((e) => suivre(() => e.getAttribute(k), (t) => e.setAttribute(k, t)));
      const d = document.querySelector('meta[name=description]'); suivre(() => d.content, (t) => (d.content = t));
      if (code === 'fr') return;
    }
    releve.forEach((f) => f());
  }
  function changer(c) { if (!connue(c) || c === code) return false; code = c; try { localStorage.setItem(CLE, c); } catch (e) { /* le choix vaut pour cette visite */ } page(); return true; }
  document.documentElement.lang = code; document.title = mot('Neuf courbes');
  return { mot, nom, nombre, formule, page, changer, get code() { return code; }, get gamme() { return GAMME[code]; } };
})();
const mot = LANGUE.mot;
