import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLE_DERNIERE_ACTIVITE,
  creerSurveillanceInactivite,
  inactiviteDepassee,
  lireDerniereActivite,
  noterDerniereActivite,
  oublierDerniereActivite
} from '../src/app/inactivite.ts';
import type { Horloge } from '../src/app/inactivite.ts';
import type { Stockage } from '../src/synchro/connexion.ts';

const DELAI = 15 * 60 * 1000;
const PREAVIS = 60 * 1000;
const SECONDE = 1000;

/** Horloge simulée : le temps n'avance que sur demande ; `dormir` avance sans réveiller les minuteurs (veille). */
function horlogeSimulee() {
  let maintenant = 0;
  let suivant = 0;
  const minuteurs = new Map<number, { quand: number; action: () => void }>();
  const horloge: Horloge = {
    maintenant: () => maintenant,
    planifier: (action, delaiMs) => {
      suivant += 1;
      minuteurs.set(suivant, { quand: maintenant + delaiMs, action });
      return suivant;
    },
    annuler: (id) => { minuteurs.delete(id as number); }
  };
  const avancer = (ms: number): void => {
    const fin = maintenant + ms;
    for (;;) {
      const dus = [...minuteurs.entries()].filter(([, m]) => m.quand <= fin).sort((a, b) => a[1].quand - b[1].quand);
      const premier = dus[0];
      if (!premier) break;
      minuteurs.delete(premier[0]);
      maintenant = premier[1].quand;
      premier[1].action();
    }
    maintenant = fin;
  };
  const dormir = (ms: number): void => { maintenant += ms; };
  return { horloge, avancer, dormir, enAttente: () => minuteurs.size };
}

function surveiller() {
  const h = horlogeSimulee();
  const journal: string[] = [];
  const surveillance = creerSurveillanceInactivite({
    horloge: h.horloge,
    delaiMs: DELAI,
    preavisMs: PREAVIS,
    surPreavis: () => journal.push('preavis'),
    surReprise: () => journal.push('reprise'),
    surExpiration: () => journal.push('verrou')
  });
  return { ...h, journal, surveillance };
}

function stockageMemoire(): Stockage & { valeurs: Map<string, string> } {
  const valeurs = new Map<string, string>();
  return {
    valeurs,
    getItem: (k) => valeurs.get(k) ?? null,
    setItem: (k, v) => { valeurs.set(k, v); },
    removeItem: (k) => { valeurs.delete(k); }
  };
}

describe('Verrouillage automatique', () => {
  it('avertit une minute avant, puis verrouille une seule fois après 15 minutes sans geste', () => {
    const s = surveiller();
    s.avancer(DELAI - PREAVIS - SECONDE);
    assert.deepEqual(s.journal, []);
    s.avancer(SECONDE);
    assert.deepEqual(s.journal, ['preavis']);
    s.avancer(PREAVIS - SECONDE);
    assert.deepEqual(s.journal, ['preavis']);
    s.avancer(SECONDE);
    assert.deepEqual(s.journal, ['preavis', 'verrou']);
    s.avancer(DELAI * 2);
    assert.deepEqual(s.journal, ['preavis', 'verrou']);
    assert.equal(s.enAttente(), 0);
  });

  it('un geste repousse le verrouillage de 15 minutes à partir de ce geste', () => {
    const s = surveiller();
    s.avancer(10 * 60 * SECONDE);
    s.surveillance.signalerActivite();
    s.avancer(DELAI - PREAVIS - SECONDE);
    assert.deepEqual(s.journal, []);
    s.avancer(PREAVIS + SECONDE);
    assert.deepEqual(s.journal, ['preavis', 'verrou']);
  });

  it('un geste pendant le préavis retire l’avertissement et repart pour 15 minutes', () => {
    const s = surveiller();
    s.avancer(DELAI - 30 * SECONDE);
    s.surveillance.signalerActivite();
    assert.deepEqual(s.journal, ['preavis', 'reprise']);
    s.avancer(DELAI - PREAVIS - SECONDE);
    assert.deepEqual(s.journal, ['preavis', 'reprise']);
    s.avancer(DELAI);
    assert.deepEqual(s.journal, ['preavis', 'reprise', 'preavis', 'verrou']);
  });

  it('après une veille (minuteurs endormis), la vérification au retour verrouille aussitôt', () => {
    const s = surveiller();
    s.dormir(DELAI + 5 * 60 * SECONDE);
    assert.deepEqual(s.journal, []);
    s.surveillance.verifier();
    assert.deepEqual(s.journal, ['verrou']);
  });

  it('après une veille, le premier geste verrouille au lieu de remettre le délai à zéro', () => {
    const s = surveiller();
    s.dormir(20 * 60 * 60 * SECONDE);
    s.surveillance.signalerActivite();
    assert.deepEqual(s.journal, ['verrou']);
  });

  it('après une veille sans geste ni changement d’onglet, le verrouillage arrive en 15 secondes au plus', () => {
    const s = surveiller();
    let t = 0;
    const horloge: Horloge = { ...s.horloge, maintenant: () => s.horloge.maintenant() + t };
    const journal: string[] = [];
    creerSurveillanceInactivite({ horloge, delaiMs: DELAI, preavisMs: PREAVIS, surPreavis: () => journal.push('preavis'), surReprise: () => journal.push('reprise'), surExpiration: () => journal.push('verrou') });
    t = DELAI; // l'heure a sauté, les minuteurs non
    s.avancer(15 * SECONDE);
    assert.deepEqual(journal, ['verrou']);
  });

  it('une vérification avant le délai ne verrouille pas', () => {
    const s = surveiller();
    s.dormir(5 * 60 * SECONDE);
    s.surveillance.verifier();
    assert.deepEqual(s.journal, []);
  });

  it('arrêter la surveillance (verrouillage à la main) empêche tout appel ultérieur', () => {
    const s = surveiller();
    s.surveillance.arreter();
    s.avancer(DELAI * 2);
    s.surveillance.signalerActivite();
    s.surveillance.verifier();
    assert.deepEqual(s.journal, []);
    assert.equal(s.enAttente(), 0);
  });

  it('un geste après le verrouillage ne relance rien', () => {
    const s = surveiller();
    s.avancer(DELAI);
    s.surveillance.signalerActivite();
    s.avancer(DELAI * 2);
    assert.deepEqual(s.journal, ['preavis', 'verrou']);
  });
});

describe('Dernier geste gardé dans l’onglet (rechargement)', () => {
  it('le délai est dépassé à 15 minutes, pas avant ; un moment inconnu ne verrouille pas', () => {
    assert.equal(inactiviteDepassee(0, DELAI - 1), false);
    assert.equal(inactiviteDepassee(0, DELAI), true);
    assert.equal(inactiviteDepassee(null, DELAI * 10), false);
  });

  it('noter, relire puis oublier le dernier geste', () => {
    const stockage = stockageMemoire();
    assert.equal(lireDerniereActivite(stockage), null);
    noterDerniereActivite(stockage, 1234);
    assert.equal(stockage.valeurs.get(CLE_DERNIERE_ACTIVITE), '1234');
    assert.equal(lireDerniereActivite(stockage), 1234);
    oublierDerniereActivite(stockage);
    assert.equal(lireDerniereActivite(stockage), null);
  });

  it('une valeur illisible ou un stockage refusé valent « inconnu »', () => {
    const stockage = stockageMemoire();
    stockage.setItem(CLE_DERNIERE_ACTIVITE, 'abc');
    assert.equal(lireDerniereActivite(stockage), null);
    const refuse: Stockage = {
      getItem: () => { throw new Error('refusé'); },
      setItem: () => { throw new Error('refusé'); },
      removeItem: () => { throw new Error('refusé'); }
    };
    assert.equal(lireDerniereActivite(refuse), null);
    assert.doesNotThrow(() => noterDerniereActivite(refuse, 1));
    assert.doesNotThrow(() => oublierDerniereActivite(refuse));
  });
});
