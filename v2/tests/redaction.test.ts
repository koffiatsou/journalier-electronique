import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NBSP as N, blocEnTexte, construireBloc, controler, dateFR, deIdentifier, statsPresence, synthese
} from '../src/domain/redaction/index.ts';
import type { Presence } from '../src/domain/types.ts';
import { seance, vide } from './fabrique.ts';

const texte = (s = seance(), opts = {}) => blocEnTexte(construireBloc(s, opts));

test('séance complète : niveaux et effets groupés, points nommés', () => {
  const t = texte();
  assert.ok(t.includes(`• Entre dans la tâche${N}; maintient son attention${N}| tout à fait`));
  assert.ok(t.includes(`• Repère les informations pertinentes${N}| assez`));
  assert.ok(t.includes(`• Contrôle sa production${N}| un peu`));
  assert.ok(t.includes(`Remarque${N}: Se fatigue en fin de période.`));
  assert.ok(t.includes(`• Support visuel${N}| effet positif`));
  assert.ok(t.includes(`• Guidage verbal${N}| effet partiel`));
  assert.ok(t.includes(`Maintenir l’accompagnement${N}; favoriser l’autonomie.`));
});

test('contrôles : aucun défaut sur la séance complète', () => {
  assert.deepEqual(controler(construireBloc(seance())), []);
});

test('déterminisme : même séance, même texte', () => {
  const s = seance();
  assert.equal(texte(s), texte(s));
});

test('aucun comptage dans le texte', () => {
  assert.ok(!/\b(deux|trois|quatre|cinq|six)\b/i.test(texte()));
});

test('séance vide : mention explicite, pas de champ vide', () => {
  const b = construireBloc(seance({ ...vide }));
  assert.equal(b.ortho[0]?.texte, 'Séance sans observation particulière.');
});

test('l’ancien transfert n’est plus écrit dans le Journalier, quelle que soit sa valeur', () => {
  for (const transfert of ['observed', 'later', 'not_observed'] as const) {
    assert.ok(!/Transfert|ailleurs/.test(texte(seance({ transfert }))));
  }
});

test('aide sans effet renseigné : ligne « Effet non précisé », pas de parenthèse vide', () => {
  const t = texte(seance({ aides: [{ nom: 'Matériel', effet: null }] }));
  assert.ok(t.includes(`• Matériel${N}| effet non précisé`) && !t.includes('()'));
});

test('observation sans niveau : appréciation « observé »', () => {
  const t = texte(seance({ observations: [{ texte: 'Comprend la consigne', niveau: null }], remarque: '' }));
  assert.ok(t.includes(`• Comprend la consigne${N}| observé`));
});

test('évolution : même point, même matière, niveau différent', () => {
  const avant = seance({ date: '2026-09-15', observations: [{ texte: 'Maintient son attention', niveau: 0 }] });
  const t = texte(seance(), { precedentes: [avant] });
  assert.ok(t.includes('Évolution depuis la séance du 15/09\n'));
  assert.ok(t.includes(`• Progression, Un peu → Tout à fait${N}: maintient son attention.`));
});

test('évolution : progressions regroupées par changement de niveau, puis points à consolider', () => {
  const avant = seance({
    date: '2026-09-15',
    observations: [
      { texte: 'Entre dans la tâche', niveau: 0 },
      { texte: 'Maintient son attention', niveau: 0 },
      { texte: 'Repère les informations pertinentes', niveau: 2 },
      { texte: 'Contrôle sa production', niveau: 0 }
    ]
  });
  // « Contrôle sa production » reste à « Un peu » : rien à signaler.
  const bloc = construireBloc(seance(), { precedentes: [avant] });
  const evo = bloc.ortho.find((o) => o.label?.startsWith('Évolution'));
  assert.deepEqual(evo?.lignes, [
    `• Progression, Un peu → Tout à fait${N}: entre dans la tâche${N}; maintient son attention.`,
    `• À consolider, Tout à fait → Assez${N}: repère les informations pertinentes.`
  ]);
  assert.deepEqual(evo?.tons, ['progres', 'consolider']);
});

test('évolution : dates différentes, chaque point dit depuis quand', () => {
  const a = seance({ date: '2026-09-10', observations: [{ texte: 'Entre dans la tâche', niveau: 0 }] });
  const b = seance({ date: '2026-09-15', observations: [{ texte: 'Maintient son attention', niveau: 0 }] });
  const bloc = construireBloc(seance(), { precedentes: [a, b] });
  const evo = bloc.ortho.find((o) => o.label?.startsWith('Évolution'));
  assert.equal(evo?.label, 'Évolution depuis les séances précédentes');
  assert.deepEqual(evo?.lignes, [`• Progression, Un peu → Tout à fait${N}: entre dans la tâche (depuis le 10/09)${N}; maintient son attention (depuis le 15/09).`]);
});

test('évolution : ignorée si autre matière ou niveau inchangé', () => {
  const autre = seance({ date: '2026-09-15', matiere: 'Français', observations: [{ texte: 'Maintient son attention', niveau: 0 }] });
  const pareil = seance({ date: '2026-09-15', observations: [{ texte: 'Maintient son attention', niveau: 2 }] });
  assert.ok(!/Évolution/.test(texte(seance(), { precedentes: [autre, pareil] })));
});

test('absences : quatre cas, co-intervention avec partie pédagogique', () => {
  const mk = (presence: Presence, extra = {}) =>
    texte(seance({ presence, matiere: 'Français', ...extra }));
  assert.ok(mk('absent_eleve').includes('Élève absent — séance non tenue.'));
  assert.ok(mk('absent_prof').includes('Professeur absent — cours annulé.'));
  assert.ok(mk('absent_agent').includes('Agent du pôle absent — séance non assurée.'));
  const co = mk('absent_eleve_coteach', { contenuClasse: 'Révision du chapitre 3' });
  assert.ok(co.includes('PARTIE PÉDAGOGIQUE'));
  assert.ok(co.includes(`Contenu vu en classe${N}: Révision du chapitre 3`));
  assert.ok(co.includes('Élève absent — co-intervention.'));
  assert.ok(!co.includes('co-enseignement'), 'l’ancien mot ne s’écrit plus dans le Journalier');
  assert.ok(!/Fonctionnement observé|Compétence travaillée/.test(co));
  assert.ok(!mk('absent_eleve').includes('PARTIE PÉDAGOGIQUE'));
});

test('statistiques de présence', () => {
  const s = statsPresence([seance(), seance(), seance({ presence: 'absent_eleve' }), seance({ presence: 'absent_prof' })]);
  assert.deepEqual([s.total, s.present, s.absent_eleve, s.absent_prof, s.tauxPresence], [4, 2, 1, 1, 50]);
});

test('dé-identification : accents, casse, mots entiers', () => {
  const r = deIdentifier('Éloïse Dupont avance. eloise va bien, DUPONT aussi. Eloïsey non.', ['Éloïse', 'Dupont']);
  assert.equal(r, 'l’élève avance. l’élève va bien, l’élève aussi. Eloïsey non.');
});

test('contrôle : détecte comptage et marqueurs parasites', () => {
  const e = controler(construireBloc(seance({ ...vide, remarque: 'six points observés **[Fait]**' })));
  assert.ok(e.includes('comptage interdit') && e.includes('marqueur parasite'));
});

test('co-intervention : le texte de repli (ancien ou nouveau mot) n’est pas un objectif', () => {
  for (const repli of ['Co-intervention / Notes : Chapitre 5', 'Intervention en co-intervention']) {
    const t = texte(seance({ presence: 'absent_eleve_coteach', matiere: 'Français', contenuClasse: 'Chapitre 5', objectifLecon: repli }));
    assert.ok(!/Objectif de la leçon.*[Cc]o-intervention/.test(t));
    assert.ok(t.includes('Contenu vu en classe'));
  }
});

test('co-enseignement (ancien mot) : le texte de repli n’est pas un objectif', () => {
  const t = texte(seance({ presence: 'absent_eleve_coteach', matiere: 'Français', contenuClasse: 'Chapitre 5', objectifLecon: 'Co-enseignement / Notes : Chapitre 5' }));
  assert.ok(!/Objectif de la leçon.*Co-enseignement/.test(t));
  assert.ok(t.includes('Contenu vu en classe'));
});

test('synthèse par matière : appuis, points à travailler, aides, absences', () => {
  const s = (date: string, niveaux: [string, 0 | 1 | 2][]) => seance({
    date,
    observations: niveaux.map(([texte, niveau]) => ({ texte, niveau })),
    aides: [{ nom: 'Support visuel', effet: 2 }]
  });
  const sy = synthese([
    s('2026-09-15', [['Maintient son attention', 0], ['Contrôle sa production', 0]]),
    s('2026-09-22', [['Maintient son attention', 2], ['Contrôle sa production', 0]]),
    seance({ date: '2026-09-29', presence: 'absent_prof' }),
    seance({ date: '2026-10-06', presence: 'absent_agent' })
  ]);
  const m = sy.matieres[0];
  assert.deepEqual(m?.appuis, [`Maintient son attention${N}: un peu (15/09) → tout à fait (22/09).`]);
  assert.deepEqual(m?.aTravailler, [`Contrôle sa production${N}: un peu à chaque séance.`]);
  assert.deepEqual(m?.aides, ['support visuel (effet positif)']);
  assert.ok(sy.absences.includes('1 période de cours annulé') && sy.absences.includes('1 période d’absence de l’agent du pôle'));
  assert.equal(sy.seances, 2);
  assert.ok(!/occurrence/i.test(JSON.stringify(sy)));
});

test('date au format belge', () => assert.equal(dateFR('2026-09-22'), '22/09/2026'));

test('champs vides : un tiret, jamais d’espace pendant', () => {
  const t = texte(seance({ objectifLecon: '', monObjectif: '' }));
  assert.ok(t.includes(`Objectif de la leçon${N}: —`) && t.includes(`Titulaire${N}: —`));
  assert.deepEqual(controler(construireBloc(seance({ objectifLecon: '' }))), []);
});

test('aides : adaptations et médiations présentées séparément, chacune groupée par effet', () => {
  const t = texte(seance({ aides: [{ nom: 'Support visuel', effet: 2 }, { nom: 'Guidage verbal', effet: 1 }, { nom: 'Matériel', effet: 2 }] }));
  assert.ok(t.includes('Adaptations mises en place'));
  assert.ok(t.includes('Médiations mises en place'));
  assert.ok(t.includes('• Support visuel') && t.includes(`${N}| effet positif`) && t.includes(`• Guidage verbal${N}| effet partiel`));
  assert.ok(!t.includes('Autres aides'));
});

test('aide saisie à la main : rangée à part, sans inventer de nature', () => {
  const t = texte(seance({ aides: [{ nom: 'Pause active', effet: 2 }, { nom: 'Reformulation', effet: 2 }] }));
  assert.ok(t.includes('Médiations mises en place') && t.includes('Autres aides mises en place'));
});

test('compétence gardée sans niveau : écrite telle quelle, sans parenthèses ni niveau', () => {
  const t = texte(seance({ competences: [{ texte: 'Tracer le graphique d’une fonction de référence', niveau: null }] }));
  assert.ok(t.includes(`Compétence travaillée${N}: Tracer le graphique d’une fonction de référence.`));
  assert.ok(!/fonction de référence \(/.test(t));
});

test('climat de classe : une ligne en tête de la partie orthopédagogique, écrite comme les agents la notent', () => {
  const t = texte(seance({ climat: 'serein' }));
  assert.ok(t.includes(`Climat de classe${N}: Serein et propice aux apprentissages.`));
  assert.ok(t.indexOf('Climat de classe') < t.indexOf('Fonctionnement observé'));
});

test('climat de classe avec précision : la précision suit, en phrase', () => {
  const t = texte(seance({ climat: 'agite', precisionClimat: 'bruit de fond pendant les consignes' }));
  assert.ok(t.includes(`Climat de classe${N}: Agité. Bruit de fond pendant les consignes.`));
});

test('climat de classe non renseigné (séances déjà enregistrées) : rien n’est écrit', () => {
  assert.ok(!texte(seance()).includes('Climat de classe'));
});

test('élève absent : le climat n’est pas écrit même s’il avait été noté avant', () => {
  assert.ok(!texte(seance({ presence: 'absent_eleve_coteach' as Presence, climat: 'tendu' })).includes('Climat de classe'));
});

test('renforcement positif : une aide proposée, rangée avec les médiations (ce que l’adulte fait pendant la tâche)', () => {
  const t = texte(seance({ aides: [{ nom: 'Renforcement positif', effet: 2 }] }));
  assert.ok(t.includes('Médiations mises en place'));
  assert.ok(t.includes(`• Renforcement positif${N}| effet positif`));
  assert.ok(!t.includes('Autres aides mises en place'));
});
