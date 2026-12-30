import { nomAffiche } from '../../domain/eleves/index.ts';
import { dateFR } from '../../domain/redaction/langue.ts';
import type { Eleve, Seance } from '../../domain/types.ts';

export const nomEleve = (e: Eleve | undefined): string => (e ? nomAffiche(e) : 'Élève supprimé');

/** Nom accessible d'un bouton de ligne : le mot visible d'abord (WCAG 2.5.3), puis de quelle séance il s'agit. */
export const nomBouton = (geste: string, s: Seance, e: Eleve | undefined): string => `${geste} la séance du ${dateFR(s.date)}, ${nomEleve(e)}${s.matiere ? `, ${s.matiere}` : ''}`;

/** « P1 », ou « P1 → P2 » pour une séance de plusieurs périodes. */
export const creneau = (s: Seance): string => (s.periodeFin && s.periodeFin !== s.periodeDebut ? `${s.periodeDebut} → ${s.periodeFin}` : s.periodeDebut);
