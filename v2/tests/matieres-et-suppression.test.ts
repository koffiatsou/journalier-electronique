import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creer, occurrences, occurrencesAgenda, seancesDuCours, supprimer } from '../src/domain/agenda/index.ts';
import { avecMatiere } from '../src/domain/eleves/index.ts';
import { creerDepotMemoire } from '../src/data/memoire.ts';
import { creerMagasin } from '../src/state/store.ts';
import type { Eleve } from '../src/domain/types.ts';
import { seance } from './fabrique.ts';

const eleve = (extra: Partial<Eleve> = {}): Eleve => ({
  id: 'alpha', nom: 'Alpha', prenom: 'Élève', classe: '3CB', ecole: '', titulaire: '', dateNaissance: '',
  matieres: ['Mathématiques'], langues: ['Néerlandais'], ...extra
});

test('matière nouvelle : ajoutée à la fin du dossier, espaces nettoyés, sans modifier le dossier reçu', () => {
  const avant = eleve();
  assert.deepEqual(avecMatiere(avant, '  Éducation   physique ')?.matieres, ['Mathématiques', 'Éducation physique']);
  assert.deepEqual(avant.matieres, ['Mathématiques']);
});

test('matière déjà au dossier, langue du dossier ou saisie vide : rien à changer', () => {
  assert.equal(avecMatiere(eleve(), 'mathematiques'), null);
  assert.equal(avecMatiere(eleve(), 'neerlandais'), null);
  assert.equal(avecMatiere(eleve(), '   '), null);
});

test('matière courante : elle reprend sa graphie habituelle', () => {
  assert.deepEqual(avecMatiere(eleve(), 'francais')?.matieres, ['Mathématiques', 'Français']);
});

test('magasin : la matière est enregistrée au dossier ; un élève inconnu ne crée rien', async () => {
  const depot = creerDepotMemoire();
  const magasin = creerMagasin(depot);
  await magasin.ajouterEleves([eleve()]);
  await magasin.retenirMatiere('alpha', 'Latin');
  await magasin.retenirMatiere('inconnu', 'Grec');
  assert.deepEqual(magasin.lire().eleves.map((e) => e.matieres), [['Mathématiques', 'Latin']]);
  assert.deepEqual((await depot.chargerEleves()).map((e) => e.matieres), [['Mathématiques', 'Latin']]);
});

const activite = creer({ type: 'eleve', eleveId: 'alpha', date: '2026-09-22', debut: 0, fin: 1 });
const dansLAgenda = (liste: ReturnType<typeof seance>[]) => occurrences([activite], '2026-09-22', '2026-09-22', liste)[0]!;

test('cours supprimé avec les séances de son créneau : il ne réapparaît pas', () => {
  const seances = [seance(), seance({ periodeDebut: '2e H', periodeFin: '2e H' }), seance({ periodeDebut: '5e H', periodeFin: '5e H' }), seance({ eleveId: 'beta' })];
  const liees = seancesDuCours(dansLAgenda(seances), seances);
  assert.deepEqual(liees.map((s) => s.id), [seances[0]!.id, seances[1]!.id]);
  const restantes = seances.filter((s) => !liees.includes(s));
  const activites = supprimer(dansLAgenda(seances)).supprimer.includes(activite.id) ? [] : [activite];
  const apres = occurrencesAgenda(activites, '2026-09-22', '2026-09-22', restantes);
  assert.deepEqual(apres.map((o) => [o.activite.eleveId, o.debut]), [['beta', 0], ['alpha', 4]]);
});

test('cours venu du Journalier : seule sa propre séance est visée', () => {
  const seances = [seance(), seance()];
  const venu = occurrencesAgenda([], '2026-09-22', '2026-09-22', seances).find((o) => o.seanceId === seances[1]!.id)!;
  assert.deepEqual(seancesDuCours(venu, seances).map((s) => s.id), [seances[1]!.id]);
});

test('cours sans séance encodée : aucune séance visée', () => {
  assert.deepEqual(seancesDuCours(dansLAgenda([]), []), []);
});
