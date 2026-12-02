import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  MANUELS_CONNUS, elevesAvecManuelsDeLaClasse, enseignantDuDossier, fixerManuel, manuelDuDossier, manuelsProposes,
  normaliserEleve, normaliserEnseignants, referenceManuel, reprendreManuels
} from '../src/domain/eleves/index.ts';
import { construireJournalier, lireZip } from '../src/domain/export/index.ts';
import { blocEnTexte, construireBloc } from '../src/domain/redaction/index.ts';
import { placeDeLaPage } from '../src/domain/referentiel/index.ts';
import type { ManuelBrut } from '../src/domain/referentiel/index.ts';
import type { Eleve } from '../src/domain/types.ts';
import { seance } from './fabrique.ts';

const chapitrage = JSON.parse(readFileSync(new URL('../src/data/referentiel/manuel-croc-math.json', import.meta.url), 'utf8')) as ManuelBrut;
const eleve = (id: string, extra: Partial<Eleve> = {}): Eleve => ({
  id, nom: 'Fictif', prenom: id, classe: '2C', ecole: 'École d’essai', titulaire: 'M. Titulaire', dateNaissance: '2013-01-01', matieres: ['Mathématiques', 'Français'], ...extra
});

describe('manuel au dossier de l’élève', () => {
  it('les manuels connus sont les années du chapitrage Croc’Math', () => {
    assert.deepEqual(MANUELS_CONNUS.Mathématiques, chapitrage.annees.map((a) => `${chapitrage.manuel} ${a.classe}`));
    assert.deepEqual(manuelsProposes('mathematiques'), MANUELS_CONNUS.Mathématiques);
    assert.deepEqual(manuelsProposes('Français'), []);
  });

  it('une ligne peut ne porter que le manuel ; le titulaire de classe reste alors le nom repris', () => {
    const lignes = normaliserEnseignants([{ matiere: 'Mathématiques', nom: '', manuel: ' Croc’Math 2e ' }, { matiere: 'Français', nom: '' }]);
    assert.deepEqual(lignes, [{ matiere: 'Mathématiques', nom: '', manuel: 'Croc’Math 2e' }]);
    const e = eleve('a', { enseignants: lignes });
    assert.equal(enseignantDuDossier(e, 'Mathématiques'), 'M. Titulaire');
    assert.equal(manuelDuDossier(e, 'mathématiques'), 'Croc’Math 2e');
    assert.equal(manuelDuDossier(e, 'Français'), '');
  });

  it('un dossier existant (sans manuel) est relu à l’identique', () => {
    const ancien = eleve('a', { enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }] });
    assert.deepEqual(normaliserEleve(ancien).enseignants, [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }]);
    assert.equal(enseignantDuDossier(ancien, 'Mathématiques'), 'Mme Exemple');
  });

  it('« Reprendre les manuels de … » : seuls les élèves de la même classe et de la même école avec un manuel', () => {
    const cible = eleve('a', { enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }] });
    const voisin = eleve('b', { enseignants: [{ matiere: 'Mathématiques', nom: 'M. Autre', manuel: 'Croc’Math 2e' }, { matiere: 'Français', nom: '', manuel: 'Mots en herbe' }] });
    const autreClasse = eleve('c', { classe: '3C', enseignants: [{ matiere: 'Mathématiques', nom: '', manuel: 'Croc’Math 3e' }] });
    const autreEcole = eleve('d', { ecole: 'Autre école', enseignants: [{ matiere: 'Mathématiques', nom: '', manuel: 'Croc’Math 2e' }] });
    const sansManuel = eleve('e', { enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple' }] });
    const archive = eleve('f', { archiveLe: '2026-09-01', enseignants: [{ matiere: 'Mathématiques', nom: '', manuel: 'Croc’Math 2e' }] });
    assert.deepEqual(elevesAvecManuelsDeLaClasse(cible, [cible, voisin, autreClasse, autreEcole, sansManuel, archive]).map((x) => x.id), ['b']);
    assert.deepEqual(reprendreManuels(cible.enseignants ?? [], voisin), [
      { matiere: 'Mathématiques', nom: 'Mme Exemple', manuel: 'Croc’Math 2e' },
      { matiere: 'Français', nom: '', manuel: 'Mots en herbe' }
    ], 'les enseignants ne changent pas ; une matière sans ligne en reçoit une');
  });
});

describe('pages du manuel dans la séance et le Journalier', () => {
  const dossier = eleve('a', { enseignants: [{ matiere: 'Mathématiques', nom: 'Mme Exemple', manuel: 'Croc’Math 2e' }] });

  it('référence : « Croc’Math 2e, p. 42-43 », sans « p. » en double', () => {
    assert.equal(referenceManuel('Croc’Math 2e', '42-43'), 'Croc’Math 2e, p. 42-43');
    assert.equal(referenceManuel('Croc’Math 2e', 'p. 42'), 'Croc’Math 2e, p. 42');
    assert.equal(referenceManuel('Croc’Math 2e', 'pages 12 et 13'), 'Croc’Math 2e, p. 12 et 13');
    assert.equal(referenceManuel('', '42'), 'p. 42');
    assert.equal(referenceManuel('Croc’Math 2e', '  '), '');
  });

  it('à l’enregistrement, le manuel du dossier est noté dans la séance seulement s’il y a des pages', () => {
    assert.equal(fixerManuel(seance({ matiere: 'Mathématiques', pagesManuel: ' 42-43 ' }), dossier).manuel, 'Croc’Math 2e');
    assert.equal(fixerManuel(seance({ matiere: 'Mathématiques', pagesManuel: '42', manuel: 'Croc’Math 1re' }), dossier).manuel, 'Croc’Math 1re', 'le manuel déjà noté ne bouge plus');
    const sansPages = fixerManuel(seance({ matiere: 'Mathématiques', pagesManuel: '', manuel: 'Croc’Math 2e' }), dossier);
    assert.equal('manuel' in sansPages, false);
    assert.equal('pagesManuel' in sansPages, false);
  });

  it('le Journalier écrit la référence après l’objectif de la leçon, ou après le contenu vu en classe', () => {
    const tenue = seance({ objectifLecon: 'Les rotations', manuel: 'Croc’Math 2e', pagesManuel: '51-52' });
    assert.match(blocEnTexte(construireBloc(tenue)), /Les rotations \(Croc’Math 2e, p\. 51-52\)/);
    const coteach = seance({ presence: 'absent_eleve_coteach', contenuClasse: 'Exercices de symétrie', manuel: 'Croc’Math 2e', pagesManuel: '47' });
    assert.match(blocEnTexte(construireBloc(coteach)), /Exercices de symétrie \(Croc’Math 2e, p\. 47\)/);
    assert.doesNotMatch(blocEnTexte(construireBloc(seance({ objectifLecon: 'Les rotations' }))), /Croc/);
  });

  it('le Journalier Word reprend la référence', async () => {
    const modele = new Uint8Array(readFileSync(new URL('../public/modeles/Journalier_modele_papier.docx', import.meta.url)));
    const { octets } = await construireJournalier(modele, dossier, [seance({ objectifLecon: 'Les rotations', manuel: 'Croc’Math 2e', pagesManuel: '51-52' })], false);
    const xml = new TextDecoder().decode((await lireZip(octets))['word/document.xml']);
    assert.match(xml, /Croc’Math 2e, p\. 51-52/);
  });
});

describe('page → section du chapitrage', () => {
  it('retrouve la section qui contient la page, dans la bonne année', () => {
    assert.deepEqual(placeDeLaPage(chapitrage, 'Croc’Math 2e', 9), { chapitre: 'Les puissances', section: 'Puissances de nombres entiers' });
    assert.deepEqual(placeDeLaPage(chapitrage, 'Croc\'Math 2e', 14), { chapitre: 'Les puissances', section: 'Priorités des opérations' }, 'apostrophe droite acceptée');
    assert.equal(placeDeLaPage(chapitrage, 'Croc’Math 2e', 5)?.section, undefined, 'avant la première section : rien');
    assert.equal(placeDeLaPage(chapitrage, 'Croc’Math 2e', 900), null, 'bien après la dernière section : rien');
    assert.equal(placeDeLaPage(chapitrage, 'Croc’Math 6e', 9), null, 'année inconnue');
    assert.equal(placeDeLaPage(chapitrage, 'Mots en herbe', 9), null, 'autre manuel');
  });
});
