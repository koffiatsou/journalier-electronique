import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { construireJournalier, ecrireZip, lireZip } from '../src/domain/export/index.ts';
import {
  INTERVENTION_PAR_DEFAUT, casseDeNom, dejaImportee, eleveCorrespondant, eleveDepuisIdentite, lireDate,
  lireJournalierWord, lireJournalierXml, presenceDevinee, seanceDepuisBloc, texteCachePourPresence
} from '../src/domain/import/index.ts';
import type { BlocLu } from '../src/domain/import/index.ts';
import { estSurligne, texteParagraphe } from '../src/domain/import/xmlWord.ts';
import type { Eleve } from '../src/domain/types.ts';
import { creerDepotMemoire } from '../src/data/memoire.ts';
import { blocEnTexte, construireBloc } from '../src/domain/redaction/index.ts';
import { enregistrerImport } from '../src/features/journalier/enregistrerImport.ts';
import { creerMagasin } from '../src/state/store.ts';
import { seance } from './fabrique.ts';

const modele = new Uint8Array(readFileSync(new URL('../public/modeles/Journalier_modele_papier.docx', import.meta.url)));
const eleve: Eleve = { id: 'alpha', nom: 'Dupont', prenom: 'Léa', classe: '3CB', ecole: 'École test', titulaire: 'M. Test', dateNaissance: '2012-05-04', matieres: [] };

/* Petit Word « rempli à la main » sur la forme du modèle papier (données fictives). */
const NBSP = ' ';
const r = (t: string, surligne = false): string => `<w:r>${surligne ? '<w:rPr><w:highlight w:val="yellow"/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const p = (...runs: string[]): string => `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${runs.join('')}</w:p>`;
const tc = (...paras: string[]): string => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="E2EFD9"/></w:tcPr>${paras.join('')}</w:tc>`;
const tr = (...cells: string[]): string => `<w:tr w:rsidR="00AB">${cells.join('')}</w:tr>`;
const tbl = (...rows: string[]): string => `<w:tbl><w:tblPr/>${rows.join('')}</w:tbl>`;
const LISTE = ['Aide individuelle', 'Aide au groupe classe', 'Ateliers', 'Travail en sous-groupes', 'Groupe de besoins', 'Cointervention', 'Coenseignement', `Autre${NBSP}: ………………..`];

interface BlocMain { date: string; cours?: string; objectif: string; monObjectif: string; surlignees?: string[]; liste?: string[]; observations: string[] }
function blocMain(b: BlocMain): string {
  const liste = b.liste ?? LISTE;
  return tbl(
    tr(tc(p(r('Partie pédagogique')))),
    tr(tc(p(r(`Date${NBSP}: `), r(b.date))), tc(p(r(`Cours${NBSP}: ${b.cours ?? ''}`))), tc(p(r(`Titulaire${NBSP}: `)))),
    tr(
      tc(p(r(`Objectif de la leçon${NBSP}: `)), p(), p(r(b.objectif))),
      tc(p(r(`Mon objectif${NBSP}: `)), p(r(b.monObjectif))),
      tc(p(r(`Mon intervention${NBSP}:`)), ...liste.map((l) => p(r(l, (b.surlignees ?? []).includes(l)))))
    ),
    tr(tc(p(r('Partie orthopédagogique')))),
    tr(tc(p(r(`Mes observations, remarques, besoins,…${NBSP}: `)), ...b.observations.map((o) => p(r(o)))))
  );
}
const identiteMain = tbl(
  tr(tc(p(r('Nom de l’enfant :'))), tc(p(r('MARTIN'))), tc(p())),
  tr(tc(p(r('Prénom :'))), tc(p(r('ZOÉ'))), tc(p())),
  tr(tc(p(r('Date de naissance :'))), tc(p(r('3/2/2013'))), tc(p())),
  tr(tc(p(r('Classe :'))), tc(p(r('2C'))), tc(p())),
  tr(tc(p(r('Titulaire :'))), tc(p())),
  tr(tc(p(r('Ecole coopérante :'))), tc(p(r('Athénée fictif'))))
);
const docMain = (...blocs: string[]): string => `<?xml version="1.0"?><w:document><w:body>${identiteMain}<w:p/>${blocs.join('<w:p/>')}</w:body></w:document>`;

const vide = (): BlocLu => ({ numero: 1, dateTexte: '', date: null, cours: '', titulaire: '', objectifLecon: '', contenuClasse: '', monObjectif: '', interventions: [], interventionParDefaut: true, observations: '', presenceEcrite: null });

describe('import d’un Journalier Word : lecture du XML', () => {
  it('texte d’un paragraphe : entités, retours à la ligne, tabulations ; jamais les taquets de tabulation', () => {
    const x = '<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr><w:r><w:t>a &amp; b &#233;</w:t><w:br/><w:t>c</w:t><w:tab/><w:t>d</w:t></w:r></w:p>';
    assert.equal(texteParagraphe(x), 'a & b é\nc d');
  });
  it('surlignage : couleur reconnue, « none », blanc et « auto » ignorés', () => {
    assert.equal(estSurligne('<w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr></w:r>'), true);
    assert.equal(estSurligne('<w:r><w:rPr><w:shd w:val="clear" w:color="auto" w:fill="FFFF00"/></w:rPr></w:r>'), true);
    assert.equal(estSurligne('<w:r><w:rPr><w:highlight w:val="none"/><w:shd w:fill="auto"/></w:rPr></w:r>'), false);
    assert.equal(estSurligne('<w:r><w:rPr><w:shd w:val="clear" w:fill="FFFFFF"/></w:rPr></w:r>'), false);
  });
  it('dates écrites à la belge ; date impossible refusée', () => {
    assert.equal(lireDate('12/10/2025'), '2025-10-12');
    assert.equal(lireDate('lundi 6.10.25'), '2025-10-06');
    assert.equal(lireDate('2-3-2026'), '2026-03-02');
    assert.equal(lireDate('31/02/2026'), null);
    assert.equal(lireDate(''), null);
    assert.equal(lireDate('12/10'), null);
  });
});

describe('import d’un Journalier Word rempli à la main', () => {
  const xml = docMain(
    blocMain({ date: '06/10/2025', cours: 'Mathématiques', objectif: 'Les fractions', monObjectif: 'Vérifier la consigne', surlignees: ['Aide au groupe classe', 'Cointervention'], observations: ['Bonne participation.', 'Besoin d’un support visuel.'] }),
    blocMain({ date: '13/10/2025', objectif: 'Lecture', monObjectif: 'Reformuler', observations: ['Fatiguée.'] }),
    blocMain({ date: '', objectif: 'PROF ABSENT', monObjectif: '', observations: [] }),
    blocMain({ date: '', objectif: '', monObjectif: '', observations: [] })
  );
  const lu = lireJournalierXml(xml);

  it('identité de l’élève, date de naissance lue', () => {
    assert.deepEqual(lu.identite, { nom: 'MARTIN', prenom: 'ZOÉ', dateNaissance: '2013-02-03', classe: '2C', titulaire: '', ecole: 'Athénée fictif' });
  });
  it('un bloc par séance ; le bloc vide du modèle est ignoré', () => {
    assert.equal(lu.blocs.length, 3);
    assert.deepEqual(lu.blocs.map((b) => b.numero), [1, 2, 3]);
  });
  it('chaque case est lue par son libellé', () => {
    const [b] = lu.blocs;
    assert.equal(b?.date, '2025-10-06');
    assert.equal(b?.cours, 'Mathématiques');
    assert.equal(b?.objectifLecon, 'Les fractions');
    assert.equal(b?.monObjectif, 'Vérifier la consigne');
    assert.equal(b?.observations, 'Bonne participation.\nBesoin d’un support visuel.');
  });
  it('interventions surlignées, traduites quand le mot de l’application est sûr', () => {
    assert.deepEqual(lu.blocs[0]?.interventions, ['Accompagnement collectif (en classe)', 'Co-intervention']);
    assert.equal(lu.blocs[0]?.interventionParDefaut, false);
  });
  it('rien de surligné et liste intacte : intervention par défaut, signalée', () => {
    assert.deepEqual(lu.blocs[1]?.interventions, [INTERVENTION_PAR_DEFAUT]);
    assert.equal(lu.blocs[1]?.interventionParDefaut, true);
  });
  it('date absente : gardée vide pour que l’agent la complète', () => {
    assert.equal(lu.blocs[2]?.date, null);
  });
  it('liste raccourcie à la main : les lignes restantes, « Autre » précisé compris', () => {
    const l = lireJournalierXml(docMain(blocMain({ date: '1/9/2025', objectif: 'x', monObjectif: '', observations: [], liste: ['Aide individuelle', `Autre${NBSP}: tutorat`] })));
    assert.deepEqual(l.blocs[0]?.interventions, ['Aide individuelle', 'tutorat']);
  });
  it('texte supprimé en suivi des modifications : ignoré', () => {
    const l = lireJournalierXml(docMain(blocMain({ date: '1/9/2025', objectif: 'Garder<w:del><w:r><w:delText>Retiré</w:delText></w:r></w:del>', monObjectif: '', observations: [] })));
    assert.equal(l.blocs[0]?.objectifLecon, 'Garder');
  });
  it('marque de suppression sans contenu (`<w:del …/>`) : le texte qui suit est gardé', () => {
    const l = lireJournalierXml(docMain(blocMain({ date: '1/9/2025', objectif: '<w:del w:id="3" w:author="x"/>Gardé', monObjectif: 'Aussi gardé', observations: ['Toujours là.'] })));
    assert.equal(l.blocs[0]?.objectifLecon, 'Gardé');
    assert.equal(l.blocs[0]?.monObjectif, 'Aussi gardé');
    assert.equal(l.blocs[0]?.observations, 'Toujours là.');
  });
  it('« / » seul ne compte pas comme du contenu', () => {
    const l = lireJournalierXml(docMain(blocMain({ date: '1/9/2025', objectif: '/', monObjectif: '/', observations: ['/'] })));
    assert.equal(l.blocs[0]?.objectifLecon, '');
    assert.equal(l.blocs[0]?.observations, '');
  });
});

describe('import : fichier .docx', () => {
  it('le modèle vierge ne contient aucune séance : refusé avec une explication', async () => {
    await assert.rejects(lireJournalierWord(modele), /Aucune séance trouvée/);
  });
  it('un fichier qui n’est pas un Word : refusé', async () => {
    await assert.rejects(lireJournalierWord(new TextEncoder().encode('pas un zip')), /invalide/);
  });
  it('un Word sans document : refusé', async () => {
    await assert.rejects(lireJournalierWord(ecrireZip({ 'a.txt': new Uint8Array([1]) })), /pas un document Word/);
  });
  it('relit le Journalier exporté par l’application (aller-retour)', async () => {
    const seances = [
      seance({ date: '2026-09-22', interventions: ['Accompagnement individuel', 'Co-enseignement'], contenuClasse: 'Chapitre 3' }),
      seance({ date: '2026-10-06', matiere: 'Français', objectifLecon: 'Lire un récit', monObjectif: 'Repérer les personnages', interventions: ['Atelier groupe classe'] })
    ];
    const { octets } = await construireJournalier(modele, eleve, seances);
    const lu = await lireJournalierWord(octets);
    assert.deepEqual(lu.identite, { nom: 'Dupont', prenom: 'Léa', dateNaissance: '2012-05-04', classe: '3CB', titulaire: 'M. Test', ecole: 'École test' });
    assert.equal(lu.blocs.length, 2);
    const [a, b] = lu.blocs;
    assert.equal(a?.date, '2026-09-22');
    assert.equal(a?.cours, 'Mathématiques');
    assert.equal(a?.titulaire, 'M. Test');
    assert.equal(a?.objectifLecon, 'Résoudre un problème additif');
    assert.equal(a?.contenuClasse, 'Chapitre 3');
    assert.equal(a?.monObjectif, 'Aider à identifier les données utiles');
    assert.deepEqual(a?.interventions, ['Accompagnement individuel', 'Co-enseignement']);
    assert.match(a?.observations ?? '', /Se fatigue en fin de période/);
    assert.equal(b?.cours, 'Français');
    assert.deepEqual(b?.interventions, ['Atelier groupe classe']);
  });
  it('relit les séances non tenues exportées par l’application (présence, motif ignoré)', async () => {
    const seances = [
      seance({ date: '2026-09-01', presence: 'absent_eleve', motifAbsenceEleve: 'maladie' }),
      seance({ date: '2026-09-02', presence: 'absent_prof' }),
      seance({ date: '2026-09-03', presence: 'cours_suspendu', motifSuspension: 'conseil_classe' }),
      seance({ date: '2026-09-04', presence: 'absent_eleve_coteach', contenuClasse: 'Les fractions' }),
      seance({ date: '2026-09-05' })
    ];
    const { octets } = await construireJournalier(modele, eleve, seances);
    const lu = await lireJournalierWord(octets);
    assert.deepEqual(lu.blocs.map((b) => [b.date, presenceDevinee(b)]), [
      ['2026-09-01', 'absent_eleve'], ['2026-09-02', 'absent_prof'], ['2026-09-03', 'cours_suspendu'], ['2026-09-04', 'absent_eleve_coteach'], ['2026-09-05', 'present']
    ]);
    assert.equal(lu.blocs[0]?.observations, '');
    assert.equal(lu.blocs[3]?.contenuClasse, 'Les fractions');
    assert.equal(lu.blocs[3]?.observations, '');
  });
  it('le document lu par l’export est bien celui du zip (pas de texte en double)', async () => {
    const { octets } = await construireJournalier(modele, eleve, [seance({ objectifLecon: 'Unique' })]);
    const xml = new TextDecoder().decode((await lireZip(octets))['word/document.xml']);
    assert.equal(lireJournalierXml(xml).blocs.filter((b) => b.objectifLecon === 'Unique').length, 1);
  });
});

describe('import : préparation des séances', () => {
  it('présence devinée d’après le texte, jamais d’après un mot dans une phrase', () => {
    assert.equal(presenceDevinee({ ...vide(), objectifLecon: 'PROF ABSENT' }), 'absent_prof');
    assert.equal(presenceDevinee({ ...vide(), objectifLecon: 'Élève absente' }), 'absent_eleve');
    assert.equal(presenceDevinee({ ...vide(), observations: 'ABSENT' }), 'absent_eleve');
    assert.equal(presenceDevinee({ ...vide(), observations: 'Était absent la semaine passée, rattrapage.' }), 'present');
  });
  it('« ABSENT » dans une case mais des observations ailleurs : la séance est gardée, rien n’est caché', () => {
    const b = { ...vide(), objectifLecon: 'ABSENT', observations: 'A rattrapé la leçon avec moi.' };
    assert.equal(presenceDevinee(b), 'present');
    assert.equal(texteCachePourPresence(b, 'absent_eleve'), true);
    assert.equal(texteCachePourPresence({ ...vide(), objectifLecon: 'ABSENT' }, 'absent_eleve'), false);
    assert.equal(texteCachePourPresence({ ...vide(), objectifLecon: 'Les fractions' }, 'absent_eleve_coteach'), false);
  });
  it('élève retrouvé par nom et prénom (sans accents ni majuscules), départagé par la date de naissance', () => {
    const autre: Eleve = { ...eleve, id: 'beta', dateNaissance: '2011-01-01' };
    assert.equal(eleveCorrespondant({ nom: 'DUPONT', prenom: 'lea', dateNaissance: '2012-05-04', classe: '', titulaire: '', ecole: '' }, [autre, eleve])?.id, 'alpha');
    assert.equal(eleveCorrespondant({ nom: 'Dupont', prenom: 'Léa', dateNaissance: '', classe: '', titulaire: '', ecole: '' }, [eleve])?.id, 'alpha');
    assert.equal(eleveCorrespondant({ nom: 'Durand', prenom: 'Léa', dateNaissance: '', classe: '', titulaire: '', ecole: '' }, [eleve]), undefined);
  });
  it('nouveau dossier : noms remis en casse normale', () => {
    assert.equal(casseDeNom('MARTIN-DE LA RUE'), 'Martin-De La Rue');
    const e = eleveDepuisIdentite({ nom: 'MARTIN', prenom: 'ZOÉ', dateNaissance: '2013-02-03', classe: '2C', titulaire: '', ecole: 'Athénée fictif' }, 'n1');
    assert.deepEqual(e, { id: 'n1', nom: 'Martin', prenom: 'Zoé', classe: '2C', ecole: 'Athénée fictif', titulaire: '', dateNaissance: '2013-02-03', matieres: [] });
  });
  const bloc: BlocLu = { ...vide(), date: '2025-10-06', dateTexte: '06/10/2025', objectifLecon: 'Les fractions', monObjectif: 'Vérifier', interventions: ['Co-intervention'], observations: 'Bonne participation.', titulaire: 'Mme Exemple' };
  const options = { eleveId: 'alpha', id: 'w1', coursParDefaut: 'Mathématiques', maintenant: '2026-12-03T10:00:00.000Z' };
  it('séance créée : observations dans la remarque, cours par défaut, créneau vide', () => {
    const s = seanceDepuisBloc(bloc, { date: '2025-10-06', presence: 'present' }, options);
    assert.equal(s.remarque, 'Bonne participation.');
    assert.equal(s.matiere, 'Mathématiques');
    assert.equal(s.periodeDebut, '');
    assert.equal(s.enseignant, 'Mme Exemple');
    assert.deepEqual(s.interventions, ['Co-intervention']);
    assert.deepEqual(s.observations, []);
  });
  it('le cours écrit dans le Word passe avant le cours par défaut ; une absence n’a pas d’intervention', () => {
    const s = seanceDepuisBloc({ ...bloc, cours: 'Sciences' }, { date: '2025-10-06', presence: 'absent_eleve' }, options);
    assert.equal(s.matiere, 'Sciences');
    assert.deepEqual(s.interventions, []);
  });
  it('export dé-identifié : le nom écrit dans les observations importées est retiré', async () => {
    const s = seanceDepuisBloc({ ...bloc, observations: 'Léa Dupont a bien travaillé avec Léa.' }, { date: '2025-10-06', presence: 'present' }, options);
    const { octets } = await construireJournalier(modele, eleve, [s], true);
    const xml = new TextDecoder().decode((await lireZip(octets))['word/document.xml']);
    assert.match(xml, /a bien travaillé/);
    assert.doesNotMatch(xml, /Dupont|Léa|Mme Exemple/);
  });
  it('déjà importée : même élève, même jour, mêmes textes (accents et majuscules ignorés)', () => {
    const existante = seanceDepuisBloc(bloc, { date: '2025-10-06', presence: 'present' }, options);
    assert.equal(dejaImportee([existante], 'alpha', '2025-10-06', { ...bloc, objectifLecon: 'LES FRACTIONS' })?.id, 'w1');
    assert.equal(dejaImportee([existante], 'alpha', '2025-10-07', bloc), undefined);
    assert.equal(dejaImportee([existante], 'beta', '2025-10-06', bloc), undefined);
  });
});

describe('import : enregistrement', () => {
  const lu = lireJournalierXml(docMain(
    blocMain({ date: '06/10/2025', objectif: 'Les fractions', monObjectif: 'Vérifier la consigne', surlignees: ['Aide individuelle'], observations: ['Participe.'] }),
    blocMain({ date: '13/10/2025', objectif: 'Lecture', monObjectif: '', observations: ['Fatigué.'] })
  ));
  const demande = (eleveId: string) => ({
    identite: lu.identite, eleveId, nom: 'Martin', prenom: 'Zoé', coursParDefaut: 'Mathématiques',
    seances: lu.blocs.map((b) => ({ bloc: b, choix: { date: b.date!, presence: 'present' as const } }))
  });
  const fabrique = () => { let n = 0; return { nouvelId: () => `id${++n}`, maintenant: '2026-12-03T10:00:00.000Z' }; };

  it('nouvel élève : dossier créé, séances rattachées, lisibles par le Journalier', async () => {
    const magasin = creerMagasin(creerDepotMemoire());
    await magasin.charger();
    const r = await enregistrerImport(magasin, demande(''), fabrique());
    const etat = magasin.lire();
    assert.equal(r.nombre, 2);
    assert.deepEqual(etat.eleves.map((e) => [e.id, e.prenom, e.nom, e.classe]), [[r.eleveId, 'Zoé', 'Martin', '2C']]);
    assert.equal(etat.seances.length, 2);
    assert.ok(etat.seances.every((s) => s.eleveId === r.eleveId && s.matiere === 'Mathématiques'));
    const texte = blocEnTexte(construireBloc(etat.seances.find((s) => s.date === '2025-10-06')!, { titulaire: '' }));
    assert.match(texte, /Les fractions/);
    assert.match(texte, /Aide individuelle/);
    assert.match(texte, /Remarque.*Participe\./);
  });
  it('élève existant : rien n’est remplacé dans son dossier, les séances s’ajoutent ; un second import est écarté', async () => {
    const magasin = creerMagasin(creerDepotMemoire());
    await magasin.charger();
    const existant: Eleve = { ...eleve, id: 'zoe', nom: 'Martin', prenom: 'Zoé', classe: '3C', ecole: 'Autre école' };
    const ancienne = seance({ eleveId: 'zoe', date: '2025-09-01' });
    await magasin.ajouterEleves([existant]);
    await magasin.enregistrerSeance(ancienne);
    await enregistrerImport(magasin, demande('zoe'), fabrique());
    const etat = magasin.lire();
    assert.equal(etat.eleves.length, 1);
    assert.equal(etat.eleves[0]?.classe, '3C');
    assert.equal(etat.seances.length, 3);
    assert.ok(lu.blocs.every((b) => dejaImportee(etat.seances, 'zoe', b.date!, b)));
  });
});
