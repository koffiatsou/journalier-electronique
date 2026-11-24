import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { IndexReferentiel, enVigueur, entreesDuManuel } from '../src/domain/referentiel/index.ts';
import type { Annee, EntreeReferentiel, ManuelBrut } from '../src/domain/referentiel/index.ts';

const officiel = JSON.parse(readFileSync(new URL('../src/data/referentiel/mathematiques.json', import.meta.url), 'utf8')) as EntreeReferentiel[];
const manuel = JSON.parse(readFileSync(new URL('../src/data/referentiel/manuel-croc-math.json', import.meta.url), 'utf8')) as ManuelBrut;
const lignes = entreesDuManuel(manuel);
const index = new IndexReferentiel([...officiel, ...lignes]);
const RENTREE = 2026;
const NOMBRE_PISTES = 4;
const COMPETENCES_PAR_SECTION = 3;
/** Sections lues sur les tables des matières de Plantyn (volume A) : 1re, 2e, 3e, 4e. */
const SECTIONS_PAR_ANNEE: Readonly<Record<string, number>> = { S1: 38, S2: 32, S3: 35, S4: 21 };

const proposer = (objectif: string, annee: Annee = 'S2', forme: 'G' | 'P' = 'G') => index.suggerer({ objectif, annee, forme, rentree: RENTREE }, NOMBRE_PISTES);

describe('manuel : lignes rédigées d’après le chapitrage', () => {
  it('le manuel couvre la 1re, la 2e, la 3e et la 4e, avec le nombre de sections lu sur les tables des matières', () => {
    assert.deepEqual(manuel.annees.map((a) => a.annee), ['S1', 'S2', 'S3', 'S4']);
    for (const annee of manuel.annees) assert.equal(annee.chapitres.flatMap((c) => c.sections).length, SECTIONS_PAR_ANNEE[annee.annee], annee.classe);
  });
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
    assert.ok(lignes.every((l) => l.f === 'MAN' && l.r.startsWith('Croc’Math ') && l.sq?.startsWith(l.r.split(' (')[0] + ' · ')));
    assert.equal(lignes.length % COMPETENCES_PAR_SECTION, 0);
    assert.equal(enVigueur(lignes[0]!, undefined), true);
    assert.equal(enVigueur(lignes[0]!, 2030), true);
  });
  it('les pages d’un chapitre se suivent et deux sections d’une même année ne portent pas le même titre', () => {
    for (const annee of manuel.annees) {
      const titres = new Set<string>();
      for (const chapitre of annee.chapitres) {
        const pages = chapitre.sections.map((s) => s.page);
        assert.deepEqual(pages, [...pages].sort((a, b) => a - b), `${annee.classe} : ${chapitre.titre}`);
        for (const s of chapitre.sections) {
          assert.ok(!titres.has(s.titre), `titre en double : ${s.titre}`);
          titres.add(s.titre);
        }
      }
    }
  });
});

describe('manuel : un objectif qui reprend un titre du manuel retrouve sa section', () => {
  for (const annee of manuel.annees) {
    it(`les titres de section de la ${annee.classe} retrouvent leur section et leur chapitre`, () => {
      for (const chapitre of annee.chapitres) {
        for (const section of chapitre.sections) {
          const pistes = proposer(section.titre, annee.annee);
          assert.ok(pistes.some((p) => p.entree.i === section.titre), `« ${section.titre} » (${annee.classe}) ne retrouve pas sa section`);
          assert.equal(pistes[0]?.sequence?.titre, `Croc’Math ${annee.classe} · ${chapitre.titre}`, `« ${section.titre} » (${annee.classe}) : mauvais chapitre`);
        }
      }
    });
  }
  it('PGCD, PPCM et plus grand commun diviseur donnent les trois niveaux de leur section du chapitre « Autour de la divisibilité »', () => {
    for (const [objectif, section] of [['PGCD', 'Plus Grand Commun Diviseur'], ['PPCM', 'Plus Petit Commun Multiple'], ['calculer le PGCD de 24 et 36', 'Plus Grand Commun Diviseur'], ['plus petit commun multiple', 'Plus Petit Commun Multiple'], ['plus grand commun diviseur', 'Plus Grand Commun Diviseur']] as const) {
      const pistes = proposer(objectif);
      assert.equal(pistes[0]?.sequence?.titre, 'Croc’Math 2e · Autour de la divisibilité', objectif);
      assert.deepEqual(pistes.slice(0, COMPETENCES_PAR_SECTION).map((p) => p.entree.t), ['s', 'f', 'c'], objectif);
      assert.ok(pistes.slice(0, COMPETENCES_PAR_SECTION).every((p) => p.entree.i === section), objectif);
    }
  });
  it('un titre repris prend le pas sur les lignes officielles qui partagent seulement quelques mots (Pythagore en 3e)', () => {
    const pistes = proposer('Le théorème de Pythagore', 'S3');
    assert.equal(pistes[0]?.sequence?.titre, 'Croc’Math 3e · Pythagore et racines');
  });
  it('un même titre dans deux années va à l’année de l’élève (« Vocabulaire » en 3e et en 4e)', () => {
    assert.equal(proposer('Vocabulaire', 'S3')[0]?.sequence?.titre, 'Croc’Math 3e · Valeurs numériques et opérations sur les polynômes');
    assert.equal(proposer('Vocabulaire', 'S4')[0]?.sequence?.titre, 'Croc’Math 4e · Statistique à une variable');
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
