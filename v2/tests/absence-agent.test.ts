import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { creneauxAMarquer, erreurMotifAgent, occurrencesAgenda, seancesMarquees } from '../src/domain/agenda/index.ts';
import type { Activite } from '../src/domain/agenda/index.ts';
import { construireJournalier, lireZip } from '../src/domain/export/index.ts';
import { proposerAmenagements, rapprocher } from '../src/domain/pia/index.ts';
import { blocEnTexte, construireBloc, synthese } from '../src/domain/redaction/index.ts';
import { texteReunion } from '../src/domain/reunion/texte.ts';
import type { Eleve } from '../src/domain/types.ts';
import { champsEnErreur, seanceVide } from '../src/features/seance/brouillon.ts';
import { seance } from './fabrique.ts';

const CREE = '2026-11-01T10:00:00Z';
const activite = (id: string, extra: Partial<Activite> = {}): Activite => ({
  id, type: 'eleve', eleveId: 'alpha', titre: '', matiere: 'Mathématiques', lieu: '', note: '', date: '2026-11-23', debut: 1, fin: 1, repetition: 'aucune', creeLe: CREE, modifieLe: CREE, ...extra
});
const eleve: Eleve = {
  id: 'alpha', nom: 'Fictif', prenom: 'Élève', classe: '3CB', ecole: 'École d’essai', titulaire: 'M. Titulaire', dateNaissance: '2012-05-04', matieres: ['Mathématiques'],
  enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }]
};

describe('absence de l’agent : motif', () => {
  it('le motif est facultatif, mais « Autre » doit être précisé', () => {
    assert.equal(erreurMotifAgent(undefined, undefined), undefined);
    assert.equal(erreurMotifAgent('maladie', ''), undefined);
    assert.equal(erreurMotifAgent('autre', '  '), 'Précisez le motif de l’absence.');
    assert.equal(erreurMotifAgent('autre', 'Réunion de pôle'), undefined);
  });

  it('une séance « Agent du pôle absent » avec le motif « Autre » sans précision ne s’enregistre pas', () => {
    const s = { ...seanceVide('alpha', '2026-11-23'), presence: 'absent_agent' as const, motifAbsenceAgent: 'autre' as const };
    assert.equal(champsEnErreur(s).motifAgent, 'Précisez le motif de l’absence.');
    assert.equal(champsEnErreur({ ...s, precisionAbsenceAgent: 'Réunion de pôle' }).motifAgent, undefined);
    assert.equal(champsEnErreur({ ...s, presence: 'present', matiere: 'Mathématiques' }).motifAgent, undefined, 'le motif ne compte que pour une absence de l’agent');
  });
});

describe('absence de l’agent : le motif ne sort jamais de l’application', () => {
  const modeleJournalier = new Uint8Array(readFileSync(new URL('../public/modeles/Journalier_modele_papier.docx', import.meta.url)));
  const absente = seance({ presence: 'absent_agent', motifAbsenceAgent: 'maladie', precisionAbsenceAgent: 'Rendez-vous kiné' });
  const autre = seance({ presence: 'absent_agent', motifAbsenceAgent: 'autre', precisionAbsenceAgent: 'Rendez-vous kiné', date: '2026-09-29' });
  const interdit = /maladie|kiné/i;
  const document = async (octets: Uint8Array) => new TextDecoder().decode((await lireZip(octets))['word/document.xml']);

  it('ni dans le texte du Journalier (écran et « Copier le texte »)', () => {
    for (const s of [absente, autre]) {
      const texte = blocEnTexte(construireBloc(s));
      assert.match(texte, /Agent du pôle absent/);
      assert.doesNotMatch(texte, interdit);
    }
  });

  it('ni dans le Journalier Word, identifié ou sans nom', async () => {
    for (const deidentifie of [false, true]) {
      const { octets } = await construireJournalier(modeleJournalier, eleve, [absente, autre], deidentifie);
      const xml = await document(octets);
      assert.match(xml, /Agent du pôle absent/);
      assert.doesNotMatch(xml, interdit);
    }
  });

  it('ni dans la synthèse, le texte de la réunion ou les propositions du PIA', () => {
    const seances = [absente, autre, seance()];
    const sy = synthese(seances);
    assert.doesNotMatch(JSON.stringify(sy), interdit);
    assert.doesNotMatch(texteReunion(sy, [], { eleve: 'Élève Fictif', classe: '3CB', periode: 'année 2026-2027' }), interdit);
    assert.doesNotMatch(JSON.stringify([proposerAmenagements(seances, []), rapprocher(seances)]), interdit);
  });
});

describe('« Je suis absent(e) » : marquer ses créneaux', () => {
  const activites = [
    activite('a-libre'),
    activite('a-encodee', { debut: 3, fin: 4 }),
    activite('a-annulee', { debut: 5, fin: 5, etats: { '2026-11-23': 'annule' } }),
    activite('a-formation', { type: 'formation', eleveId: undefined, debut: 6, fin: 6 }),
    activite('a-mardi', { date: '2026-11-24', debut: 0, fin: 0, matiere: 'Histoire', matierePrevue: 'Mathématiques' })
  ];
  const deja = seance({ eleveId: 'alpha', date: '2026-11-23', periodeDebut: '4e H', periodeFin: '4e H' });
  const horsAgenda = seance({ eleveId: 'alpha', date: '2026-11-23', periodeDebut: '8e H', periodeFin: '8e H' });

  it('garde les créneaux d’élèves non annulés, sans jamais toucher une séance déjà encodée', () => {
    const occ = occurrencesAgenda(activites, '2026-11-23', '2026-11-24', [deja, horsAgenda]);
    const { aMarquer, dejaEncodes } = creneauxAMarquer(occ, [deja, horsAgenda]);
    assert.deepEqual(aMarquer.map((o) => o.activite.id), ['a-libre', 'a-mardi']);
    assert.equal(dejaEncodes.length, 2, 'le créneau encodé et la séance sans planification');
  });

  it('crée une séance « Agent du pôle absent » par créneau, avec le cours, l’enseignant et le motif', () => {
    const occ = occurrencesAgenda(activites, '2026-11-23', '2026-11-24', [deja]);
    const { aMarquer } = creneauxAMarquer(occ, [deja]);
    const nouvelles = seancesMarquees(aMarquer, [eleve], { presence: 'absent_agent', motif: 'greve' }, seanceVide);
    assert.equal(nouvelles.length, 2);
    const [lundi, mardi] = nouvelles;
    assert.equal(lundi!.presence, 'absent_agent');
    assert.equal(lundi!.motifAbsenceAgent, 'greve');
    assert.equal(lundi!.precisionAbsenceAgent, undefined);
    assert.deepEqual([lundi!.date, lundi!.periodeDebut, lundi!.periodeFin, lundi!.matiere], ['2026-11-23', '2e H', '2e H', 'Mathématiques']);
    assert.equal(lundi!.enseignant, 'Mme Exemple');
    assert.equal(lundi!.niveauScolaire, 'S3');
    assert.deepEqual([mardi!.date, mardi!.periodeDebut, mardi!.matiere, mardi!.coursRemplace], ['2026-11-24', '1e H', 'Histoire', 'Mathématiques']);
    assert.notEqual(lundi!.id, mardi!.id);
    const apres = occurrencesAgenda(activites, '2026-11-23', '2026-11-24', [deja, ...nouvelles]);
    assert.deepEqual(creneauxAMarquer(apres, [deja, ...nouvelles]).aMarquer, [], 'refaire le geste ne crée aucun doublon');
    assert.ok(apres.filter((o) => ['a-libre', 'a-mardi'].includes(o.activite.id)).every((o) => o.absence), 'l’agenda montre l’absence');
  });
});
