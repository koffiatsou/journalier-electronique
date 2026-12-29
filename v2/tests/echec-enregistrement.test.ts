import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { avecSaisiesPerdues, texteVerrouRetenu } from '../src/app/saisiesPerdues.ts';
import { ouvrirCoffre } from '../src/data/depot-chiffre.ts';
import { creerDepotMemoire } from '../src/data/memoire.ts';
import type { Depot } from '../src/data/repository.ts';
import { creerStockageBrutMemoire } from '../src/data/stockage-brut.ts';
import { creer } from '../src/domain/agenda/index.ts';
import { phraseEchec, raisonEchec } from '../src/domain/echec.ts';
import { piaVierge } from '../src/domain/pia/index.ts';
import type { Eleve } from '../src/domain/types.ts';
import { creerMagasin } from '../src/state/store.ts';

const JOUR = '2026-12-29';
const eleve = (id: string): Eleve => ({ id, nom: 'Élève', prenom: id, classe: '', ecole: '', titulaire: '', dateNaissance: '', matieres: [] });
const activite = (titre: string) => creer({ type: 'collaboration', titre, date: JOUR, debut: 0, fin: 0 });
const plein = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');

/** Un vrai coffre (en mémoire) dont on peut faire refuser toute écriture qui touche un identifiant donné. */
async function monterCoffre() {
  const brut = creerStockageBrutMemoire();
  let refuse: string | null = null;
  const verifier = (ids: readonly string[]) => { if (refuse !== null && ids.includes(refuse)) throw plein(); };
  const ouverture = await ouvrirCoffre({
    ...brut,
    ecrire: async (table, rangees) => { verifier(rangees.map((r) => r.id)); await brut.ecrire(table, rangees); },
    supprimer: async (table, ids) => { verifier(ids); await brut.supprimer(table, ids); },
    changer: async (table, rangees, ids) => { verifier([...rangees.map((r) => r.id), ...ids]); await brut.changer(table, rangees, ids); }
  }, 'c0123456789abcdef');
  assert.ok(ouverture.ok);
  const magasin = creerMagasin(ouverture.depot);
  await magasin.charger();
  return { brut, magasin, refuser: (id: string | null) => { refuse = id; } };
}

/** Dépôt en mémoire qui refuse les PIA et les réglages tant qu'on le lui demande. */
function monterDepotRefusant() {
  const depot = creerDepotMemoire();
  let refuse = true;
  const siAccepte = <T,>(ecrire: (x: T) => Promise<void>) => async (x: T) => { if (refuse) throw plein(); await ecrire(x); };
  const refusant: Depot = { ...depot, enregistrerPia: siAccepte(depot.enregistrerPia), enregistrerReglage: siAccepte(depot.enregistrerReglage) };
  return { magasin: creerMagasin(refusant), accepter: () => { refuse = false; } };
}

describe('raison d’un échec, en mots simples', () => {
  it('traduit le stockage plein et garde les autres messages, sans double point', () => {
    assert.equal(raisonEchec(plein()), 'l’espace de stockage de cet appareil est plein');
    assert.equal(raisonEchec(new Error('Base bloquée.')), 'Base bloquée');
    assert.equal(raisonEchec(undefined), 'erreur inconnue');
    assert.equal(phraseEchec('La séance n’est pas enregistrée', new Error('Base bloquée.')), 'La séance n’est pas enregistrée : Base bloquée.');
  });
});

describe('écritures groupées : tout, ou rien', () => {
  it('un changement d’agenda refusé en cours de route ne laisse rien dans la base ni à l’écran', async () => {
    const { brut, magasin, refuser } = await monterCoffre();
    const [ancienne, premiere, seconde] = [activite('Ancienne'), activite('Première'), activite('Seconde')];
    await magasin.changerAgenda({ enregistrer: [ancienne], supprimer: [] });
    refuser(seconde.id);
    await assert.rejects(magasin.changerAgenda({ enregistrer: [premiere, seconde], supprimer: [ancienne.id] }));
    assert.deepEqual(brut.rangees('activites').map((r) => r.id), [ancienne.id]);
    assert.deepEqual(magasin.lire().activites.map((a) => a.id), [ancienne.id]);
    refuser(null);
    await magasin.changerAgenda({ enregistrer: [premiere, seconde], supprimer: [ancienne.id] });
    assert.deepEqual(brut.rangees('activites').map((r) => r.id).sort(), [premiere.id, seconde.id].sort());
  });

  it('un passage d’année refusé pour un dossier n’en change aucun', async () => {
    const { brut, magasin, refuser } = await monterCoffre();
    refuser('b');
    await assert.rejects(magasin.ajouterEleves([eleve('a'), eleve('b')]));
    assert.equal(brut.rangees('eleves').length, 0);
    assert.equal(magasin.lire().eleves.length, 0);
  });
});

describe('saisies que l’appareil refuse d’écrire', () => {
  it('le magasin les nomme, puis n’en signale plus aucune une fois écrites', async () => {
    const { magasin, accepter } = monterDepotRefusant();
    magasin.enregistrerPia(piaVierge('a', '2026-2027', `${JOUR}T10:00:00.000Z`));
    magasin.enregistrerBrouillonEleve(eleve('nouveau'));
    await magasin.viderEnregistrements();
    assert.deepEqual(magasin.saisiesNonEcrites(), ['le PIA', 'la fiche du nouvel élève']);
    accepter();
    await magasin.viderEnregistrements();
    assert.deepEqual(magasin.saisiesNonEcrites(), []);
  });

  it('un brouillon à effacer n’est pas une saisie perdue', async () => {
    const { magasin } = monterDepotRefusant();
    magasin.enregistrerBrouillonEleve(eleve('nouveau'));
    await magasin.effacerBrouillonEleve();
    assert.deepEqual(magasin.saisiesNonEcrites(), []);
  });

  it('supprimer l’élève retire l’échec de son PIA', async () => {
    const { magasin } = monterDepotRefusant();
    magasin.enregistrerPia(piaVierge('a', '2026-2027', `${JOUR}T10:00:00.000Z`));
    await magasin.viderEnregistrements();
    assert.equal(magasin.lire().statutPia.etat, 'erreur');
    await magasin.supprimerEleve('a');
    assert.equal(magasin.lire().statutPia.etat, 'repos');
    assert.deepEqual(magasin.saisiesNonEcrites(), []);
  });

  it('l’écran verrouillé dit ce qui est perdu, sinon garde son message habituel', () => {
    assert.equal(avecSaisiesPerdues(undefined, []), null);
    assert.deepEqual(avecSaisiesPerdues('Verrouillé.', []), { genre: 'info', texte: 'Verrouillé.' });
    const perte = avecSaisiesPerdues('Verrouillé.', ['le PIA']);
    assert.equal(perte?.genre, 'erreur');
    assert.match(perte?.texte ?? '', /^Verrouillé\. .*perdues : le PIA\.$/);
    assert.match(texteVerrouRetenu(['le PIA']), /n’est pas verrouillé.*le PIA/);
  });
});
