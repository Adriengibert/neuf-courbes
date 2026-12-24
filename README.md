# Neuf courbes

Un petit studio de techno dans le navigateur, où chaque son est une équation. Tu tires la courbe ou un nombre de la formule : le son et le dessin changent ensemble.

**Ouvrir : https://adriengibert.github.io/neuf-courbes/**

![L'atelier pendant la lecture](apercu.jpg)

## Ce qu'il y a dedans

- Huit pistes (kick, basse, mélodie, FM, acid, charley, clap, bruit) et la sortie, calculées en direct : aucun échantillon.
- Une partition où chaque piste est une corde qui vibre quand une note tombe.
- Une roue qui répartit les notes le plus régulièrement possible (rythmes euclidiens).
- Un mode spectacle, plein écran, qui passe d'une courbe à l'autre pendant la lecture.
- Export WAV 32 bits, 44,1 kHz : le motif en boucle ou le morceau, avec les pistes séparées.
- En français ou en anglais, selon la langue du navigateur, avec un choix FR / EN dans la barre. Les textes anglais sont dans `langue.js`.

## Les gestes

| Geste | Effet |
| --- | --- |
| Glisser | dessine des notes sur tout le trajet |
| Clic droit, glisser | efface |
| Ctrl, glisser | choisit toutes les notes du cadre |
| Tirer une note choisie | déplace tout le groupe (Maj : en laisse une copie) |
| Tirer le bord droit | allonge la note |
| Ctrl B, Ctrl C, Ctrl V, Ctrl A | duplique, copie, colle sous la souris, choisit tout |
| Flèches | décalent le groupe ou changent la note |
| Espace, F | lecture, spectacle |

## Le lancer chez soi

Aucune installation : des fichiers HTML, CSS et JavaScript. Sers le dossier avec n'importe quel petit serveur, par exemple `python -m http.server`, puis ouvre l'adresse affichée. Les formules sont dessinées par [KaTeX](https://katex.org).

Le travail reste dans ton navigateur : rien n'est envoyé.

![Le mode spectacle](spectacle.jpg)
