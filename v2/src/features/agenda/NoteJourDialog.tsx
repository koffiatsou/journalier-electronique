import { useEffect, useMemo, useRef, useState } from 'react';
import { RACCOURCIS_NOTE_JOUR, NOTE_JOUR_TEXTE_MAXI, creneauxDesJours, erreurNoteJour } from '../../domain/agenda/index.ts';
import type { Activite, Ecole, NoteJour } from '../../domain/agenda/index.ts';
import type { Eleve, Seance } from '../../domain/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Chips } from '../../ui/Chip.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';
import { RemarquesCreneaux } from './MarquerCreneauxDialog.tsx';
import type { DemandeMarquage } from './MarquerCreneauxDialog.tsx';

/** Ce que la fenêtre ouvre : une note existante, ou une nouvelle note à partir d'un jour. */
export interface DemandeNoteJour {
  note?: NoteJour;
  date: string;
}

export interface SaisieNoteJour {
  id?: string;
  texte: string;
  du: string;
  au: string;
  ecoleId?: string;
}

interface Props {
  demande: DemandeNoteJour | null;
  ecoles: readonly Ecole[];
  /** L'agenda et les séances : pour savoir s'il reste des créneaux d'élèves à marquer ces jours-là. */
  activites: readonly Activite[];
  seances: readonly Seance[];
  eleves: readonly Eleve[];
  /** Résout `null` quand la note est écrite, sinon la phrase d'échec à montrer dans la fenêtre. */
  onEnregistrer: (saisie: SaisieNoteJour) => Promise<string | null>;
  onSupprimer: (note: NoteJour) => void;
  /**
   * Depuis une note déjà enregistrée : enregistrer la note telle qu'elle est à l'écran, puis marquer les créneaux de ces
   * jours-là (agent en grève, ou cours suspendus). La saisie est passée pour ne jamais perdre un changement non enregistré.
   */
  onEnregistrerEtMarquer: (saisie: SaisieNoteJour, demande: DemandeMarquage) => Promise<string | null>;
  onFermer: () => void;
}

/** Une note qui parle de grève : on propose à l'agent de marquer ses créneaux « Agent du pôle absent », motif Grève. */
const parleDeGreve = (texte: string): boolean => /gr[eè]ve/i.test(texte);

/** Motif de suspension deviné d'après le texte de la note (« Journée pédagogique » → journée pédagogique), sinon aucun. */
function motifDeLaNote(texte: string): string | undefined {
  if (/p[ée]dagogique/i.test(texte)) return 'journee_pedagogique';
  if (/sortie|excursion|voyage/i.test(texte)) return 'sortie_scolaire';
  if (/conseil de classe|d[ée]lib[ée]ration/i.test(texte)) return 'conseil_classe';
  return undefined;
}

/** Les propositions d'une note (telle qu'elle est à l'écran) : grève de l'agent, ou cours suspendus par l'école. */
function demandesDeLaNote(note: SaisieNoteJour): DemandeMarquage[] {
  const jours = { du: note.du, au: note.au };
  const cours: DemandeMarquage = { genre: 'cours_suspendu', ...jours, ...(note.ecoleId ? { ecoleId: note.ecoleId } : {}) };
  const motif = motifDeLaNote(note.texte);
  return parleDeGreve(note.texte)
    ? [{ genre: 'absent_agent', ...jours, motif: 'greve' }, cours]
    : [{ ...cours, ...(motif ? { motif } : {}) }];
}

/** Saisie de départ : la note ouverte, sinon une note vide sur le jour choisi. */
function saisieDe(d: DemandeNoteJour): SaisieNoteJour {
  if (d.note) return { id: d.note.id, texte: d.note.texte, du: d.note.du, au: d.note.au, ...(d.note.ecoleId ? { ecoleId: d.note.ecoleId } : {}) };
  return { texte: '', du: d.date, au: d.date };
}

/** Fenêtre « Note de journée » : un texte (ou un raccourci), un ou plusieurs jours, toutes les écoles ou une seule. */
export function NoteJourDialog({ demande, ecoles, activites, seances, eleves, onEnregistrer, onSupprimer, onEnregistrerEtMarquer, onFermer }: Props) {
  const [saisie, setSaisie] = useState<SaisieNoteJour>({ texte: '', du: '', au: '' });
  const [essai, setEssai] = useState(false);
  /** Écriture refusée par l'appareil : dit dans la fenêtre, qui cacherait une notification. */
  const [echec, setEchec] = useState<string | null>(null);
  /** Écriture en cours : un second toucher créerait une deuxième note. */
  const ecriture = useRef(false);
  useEffect(() => {
    if (!demande) return;
    setSaisie(saisieDe(demande));
    setEssai(false);
    setEchec(null);
  }, [demande]);
  const erreur = erreurNoteJour(saisie);
  const maj = (p: Partial<SaisieNoteJour>) => setSaisie((s) => ({ ...s, ...p }));
  const changerDebut = (du: string) => setSaisie((s) => ({ ...s, du, au: !s.au || s.au < du ? du : s.au }));
  const ecrire = async (action: () => Promise<string | null>) => {
    setEssai(true);
    if (erreur || ecriture.current) return;
    ecriture.current = true;
    try {
      setEchec(await action());
    } finally {
      ecriture.current = false;
    }
  };
  const enregistrer = () => { void ecrire(() => onEnregistrer(saisie)); };
  /** Marquer passe aussi par l'enregistrement : une note incomplète affiche son erreur et rien ne s'ouvre. */
  const enregistrerEtMarquer = (d: DemandeMarquage) => { void ecrire(() => onEnregistrerEtMarquer(saisie, d)); };
  const raccourci = RACCOURCIS_NOTE_JOUR.find((r) => r === saisie.texte.trim());
  // Chaque proposition a ses créneaux (la grève vise toutes les écoles, les cours suspendus l'école de la note) ;
  // une proposition sans rien à marquer n'est pas montrée : elle ouvrirait une fenêtre sans issue.
  const propositions = useMemo(
    () => demandesDeLaNote(saisie).map((d) => ({ demande: d, creneaux: creneauxDesJours({ activites, seances, eleves, ecoles, ...d }) })),
    [saisie, activites, seances, eleves, ecoles]
  );
  const aMarquer = propositions.filter((p) => p.creneaux.aMarquer.length > 0);
  const coursDeLaNote = propositions[propositions.length - 1]?.creneaux;

  return (
    <Dialog ouvert={demande !== null} titre={demande?.note ? 'Modifier la note de journée' : 'Note de journée'} onFermer={onFermer}>
      {demande ? (
        <form className="note-jour-form" onSubmit={(e) => { e.preventDefault(); enregistrer(); }}>
          <p className="field-hint">Elle s’affiche en haut du jour dans l’agenda, pour expliquer un changement (grève, journée pédagogique…).</p>
          <Chips options={RACCOURCIS_NOTE_JOUR} valeurs={raccourci ? [raccourci] : []} unique onChange={(v) => maj({ texte: v[0] ?? '' })} />
          <Field label="Note" obligatoire erreur={essai && !saisie.texte.trim() ? erreur : undefined}>
            {(id, champ) => <Input id={id} {...champ} value={saisie.texte} maxLength={NOTE_JOUR_TEXTE_MAXI} onChange={(e) => maj({ texte: e.target.value })} />}
          </Field>
          <div className="note-jour-dates">
            <Field label="Premier jour">
              {(id, champ) => <Input id={id} {...champ} type="date" value={saisie.du} onChange={(e) => changerDebut(e.target.value)} />}
            </Field>
            <Field label="Dernier jour" aide="Le même jour pour une seule journée." erreur={essai && saisie.texte.trim() ? erreur : undefined}>
              {(id, champ) => <Input id={id} {...champ} type="date" value={saisie.au} min={saisie.du} onChange={(e) => maj({ au: e.target.value })} />}
            </Field>
          </div>
          {ecoles.length > 1 ? (
            <Field label="École">
              {(id, champ) => (
                <Select id={id} {...champ} value={saisie.ecoleId ?? ''} onChange={(e) => maj({ ecoleId: e.target.value || undefined })}>
                  <option value="">Toutes les écoles</option>
                  {ecoles.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
                </Select>
              )}
            </Field>
          ) : null}
          {demande.note ? (
            <div className="note-jour-greve" aria-live="polite">
              {aMarquer.length ? aMarquer.map(({ demande: d }) => (
                <Button key={d.genre} onClick={() => enregistrerEtMarquer(d)}>
                  {d.genre === 'absent_agent' ? 'Je suis en grève : enregistrer et marquer mes créneaux' : 'Les cours n’ont pas lieu : enregistrer et marquer les créneaux'}
                </Button>
              )) : <p className="field-hint">Aucun créneau d’élève à marquer ces jours-là.</p>}
              {coursDeLaNote ? <RemarquesCreneaux creneaux={coursDeLaNote} /> : null}
            </div>
          ) : null}
          {echec ? <p className="field-erreur" role="alert">{echec}</p> : null}
          <div className="fiche-actions">
            <Button type="submit" variante="primaire">Enregistrer</Button>
            {demande.note ? <Button className="btn-danger" onClick={() => onSupprimer(demande.note!)}>Supprimer la note</Button> : null}
            <Button onClick={onFermer}>Annuler</Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
