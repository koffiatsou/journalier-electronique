import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { creneauxAMarquer, creneauxDesJours, erreurMotifSuspension, occurrencesAgenda, seancesMarquees } from '../src/domain/agenda/index.ts';
import type { Activite, Ecole } from '../src/domain/agenda/index.ts';
import { construireJournalier, lireZip } from '../src/domain/export/index.ts';
import { blocEnTexte, construireBloc, synthese } from '../src/domain/redaction/index.ts';
import type { Eleve } from '../src/domain/types.ts';
import { champsEnErreur, seanceVide } from '../src/features/seance/brouillon.ts';
import { seance } from './fabrique.ts';

const CREE = '2026-11-01T10:00:00Z';
const eleve: Eleve = {
  id: 'alpha', nom: 'Fictif', prenom: 'Élève', classe: '3CB', ecole: 'École d’essai', titulaire: 'M. Titulaire', dateNaissance: '2012-05-04', matieres: ['Mathématiques'],
  enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }]
};

describe('cours suspendu : motif', () => {
  it('le motif est facultatif, mais « Autre » doit être précisé', () => {
    assert.equal(erreurMotifSuspension(undefined, undefined), undefined);
    assert.equal(erreurMotifSuspension('conseil_classe', ''), undefined);
    assert.equal(erreurMotifSuspension('autre', ' '), 'Précisez pourquoi le cours est suspendu.');
    assert.equal(erreurMotifSuspension('autre', 'Visite médicale scolaire'), undefined);
  });

  it('une séance « Cours suspendu » avec « Autre » sans précision ne s’enregistre pas', () => {
    const s = { ...seanceVide('alpha', '2026-11-23'), presence: 'cours_suspendu' as const, motifSuspension: 'autre' as const };
    assert.equal(champsEnErreur(s).motifSuspension, 'Précisez pourquoi le cours est suspendu.');
    assert.equal(champsEnErreur({ ...s, precisionSuspension: 'Visite médicale scolaire' }).motifSuspension, undefined);
    assert.equal(champsEnErreur({ ...s, presence: 'present', matiere: 'Mathématiques' }).motifSuspension, undefined, 'le motif ne compte que pour un cours suspendu');
  });
});

describe('cours suspendu : le Journalier écrit le motif, l’export sans nom jamais', () => {
  const modeleJournalier = new Uint8Array(readFileSync(new URL('../public/modeles/Journalier_modele_papier.docx', import.meta.url)));
  const conseil = seance({ presence: 'cours_suspendu', motifSuspension: 'conseil_classe' });
  const autre = seance({ presence: 'cours_suspendu', motifSuspension: 'autre', precisionSuspension: 'Visite médicale scolaire', date: '2026-09-29' });
  const sansMotif = seance({ presence: 'cours_suspendu', date: '2026-09-30' });
  const interdit = /conseil de classe|Visite médicale/i;
  const document = async (octets: Uint8Array) => new TextDecoder().decode((await lireZip(octets))['word/document.xml']);

  it('le texte du Journalier écrit le motif', () => {
    assert.equal(blocEnTexte(construireBloc(conseil)).includes('Cours suspendu (conseil de classe) — séance non tenue.'), true);
    assert.match(blocEnTexte(construireBloc(autre)), /Cours suspendu \(Visite médicale scolaire\) — séance non tenue\./);
    assert.match(blocEnTexte(construireBloc(sansMotif)), /Cours suspendu — séance non tenue\./);
  });

  it('le Journalier Word identifié écrit le motif ; le Journalier sans nom ne l’écrit pas', async () => {
    const identifie = await document((await construireJournalier(modeleJournalier, eleve, [conseil, autre, sansMotif], false)).octets);
    assert.match(identifie, /conseil de classe/);
    assert.match(identifie, /Visite médicale scolaire/);
    const anonyme = await document((await construireJournalier(modeleJournalier, eleve, [conseil, autre, sansMotif], true)).octets);
    assert.match(anonyme, /Cours suspendu — séance non tenue\./);
    assert.doesNotMatch(anonyme, interdit);
  });

  it('la synthèse compte le cours suspendu sans écrire son motif', () => {
    const sy = synthese([conseil, seance()]);
    assert.doesNotMatch(JSON.stringify(sy), interdit);
  });
});

describe('« Cours suspendus » : marquer les créneaux', () => {
  it('chaque créneau reçoit une séance « Cours suspendu » avec le motif', () => {
    const activite: Activite = { id: 'a1', type: 'eleve', eleveId: 'alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date: '2026-11-23', debut: 1, fin: 1, repetition: 'aucune', creeLe: CREE, modifieLe: CREE };
    const { aMarquer } = creneauxAMarquer(occurrencesAgenda([activite], '2026-11-23', '2026-11-23', []), []);
    const [s] = seancesMarquees(aMarquer, [eleve], { presence: 'cours_suspendu', motif: 'journee_pedagogique' }, seanceVide);
    assert.equal(s!.presence, 'cours_suspendu');
    assert.equal(s!.motifSuspension, 'journee_pedagogique');
    assert.equal(s!.motifAbsenceAgent, undefined);
    assert.equal(s!.matiere, 'Mathématiques');
  });
});

describe('« Cours suspendus » : créneaux annulés et école de la note', () => {
  const cours = (id: string, date: string, extra: Partial<Activite> = {}): Activite => ({
    id, type: 'eleve', eleveId: 'alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date, debut: 1, fin: 1, repetition: 'aucune', creeLe: CREE, modifieLe: CREE, ...extra
  });
  const annule = cours('a-annule', '2026-11-30', { etats: { '2026-11-30': 'annule' } });
  const prevu = cours('a-prevu', '2026-12-01');

  it('un cours annulé dans l’agenda n’est jamais marqué, mais il est compté pour dire pourquoi', () => {
    const c = creneauxAMarquer(occurrencesAgenda([annule, prevu], '2026-11-30', '2026-12-01', []), []);
    assert.deepEqual(c.aMarquer.map((o) => o.activite.id), ['a-prevu']);
    assert.deepEqual(c.annules.map((o) => o.activite.id), ['a-annule']);
    assert.equal(c.dejaEncodes.length, 0);
  });

  it('creneauxDesJours : rien avec des dates qui ne vont pas ; l’école de la note restreint les créneaux', () => {
    const ecoles: Ecole[] = [{ id: 'e1', nom: 'École d’essai', periodes: [] }, { id: 'e2', nom: 'Athénée fictif', periodes: [] }];
    const base = { activites: [annule, prevu], seances: [], eleves: [eleve], ecoles };
    assert.equal(creneauxDesJours({ ...base, du: '2026-12-01', au: '2026-11-30' }).aMarquer.length, 0, 'dernier jour avant le premier');
    assert.equal(creneauxDesJours({ ...base, du: '', au: '' }).aMarquer.length, 0, 'sans dates');
    assert.equal(creneauxDesJours({ ...base, du: '2026-11-30', au: '2026-12-01' }).aMarquer.length, 1, 'sans école : toutes');
    assert.equal(creneauxDesJours({ ...base, du: '2026-11-30', au: '2026-12-01', ecoleId: 'e1' }).aMarquer.length, 1, 'l’école de l’élève');
    assert.equal(creneauxDesJours({ ...base, du: '2026-11-30', au: '2026-12-01', ecoleId: 'e2' }).aMarquer.length, 0, 'une autre école');
  });
});
