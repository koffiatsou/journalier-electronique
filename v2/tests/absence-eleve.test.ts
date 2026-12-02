import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { construireJournalier, lireZip } from '../src/domain/export/index.ts';
import { proposerAmenagements, rapprocher } from '../src/domain/pia/index.ts';
import { blocEnTexte, construireBloc, statsPresence, synthese } from '../src/domain/redaction/index.ts';
import type { Eleve } from '../src/domain/types.ts';
import { champsEnErreur, seanceDeLEleveVu, seanceVide } from '../src/features/seance/brouillon.ts';
import { seance } from './fabrique.ts';

const alpha: Eleve = {
  id: 'alpha', nom: 'Fictif', prenom: 'Alpha', classe: '3CB', ecole: 'École d’essai', titulaire: 'M. Titulaire', dateNaissance: '2012-05-04', matieres: ['Mathématiques'],
  enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }]
};
const beta: Eleve = { id: 'beta', nom: 'Essai', prenom: 'Bêta', classe: '1A', ecole: 'École d’essai', titulaire: '', dateNaissance: '2013-02-01', matieres: ['Français'] };
const modeleJournalier = new Uint8Array(readFileSync(new URL('../public/modeles/Journalier_modele_papier.docx', import.meta.url)));
const document = async (octets: Uint8Array) => new TextDecoder().decode((await lireZip(octets))['word/document.xml']);

describe('élève absent : motif', () => {
  it('« Autre » demande une précision ; le motif reste facultatif', () => {
    const s = { ...seanceVide('alpha', '2026-11-23'), matiere: 'Mathématiques', presence: 'absent_eleve' as const };
    assert.equal(champsEnErreur(s).motifEleve, undefined);
    assert.equal(champsEnErreur({ ...s, motifAbsenceEleve: 'autre' }).motifEleve, 'Précisez pourquoi l’élève est absent.');
    assert.equal(champsEnErreur({ ...s, motifAbsenceEleve: 'autre', precisionAbsenceEleve: 'Stage' }).motifEleve, undefined);
    assert.equal(champsEnErreur({ ...s, presence: 'present', motifAbsenceEleve: 'autre' }).motifEleve, undefined, 'le motif ne compte que pour une absence de l’élève');
  });

  it('le Journalier écrit le motif, sans mettre « PMS » en minuscules', () => {
    const rdv = seance({ presence: 'absent_eleve', motifAbsenceEleve: 'medical' });
    assert.match(blocEnTexte(construireBloc(rdv)), /Élève absent \(rendez-vous PMS \/ médical\) — séance non tenue\./);
    const coteach = seance({ presence: 'absent_eleve_coteach', motifAbsenceEleve: 'maladie' });
    assert.match(blocEnTexte(construireBloc(coteach)), /Élève absent \(maladie\) — co-intervention\./);
    const autre = seance({ presence: 'absent_eleve', motifAbsenceEleve: 'autre', precisionAbsenceEleve: 'Stage en entreprise' });
    assert.match(blocEnTexte(construireBloc(autre)), /Élève absent \(Stage en entreprise\) — séance non tenue\./);
  });

  it('le Journalier Word identifié écrit le motif ; le Journalier sans nom ne l’écrit jamais', async () => {
    const seances = [
      seance({ presence: 'absent_eleve', motifAbsenceEleve: 'medical' }),
      seance({ presence: 'absent_eleve_coteach', motifAbsenceEleve: 'maladie', date: '2026-09-29' }),
      seance({ presence: 'absent_eleve', motifAbsenceEleve: 'autre', precisionAbsenceEleve: 'Stage en entreprise', date: '2026-09-30' })
    ];
    const identifie = await document((await construireJournalier(modeleJournalier, alpha, seances, false)).octets);
    assert.match(identifie, /rendez-vous PMS/);
    assert.match(identifie, /Stage en entreprise/);
    const anonyme = await document((await construireJournalier(modeleJournalier, alpha, seances, true)).octets);
    assert.match(anonyme, /Élève absent — séance non tenue\./);
    assert.match(anonyme, /Élève absent — co-intervention\./);
    assert.doesNotMatch(anonyme, /rendez-vous PMS|médical|maladie|Stage en entreprise/);
  });
});

describe('élève absent : « Et vous ? » ne sort jamais de l’application', () => {
  const mission = seance({ presence: 'absent_eleve', missionAgent: 'autre_mission', precisionMission: 'Concertation avec le CPMS' });
  const reattribuee = seance({ presence: 'absent_eleve', missionAgent: 'reattribution', reattribueA: 'beta', date: '2026-09-29' });
  const interdit = /Concertation|CPMS|beta|Bêta|mission|réattribu/i;

  it('ni dans le texte du Journalier', () => {
    for (const s of [mission, reattribuee]) {
      const texte = blocEnTexte(construireBloc(s));
      assert.match(texte, /Élève absent — séance non tenue\./);
      assert.doesNotMatch(texte, interdit);
      assert.doesNotMatch(JSON.stringify(construireBloc(s)), interdit);
    }
  });

  it('ni dans le Journalier Word, identifié ou sans nom', async () => {
    for (const deidentifie of [false, true]) {
      const xml = await document((await construireJournalier(modeleJournalier, alpha, [mission, reattribuee], deidentifie)).octets);
      assert.doesNotMatch(xml, interdit);
    }
  });

  it('ni dans la synthèse ou le PIA ; le taux de présence ne change pas', () => {
    const seances = [mission, reattribuee, seance()];
    assert.doesNotMatch(JSON.stringify([synthese(seances), proposerAmenagements(seances, []), rapprocher(seances)]), interdit);
    const st = statsPresence(seances);
    assert.equal(st.absent_eleve, 2);
    assert.equal(st.tauxPresence, 33);
  });
});

describe('« Réattribué à un autre élève » : la séance de l’élève vu à la place', () => {
  const base = { ...seanceVide('alpha', '2026-11-23'), matiere: 'Mathématiques', periodeDebut: '3e H', periodeFin: '4e H', presence: 'absent_eleve' as const };

  it('est préparée au même créneau, sans rien reprendre de l’élève absent', () => {
    const suivante = seanceDeLEleveVu({ ...base, missionAgent: 'reattribution', reattribueA: 'beta' }, [alpha, beta], []);
    assert.ok(suivante);
    assert.deepEqual([suivante.eleveId, suivante.date, suivante.periodeDebut, suivante.periodeFin, suivante.presence], ['beta', '2026-11-23', '3e H', '4e H', 'present']);
    assert.equal(suivante.matiere, '');
    assert.notEqual(suivante.id, base.id);
  });

  it('n’est pas préparée sans réattribution, ni quand l’élève a déjà sa séance sur ce créneau', () => {
    assert.equal(seanceDeLEleveVu(base, [alpha, beta], []), null);
    assert.equal(seanceDeLEleveVu({ ...base, missionAgent: 'autre_mission' }, [alpha, beta], []), null);
    const deja = seance({ eleveId: 'beta', date: '2026-11-23', periodeDebut: '3e H', periodeFin: '3e H' });
    assert.equal(seanceDeLEleveVu({ ...base, missionAgent: 'reattribution', reattribueA: 'beta' }, [alpha, beta], [deja]), null);
  });

  it('l’élève vu à la place doit être choisi', () => {
    assert.equal(champsEnErreur({ ...base, missionAgent: 'reattribution' }).reattribution, 'Choisissez l’élève vu à la place.');
    assert.equal(champsEnErreur({ ...base, missionAgent: 'reattribution', reattribueA: 'beta' }).reattribution, undefined);
  });
});
