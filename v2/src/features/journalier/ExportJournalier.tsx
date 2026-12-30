import { useState } from 'react';
import type { ReglageCouleurs } from '../../domain/export/couleurs.ts';
import { telechargerJournalier, telechargerJournaliers } from '../../domain/export/telecharger.ts';
import { libellePeriode } from '../../domain/journalier/index.ts';
import type { Periode, ResultatBornes } from '../../domain/journalier/index.ts';
import { libellePeriodes, totalPeriodes } from '../../domain/periodes.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { appreciationsEnregistrees, couleursEnregistrees, retenirAppreciations, retenirCouleurs } from '../../ui/couleursExport.ts';
import { useToast } from '../../ui/Toast.tsx';
import { CouleursExport } from './CouleursExport.tsx';

/** Réglages de couleurs du Word, retenus sur l'appareil. */
function useReglagesWord() {
  const [couleurs, setCouleurs] = useState(couleursEnregistrees);
  const [appreciations, setAppreciations] = useState(appreciationsEnregistrees);
  const changerCouleurs = (r: ReglageCouleurs) => {
    setCouleurs(r);
    retenirCouleurs(r);
  };
  const changerAppreciations = (actif: boolean) => {
    setAppreciations({ actif });
    retenirAppreciations({ actif });
  };
  return { couleurs, appreciations, changerCouleurs, changerAppreciations };
}

interface Props {
  /** Toutes les séances de la période, sans tenir compte de la recherche. */
  liste: Seance[];
  /** Élève choisi ; aucun : un fichier par élève. */
  eleve: Eleve | undefined;
  /** Élèves dans l'ordre d'affichage. */
  eleves: Eleve[];
  periode: Periode;
  resultat: ResultatBornes;
  aujourdhui: string;
  anonyme: boolean;
  onAnonyme: (anonyme: boolean) => void;
}

/** Ce que contient la période choisie, les options du Word et le bouton d'export. */
export function ExportJournalier({ liste, eleve, eleves, periode, resultat, aujourdhui, anonyme, onAnonyme }: Props) {
  const { annoncer } = useToast();
  const [enCours, setEnCours] = useState(false);
  const { couleurs, appreciations, changerCouleurs, changerAppreciations } = useReglagesWord();
  const nbEleves = new Set(liste.map((s) => s.eleveId)).size;
  const plusieursFichiers = !eleve && nbEleves > 1;
  const matieres = [...new Set(liste.map((s) => s.matiere.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));

  const exporter = async () => {
    if (!liste.length) return;
    setEnCours(true);
    const options = { deidentifie: anonyme, periode: libellePeriode(periode, aujourdhui, true), couleurs, appreciations };
    try {
      if (eleve) {
        annoncer(`${await telechargerJournalier(eleve, liste, options)} téléchargé`);
      } else {
        const groupes = eleves.map((e) => ({ eleve: e, seances: liste.filter((s) => s.eleveId === e.id) }));
        const r = await telechargerJournaliers(groupes, options);
        annoncer(`${r.nombre} Journalier${r.nombre > 1 ? 's' : ''} téléchargé${r.nombre > 1 ? 's' : ''} (${r.nom})`);
      }
    } catch (err) {
      annoncer(err instanceof Error ? err.message : 'Export impossible');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="journalier-export">
      <p className="journalier-resume" aria-live="polite">
        {!resultat.ok ? <span className="barre-erreur">{resultat.raison}</span> : (
          <>
            <strong className="num">{libellePeriodes(totalPeriodes(liste), liste.length)}</strong>
            {' · '}{libellePeriode(periode, aujourdhui)}
            {plusieursFichiers ? ` · ${nbEleves} élèves` : ''}
          </>
        )}
      </p>
      <label className="case-anonyme"><input type="checkbox" checked={anonyme} onChange={(ev) => onAnonyme(ev.target.checked)} /> Sans nom ni titulaire (pour partager)</label>
      <CouleursExport matieres={matieres} reglage={couleurs} onChange={changerCouleurs} />
      <label className="case-anonyme"><input type="checkbox" checked={appreciations.actif} onChange={(ev) => changerAppreciations(ev.target.checked)} /> Colorer les appréciations dans le Word</label>
      <Button variante="primaire" disabled={!liste.length || enCours} onClick={() => { void exporter(); }}>
        {enCours ? 'Préparation…' : 'Exporter le Journalier (Word)'}
      </Button>
      {plusieursFichiers ? <p className="field-hint">Un fichier Word par élève, réunis dans un dossier compressé (.zip).</p> : null}
    </div>
  );
}
