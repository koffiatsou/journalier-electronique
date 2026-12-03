import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ECART_CLAVIER_PX, clavierOuvert, ouvreLeClavier } from '../src/features/seance/barreClavier.ts';

describe('barre « Enregistrer » : cachée seulement sous le clavier virtuel', () => {
  it('seuls les champs à taper ouvrent le clavier (jamais une liste, une case ou une date)', () => {
    assert.equal(ouvreLeClavier({ tagName: 'TEXTAREA' }), true);
    assert.equal(ouvreLeClavier({ tagName: 'INPUT', type: 'text' }), true);
    assert.equal(ouvreLeClavier({ tagName: 'input', type: 'search' }), true);
    assert.equal(ouvreLeClavier({ tagName: 'INPUT' }), true, 'sans type : texte');
    assert.equal(ouvreLeClavier({ tagName: 'SELECT' }), false, 'une liste déroulante n’ouvre pas de clavier');
    for (const type of ['checkbox', 'radio', 'date', 'time', 'button']) assert.equal(ouvreLeClavier({ tagName: 'INPUT', type }), false, type);
    assert.equal(ouvreLeClavier({ tagName: 'BUTTON' }), false);
    assert.equal(ouvreLeClavier(null), false);
  });

  it('le clavier est ouvert quand la hauteur visible a perdu plus que l’écart (pas la barre d’adresse)', () => {
    assert.equal(clavierOuvert(1024 - 320, 1024), true, 'clavier de tablette');
    assert.equal(clavierOuvert(1024 - 80, 1024), false, 'barre d’adresse qui se replie');
    assert.equal(clavierOuvert(1024 - ECART_CLAVIER_PX, 1024), false, 'pile à l’écart : pas encore');
  });
});
