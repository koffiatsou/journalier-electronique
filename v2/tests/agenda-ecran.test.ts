import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { creer, ecolesParDefaut, occurrences } from '../src/domain/agenda/index.ts';
import type { Activite, Occurrence } from '../src/domain/agenda/index.ts';
import { decrireCase } from '../src/features/agenda/caseActivite.ts';
import { geometrie } from '../src/features/agenda/geometrie.ts';
import { deplacerFocus, plageAffichee, titrePlage } from '../src/features/agenda/plage.ts';
import { champsDuBrouillon, changementDeLaSaisie, raisonInvalide, saisieDepuis } from '../src/features/agenda/saisieActivite.ts';

const MARDI = '2026-12-08';
const ecole = ecolesParDefaut().ecoles[0]!;

/** L'activité telle que la grille la montre à sa date. */
function occurrenceDe(a: Activite): Occurrence {
  return occurrences([a], a.date, a.date, [])[0]!;
}

describe('agenda : dates affichées', () => {
  it('la semaine va du lundi au vendredi ; sur téléphone elle devient un jour', () => {
    const large = plageAffichee(MARDI, 'semaine', false);
    assert.deepEqual([large.vue, large.du, large.au, large.jours.length], ['semaine', '2026-12-07', '2026-12-11', 5]);
    const etroit = plageAffichee(MARDI, 'semaine', true);
    assert.deepEqual([etroit.vue, etroit.du, etroit.au], ['jour', MARDI, MARDI]);
  });

  it('un samedi montre le lundi suivant en vue Jour', () => {
    assert.equal(plageAffichee('2026-12-12', 'jour', false).jourCourant, '2026-12-14');
  });

  it('le mois couvre des semaines entières et a son titre', () => {
    const mois = plageAffichee(MARDI, 'mois', false);
    assert.deepEqual([mois.du, mois.au], ['2026-11-30', '2027-01-01']);
    assert.match(titrePlage(MARDI, mois), /décembre 2026/i);
  });

  it('les flèches avancent d’un jour, d’une semaine ou d’un mois', () => {
    assert.equal(deplacerFocus(MARDI, 'jour', 1), '2026-12-09');
    assert.equal(deplacerFocus(MARDI, 'semaine', -1), '2026-12-01');
    assert.match(deplacerFocus(MARDI, 'mois', 1), /^2027-01-/);
  });
});

describe('agenda : saisie d’une activité', () => {
  const vierge = saisieDepuis(creer({ type: 'eleve', date: MARDI, debut: 1, fin: 1 }), null);

  it('dit ce qui manque, puis plus rien', () => {
    assert.equal(raisonInvalide(vierge), 'Choisissez d’abord l’élève.');
    assert.equal(raisonInvalide({ ...vierge, nomLibre: 'Zoé' }), undefined);
    assert.equal(raisonInvalide({ ...vierge, type: 'formation' }), 'Indiquez d’abord le titre.');
    assert.equal(raisonInvalide({ ...vierge, type: 'formation', titre: 'Cours', date: '' }), 'Indiquez d’abord le jour.');
  });

  it('une nouvelle activité ne garde que les champs renseignés, sans espaces autour', () => {
    const c = changementDeLaSaisie({ ...vierge, nomLibre: ' Zoé ', matiere: ' ' }, ecole, null, 'occurrence');
    const [a] = c.enregistrer;
    assert.equal(a?.nomLibre, 'Zoé');
    assert.equal('matiere' in a!, false);
    assert.equal('eleveId' in a!, false);
  });

  it('un champ vidé est retiré de l’activité modifiée', () => {
    const avant = creer({ type: 'eleve', date: MARDI, debut: 1, fin: 1, eleveId: 'e1', matiere: 'Français', couleur: 3 });
    const occurrence = occurrenceDe(avant);
    const saisie = saisieDepuis(avant, occurrence);
    const [a] = changementDeLaSaisie({ ...saisie, type: 'formation', titre: 'Cours', matiere: '', couleur: null }, ecole, occurrence, 'occurrence').enregistrer;
    assert.equal(a?.id, avant.id);
    for (const champ of ['eleveId', 'matiere', 'couleur']) assert.equal(champ in a!, false, champ);
  });

  it('le brouillon n’emporte pas un cours remplacé', () => {
    const champs = champsDuBrouillon({ ...vierge, prevu: 'Français', motif: 'Sortie' });
    assert.equal('prevu' in champs || 'motif' in champs, false);
  });
});

describe('agenda : texte d’une case de la grille', () => {
  const periodes = ecole.periodes;
  const contexte = { periodes, geo: geometrie(periodes), ecole: null, nom: 'Élève Alpha', alerte: false };

  it('un cours sur deux périodes dit ses périodes, sa matière et son lieu', () => {
    const o = occurrenceDe(creer({ type: 'eleve', date: MARDI, debut: 1, fin: 2, eleveId: 'e1', matiere: 'Français', lieu: 'B12' }));
    const c = decrireCase(o, { ...contexte, fin: o.fin });
    assert.equal(c.detail, '2e H–3e H · Français · B12');
    assert.match(c.nomAccessible, /^Élève Alpha, mardi 8 décembre.*, 2e H à 3e H$/);
  });

  it('avec plusieurs écoles, l’école passe à côté du cours donné sur un cours remplacé d’une période', () => {
    const o = occurrenceDe(creer({ type: 'eleve', date: MARDI, debut: 1, fin: 1, eleveId: 'e1', matiere: 'Histoire', matierePrevue: 'Français' }));
    const c = decrireCase(o, { ...contexte, ecole, fin: o.fin });
    assert.deepEqual(c.remplace, { donne: 'Histoire', prevu: 'Français' });
    assert.equal(c.ecoleACote, true);
    assert.equal(decrireCase(o, { ...contexte, ecole, fin: 2 }).ecoleACote, false);
  });
});
