import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { IndexReferentiel, enVigueur, entreesDuManuel } from '../src/domain/referentiel/index.ts';
import type { EntreeReferentiel, ManuelBrut } from '../src/domain/referentiel/index.ts';

const officiel = JSON.parse(readFileSync(new URL('../src/data/referentiel/mathematiques.json', import.meta.url), 'utf8')) as EntreeReferentiel[];
const manuel = JSON.parse(readFileSync(new URL('../src/data/referentiel/manuel-croc-math.json', import.meta.url), 'utf8')) as ManuelBrut;
const lignes = entreesDuManuel(manuel);
const index = new IndexReferentiel([...officiel, ...lignes]);
const RENTREE = 2026;
const NOMBRE_PISTES = 4;
const COMPETENCES_PAR_SECTION = 3;
/**
 * Sections dont le titre ressemble à celui d'une autre section d'un autre chapitre : le chapitre voisin passe devant (leurs propres compétences restent proposées).
 * « Axe(s) de symétrie » (chapitre 5) et « Symétrie orthogonale… » (chapitre 2) partagent le mot « symétrie ».
 */
const SECTIONS_VOISINES = new Set(['Axe(s) de symétrie']);

const proposer = (objectif: string, annee: 'S2' | 'S1' | 'S3' = 'S2', forme: 'G' | 'P' = 'G') => index.suggerer({ objectif, annee, forme, rentree: RENTREE }, NOMBRE_PISTES);

describe('manuel : lignes rédigées d’après le chapitrage', () => {
  it('chaque section porte une compétence à chacun des trois niveaux, et chaque chapitre sa compétence', () => {
    for (const annee of manuel.annees) {
      for (const chapitre of annee.chapitres) {
        assert.ok(chapitre.competence.length > 0, chapitre.titre);
        for (const section of chapitre.sections) {
          assert.deepEqual(section.competences.map((c) => c.t), ['s', 'f', 'c'], `${chapitre.titre} / ${section.titre}`);
          assert.ok(section.competences.every((c) => c.a.trim().length > 0), section.titre);
        }
      }
    }
  });
  it('les lignes sont du cadre MAN, toujours en vigueur, avec le manuel et la classe dans leur origine', () => {
    assert.ok(lignes.length > 0);
    assert.ok(lignes.every((l) => l.f === 'MAN' && l.r.startsWith('Croc’Math 2e') && l.sq?.startsWith('Croc’Math 2e · ')));
    assert.equal(lignes.length % COMPETENCES_PAR_SECTION, 0);
    assert.equal(enVigueur(lignes[0]!, undefined), true);
    assert.equal(enVigueur(lignes[0]!, 2030), true);
  });
  it('les pages d’un chapitre se suivent et deux sections d’une même année ne portent pas le même titre', () => {
    for (const annee of manuel.annees) {
      const titres = new Set<string>();
      for (const chapitre of annee.chapitres) {
        const pages = chapitre.sections.map((s) => s.page);
        assert.deepEqual(pages, [...pages].sort((a, b) => a - b), chapitre.titre);
        for (const s of chapitre.sections) {
          assert.ok(!titres.has(s.titre), `titre en double : ${s.titre}`);
          titres.add(s.titre);
        }
      }
    }
  });
});

describe('manuel : un objectif qui reprend un titre du manuel retrouve sa section', () => {
  const sections = manuel.annees[0]!.chapitres.flatMap((c) => c.sections.map((s) => ({ chapitre: c.titre, section: s.titre })));
  it('chaque titre de section de la 2e retrouve au moins une de ses compétences, et son chapitre', () => {
    assert.equal(sections.length, 32);
    for (const { chapitre, section } of sections) {
      const pistes = proposer(section);
      assert.ok(pistes.some((p) => p.entree.i === section), `« ${section} » ne retrouve pas sa section`);
      if (!SECTIONS_VOISINES.has(section)) assert.equal(pistes[0]?.sequence?.titre, `Croc’Math 2e · ${chapitre}`, `« ${section} » : mauvais chapitre`);
    }
  });
  it('PGCD, PPCM et plus grand commun diviseur donnent les trois niveaux du chapitre « Autour de la divisibilité »', () => {
    for (const objectif of ['PGCD', 'PPCM', 'calculer le PGCD de 24 et 36', 'plus petit commun multiple', 'plus grand commun diviseur']) {
      const pistes = proposer(objectif);
      assert.equal(pistes[0]?.sequence?.titre, 'Croc’Math 2e · Autour de la divisibilité', objectif);
      assert.deepEqual(pistes.slice(0, COMPETENCES_PAR_SECTION).map((p) => p.entree.t), ['s', 'f', 'c'], objectif);
    }
  });
  it('le titre du chapitre et sa compétence viennent avec les pistes', () => {
    const sequence = proposer('PGCD')[0]?.sequence;
    assert.equal(sequence?.competence, 'Résoudre des problèmes de divisibilité à l’aide des diviseurs, des multiples, du PGCD et du PPCM');
  });
  it('un objectif vague ne donne toujours aucune piste', () => {
    for (const objectif of ['révisions', 'interro', 'exercices']) assert.equal(proposer(objectif).length, 0, objectif);
  });
  it('les pistes du manuel sont proposées quelle que soit la forme d’enseignement', () => {
    assert.ok(proposer('PGCD', 'S2', 'P').some((p) => p.entree.f === 'MAN'));
  });
  it('un élève d’une autre année garde les pistes du manuel pour un titre précis', () => {
    const pistes = proposer('PGCD', 'S3');
    assert.ok(pistes.some((p) => p.entree.f === 'MAN'));
  });
});
