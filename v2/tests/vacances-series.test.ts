import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PERIODES_AGENDA, creer, occurrences, occurrencesAgenda, premiereDateDeClasse } from '../src/domain/agenda/index.ts';
import type { Activite, Occurrence } from '../src/domain/agenda/index.ts';
import { evenementsSouhaites } from '../src/domain/synchro/outlook.ts';
import { seance } from './fabrique.ts';

const dates = (occ: readonly Occurrence[]): string[] => occ.map((o) => o.date);
const serie = (plus: Partial<Activite> = {}): Activite =>
  creer({ type: 'eleve', eleveId: 'alpha', titre: 'Remédiation', date: '2026-11-09', debut: 1, fin: 1, repetition: 'hebdomadaire', ...plus });

describe('séries hebdomadaires et jours sans classe', () => {
  it('la série saute les vacances d’hiver et reprend à la rentrée', () => {
    assert.deepEqual(dates(occurrences([serie()], '2026-12-07', '2027-01-15')), ['2026-12-07', '2026-12-14', '2027-01-04', '2027-01-11']);
  });

  it('elle saute aussi un jour férié en dehors des vacances (Armistice, mercredi 11 novembre 2026)', () => {
    assert.deepEqual(dates(occurrences([serie({ date: '2026-11-04' })], '2026-11-02', '2026-11-20')), ['2026-11-04', '2026-11-18']);
  });

  it('l’activité enregistrée ne change pas', () => {
    const a = serie();
    const avant = structuredClone(a);
    occurrences([a], '2026-12-07', '2027-01-15');
    assert.deepEqual(a, avant);
  });

  it('une activité unique posée en vacances est voulue : elle reste', () => {
    const unique = creer({ type: 'collaboration', titre: 'Formation', date: '2026-12-22', debut: 1, fin: 1 });
    assert.deepEqual(dates(occurrences([unique], '2026-12-21', '2026-12-25')), ['2026-12-22']);
  });

  it('une date réalisée pendant un congé reste visible, avec ou sans séance encodée', () => {
    const encodee = seance({ eleveId: 'alpha', date: '2026-12-21', periodeDebut: '2e H', periodeFin: '2e H' });
    const occ = occurrencesAgenda([serie()], '2026-12-21', '2026-12-25', [encodee]);
    assert.deepEqual(occ.map((o) => [o.date, o.statut, o.seanceId]), [['2026-12-21', 'realise', undefined]]);
    const marquee = serie({ etats: { '2026-12-21': 'realise' } });
    assert.deepEqual(dates(occurrences([marquee], '2026-12-21', '2026-12-25')), ['2026-12-21']);
  });

  it('une série posée entièrement pendant des congés reste visible (sinon elle serait introuvable)', () => {
    const juillet = serie({ type: 'formation', date: '2027-07-06', jusquau: '2027-07-20' });
    assert.deepEqual(dates(occurrences([juillet], '2027-07-01', '2027-07-31')), ['2027-07-06', '2027-07-13', '2027-07-20']);
  });

  it('Outlook ne reçoit pas non plus les dates de congé', () => {
    const e = evenementsSouhaites([serie()], [], [], PERIODES_AGENDA, '2026-12-14', '2027-01-08', { actif: true, nom: 'initiales', lieu: false });
    assert.deepEqual(e.map((x) => x.debut.slice(0, 10)), ['2026-12-14', '2027-01-04']);
  });
});

describe('première date de classe d’une série', () => {
  it('le jour choisi, s’il y a classe', () => {
    assert.equal(premiereDateDeClasse({ date: '2026-11-09' }), '2026-11-09');
  });
  it('la même journée de la semaine après les vacances, sinon', () => {
    assert.equal(premiereDateDeClasse({ date: '2026-12-22' }), '2027-01-05');
  });
  it('aucune quand la série finit avant la rentrée', () => {
    assert.equal(premiereDateDeClasse({ date: '2026-12-22', jusquau: '2026-12-31' }), undefined);
  });
});
