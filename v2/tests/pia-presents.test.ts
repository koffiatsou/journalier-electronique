import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cleDePersonne, fusionnerPresents, modifierIdentite, modifierPv1, personnesDuDossier, piaVierge, reprendrePresents, sourcesDePresents, suggestionsDuDossier
} from '../src/domain/pia/index.ts';
import type { Pia } from '../src/domain/pia/index.ts';

const ANNEE = '2026-2027';
const EQUIPE = ['Agent Fictif, agent du Pôle', 'Mme Exemple, CPMS', 'M. Directeur, direction'];

/** PIA fictif avec une réunion (date et présents) au PV 1. */
function piaAvec(eleveId: string, date: string, presents: string[], modifieLe = '2026-10-01T10:00:00.000Z', annee = ANNEE): Pia {
  const p = modifierPv1(piaVierge(eleveId, annee, modifieLe), 'date', date);
  return { ...p, pv1: { ...p.pv1, presents }, modifieLe };
}

describe('PIA : reprendre les personnes présentes d’un autre élève', () => {
  it('propose d’abord l’élève de la même réunion, puis la plus récente', () => {
    const courant = piaAvec('c', '2026-10-12', []);
    const autres = [
      piaAvec('ancienne', '2026-10-05', EQUIPE, '2026-10-20T10:00:00.000Z'),
      piaAvec('meme', '2026-10-12', EQUIPE, '2026-10-12T09:00:00.000Z'),
      piaAvec('recente', '2026-10-15', EQUIPE)
    ];
    assert.deepEqual(sourcesDePresents(courant, autres, 'pv1').map((s) => s.eleveId), ['meme', 'recente', 'ancienne']);
  });

  it('ignore l’élève lui-même, une autre année et une liste vide', () => {
    const courant = piaAvec('c', '', []);
    const autres = [piaAvec('c', '2026-10-12', EQUIPE), piaAvec('x', '2025-10-12', EQUIPE, undefined, '2025-2026'), piaAvec('vide', '2026-10-12', ['  ', ''])];
    assert.deepEqual(sourcesDePresents(courant, autres, 'pv1'), []);
  });

  it('sans date encore notée : la réunion la plus récente d’abord', () => {
    const courant = piaAvec('c', '', []);
    const autres = [piaAvec('a', '2026-10-05', EQUIPE), piaAvec('b', '2026-10-12', EQUIPE)];
    assert.equal(sourcesDePresents(courant, autres, 'pv1')[0]?.eleveId, 'b');
  });

  it('ajoute sans doublon (même nom, accents et majuscules ignorés) et retire les lignes vides', () => {
    assert.deepEqual(
      fusionnerPresents(['Mme Exemple, CPMS', ''], ['MME EXEMPLE, psychologue', 'Agent Fictif, agent du Pôle']),
      ['Mme Exemple, CPMS', 'Agent Fictif, agent du Pôle']
    );
    assert.equal(cleDePersonne('  Mme  Éloïse ,  titulaire'), 'mme eloise');
  });

  it('reprend dans le bon procès-verbal sans toucher à l’autre', () => {
    const p = reprendrePresents(piaAvec('c', '', ['Parent Fictif, parent']), 'pv1', EQUIPE);
    assert.deepEqual(p.pv1.presents, ['Parent Fictif, parent', ...EQUIPE]);
    assert.deepEqual(p.pv2.presents, []);
    const q = reprendrePresents(p, 'pv2', EQUIPE);
    assert.deepEqual(q.pv2.presents, EQUIPE);
    assert.deepEqual(q.pv1.presents, p.pv1.presents);
  });

  it('propose les personnes du dossier (titulaires, enseignants, responsable) qui manquent encore', () => {
    const pia = modifierIdentite(piaAvec('c', '', ['M. Titulaire, titulaire']), 'responsable', 'Parent Fictif — 0470 00 00 00');
    const eleve = { titulaire: 'M. Titulaire / Mme Seconde', enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Calcul' }, { matiere: 'Français', nom: '' }] };
    assert.deepEqual(personnesDuDossier(eleve, pia), [
      'M. Titulaire, titulaire de classe', 'Mme Seconde, titulaire de classe', 'Mme Calcul, Mathématiques', 'Parent Fictif, responsable de l’élève'
    ]);
    assert.deepEqual(suggestionsDuDossier(eleve, pia, 'pv1'), ['Mme Seconde, titulaire de classe', 'Mme Calcul, Mathématiques', 'Parent Fictif, responsable de l’élève']);
  });

  it('un responsable sans nom lisible n’est pas proposé', () => {
    const pia = modifierIdentite(piaAvec('c', '', []), 'responsable', '0470 00 00 00');
    assert.deepEqual(personnesDuDossier({ titulaire: '', enseignants: [] }, pia), []);
  });
});
