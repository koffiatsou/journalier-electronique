import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { piaVierge } from '../src/domain/pia/index.ts';
import type { Eleve } from '../src/domain/types.ts';
import { resume } from '../src/features/eleves/textes.ts';
import { creneau, nomBouton } from '../src/features/journalier/textes.ts';
import { anneesProposees } from '../src/features/pia/annees.ts';
import { ongletAuClavier } from '../src/features/pia/enregistrement.ts';
import { rubriquesVisibles } from '../src/features/seance/useRubriques.ts';
import { seance, vide } from './fabrique.ts';

const alpha: Eleve = { id: 'alpha', nom: 'Alpha', prenom: 'Élève', classe: '', ecole: '', titulaire: '', dateNaissance: '', matieres: [] };

describe('PIA : années proposées et clavier', () => {
  it('propose une année d’avance, et garde l’année ouverte même sans séance ni PIA', () => {
    const pias = [piaVierge('alpha', '2025-2026', '2025-09-01T10:00:00.000Z')];
    const annees = anneesProposees([], pias, '2024-2025', '2026-12-08');
    assert.deepEqual(annees, [
      { annee: '2027-2028', nouvelle: true },
      { annee: '2026-2027', nouvelle: false },
      { annee: '2025-2026', nouvelle: false },
      { annee: '2024-2025', nouvelle: true }
    ]);
  });

  it('les flèches tournent en boucle, Début et Fin vont aux bouts, les autres touches ne font rien', () => {
    assert.equal(ongletAuClavier('ArrowRight', 5), 'preparer');
    assert.equal(ongletAuClavier('ArrowLeft', 0), 'amenagements');
    assert.equal(ongletAuClavier('Home', 3), 'preparer');
    assert.equal(ongletAuClavier('End', 3), 'amenagements');
    assert.equal(ongletAuClavier('a', 3), null);
  });
});

describe('séance : rubriques affichées', () => {
  it('masquer la Compétence garde la place d’origine des rubriques suivantes', () => {
    const s = seance({ ...vide, presence: 'present' });
    assert.deepEqual(rubriquesVisibles(s, false).map((r) => r.origine), [0, 1, 2, 3, 4]);
    const sans = rubriquesVisibles(s, true);
    assert.deepEqual(sans.map((r) => r.origine), [0, 2, 3, 4]);
    assert.equal(sans[1]?.court, 'Fonctionnement');
  });
});

describe('textes des listes', () => {
  it('journalier : créneau d’une ou plusieurs périodes, nom complet des boutons', () => {
    assert.equal(creneau(seance({ periodeDebut: '1e H', periodeFin: '1e H' })), '1e H');
    assert.equal(creneau(seance({ periodeDebut: '1e H', periodeFin: '2e H' })), '1e H → 2e H');
    const s = seance({ date: '2026-09-22', matiere: 'Français' });
    assert.equal(nomBouton('Voir', s, alpha), 'Voir la séance du 22/09/2026, Élève Alpha, Français');
    assert.equal(nomBouton('Voir', s, undefined), 'Voir la séance du 22/09/2026, Élève supprimé, Français');
  });

  it('élèves : classe et niveau d’étude lu dans la classe, rien sans classe', () => {
    assert.equal(resume({ ...alpha, classe: '1CB' }), '1CB · Secondaire général');
    assert.equal(resume(alpha), '');
  });
});
