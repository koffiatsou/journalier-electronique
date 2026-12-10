import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { coller, creer, occurrences, occurrencesAgenda, peutCopier, raccourciAgenda, remarquesCollage } from '../src/domain/agenda/index.ts';
import type { Touche } from '../src/domain/agenda/index.ts';
import { seance } from './fabrique.ts';

const touche = (key: string, t: Partial<Touche> = {}): Touche => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...t });
// 2026-12-07 est un lundi ; le 28 décembre 2026 tombe dans les vacances d'hiver.
const admin = () => creer({ type: 'administratif', titre: 'Création d’outils', date: '2026-12-07', debut: 2, fin: 3 });
const serie = () => creer({ type: 'eleve', eleveId: 'alpha', date: '2026-12-07', debut: 1, fin: 1, repetition: 'hebdomadaire', jusquau: '2027-01-25' });
const premiere = (a = admin()) => occurrences([a], a.date, a.date)[0]!;

describe('raccourcis de l’agenda', () => {
  it('Ctrl (PC) ou Cmd (Mac) + C, X, V ; majuscule comprise', () => {
    assert.equal(raccourciAgenda(touche('c', { ctrlKey: true })), 'copier');
    assert.equal(raccourciAgenda(touche('C', { metaKey: true })), 'copier');
    assert.equal(raccourciAgenda(touche('x', { ctrlKey: true })), 'couper');
    assert.equal(raccourciAgenda(touche('v', { metaKey: true })), 'coller');
    assert.equal(raccourciAgenda(touche('Escape')), 'terminer');
    assert.equal(raccourciAgenda(touche('z', { ctrlKey: true })), 'defaire');
    assert.equal(raccourciAgenda(touche('Z', { metaKey: true })), 'defaire');
  });
  it('sans Ctrl ni Cmd, ou avec Maj / Alt : pas un raccourci de l’agenda', () => {
    assert.equal(raccourciAgenda(touche('c')), null);
    assert.equal(raccourciAgenda(touche('v', { ctrlKey: true, shiftKey: true })), null);
    assert.equal(raccourciAgenda(touche('c', { ctrlKey: true, altKey: true })), null);
    assert.equal(raccourciAgenda(touche('q', { ctrlKey: true })), null);
    assert.equal(raccourciAgenda(touche('z', { ctrlKey: true, shiftKey: true })), null, 'Ctrl+Maj+Z (refaire) n’est pas géré');
  });
});

describe('copier et coller', () => {
  it('une copie est une nouvelle activité, d’une seule date, sur le créneau visé (même durée)', () => {
    const o = premiere();
    const c = coller({ o, mode: 'copie' }, { date: '2026-12-09', debut: 5 })!;
    assert.equal(c.enregistrer.length, 1);
    const [copie] = c.enregistrer;
    assert.notEqual(copie!.id, o.activite.id);
    assert.deepEqual([copie!.date, copie!.debut, copie!.fin, copie!.repetition, copie!.titre], ['2026-12-09', 5, 6, 'aucune', 'Création d’outils']);
  });
  it('copier une date d’une série ne copie pas la répétition', () => {
    const o = occurrences([serie()], '2026-12-14', '2026-12-14')[0]!;
    const [copie] = coller({ o, mode: 'copie' }, { date: '2026-12-15', debut: 4 })!.enregistrer;
    assert.equal(copie!.repetition, 'aucune');
    assert.equal(copie!.jusquau, undefined);
  });
  it('heures libres : les heures sont gardées, seul le jour change', () => {
    const a = creer({ type: 'administratif', titre: 'Réunion', date: '2026-12-07', debut: 1, fin: 2, heureDebut: '09:15', heureFin: '10:05' });
    const [copie] = coller({ o: premiere(a), mode: 'copie' }, { date: '2026-12-10', debut: 6 })!.enregistrer;
    assert.deepEqual([copie!.date, copie!.debut, copie!.heureDebut, copie!.heureFin], ['2026-12-10', 1, '09:15', '10:05']);
  });
});

describe('couper et coller', () => {
  it('déplace l’activité', () => {
    const o = premiere();
    const [deplacee] = coller({ o, mode: 'coupe' }, { date: '2026-12-11', debut: 0 })!.enregistrer;
    assert.equal(deplacee!.id, o.activite.id);
    assert.deepEqual([deplacee!.date, deplacee!.debut, deplacee!.fin], ['2026-12-11', 0, 1]);
  });
  it('dans une série, seule cette date se déplace', () => {
    const o = occurrences([serie()], '2026-12-14', '2026-12-14')[0]!;
    const c = coller({ o, mode: 'coupe' }, { date: '2026-12-16', debut: 3 })!;
    const [laSerie, laDate] = c.enregistrer;
    assert.deepEqual(laSerie!.exceptions, ['2026-12-14']);
    assert.deepEqual([laDate!.date, laDate!.debut, laDate!.repetition], ['2026-12-16', 3, 'aucune']);
  });
  it('sur le même créneau : rien à faire', () => {
    const o = premiere();
    assert.equal(coller({ o, mode: 'coupe' }, { date: o.date, debut: o.debut }), null);
  });
});

describe('ce qui se copie et les remarques', () => {
  it('une séance encodée sans planification ne se copie pas', () => {
    const [o] = occurrencesAgenda([], '2026-12-07', '2026-12-07', [seance({ date: '2026-12-07', periodeDebut: '2e H', periodeFin: '2e H' })]);
    assert.equal(peutCopier(o!), false);
    assert.equal(peutCopier(premiere()), true);
  });
  it('créneau occupé (hors activité annulée et hors l’activité déplacée elle-même)', () => {
    const o = premiere();
    const autre = premiere(creer({ type: 'formation', titre: 'Formation', date: '2026-12-08', debut: 3, fin: 3 }));
    assert.equal(remarquesCollage({ o, mode: 'copie' }, { date: '2026-12-08', debut: 2 }, [o, autre]).length, 1);
    assert.equal(remarquesCollage({ o, mode: 'copie' }, { date: '2026-12-08', debut: 5 }, [o, autre]).length, 0);
    assert.equal(remarquesCollage({ o, mode: 'coupe' }, { date: o.date, debut: 3 }, [o]).length, 0);
    assert.equal(remarquesCollage({ o, mode: 'copie' }, { date: o.date, debut: 3 }, [o]).length, 1, 'une copie sur son original : créneau occupé');
    assert.equal(remarquesCollage({ o, mode: 'copie' }, { date: '2026-12-08', debut: 2 }, [o, { ...autre, statut: 'annule' }]).length, 0);
  });
  it('jour sans classe : avertissement avec son nom', () => {
    const [remarque] = remarquesCollage({ o: premiere(), mode: 'copie' }, { date: '2026-12-28', debut: 0 }, []);
    assert.match(remarque ?? '', /^Attention : jour sans classe \(.+\)\.$/);
  });
});
