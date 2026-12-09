import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { changementDefaire, coller, creer, deplacer, occurrences, preparerDefaire, redimensionner } from '../src/domain/agenda/index.ts';
import type { Activite, Changement } from '../src/domain/agenda/index.ts';

const MAINTENANT = '2026-12-09T15:00:00.000Z';
const admin = () => ({ ...creer({ type: 'administratif', titre: 'Création d’outils', date: '2026-12-07', debut: 2, fin: 3 }), modifieLe: '2026-12-01T10:00:00.000Z' });
const serie = () => ({ ...creer({ type: 'eleve', eleveId: 'alpha', date: '2026-12-07', debut: 1, fin: 1, repetition: 'hebdomadaire', jusquau: '2027-01-25' }), modifieLe: '2026-12-01T10:00:00.000Z' });
const occ = (a: Activite, date = a.date) => occurrences([a], date, date)[0]!;

/** Applique un changement à une liste d'activités, comme le magasin. */
function appliquer(liste: readonly Activite[], c: Changement): Activite[] {
  const ids = new Set([...c.enregistrer.map((a) => a.id), ...c.supprimer]);
  return [...liste.filter((a) => !ids.has(a.id)), ...c.enregistrer];
}

describe('défaire le dernier changement de l’agenda', () => {
  it('une copie collée : défaire la retire', () => {
    const a = admin();
    const c = coller({ o: occ(a), mode: 'copie' }, { date: '2026-12-09', debut: 5 })!;
    const apres = appliquer([a], c);
    const retour = changementDefaire(preparerDefaire(c, [a], 'Activité collée.'), apres, MAINTENANT)!;
    assert.deepEqual(appliquer(apres, retour).map((x) => x.id), [a.id]);
  });

  it('un déplacement : défaire remet l’activité à sa place, datée de maintenant (la synchronisation la garde)', () => {
    const a = admin();
    const c = deplacer(occ(a), '2026-12-10', 6);
    const apres = appliquer([a], c);
    const retour = changementDefaire(preparerDefaire(c, [a], 'Activité déplacée.'), apres, MAINTENANT)!;
    const [remise] = appliquer(apres, retour);
    assert.deepEqual([remise!.date, remise!.debut, remise!.fin, remise!.modifieLe], [a.date, a.debut, a.fin, MAINTENANT]);
  });

  it('une date déplacée dans une série : la série retrouve cette date et la copie détachée disparaît', () => {
    const s = serie();
    const c = deplacer(occ(s, '2026-12-14'), '2026-12-16', 3);
    const apres = appliquer([s], c);
    assert.equal(apres.length, 2);
    const fin = appliquer(apres, changementDefaire(preparerDefaire(c, [s], ''), apres, MAINTENANT)!);
    assert.equal(fin.length, 1);
    assert.equal(fin[0]!.exceptions, undefined);
  });

  it('une durée changée : défaire remet la durée', () => {
    const a = admin();
    const c = redimensionner(occ(a), 5);
    const apres = appliquer([a], c);
    const [remise] = appliquer(apres, changementDefaire(preparerDefaire(c, [a], ''), apres, MAINTENANT)!);
    assert.equal(remise!.fin, 3);
  });

  it('une suppression : défaire remet l’activité', () => {
    const a = admin();
    const c: Changement = { enregistrer: [], supprimer: [a.id] };
    const apres = appliquer([a], c);
    assert.deepEqual(appliquer(apres, changementDefaire(preparerDefaire(c, [a], ''), apres, MAINTENANT)!).map((x) => x.id), [a.id]);
  });

  it('refusé si l’activité a changé depuis (autre modification, synchronisation)', () => {
    const a = admin();
    const c = deplacer(occ(a), '2026-12-10', 6);
    const d = preparerDefaire(c, [a], '');
    const apres = appliquer([a], c);
    const retouchee = apres.map((x) => ({ ...x, titre: 'Autre', modifieLe: '2026-12-09T16:00:00.000Z' }));
    assert.equal(changementDefaire(d, retouchee, MAINTENANT), null);
    assert.equal(changementDefaire(d, [], MAINTENANT), null, 'activité disparue entre-temps');
  });
});
