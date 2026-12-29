# Journalier V2 — React + TypeScript

Journalier électronique des Pôles territoriaux WBE (React + TypeScript). **La V2 est la seule version : elle occupe l'adresse principale du site.** Le site publié est le dossier `v2/dist`, tel que compilé par `npm run check`. L'ancienne version (V75) a été retirée du dépôt le 11/11/2026 (étiquette Git `v75-archive` pour la retrouver).

## Pourquoi une réécriture
La première version (V75) est née par ajouts successifs (≈ 33 000 lignes de JavaScript sans structure imposée). La V2 repart d'une architecture claire, vérifiée par le compilateur et par des tests, avec un design soigné et fluide.

## Principes
- **Domaine pur** (`src/domain`) : types du Journalier et règles de rédaction. Aucune dépendance au navigateur, entièrement testé.
- **Données locales** (`src/data`) : une interface `Depot` ; IndexedDB chiffré (AES-GCM, lot 7), mémoire pour les tests.
- **Interface** (`src/ui`, `src/features`) : composants React accessibles, un seul style (jetons CSS), mouvement réduit respecté.
- **Sécurité** : aucun HTML construit à la main (React échappe le texte), politique CSP stricte (`script-src 'self'`), aucun script intégré.
- **Garde-fous** : TypeScript strict, tests automatiques, `npm run check` obligatoire avant fusion (typecheck + tests + build).

## Commandes
Prérequis : Node 26 (version LTS) ou plus récent, comme la CI et le déploiement.
```bash
cd v2
npm install
npm run dev        # compile puis sert http://localhost:5173
npm run check      # typecheck + tests + build (utilisé par la CI)
npm run navigateur # rejoue TOUS les parcours dans un vrai navigateur (Playwright à installer : voir ci-dessous) ; utilisé par la CI
LANG=C.UTF-8 node tools/navigateur/accessibilite.mjs # audit d'accessibilité de tous les écrans (clavier, contrastes, mouvement réduit…) (lot Q)
LANG=C.UTF-8 node tools/navigateur/journalier.mjs   # parcours dans un vrai navigateur (Playwright, serveur sur le port 5199)
LANG=C.UTF-8 node tools/navigateur/appreciation-apres.mjs  # idem pour l'appréciation après les éléments (aperçu coloré, Word sobre ou coloré, dé-identifié)
LANG=C.UTF-8 node tools/navigateur/eleves.mjs       # idem pour l'écran Élèves (cartes, archivage, passage d'année, suppression)
LANG=C.UTF-8 node tools/navigateur/avatars.mjs      # idem pour les avatars dessinés
LANG=C.UTF-8 node tools/navigateur/pia.mjs          # idem pour l'écran PIA (onglets, enregistrement, export Word)
LANG=C.UTF-8 node tools/navigateur/pia-4b.mjs       # idem pour le PV 2, l'export par partie, dé-identifié, impression
LANG=C.UTF-8 node tools/navigateur/agenda-5.mjs     # idem pour l'agenda : mois, jours fériés, vacances scolaires, horaires réglables
LANG=C.UTF-8 node tools/navigateur/agenda-6.mjs     # idem : glisser pour créer, semaine type, impression
LANG=C.UTF-8 node tools/navigateur/suppression-cours-matieres.mjs # supprimer un cours de l'agenda (séance comprise), matière saisie gardée au dossier
LANG=C.UTF-8 node tools/navigateur/cours-remplace.mjs # cours remplacé : agenda, séance, Journalier
LANG=C.UTF-8 node tools/navigateur/notes-jour.mjs # note de journée : créer, plusieurs jours, une école, modifier, supprimer
LANG=C.UTF-8 node tools/navigateur/absence-agent.mjs # absence de l'agent : motif, « Je suis absent(e) », note « Grève », motif jamais au Journalier
LANG=C.UTF-8 node tools/navigateur/presence-deux-temps.mjs # présence en deux temps, cours suspendu depuis une note, motif au Journalier
LANG=C.UTF-8 node tools/navigateur/absence-eleve.mjs # élève absent : pourquoi, « Et vous ? », réattribution à un autre élève
LANG=C.UTF-8 node tools/navigateur/manuel-scolaire.mjs # manuel au dossier, reprise depuis la classe, pages dans la séance et au Journalier
LANG=C.UTF-8 node tools/navigateur/dupliquer-seance.mjs # dupliquer une séance pour un autre élève (même classe d'abord), depuis l'agenda et l'écran Séance
LANG=C.UTF-8 node tools/navigateur/agenda-copier-coller.mjs # copier, couper, coller dans l'agenda (boutons, Ctrl et Cmd, vue Mois)
LANG=C.UTF-8 node tools/navigateur/agenda-annuler.mjs # annuler le dernier geste de l'agenda (bouton du message, Ctrl+Z et Cmd+Z)
LANG=C.UTF-8 node tools/navigateur/rubriques-sans-objet.mjs # rubriques « Sans objet » : phrase au lieu des champs, saisie passée gardée
LANG=C.UTF-8 node --import tsx tools/navigateur/import-journalier.mjs # importer un Journalier Word : aperçu, date à compléter, refus en mode essai
LANG=C.UTF-8 node tools/navigateur/contraste-ferie.mjs # vue mois : un jour férié hors du mois reste lisible (clair et sombre)
LANG=C.UTF-8 node tools/navigateur/theme.mjs     # bouton de thème Automatique / Clair / Sombre
LANG=C.UTF-8 node tools/navigateur/accueil.mjs     # accueil : ma journée, séances à encoder, mémos (conservés après rechargement), état de la synchro, téléphone (lot A)
LANG=C.UTF-8 node tools/navigateur/accueil-suite.mjs # de bout en bout : objectif, observation, aide et « Suite » saisis dans l'écran Séance sont repris sur l'accueil (lot A)
LANG=C.UTF-8 node tools/navigateur/captures.mjs    # captures de tous les écrans (4 tailles × clair/sombre) pour relire l'habillage (lot F)
LANG=C.UTF-8 node tools/navigateur/ameliorations-u.mjs # lot U : panneau de l'agenda, horaire libre, enseignants, évolution
LANG=C.UTF-8 node tools/navigateur/lot-v.mjs # lot V : matière en pastilles, points de vigilance, menu réductible
LANG=C.UTF-8 node tools/navigateur/lot1-donnees.mjs # audit lot 1 : brouillon de séance, suppressions confirmées, « Annuler »
LANG=C.UTF-8 node tools/navigateur/lot2-defilement.mjs # audit lot 2 : défilement natif (rubriques, focus, bande, dialogues)
LANG=C.UTF-8 node tools/navigateur/lot4-clavier.mjs # audit lot 4 : vraies touches (Tab, Échap), tiroirs, grille, noms, erreurs, mouvement réduit
LANG=C.UTF-8 node tools/navigateur/lot5-coherence.mjs # audit lot 5 : capitales, graisses, jetons, vocabulaire, ordre des noms
LANG=C.UTF-8 node tools/navigateur/lot6-naissance.mjs # audit lot 6 : date de naissance (aussi lot6-annee, lot6-apres-seance, lot6-premier-eleve, lot6-sorties, lot6-doublon, lot6-agenda, lot6-pia, lot6-brouillons, lot6-fiche, lot6-vide, lot6-adresse-fiche, lot6-couleurs, lot6-pia-entete, lot6-seance-colonnes, lot6-agenda-protege, retours-agents)
LANG=C.UTF-8 node tools/navigateur/lot3-tactile.mjs # audit lot 3 : zones de 44 px, textes de 12 px, survols, contrastes (contexte tactile à 390 et 768 px)
LANG=C.UTF-8 node tools/navigateur/lot2b-tactile.mjs # audit lot 2b : gestes tactiles (profil iPad), position au retour, WebKit si installé
LANG=C.UTF-8 node tools/navigateur/seance-sp.mjs     # lot SP : barre d'étapes, jauge, résumés, « Étape suivante », zones de texte
LANG=C.UTF-8 node tools/navigateur/site.mjs      # la V2 servie sous /journalier-electronique/ comme sur GitHub Pages : connexion, adresse de retour Microsoft, modèles Word (lot S)
LANG=C.UTF-8 node tools/navigateur/coffre.mjs    # coffre chiffré : verrou, mode essai, rien en clair, clé perdue, migration, copie avec mot de passe
LANG=C.UTF-8 node tools/navigateur/enregistrement-refuse.mjs # stockage plein : l'agent est prévenu, sa saisie reste, le verrouillage attend
LANG=C.UTF-8 node tools/navigateur/plantage.mjs   # un écran plante : message de secours, menu utilisable, rechargement, verrouillage
LANG=C.UTF-8 node tools/navigateur/installation.mjs # installer sur l'écran d'accueil : manifeste, icônes, mode d'emploi, connexion depuis l'application installée
LANG=C.UTF-8 node tools/navigateur/verrouillage-auto.mjs # verrouillage après 15 minutes sans activité : avertissement, verrou, onglet rechargé après une veille
# Depuis le lot 7, ces parcours passent par le mode essai (aide commune : tools/navigateur/_coffre.mjs).
LANG=C.UTF-8 node --import tsx tools/navigateur/synchro.mjs   # synchronisation : démonstration, conflits, Outlook, copie de secours, connexion Microsoft (faux Microsoft)
```

**Playwright** (outil de vérification, jamais une dépendance de l'application) : en local, `npm install --no-save playwright@1.63.0` puis `npx playwright install chromium webkit` (WebKit : moteur de Safari, utilisé par le parcours `lot2b-tactile`, ignoré avec un avertissement s'il manque) dans `v2/` (ou la variable `PLAYWRIGHT=<chemin>/playwright/index.mjs`). La CI le fait toute seule (`.github/workflows/ci.yml`) : elle tourne dans l'image officielle de Playwright (`mcr.microsoft.com/playwright`, version et empreinte épinglées) qui contient déjà les navigateurs. Les parcours d'un autre nom que `_…` sont tous repris par `npm run navigateur`.

**Sans accès au registre npm** (environnement de travail de Claude) : les paquets aux bonnes versions (esbuild, zod, React, TypeScript, tsx) sont souvent déjà installés sur la machine ; on les relie dans `v2/node_modules` (liens symboliques, dossier ignoré par Git) et on ajoute `@types/react`, `@types/react-dom` (DefinitelyTyped) et `csstype` récupérés depuis GitHub.

## Organisation du travail
Un lot de travail par conversation : voir `docs/plan-de-travail.md` (liste des lots, fin de lot) et `docs/etat-des-lieux.md`.

## État d'avancement
| Domaine | État |
| --- | --- |
| Moteur de rédaction (blocs, synthèse, absences, dé-identification) | porté et testé |
| Écran Séance (5 étapes, feuille vivante) | disponible |
| Référentiel de compétences (pistes) | onze matières, tronc commun et S3–S6 (lots R1–R3 en partie : voir `docs/etat-des-lieux.md`) ; fusionné dans `main` le 10/11/2026 (demande #50) |
| Élèves (cartes, recherche, fiche, archivage, suppression, passage d'année, plusieurs langues) | disponible (lots 2 et 2b, avatars dessinés compris) |
| Écran Journalier (période, modifier/supprimer, export Word élève ou tous) | disponible (lot 1) |
| Comptage en périodes de 50 min (séances de plusieurs périodes d’affilée) ; « (3 périodes) » à côté de la date dans le Word | disponible (16/12/2026) |
| Texte libre du Journalier mis en page (retours à la ligne, puces, longues lignes coupées, intitulés seuls sur leur ligne, typographie) : aperçu et Word | disponible (18/12/2026) ; **à relire par l'utilisateur sur un vrai Journalier** |
| Agenda (semaine / jour / mois, couleurs, glisser‑déplacer, jours fériés et vacances scolaires FWB, horaires des périodes réglables) | disponible (lots 5 et 6 : + semaine type, création en glissant sur plusieurs périodes, impression) |
| Réunion (résumé par matière, objectifs à valider, texte à copier) | disponible (lot 3), maintenant onglet « Préparer » du PIA |
| PIA (profil, procès-verbaux 1 et 2, aménagements, export Word entier ou par partie ; onglet Préparer = ex-Réunion) | disponible (lots 4a et 4b : PV 2, export par partie, version dé-identifiée, impression / PDF) |
| OneDrive / Outlook (synchronisation sûre, conflits, copie de secours, mode démonstration) | disponible (lot 8) ; **première vraie connexion à essayer par l'utilisateur** |
| Données de démonstration (bouton sur l'accueil, effaçables) | disponible (lot 8) |
| Coffre chiffré (écran verrouillé, mode essai, migration de l'ancienne base, copie de secours avec mot de passe) | disponible (lot 7) |
| Verrouillage automatique après 15 minutes sans activité (avertissement une minute avant) | disponible (14/12/2026, cas de la veille corrigé le 16/12) ; **à essayer par l'utilisateur** |
| Installer le Journalier sur l'écran d'accueil (Android, iPhone, iPad), avec mode d'emploi sur l'écran de connexion | disponible (29/12/2026) ; **connexion Microsoft à essayer par l'utilisateur sur un vrai iPhone ou iPad** |
| « Repartir de OneDrive » (nouvel ordinateur) | disponible (lot 9b) ; **à essayer avec un vrai compte par l'utilisateur** |
| Agenda : les séances réalisées (même non planifiées) apparaissent dans l'agenda | disponible (lot 9c) |
| Agenda : supprimer un cours, même avec sa séance encodée ; une matière saisie rejoint les matières de l'élève | disponible (30/11/2026) ; **à essayer par l'utilisateur** |
| Agenda : noter un cours remplacé, repris dans la séance et le Journalier | disponible (30/11/2026) ; **à essayer par l'utilisateur** |
| Agenda : note de journée (grève, journée pédagogique…) pour toutes les écoles ou une seule | disponible (02/12/2026, lot P1) ; **à essayer par l'utilisateur** |
| Absence de l'agent : motif (reste dans l'application) et « Je suis absent(e) » sur un ou plusieurs jours | disponible (02/12/2026, lot P2) ; **à essayer par l'utilisateur** |
| Présence en deux temps ; cours suspendu avec motif (au Journalier, jamais dans l'export sans nom) | disponible (02/12/2026, lot P3a) ; **à essayer par l'utilisateur** |
| Élève absent : motif (au Journalier, jamais dans l'export sans nom) ; autre mission ou élève vu à la place | disponible (02/12/2026, lot P3b) ; **à essayer par l'utilisateur** |
| Manuel scolaire par cours ; pages dans la séance (section retrouvée pour Croc’Math) et au Journalier | disponible (02/12/2026, lot P4) ; **à essayer par l'utilisateur** |
| Journalier : importer un Journalier Word déjà rempli (modèle papier), avec aperçu corrigeable avant l'import | disponible (03/12/2026) ; **à essayer par l'utilisateur avec un vrai compte** (désactivé en mode essai) |
| Séance : dupliquer pour un autre élève de la même classe (partie commune seulement), depuis la séance ou l'agenda | disponible (09/12/2026, lot P6) ; **à essayer par l'utilisateur** |
| Agenda : copier, déplacer et coller une activité (boutons, toucher d'un créneau, Ctrl/⌘ + C, X, V) | disponible (09/12/2026, lot P7) ; **à essayer par l'utilisateur** |
| Agenda : annuler le dernier déplacement, copie ou collage (bouton « Annuler », Ctrl/⌘+Z) | disponible (09/12/2026, lot P8) ; **à essayer par l'utilisateur** |
| Séance : rubriques « Sans objet » (élève absent, co-intervention) remplacées par une phrase d'explication | disponible (10/12/2026) ; **à essayer par l'utilisateur** |
| Agenda : horaires par école (plusieurs écoles, heures réelles sur les cases, avertissement de chevauchement ou de trajet, heures réelles dans Outlook) | disponible (lot 10) ; **à essayer avec les vraies écoles par l'utilisateur** |
| Finition visuelle (palette « Encre et papier », menu adapté à la tablette en portrait, logo, icônes) | **lot F terminé** (palette, cadre, logo, icônes ; tous les écrans relus) ; reste le retour de l'utilisateur sur sa tablette |
| Finitions techniques : accessibilité (lien « Aller au contenu », titre et focus à chaque écran, cibles, mouvement réduit), vérification des données par schémas (zod), parcours navigateur dans la CI | **lot Q terminé** ; reste : première exécution du contrôle GitHub, essai au lecteur d'écran |
| Séance : barre d'étapes, jauge, résumés par rubrique, couleur par zone, « Étape suivante » | **lot SP terminé** et validé |
| Audit du 6-7 novembre, lot 1 (protéger les données) : brouillon de séance, confirmations, « Annuler » | **fait en local, en attente de validation** |
| Audit du 6-7 novembre, lot 2 (défilement natif) : atterrissage des rubriques, focus, bande, dialogues | **fait en local, en attente de validation** |
| Audit du 6-7 novembre, lot 2b (gestes tactiles de l'agenda, position au retour) | **fait en local, en attente de validation** |
| Audit du 6-7 novembre, lot 3 (tactile et lisibilité : 44 px, 12 px, contrastes) | **fait en local, en attente de validation** |
| Audit du 6-7 novembre, lot 4 (clavier, lecteur d'écran, mouvement réduit) | **fait en local, en attente de validation** |
| Audit du 6-7 novembre, lot 5 (cohérence : jetons, vocabulaire, ordre des noms) | **fait en local, en attente de validation** |
| Audit du 6-7 novembre, lot 6 (fonctionnel : date de naissance, nouvelle année PIA, premier élève…) | **fait en local, en attente de validation** |
| Retouches du 4 novembre (tablette) : matière en pastilles, points de vigilance, menu réductible, fiche élève | **lot V terminé** |
| Retouches du 3 novembre : encodage depuis l'agenda, horaire libre, enseignants par cours, évolution lisible | **lot U terminé** ; reste : référentiel (lots R) |
| Mise en service : la V2 à l'adresse principale (fusion de la demande #37, 27/10/2026) ; la V75 retirée du site et du dépôt (11/11/2026) | **terminé** ; reste à l'utilisateur : retirer l'adresse `/v75/` chez Entra |

## Outils de build
`esbuild` compile le TypeScript et React (script `scripts/build.mjs`). Pas de Vite : l'environnement de développement initial n'avait pas accès au registre npm, et `esbuild` suffit à ce stade.
