import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { libellePeriodes, periodesDe, totalPeriodes } from '../src/domain/periodes.ts';
import { bilanSeances } from '../src/domain/eleves/index.ts';
import { statsPresence, synthese } from '../src/domain/redaction/index.ts';
import { construireBloc } from '../src/domain/redaction/index.ts';
import { lireDate } from '../src/domain/import/index.ts';
import type { Presence, Seance } from '../src/domain/types.ts';
import { seanceVide } from '../src/features/seance/brouillon.ts';

const c = (periodeDebut: string, periodeFin: string) => ({ periodeDebut, periodeFin });
const s = (a: string, b: string, presence: Presence = 'present'): Seance =>
  ({ ...seanceVide('a'), date: '2026-12-01', matiere: 'Français', presence, ...c(a, b) });

describe('comptage des périodes', () => {
  it('compte les périodes bornes comprises', () => {
    assert.equal(periodesDe(c('1e H', '1e H')), 1);
    assert.equal(periodesDe(c('2e H', '3e H')), 2);
    assert.equal(periodesDe(c('1e H', '9e H')), 9);
  });
  it('compte 1 pour un créneau incomplet, inconnu ou inversé', () => {
    assert.equal(periodesDe(c('2e H', '')), 1);
    assert.equal(periodesDe(c('', '')), 1);
    assert.equal(periodesDe(c('matin', '3e H')), 1);
    assert.equal(periodesDe(c('4e H', '2e H')), 1);
  });
  it('additionne les séances', () => {
    assert.equal(totalPeriodes([s('1e H', '2e H'), s('5e H', '5e H'), s('6e H', '8e H')]), 6);
  });
  it('n’ajoute le nombre de séances que s’il diffère', () => {
    assert.equal(libellePeriodes(1, 1), '1 période');
    assert.equal(libellePeriodes(3, 3), '3 périodes');
    assert.equal(libellePeriodes(5, 3, ' d’accompagnement'), '5 périodes d’accompagnement (3 séances)');
    assert.equal(libellePeriodes(2, 1), '2 périodes (1 séance)');
  });
  it('le Journalier écrit les périodes à côté de la date, seulement à partir de 2', () => {
    assert.equal(construireBloc(s('2e H', '4e H')).entete.date, '01/12/2026 (3 périodes)');
    assert.equal(construireBloc(s('2e H', '3e H', 'absent_eleve')).entete.date, '01/12/2026 (2 périodes)');
    assert.equal(construireBloc(s('2e H', '2e H')).entete.date, '01/12/2026');
  });
  it('un Word exporté avec les périodes se réimporte avec la bonne date', () => {
    assert.equal(lireDate(construireBloc(s('2e H', '4e H')).entete.date), '2026-12-01');
  });
  it('bilan d’un élève', () => {
    const b = bilanSeances([s('1e H', '2e H'), s('3e H', '3e H')]).get('a');
    assert.equal(b?.nombre, 2);
    assert.equal(b?.periodes, 3);
  });
  it('présences et synthèse comptent en périodes', () => {
    const l = [s('1e H', '2e H'), s('3e H', '3e H'), s('4e H', '6e H', 'absent_eleve')];
    const st = statsPresence(l);
    assert.equal(st.present, 3);
    assert.equal(st.absent_eleve, 3);
    assert.equal(st.total, 6);
    assert.equal(st.tauxPresence, 50);
    const sy = synthese(l);
    assert.equal(sy.periodes, 3);
    assert.equal(sy.seances, 2);
    assert.match(sy.absences, /3 périodes d’absence de l’élève/);
  });
});
