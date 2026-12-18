import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { etatEnregistrement, libelleBoutonSuite, ongletSuivant } from '../src/features/pia/enregistrement.ts';

describe('PIA : enregistrement visible', () => {
  it('ne parle jamais de brouillon une fois écrit', () => {
    const e = etatEnregistrement({ etat: 'ok', le: new Date(2026, 11, 18, 14, 5).toISOString(), message: '' }, true);
    assert.equal(e.texte, 'Enregistré à 14 h 05');
    assert.equal(e.enregistre, true);
    assert.doesNotMatch(e.texte, /brouillon/i);
  });

  it('dit « Enregistré » pour un PIA déjà en base, ouvert sans modification', () => {
    assert.deepEqual(etatEnregistrement({ etat: 'repos', le: '', message: '' }, true), { texte: 'Enregistré', enregistre: true, erreur: false });
  });

  it('montre l’écriture en cours et l’erreur, sans coche', () => {
    assert.equal(etatEnregistrement({ etat: 'attente', le: '', message: '' }, true).enregistre, false);
    const err = etatEnregistrement({ etat: 'erreur', le: '2026-12-18T10:00:00.000Z', message: 'disque plein' }, true);
    assert.equal(err.texte, 'Enregistrement impossible : disque plein');
    assert.equal(err.erreur, true);
    assert.equal(err.enregistre, false);
  });

  it('un PIA jamais touché : rien d’enregistré', () => {
    assert.equal(etatEnregistrement({ etat: 'repos', le: '', message: '' }, false).texte, 'Rien d’enregistré pour l’instant');
  });

  it('le bouton du bas mène à l’onglet suivant, le dernier enregistre seulement', () => {
    assert.equal(ongletSuivant('pv1')?.id, 'pv2');
    assert.equal(libelleBoutonSuite('profil'), 'Enregistrer · Suivant : Procès-verbal 1 →');
    assert.equal(ongletSuivant('amenagements'), null);
    assert.equal(libelleBoutonSuite('amenagements'), 'Enregistrer le PIA');
  });
});
