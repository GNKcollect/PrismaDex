# Étoiles du shiny : tests sans vraie console

Moteur : `docs/etoiles.js` (aucune page, aucun réseau). Ces outils le testent sur des **combats fabriqués**.

## Fichiers
- `sprites.py` : lit les sprites de la 3e génération dans `docs/p/u.png` (rien n'est écrit).
- `synth.py` : fabrique des combats GBA image par image. Il les fait passer par une « caméra » :
  - émulateur (net) ;
  - carte d'acquisition (mise à l'échelle, compression, pose de 1/30 s) ;
  - webcam (perspective, flou, moiré, reflet, balance des blancs, couleurs ternes, bruit, JPEG, tremblement, images perdues, zone entourée un peu à côté).

  Puis il écrit la zone de l'adversaire en 128 × 88, comme la page la donnera au moteur.
- `run.js` : passe les combats dans le moteur et compte les shiny trouvés, ratés, fausses alertes, délai et temps de calcul.
- `voir.js` + `voir.py` : planche d'images d'un combat avec ce que le moteur voit :
  - taches = cercles blancs ;
  - étoiles du modèle = croix orange.
- `resultats.json` : derniers chiffres enregistrés (`--save`).

## Cas fabriqués (`synth.py … cas`)
- `shiny` : rencontre sauvage avec un shiny adverse.
- `normal` : rencontre sauvage sans shiny (30 % avec un shiny du joueur envoyé au combat).
- `joueur` : shiny du joueur seulement.
- `combat` : attaques et pièges :
  - Météores (étoiles jaunes du joueur vers l'adversaire) ;
  - étincelles électriques, gerbe d'étoiles ;
  - **anneau d'étoiles qui tourne** autour de l'adversaire ;
  - flash, Pokémon qui clignote, tempête de sable, pluie, Pokémon qui scintille en jaune.
- `double` : combat double, un des deux adversaires shiny.
- `trans` : entrée en combat (flash, décor qui glisse), shiny ou non.
- `dresseur` : Pokémon adverse qui sort de sa Poké Ball (particules autour de lui), shiny ou non.

## Commandes
```bash
node tools/etoiles/run.js 400 1 tout --detail
```
400 combats à partir de la graine 1. `--detail` liste les ratés et les fausses alertes.

```bash
node tools/etoiles/run.js 4 0 tout --seeds=12,57,301
```
Seulement ces combats.

```bash
node tools/etoiles/run.js 400 2000 tout --cal --dump=cal.json
```
Mode étalonnage : toutes les hypothèses sont gardées, pour choisir les seuils. On rejoue ensuite avec d'autres graines pour vérifier.

```bash
cd tools/etoiles && node voir.js 175 tout /dossier [heure]
```
Planche PNG d'un combat.

## Limites
- Les étoiles sont redessinées (formes approchées) et leur trajet suit le même modèle que le moteur.
- Le vrai jeu peut différer sur des détails que ces tests ne voient pas : animations des Pokémon d'Émeraude, vraies attaques, vraie webcam.
- Seules de **vraies vidéos** diront si c'est fiable : mode diagnostic de l'étape 2.

## Vraies vidéos (`video.js`)
```bash
node tools/etoiles/video.js <vidéo> <x,y,largeur,hauteur de l'écran GBA dans la vidéo | auto> [--dbg=sortie.json]
```
`auto` = la vidéo entière est l'écran du jeu. Les vidéos ne vont **jamais** dans le dépôt.
`--pro=g2` = Or / Argent / Cristal (écran 160 × 144 ; défaut `g3`). Vraie vidéo Cristal (Roucool shiny, écran à 240,0,800,720) : reconnu, 8 étincelles sur 8, centre (124, 24).

19/12/2026, 2 vidéos de l'utilisatrice (Saphir, carte d'acquisition, ~6 min 45, une quinzaine de rencontres) :
- les 2 shiny adverses (Nirondelle, Séviper) **reconnus**, 0,16 s après la 1re étoile ;
- 3 shiny du joueur envoyés au combat : ignorés ;
- 0 soupçon, 0 fausse alerte ;
- pareil avec les vidéos abîmées exprès (30 images/s, 480 px, forte compression, zone décalée de quelques pixels).

Puis 1 vidéo webcam sur DS (Émeraude, Mew, 8 min 40) : Mew shiny **reconnu** (0,17 s), 0 fausse alerte, 3 à 5 soupçons quand un Mew normal prend ses couleurs en début de combat. Écran filmé de biais : `--persp=x0,y0,x1,y1,x2,y2,x3,y3` (4 coins) puis `auto`.

### Moins de soupçons (19/12/2026)
- Les combats fabriqués font maintenant arriver l'adversaire **sombre, puis en couleurs**, comme dans le jeu (70 % des combats). C'était la cause des soupçons de la vidéo webcam.
- Le moteur retire les **taches immobiles** (même endroit pendant 100 ms : ce n'est pas une étoile).
- 600 nouveaux combats (graine 11000) : 91,8 % reconnus, 0 fausse alerte, 34 soupçons (5,7 %).
- `ETJS=<fichier> node run.js …` : essayer une autre version du moteur (comparaison avant / après).

## Mode diagnostic dans le navigateur (`docs/etoiles-diag.html`)
Page d’essai (branche `test`), même moteur que l’appli : ouvrir une vidéo (elle reste sur l’appareil) ou une source en direct,
entourer l’écran du jeu (4 coins déplaçables si l’écran est filmé de biais), lancer la lecture.
Montre les taches, les étoiles prévues, les critères de « reconnu », les mesures (images perdues, temps de calcul), la chronologie et les événements.
« Télécharger le diagnostic (.json) » : fichier local, jamais envoyé. En local : `cd docs && python3 -m http.server 8000` puis `http://localhost:8000/etoiles-diag.html`.
Vérifié sur des extraits des vraies vidéos (réencodés en WebM pour le Chromium de Playwright, qui ne lit pas le H.264) : mêmes événements que `video.js`.

## 2e génération : Or, Argent, Cristal (profil `g2`, 19/12/2026)
Animation lue dans pret/pokecrystal et pret/pokegold (même code, rien recopié) : 8 étincelles **immobiles** sur un cercle de rayon 16 autour de (124, 24) (écran 160 × 144), une toutes les 4 images, 20 images de vie, décor inversé aux images 0-4 et 10-14.
Le moteur ne suit donc pas des taches : pour chaque départ possible, il vérifie que chaque point du cercle s'allume au bon moment, et pas avant (référence = images 50 à 58 après le départ). Réponse ~1,3 s après la 1re étincelle.
- `synth2.py` : combats Cristal fabriqués (sprites `crystal` de `docs/p/u.png`). Pièges : shiny du joueur, Mur Lumière de l'adversaire, Flash du joueur (mêmes étincelles, autre centre), Métronome, anneau d'étoiles ailleurs, cri animé, écran qui tremble, flashs, Poké Ball d'un dresseur. `--webcam` = webcam seulement.
- `node tools/etoiles/run.js 300 2000 tout --pro=g2` → `resultats-g2.json` : **123 / 123 shiny reconnus, 0 fausse alerte, 1 soupçon**, 0,36 ms par image (médiane).
- Webcam (pour info) : 50 % seulement → pas proposé avec une webcam, comme pour la 3e gén.
- **Pas encore vérifié sur une vraie vidéo** de Cristal : le modèle vient du code du jeu, mais seule une vraie vidéo dira si les détails (couleurs, durées) sont justes.

## 4e et 5e générations (profils `g4`, `g5`, moteur « gerbe », 19/12/2026)
Pas de code décompilé utilisable (4e gén. : émetteur de particules dans un fichier binaire ; 5e gén. : pas de décompilation) : réglé sur 5 vraies vidéos de l'utilisatrice (émulateur, écran du haut de la DS à `160,0,960,720` dans la vidéo 1280 × 720).
```bash
node tools/etoiles/video.js <vidéo> 160,0,960,720 --pro=g4   # Diamant, Perle, Platine, HeartGold, SoulSilver
node tools/etoiles/video.js <vidéo> 160,0,960,720 --pro=g5   # Noir, Blanc, Noir 2, Blanc 2
```
Résultats : 5 / 5 reconnus ~0,5 s après la 1re étincelle (aussi 1 image sur 2, et vidéos 640 × 360 très compressées : 19 / 20), 0 fausse alerte sur le reste des vidéos ni sur les vidéos Saphir, Cristal, webcam Émeraude. Pas de combats fabriqués (positions aléatoires). Vidéos pièges (grêle + Poké Ball du joueur, tempête de sable en Platine et Noir 2 / Blanc 2) : seulement des soupçons, après la règle « au plus 24 taches dans une image, moins de 2,5 s après l’entrée en combat » (les bulles de Trempette donnaient un « reconnu »). Avec elle : 20 / 20 reconnus. Puis seulement 7 s surveillées après l’entrée en combat (presque toute la zone qui change d’un coup) : plus aucun soupçon sur les vidéos pièges. Pas testé : dresseur adverse en 4e / 5e gén. Combat double de Noir / Blanc (caméra qui recule, taches en ligne) : critère `rq` (anneau régulier, ≤ 0,35), zone du centre de `g5` élargie (x 140-235) ; shiny décalé à gauche (x 157) et à droite (x 220) : reconnus. Vraie vidéo de 2 shiny en combat double (Charbambin à gauche, Poichigeon à droite) : reconnus, aussi à 30 images/s ; seuil `rq` propre au profil (`g5` : 0,45, autres : 0,35).

## 3DS (profils g6, g7, moteur « ombre »)

Les étoiles du shiny en 3DS apparaissent n'importe où et le décor 3D est plein de lumières : on repère plutôt **la scène entière qui s'assombrit d'un coup** (≈ ×0,5) pendant environ 1 s, puis revient. Moteur `feedDim` de `docs/etoiles.js`, image entière ramenée à 160 × 96.

Pour tester une vidéo : la lire en 160 × 96 RGBA (ffmpeg `crop=…,scale=160:96:flags=area`, `-pix_fmt rgba`) et appeler `ET.feed(ET.make('g6'), px, 160, 96, t)` image par image (`g7` = même moteur).

Résultats (19/12/2026) : 3 / 3 shiny reconnus (X / Y, Rubis Oméga, Soleil / Lune ; aussi à 30 et 20 images/s, en basse qualité, cadre décalé), rien d'autre dans ces vidéos. Pas testé : rencontres sauvages, attaques qui assombrissent l'écran, Méga-Évolution.
