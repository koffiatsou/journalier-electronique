import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creer, dupliquer, erreurRemplacement, libelleCours, occurrences, semaineTypeDepuis } from '../src/domain/agenda/index.ts';
import { preparerBlocs } from '../src/domain/export/journalier.ts';
import { construireBloc } from '../src/domain/redaction/bloc.ts';
import type { Eleve } from '../src/domain/types.ts';
import { seance } from './fabrique.ts';

const remplacee = creer({
  type: 'eleve', eleveId: 'alpha', date: '2026-09-21', debut: 0, fin: 0, matiere: 'Histoire', matierePrevue: 'Mathématiques', motifRemplacement: 'Horaire modifié'
});
const occurrence = () => occurrences([remplacee], '2026-09-21', '2026-09-21')[0]!;
const cours = (extra: Parameters<typeof seance>[0]) => construireBloc(seance({ matiere: 'Histoire', ...extra })).entete.cours;

test('agenda : le cours prévu et son remplaçant sont écrits ensemble', () => {
  assert.equal(libelleCours(remplacee), 'Mathématiques → remplacé par Histoire');
  assert.equal(libelleCours({ matiere: 'Histoire' }), 'Histoire');
  assert.equal(libelleCours({}), '');
});

test('remplacement incomplet ou sans changement : refusé avec une raison', () => {
  assert.equal(erreurRemplacement(' ', 'Histoire'), 'Indiquez le cours prévu.');
  assert.equal(erreurRemplacement('Mathématiques', ''), 'Indiquez le cours qui le remplace.');
  assert.match(erreurRemplacement('Histoire', 'histoire ') ?? '', /le même/);
  assert.equal(erreurRemplacement('Mathématiques', 'Histoire'), undefined);
});

test('dupliquer un cours remplacé : la copie reprend le cours prévu, sans remplacement', () => {
  const copie = dupliquer(occurrence(), '2026-09-28', 0).enregistrer[0]!;
  assert.equal(copie.matiere, 'Mathématiques');
  assert.equal(copie.matierePrevue, undefined);
  assert.equal(copie.motifRemplacement, undefined);
});

test('semaine type : elle garde le cours prévu, pas le remplacement d’un jour', () => {
  const modele = semaineTypeDepuis([occurrence()], '2026-09-21', '2026-09-25');
  assert.deepEqual(modele.elements.map((e) => e.matiere), ['Mathématiques']);
});

test('Journalier : la case « Cours » indique le cours remplacé, avec « professeur absent » le cas échéant', () => {
  assert.equal(cours({ coursRemplace: 'Mathématiques' }), 'Histoire (remplace Mathématiques)');
  assert.equal(cours({ coursRemplace: 'Mathématiques', profAbsent: true }), 'Histoire (remplace Mathématiques, professeur absent)');
  assert.equal(cours({ coursRemplace: 'Histoire' }), 'Histoire');
  assert.equal(cours({ coursRemplace: '  ' }), 'Histoire');
  assert.equal(cours({}), 'Histoire');
});

test('export dé-identifié : un nom saisi dans « Cours remplacé » est masqué', () => {
  const eleve: Eleve = { id: 'alpha', nom: 'Zorglub', prenom: 'Fantasio', classe: '3CB', ecole: '', titulaire: '', dateNaissance: '', matieres: [] };
  const bloc = preparerBlocs([seance({ matiere: 'Histoire', coursRemplace: 'Atelier de Fantasio' })], eleve, true)[0]!;
  assert.doesNotMatch(bloc.entete.cours, /Fantasio/);
});
