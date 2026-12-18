import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { construireJournalier, lireZip } from '../src/domain/export/index.ts';
import { lignesTableaux, cellulesLigne } from '../src/domain/import/xmlWord.ts';
import { NBSP as N, blocEnTexte, construireBloc, controler } from '../src/domain/redaction/index.ts';
import { LONGUEUR_LONGUE, decouper, mettreEnForme, paragraphes, typographie } from '../src/domain/redaction/texteLibre.ts';
import type { Eleve } from '../src/domain/types.ts';
import { seance } from './fabrique.ts';

const modele = new Uint8Array(readFileSync(new URL('../public/modeles/Journalier_modele_papier.docx', import.meta.url)));
const eleve: Eleve = { id: 'alpha', nom: 'N\'Diaye', prenom: 'Awa', classe: '3CB', ecole: 'École test', titulaire: 'M. Test', dateNaissance: '2012-05-04', matieres: [] };
const lire = async (o: Uint8Array) => new TextDecoder().decode((await lireZip(o))['word/document.xml']);

/** Remarque fictive telle qu'elle arrive d'un ancien Journalier Word importé : intitulés, tirets, ligne vide. */
const REMARQUE_IMPORTEE = 'Climat de classe : calme.\nFonctionnement observé :\n- se met au travail seul\n- demande de l\'aide à bon escient\n\nSuite : revoir les tables.';
/** Long texte fictif tapé d'un seul bloc, sans retour à la ligne. */
const LONG_BLOC = 'L\'élève arrive en retard et met du temps à s\'installer. Il sort son matériel après plusieurs rappels. '
  + 'La consigne est lue à voix haute avec lui. Il reformule correctement ce qu\'il doit faire. '
  + 'Il commence l\'exercice seul puis bloque sur le deuxième. Avec un schéma, il comprend la démarche. '
  + 'En fin d\'heure il montre des signes de fatigue et demande une pause.';

describe('typographie du texte libre', () => {
  it('espaces autour de la ponctuation, signes doublés, apostrophe', () => {
    assert.equal(typographie('les fractions , addition'), 'les fractions, addition');
    assert.equal(typographie('un support visuel ,ca a aidé'), 'un support visuel, ca a aidé');
    assert.equal(typographie('calcul mental : tables'), `calcul mental${N}: tables`);
    assert.equal(typographie('calcul mental: tables'), `calcul mental${N}: tables`);
    assert.equal(typographie('bravo!! fini..'), `bravo${N}! fini.`);
    assert.equal(typographie('il hésite...'), 'il hésite…');
    assert.equal(typographie('l\'élève'), 'l’élève');
  });
  it('ne touche pas aux heures, adresses, nombres ni références', () => {
    assert.equal(typographie('à 10:30'), 'à 10:30');
    assert.equal(typographie('voir http://exemple.be'), 'voir http://exemple.be');
    assert.equal(typographie('3,5 sur 10'), '3,5 sur 10');
    assert.equal(typographie('p. 42-43'), 'p. 42-43');
  });
});

describe('mise en forme du texte libre', () => {
  it('majuscule en début de phrase et point final', () => {
    assert.equal(mettreEnForme('revoir les fractions. contacter la logopède'), 'Revoir les fractions. Contacter la logopède.');
  });
  it('pas de majuscule après une abréviation ni une initiale', () => {
    assert.equal(mettreEnForme('voir p. 42 et cf. annexe'), 'Voir p. 42 et cf. annexe.');
    assert.equal(mettreEnForme('vu avec M. dupont'), 'Vu avec M. dupont.');
  });
  it('garde les retours à la ligne, retire les lignes vides, fait des puces', () => {
    assert.equal(mettreEnForme('première idée\n\n- un point\n* un autre\ndernière idée'),
      'Première idée.\n• Un point\n• Un autre\nDernière idée.');
  });
  it('un long bloc sans retour est coupé en paragraphes de deux ou trois phrases', () => {
    assert.ok(LONG_BLOC.length > LONGUEUR_LONGUE);
    const morceaux = mettreEnForme(LONG_BLOC).split('\n');
    assert.ok(morceaux.length >= 2, 'le bloc aurait dû être coupé');
    for (const m of morceaux) {
      const nombre = m.split(/(?<=[.!?…]) /).length;
      assert.ok(nombre >= 1 && nombre <= 3, `paragraphe de ${nombre} phrases : ${m}`);
    }
    assert.equal(morceaux.at(-1)?.split(/(?<=[.!?…]) /).length, 2, 'pas de phrase seule en fin de texte');
    assert.equal(morceaux.join(' '), mettreEnForme(LONG_BLOC).replace(/\n/g, ' '), 'aucun mot perdu');
  });
  it('un texte court ne bouge pas ; une longue ligne est coupée même après un intitulé court', () => {
    assert.deepEqual(decouper('Court. Très court.'), ['Court. Très court.']);
    const importe = mettreEnForme(`Remarques :\n${LONG_BLOC}`).split('\n');
    assert.equal(importe[0], `Remarques${N}:`);
    assert.ok(importe.length >= 3, 'le long paragraphe sous l’intitulé aurait dû être coupé');
  });
  it('une abréviation entre parenthèses ne coupe pas la phrase et ne prend pas de majuscule', () => {
    assert.equal(mettreEnForme('exercice fait (p. 42) puis relu (cf. annexe) en classe'), 'Exercice fait (p. 42) puis relu (cf. annexe) en classe.');
    const long = `${'Il lit la consigne (cf. annexe) et la reformule avec ses mots. '.repeat(6)}Fin.`;
    assert.ok(mettreEnForme(long).split('\n').every((l) => !l.startsWith('Annexe')));
    assert.ok(!/\(cf\.\n|\(p\.\n/.test(mettreEnForme(long)));
  });
  it('même saisie, même texte ; une seconde mise en forme ne change plus rien', () => {
    const une = mettreEnForme(REMARQUE_IMPORTEE);
    assert.equal(mettreEnForme(REMARQUE_IMPORTEE), une);
    assert.equal(mettreEnForme(une), une);
  });
});

describe('paragraphes à afficher', () => {
  it('les intitulés connus en début de ligne sont repérés, pas une phrase ordinaire', () => {
    const ps = paragraphes(mettreEnForme(REMARQUE_IMPORTEE));
    assert.deepEqual(ps.map((p) => [p.puce, p.intitule, p.texte]), [
      [false, 'Climat de classe', 'calme.'],
      [false, 'Fonctionnement observé', ''],
      [true, '', 'Se met au travail seul'],
      [true, '', 'Demande de l’aide à bon escient'],
      [false, 'Suite', 'revoir les tables.']
    ]);
    assert.equal(paragraphes(mettreEnForme('Il a dit : bonjour'))[0]?.intitule, '');
    assert.equal(paragraphes(mettreEnForme('évolution depuis la rentrée, nette'))[0]?.intitule, '', 'une phrase n’est pas un intitulé');
    assert.equal(paragraphes('Évolution depuis la séance du 02/10')[0]?.intitule, 'Évolution depuis la séance du 02/10');
  });
});

describe('Journalier : le texte respire', () => {
  it('une remarque de plusieurs lignes n’est plus écrite à la suite, sur une seule ligne', () => {
    const b = construireBloc(seance({ remarque: REMARQUE_IMPORTEE }));
    const remarque = b.ortho.find((o) => o.label === 'Remarque');
    assert.equal(remarque?.texte?.split('\n').length, 5);
    assert.ok(!b.ortho.find((o) => o.label === 'Fonctionnement observé')?.lignes?.some((l) => l.startsWith('Remarque')));
  });
  it('copie du texte : le libellé puis les paragraphes en retrait ; contrôles sans défaut', () => {
    const b = construireBloc(seance({ remarque: REMARQUE_IMPORTEE }));
    const t = blocEnTexte(b);
    assert.ok(t.includes(`Remarque\n  Climat de classe${N}: calme.\n  Fonctionnement observé${N}:\n  • Se met au travail seul`));
    assert.deepEqual(controler(b), []);
  });
  it('les précisions et la suite gardent aussi leurs lignes', () => {
    const b = construireBloc(seance({ precisionAide: 'support visuel\n- schéma au tableau', suite: { ...seance().suite, precision: 'appeler le CPMS\nprévoir un bilan' } }));
    assert.equal(b.ortho.find((o) => o.label === 'Précision sur les aides')?.texte, 'Support visuel.\n• Schéma au tableau');
    assert.match(b.ortho.find((o) => o.label === 'Suite')?.texte ?? '', /favoriser l’autonomie\. Appeler le CPMS\.\nPrévoir un bilan\.$/);
  });
});

describe('Journalier Word : paragraphes, puces, intitulés', () => {
  it('chaque ligne est un paragraphe Word, les tirets sont de vraies puces, les intitulés en gras', async () => {
    const xml = await lire((await construireJournalier(modele, eleve, [seance({ remarque: REMARQUE_IMPORTEE })])).octets);
    const cellule = lignesTableaux(xml).flatMap(cellulesLigne).find((c) => c.paragraphes.some((p) => p.texte.startsWith('Mes observations')));
    const textes = (cellule?.paragraphes ?? []).map((p) => p.texte.replace(/\u00a0/g, ' '));
    const i = textes.indexOf('Remarque');
    assert.ok(i > 0, 'la rubrique Remarque est seule sur sa ligne');
    assert.deepEqual(textes.slice(i + 1, i + 6), ['Climat de classe : calme.', 'Fonctionnement observé :', 'Se met au travail seul', 'Demande de l’aide à bon escient', 'Suite : revoir les tables.']);
    assert.match(xml, /<w:numPr><w:ilvl w:val="0"\/><w:numId w:val="1"\/><\/w:numPr>[\s\S]*?Se met au travail seul/);
    assert.match(xml, /<w:b\/><\/w:rPr><w:t xml:space="preserve">Climat de classe\u00a0: <\/w:t>/);
    assert.ok(!/<w:jc w:val="both"\/>[^]*?Se met au travail seul/.test(xml.slice(xml.indexOf('Remarque'))), 'texte jamais justifié');
  });
  it('les réglages de paragraphe sont dans l’ordre attendu par Word', async () => {
    const xml = await lire((await construireJournalier(modele, eleve, [seance({ remarque: REMARQUE_IMPORTEE })])).octets);
    // Paragraphes écrits par l'export dans la case des observations : style et puce, espacement, retrait, rien d'autre.
    const cellule = xml.slice(xml.lastIndexOf('Mes observations, remarques, besoins'), xml.lastIndexOf('</w:tc>'));
    const nos = [...cellule.matchAll(/<w:p><w:pPr>((?:(?!<\/w:pPr>).)*)<\/w:pPr>/g)].map((m) => m[1] ?? '');
    assert.ok(nos.length > 5);
    for (const p of nos) assert.match(p, /^(<w:pStyle[^>]*\/><w:numPr>.*?<\/w:numPr>)?(<w:spacing[^>]*\/>)?(<w:ind[^>]*\/>)?$/);
  });
  it('version dé-identifiée : un nom avec apostrophe disparaît aussi des lignes et des puces', async () => {
    const remarque = 'Bonne séance.\nN\'Diaye a lu seul.\n- Awa N\'Diaye relit sa phrase';
    const xml = await lire((await construireJournalier(modele, eleve, [seance({ remarque })], { deidentifie: true })).octets);
    const texte = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1] ?? '').join('');
    assert.ok(!/Diaye|Awa/.test(texte), 'un nom est resté dans le document');
    assert.match(texte, /L’élève a lu seul\./);
  });
});
