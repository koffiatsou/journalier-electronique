import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Eleve } from '../src/domain/types.ts';
import { CHAMPS_PARTIE_COMMUNE, elevesPourDuplication, partieCommune, peutDupliquer } from '../src/domain/journalier/index.ts';
import { seance } from './fabrique.ts';

const eleve = (id: string, extra: Partial<Eleve> = {}): Eleve => ({
  id, nom: `Fictif ${id}`, prenom: id, classe: '2C', ecole: 'École d’essai', titulaire: 'M. Titulaire', dateNaissance: '2013-01-01', matieres: ['Mathématiques'], ...extra
});

const source = seance({
  eleveId: 'alpha', date: '2026-12-08', periodeDebut: '3e H', periodeFin: '4e H', matiere: 'Histoire', coursRemplace: 'Mathématiques',
  enseignant: 'Mme Exemple', objectifLecon: 'Situer une période', contenuClasse: 'Ligne du temps', manuel: 'Manuel fictif', pagesManuel: '12-13',
  climat: 'agite', precisionClimat: 'Après la récréation', presence: 'absent_eleve_coteach', profAbsent: true, niveauScolaire: 'S2', forme: 'Général (G)'
});

describe('dupliquer une séance pour un autre élève', () => {
  it('reprend la partie commune de la classe', () => {
    const copie = partieCommune(source, eleve('beta'));
    for (const champ of CHAMPS_PARTIE_COMMUNE) assert.deepEqual(copie[champ], source[champ], champ);
    assert.equal(copie.eleveId, 'beta');
  });

  it('ne reprend rien de propre à l’élève d’origine (partie orthopédagogique, mon objectif, présence)', () => {
    const copie: Record<string, unknown> = { ...partieCommune(source, eleve('beta')) };
    for (const champ of ['id', 'contenuClasse', 'monObjectif', 'observations', 'remarque', 'competences', 'aides', 'situationAide', 'interventions', 'suite', 'presence', 'profAbsent', 'transfert', 'creeLe']) {
      assert.equal(champ in copie, false, champ);
    }
  });

  it('niveau et forme viennent du dossier de l’élève choisi', () => {
    const copie = partieCommune(source, eleve('beta', { niveau: 'S1', filiere: 'professionnel' }));
    assert.equal(copie.niveauScolaire, 'S1');
    assert.equal(copie.forme, 'professionnel');
  });

  it('sans dossier exploitable, niveau et forme de la séance d’origine sont gardés', () => {
    const copie = partieCommune(source, eleve('beta', { classe: '' }));
    assert.equal(copie.niveauScolaire, 'S2');
    assert.equal(copie.forme, 'Général (G)');
  });

  it('un champ absent de la séance d’origine reste absent de la copie', () => {
    const copie = partieCommune(seance({ eleveId: 'alpha' }), eleve('beta'));
    assert.equal('coursRemplace' in copie, false);
    assert.equal('climat' in copie, false);
  });
});

describe('séances qu’on duplique', () => {
  it('seulement une séance tenue (élève présent)', () => {
    assert.equal(peutDupliquer({ presence: 'present' }), true);
    for (const presence of ['absent_eleve', 'absent_eleve_coteach', 'absent_agent', 'cours_suspendu'] as const) {
      assert.equal(peutDupliquer({ presence }), false, presence);
    }
  });
});

describe('élèves proposés pour la copie', () => {
  const eleves = [
    eleve('alpha'), eleve('zeta', { nom: 'Zorro' }), eleve('beta', { nom: 'Bernard' }), eleve('gamma', { classe: '3A' }),
    eleve('delta', { archiveLe: '2026-11-01' }), eleve('epsilon', { ecole: 'Autre école' })
  ];

  it('la même classe d’abord, triée par nom ; les autres ensuite ; jamais l’élève d’origine ni un dossier archivé', () => {
    const choix = elevesPourDuplication(source, eleves);
    assert.deepEqual(choix.memeClasse.map((e) => e.id), ['beta', 'zeta']);
    assert.deepEqual(choix.autres.map((e) => e.id).sort(), ['epsilon', 'gamma']);
  });

  it('élève d’origine introuvable : tous les élèves actifs dans « autres »', () => {
    const choix = elevesPourDuplication(seance({ eleveId: 'inconnu' }), eleves);
    assert.equal(choix.memeClasse.length, 0);
    assert.equal(choix.autres.length, 5);
  });
});
