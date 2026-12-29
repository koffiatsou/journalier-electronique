import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Aller } from '../../app/useRoute.ts';
import { deIdentifierPia, PARTIES_PIA } from '../../domain/export/index.ts';
import type { PartiePia } from '../../domain/export/index.ts';
import { telechargerPia } from '../../domain/export/telecharger.ts';
import { anneeScolaire } from '../../domain/export/journalier.ts';
import { anneesDisponibles, bornesAnnee, seancesDuJournalier } from '../../domain/journalier/index.ts';
import { idPia, piaVierge } from '../../domain/pia/index.ts';
import type { Pia } from '../../domain/pia/index.ts';
import type { Magasin } from '../../state/store.ts';
import { useMagasin } from '../../state/store.ts';
import { exempleDemo } from '../../data/demo.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, Select } from '../../ui/Field.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { aujourdhuiISO } from '../seance/brouillon.ts';
import { positionCentree } from '../seance/defilement.ts';
import { nomEleve } from './contexte.ts';
import { anneeSuivante, cleDeTri } from '../../domain/eleves/index.ts';
import { OngletAmenagements } from './OngletAmenagements.tsx';
import { OngletIdentite } from './OngletIdentite.tsx';
import { OngletProfil } from './OngletProfil.tsx';
import { OngletPv1 } from './OngletPv1.tsx';
import { OngletPv2 } from './OngletPv2.tsx';
import { ImpressionPia } from './ImpressionPia.tsx';
import { filtreInitial, Preparer } from './Preparer.tsx';
import { estOnglet, etatEnregistrement, libelleBoutonSuite, ONGLETS, ongletSuivant } from './enregistrement.ts';
import type { IdOnglet } from './enregistrement.ts';
import type { FiltrePreparer } from './Preparer.tsx';

interface Props { magasin: Magasin; onAller: Aller; parametres: Record<string, string> }

export function PiaPage({ magasin, onAller, parametres }: Props) {
  const eleves = useMagasin(magasin, (e) => e.eleves);
  const seances = useMagasin(magasin, (e) => e.seances);
  const pias = useMagasin(magasin, (e) => e.pias);
  const statut = useMagasin(magasin, (e) => e.statutPia);
  const { annoncer, annoncerEchec } = useToast();
  const aujourdhui = aujourdhuiISO();

  const eleveId = parametres.eleve ?? '';
  const annee = parametres.annee || anneeScolaire(aujourdhui);
  const onglet: IdOnglet = estOnglet(parametres.onglet) ? parametres.onglet : 'preparer';
  const eleve = eleves.find((e) => e.id === eleveId);

  // Écrit tout de suite ce qui attend quand on quitte l'écran.
  useEffect(() => () => { void magasin.viderEnregistrements(); }, [magasin]);

  const [filtre, setFiltre] = useState<FiltrePreparer>(() => filtreInitial(annee, aujourdhui));
  const [export_, setExport] = useState(false);
  const [parties, setParties] = useState<ReadonlySet<PartiePia>>(() => new Set(PARTIES_PIA.map((p) => p.id)));
  const [deidentifie, setDeidentifie] = useState(false);
  const [enImpression, setEnImpression] = useState(false);
  const bascule = (id: PartiePia) => setParties((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const choisies = PARTIES_PIA.map((p) => p.id).filter((id) => parties.has(id));

  // L'impression se lance une fois la version imprimable affichée ; le navigateur propose « Enregistrer en PDF ».
  useEffect(() => {
    if (!enImpression) return;
    globalThis.print();
    setEnImpression(false);
  }, [enImpression]);
  const refsOnglets = useRef<Record<string, HTMLButtonElement | null>>({});
  const refPanneau = useRef<HTMLDivElement>(null);
  const [enregistrement, setEnregistrement] = useState(false);
  // Téléphone : la liste d'onglets défile ; l'onglet actif est ramené dans la bande (sans jamais faire défiler la page elle-même).
  useEffect(() => {
    const actif = refsOnglets.current[onglet];
    const bande = actif?.parentElement;
    if (!actif || !bande) return;
    const gauche = actif.getBoundingClientRect().left - bande.getBoundingClientRect().left + bande.scrollLeft;
    bande.scrollTo({ left: positionCentree(gauche, actif.offsetWidth, bande.clientWidth, bande.scrollWidth), behavior: 'auto' });
  }, [onglet]);

  const triees = useMemo(() => [...eleves].sort((a, b) => cleDeTri(a).localeCompare(cleDeTri(b), 'fr')), [eleves]);
  const annees = useMemo(() => {
    const set = new Set([...anneesDisponibles(seances, aujourdhui), ...pias.map((p) => p.annee), annee]);
    return [...set].sort().reverse();
  }, [seances, pias, aujourdhui, annee]);
  // Ouvrir la nouvelle année depuis l'écran (sinon seule l'adresse y menait) : une année d'avance sur la plus récente.
  const anneesExistantes = useMemo(() => new Set([...anneesDisponibles(seances, aujourdhui), ...pias.map((p) => p.annee)]), [seances, pias, aujourdhui]);
  const anneesProposees = useMemo(() => {
    const suivante = anneeSuivante(annees[0] ?? '');
    return suivante && !annees.includes(suivante) ? [suivante, ...annees] : annees;
  }, [annees]);

  const aller = (suite: Partial<{ eleve: string; annee: string; onglet: string }>) => {
    const p = { eleve: eleveId, annee, onglet, ...suite };
    const sortie: Record<string, string> = {};
    for (const [k, v] of Object.entries(p)) if (v) sortie[k] = v;
    onAller('pia', sortie);
  };

  const pia: Pia | null = eleve ? (pias.find((p) => p.id === idPia(eleve.id, annee)) ?? piaVierge(eleve.id, annee, new Date().toISOString())) : null;

  const changer = (modification: (p: Pia) => Pia) => {
    if (!eleve) return;
    const base = magasin.lire().pias.find((p) => p.id === idPia(eleve.id, annee)) ?? piaVierge(eleve.id, annee, new Date().toISOString());
    magasin.enregistrerPia({ ...modification(base), modifieLe: new Date().toISOString() });
  };

  // Réunions des autres élèves : on y reprend la liste des personnes présentes (souvent la même équipe).
  const autresPias = useMemo(() => (eleve ? pias.filter((p) => p.eleveId !== eleve.id) : []), [pias, eleve]);
  const nomDe = (id: string): string => nomEleve(eleves.find((e) => e.id === id));

  const seancesEleve = useMemo(() => (eleve ? seances.filter((s) => s.eleveId === eleve.id) : []), [seances, eleve]);
  const seancesAnnee = useMemo(() => {
    const b = bornesAnnee(annee);
    return eleve && b ? seancesDuJournalier(seances, eleve.id, b) : [];
  }, [seances, eleve, annee]);

  const chargerExemple = async () => {
    try {
      await magasin.chargerExemple(exempleDemo(aujourdhui));
    } catch (e) {
      annoncerEchec('L’exemple d’essai n’a pas pu être chargé en entier', e);
      return;
    }
    annoncer('Exemple d’essai chargé : élèves Alpha et Bêta, leurs séances et un PIA');
    onAller('pia', { eleve: 'demo-alpha', annee: anneeScolaire(aujourdhui), onglet: 'preparer' });
  };

  const exporter = async () => {
    if (!eleve || !pia) return;
    setExport(true);
    try {
      await magasin.viderEnregistrements();
      const nom = await telechargerPia(pia, eleve, { parties: choisies, deidentifie });
      annoncer(`PIA Word créé : ${nom}`);
    } catch (e) {
      annoncer(e instanceof Error ? e.message : 'Export impossible');
    } finally {
      setExport(false);
    }
  };

  const touche = (ev: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const delta = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    const direct = ev.key === 'Home' ? 0 : ev.key === 'End' ? ONGLETS.length - 1 : null;
    if (!delta && direct === null) return;
    ev.preventDefault();
    const n = direct ?? (i + delta + ONGLETS.length) % ONGLETS.length;
    const cible = ONGLETS[n];
    if (!cible) return;
    aller({ onglet: cible.id });
    refsOnglets.current[cible.id]?.focus();
  };

  const etatAffiche = etatEnregistrement(statut, pia !== null && pias.some((p) => p.id === pia.id));

  /**
   * Bouton du bas de chaque onglet : tout est déjà enregistré tout seul, mais l'agent veut un geste de fin.
   * On écrit tout de suite ce qui attend ; si l'écriture échoue, on reste sur l'onglet et on le dit.
   */
  const enregistrerEtSuivre = async () => {
    setEnregistrement(true);
    try {
      await magasin.viderEnregistrements();
      const apres = magasin.lire().statutPia;
      if (apres.etat === 'erreur') {
        annoncerEchec('Le PIA n’est pas enregistré, votre saisie reste à l’écran', new Error(apres.message));
        return;
      }
      const suivant = ongletSuivant(onglet);
      annoncer(suivant ? `PIA enregistré · ${suivant.libelle}` : 'PIA enregistré');
      if (!suivant) return;
      aller({ onglet: suivant.id });
      // Le bouton est en bas : l'onglet suivant s'ouvre en haut, sous la bande des onglets.
      refPanneau.current?.scrollIntoView({ block: 'start' });
    } finally {
      setEnregistrement(false);
    }
  };

  return (
    <div className="page">
      <header className="page-entete">
        <h1>PIA</h1>
        <p className="page-sous-titre">Le plan individuel d’apprentissage de l’élève, rempli pas à pas, puis exporté dans le modèle Word officiel.</p>
      </header>

      <section className="liste-carte pia-choix" aria-label="Choix de l’élève et de l’année">
        <div className="reunion-grille">
          <Field label="Élève">
            {(id) => (
              <Select id={id} value={eleveId} onChange={(ev) => aller({ eleve: ev.target.value })}>
                <option value="">Choisir un élève…</option>
                {triees.map((e) => <option key={e.id} value={e.id}>{nomEleve(e)}{e.classe ? ` (${e.classe})` : ''}{e.archiveLe ? ' — archivé' : ''}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Année scolaire">
            {(id) => (
              <Select id={id} value={annee} onChange={(ev) => aller({ annee: ev.target.value })}>
                {anneesProposees.map((a) => <option key={a} value={a}>{anneesExistantes.has(a) ? a : `${a} (nouvelle année)`}</option>)}
              </Select>
            )}
          </Field>
        </div>
      </section>

      {!eleve || !pia ? (
        <section className="liste-carte pia-demo">
          <p className="vide-texte reunion-vide">Choisissez un élève pour ouvrir ou commencer son PIA.</p>
          <div className="pia-demo-corps">
            <p className="field-hint">Pour essayer sans données réelles : deux élèves d’essai (Alpha et Bêta), leurs séances et un PIA d’Alpha à moitié rempli. Vous pourrez les supprimer ensuite depuis l’écran Élèves.</p>
            <div><Button onClick={() => { void chargerExemple(); }}>Charger un exemple d’essai</Button></div>
          </div>
        </section>
      ) : (
        <>
          <div className="pia-barre">
            <div className="pia-actions">
              <Button variante="primaire" disabled={export_ || !choisies.length} onClick={() => { void exporter(); }}>{export_ ? 'Création du fichier…' : 'Exporter en Word'}</Button>
              <Button disabled={!choisies.length} onClick={() => setEnImpression(true)}>Imprimer / PDF</Button>
            </div>
          </div>
          <details className="liste-carte pia-export">
            <summary>Choisir les parties à exporter</summary>
            <div className="pia-export-corps">
              <p className="field-hint">L’identité (première page) est toujours incluse. Les parties décochées sont retirées du fichier.</p>
              {PARTIES_PIA.map((p) => (
                <label key={p.id} className="reunion-choix"><input type="checkbox" checked={parties.has(p.id)} onChange={() => bascule(p.id)} /><span>{p.libelle}</span></label>
              ))}
              <label className="reunion-choix">
                <input type="checkbox" checked={deidentifie} onChange={(ev) => setDeidentifie(ev.target.checked)} />
                <span>Version dé-identifiée (sans nom ni coordonnées : pour partager hors de l’équipe)<small className="reunion-raison">Le nom de l’élève est remplacé par « l’élève » dans les textes ; des personnes présentes, seule la fonction est gardée.</small></span>
              </label>
              <p className="field-hint">« Imprimer / PDF » imprime les mêmes parties dans une mise en page simple (ce n’est pas le modèle officiel). Pour le PDF du modèle officiel, exportez en Word puis enregistrez en PDF depuis Word. Le texte de réunion (onglet « Préparer ») ne fait pas partie de ces exports : utilisez son bouton « Copier le texte ».</p>
            </div>
          </details>

          <div className="pia-bande">
            <div className="pia-onglets" role="tablist" aria-label="Parties du PIA">
              {ONGLETS.map((o, i) => (
                <button
                  key={o.id}
                  ref={(el) => { refsOnglets.current[o.id] = el; }}
                  type="button"
                  role="tab"
                  id={`pia-onglet-${o.id}`}
                  aria-selected={onglet === o.id}
                  aria-controls="pia-panneau"
                  tabIndex={onglet === o.id ? 0 : -1}
                  className="pia-onglet"
                  onClick={() => aller({ onglet: o.id })}
                  onKeyDown={(ev) => touche(ev, i)}
                >{o.libelle}</button>
              ))}
            </div>
            <p className={`pia-statut${etatAffiche.erreur ? ' pia-statut-erreur' : ''}${etatAffiche.enregistre ? ' pia-statut-ok' : ''}`} role="status" aria-live="polite">{etatAffiche.texte}</p>
          </div>

          <div id="pia-panneau" ref={refPanneau} role="tabpanel" aria-labelledby={`pia-onglet-${onglet}`} className="pia-panneau">
            {onglet === 'preparer' ? (
              <Preparer eleve={eleve} pia={pia} changer={changer} seancesEleve={seancesEleve} filtre={{ ...filtre, annee }} onFiltre={setFiltre} onAller={onAller} onProfil={() => aller({ onglet: 'profil' })} />
            ) : null}
            {onglet === 'identite' ? <OngletIdentite eleve={eleve} pia={pia} seances={seancesAnnee} changer={changer} /> : null}
            {onglet === 'profil' ? <OngletProfil eleve={eleve} pia={pia} seances={seancesAnnee} changer={changer} /> : null}
            {onglet === 'pv1' ? <OngletPv1 eleve={eleve} pia={pia} seances={seancesAnnee} changer={changer} autres={autresPias} nomDe={nomDe} onProfil={() => aller({ onglet: 'profil' })} /> : null}
            {onglet === 'pv2' ? <OngletPv2 eleve={eleve} pia={pia} seances={seancesAnnee} changer={changer} autres={autresPias} nomDe={nomDe} /> : null}
            {onglet === 'amenagements' ? <OngletAmenagements eleve={eleve} pia={pia} seances={seancesAnnee} changer={changer} /> : null}
            <div className="pia-suite">
              <Button variante="primaire" disabled={enregistrement} onClick={() => { void enregistrerEtSuivre(); }}>{enregistrement ? 'Enregistrement…' : libelleBoutonSuite(onglet)}</Button>
              <p className="field-hint">Tout ce que vous écrivez s’enregistre aussi tout seul, au fil de la frappe.</p>
            </div>
          </div>
        </>
      )}
      {enImpression && eleve && pia ? <ImpressionPia pia={deidentifie ? deIdentifierPia(pia, eleve) : pia} eleve={eleve} parties={parties} deidentifie={deidentifie} /> : null}
    </div>
  );
}
