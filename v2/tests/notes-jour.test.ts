import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { creerDepotMemoire } from '../src/data/memoire.ts';
import { REGLAGE_NOTES_JOUR, erreurNoteJour, normaliserNotesJour, notesDuJour, poserNoteJour, retirerNoteJour } from '../src/domain/agenda/index.ts';
import type { NoteJour } from '../src/domain/agenda/index.ts';
import { aPlat, etiquette, normaliserObjet } from '../src/domain/synchro/index.ts';
import { creerMagasin } from '../src/state/store.ts';

const MAINTENANT = '2026-11-20T08:00:00.000Z';
const note = (id: string, du: string, au: string, extra: Partial<NoteJour> = {}): NoteJour => ({ id, texte: id, du, au, creeLe: MAINTENANT, modifieLe: MAINTENANT, ...extra });

describe('notes de journée : saisie', () => {
  it('refuse une note sans texte, sans date, à l’envers ou trop longue', () => {
    assert.equal(erreurNoteJour({ texte: '  ', du: '2026-11-23', au: '2026-11-23' }), 'Écrivez la note (ou touchez un raccourci).');
    assert.equal(erreurNoteJour({ texte: 'Grève', du: '', au: '2026-11-23' }), 'Indiquez le premier jour.');
    assert.equal(erreurNoteJour({ texte: 'Grève', du: '2026-02-30', au: '2026-02-30' }), 'Indiquez le premier jour.');
    assert.equal(erreurNoteJour({ texte: 'Grève', du: '2026-11-24', au: '2026-11-23' }), 'Le dernier jour ne peut pas précéder le premier.');
    assert.equal(erreurNoteJour({ texte: 'Grève', du: '2026-09-01', au: '2026-12-01' }), 'Une note couvre au plus deux mois.');
    assert.equal(erreurNoteJour({ texte: 'Grève', du: '2026-11-23', au: '2026-11-23' }), undefined);
  });

  it('ajoute une note, puis la modifie sans changer son identifiant ni sa date de création', () => {
    const liste = poserNoteJour([], { texte: ' Grève ', du: '2026-11-23', au: '2026-11-23' }, MAINTENANT)!;
    assert.equal(liste.length, 1);
    assert.equal(liste[0]!.texte, 'Grève');
    assert.equal(liste[0]!.ecoleId, undefined, 'sans école choisie, la note vaut pour toutes les écoles');
    const id = liste[0]!.id;
    const modifiee = poserNoteJour(liste, { id, texte: 'Jour de grève', du: '2026-11-23', au: '2026-11-24', ecoleId: 'e2' }, '2026-11-21T08:00:00.000Z')!;
    assert.equal(modifiee.length, 1);
    assert.deepEqual(modifiee[0], { id, texte: 'Jour de grève', du: '2026-11-23', au: '2026-11-24', ecoleId: 'e2', creeLe: MAINTENANT, modifieLe: '2026-11-21T08:00:00.000Z' });
    assert.equal(poserNoteJour(liste, { texte: '', du: '2026-11-23', au: '2026-11-23' }), null);
    assert.deepEqual(retirerNoteJour(modifiee, id), []);
  });
});

describe('notes de journée : affichage', () => {
  const notes = [
    note('Examens', '2026-12-07', '2026-12-18'),
    note('Grève', '2026-11-23', '2026-11-23'),
    note('Journée pédagogique', '2026-11-23', '2026-11-23', { ecoleId: 'e2' })
  ];

  it('montre chaque note sur tous les jours qu’elle couvre, et seulement ceux-là', () => {
    assert.deepEqual(notesDuJour(notes, '2026-12-07').map((n) => n.id), ['Examens']);
    assert.deepEqual(notesDuJour(notes, '2026-12-18').map((n) => n.id), ['Examens']);
    assert.deepEqual(notesDuJour(notes, '2026-12-19'), []);
    assert.deepEqual(notesDuJour(notes, '2026-11-22'), []);
  });

  it('avec une école affichée : les notes de toutes les écoles restent, celles d’une autre école disparaissent', () => {
    assert.deepEqual(notesDuJour(notes, '2026-11-23').map((n) => n.id), ['Grève', 'Journée pédagogique']);
    assert.deepEqual(notesDuJour(notes, '2026-11-23', 'e1').map((n) => n.id), ['Grève']);
    assert.deepEqual(notesDuJour(notes, '2026-11-23', 'e2').map((n) => n.id), ['Grève', 'Journée pédagogique']);
  });
});

describe('notes de journée : enregistrement et synchronisation', () => {
  it('écarte ce qui est abîmé et les doublons ; une note sans dernier jour couvre un seul jour', () => {
    const lues = normaliserNotesJour([
      null, 'x', { id: '', texte: 'a', du: '2026-11-23' }, { id: 'v', texte: '', du: '2026-11-23' }, { id: 'd', texte: 'Grève', du: 'demain' },
      { id: 'ok', texte: 'Grève', du: '2026-11-23' }, { id: 'ok', texte: 'doublon', du: '2026-11-24' }
    ]);
    assert.deepEqual(lues.map((n) => [n.id, n.du, n.au]), [['ok', '2026-11-23', '2026-11-23']]);
    assert.deepEqual(normaliserNotesJour('abîmé'), []);
  });

  it('sont enregistrées, relues par un autre écran et partent vers OneDrive', async () => {
    const depot = creerDepotMemoire();
    const magasin = creerMagasin(depot);
    await magasin.charger();
    await magasin.enregistrerNotesJour([note('Grève', '2026-11-23', '2026-11-23')]);
    const autre = creerMagasin(depot);
    await autre.charger();
    assert.deepEqual(autre.lire().notesJour.map((n) => n.texte), ['Grève']);
    const objets = aPlat(await autre.lireObjets());
    const partant = [...objets.values()].find((o) => o.type === 'reglage' && o.id === REGLAGE_NOTES_JOUR);
    assert.ok(partant, 'les notes font partie des réglages synchronisés');
    assert.equal(etiquette(partant.type, partant.donnees, []), 'Notes de journée de l’agenda');
  });

  it('une note reçue d’un autre appareil est vérifiée, puis affichée', async () => {
    const recu = normaliserObjet('reglage', { id: REGLAGE_NOTES_JOUR, valeur: [{ id: 'n1', texte: 'Grève', du: '2026-11-23', au: '2026-11-23' }, { texte: 'sans identifiant' }] });
    assert.deepEqual(recu, { id: REGLAGE_NOTES_JOUR, valeur: [{ id: 'n1', texte: 'Grève', du: '2026-11-23', au: '2026-11-23', creeLe: '', modifieLe: '' }] });
    assert.equal(normaliserObjet('reglage', { id: REGLAGE_NOTES_JOUR, valeur: 'abîmé' }), null);
    const magasin = creerMagasin(creerDepotMemoire());
    await magasin.charger();
    await magasin.appliquerSynchro([{ type: 'reglage', id: REGLAGE_NOTES_JOUR, donnees: recu }], []);
    assert.deepEqual(magasin.lire().notesJour.map((n) => n.texte), ['Grève']);
  });
});
