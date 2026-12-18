import { sansAccents } from '../referentiel/texte.ts';
import type { Eleve } from '../types.ts';
import type { Pia } from './types.ts';

/*
 * Personnes présentes à une réunion de PIA (PV 1 ou PV 2), d'un élève à l'autre.
 * À la réunion d'intégration, plusieurs élèves passent à la suite devant presque la même équipe
 * (agents du Pôle, CPMS, direction) : seuls les parents et les enseignants changent. On reprend donc
 * la liste d'un autre élève, puis on ajoute ou retire quelques personnes. Rien n'est copié vers les autres PIA.
 */

/** Procès-verbal concerné : réunion d'intégration (PV 1) ou de fin d'année (PV 2). */
export type QuelPv = 'pv1' | 'pv2';

/** Une liste de personnes présentes qu'on peut reprendre : celle du même procès-verbal d'un autre élève, la même année. */
export interface SourcePresents {
  eleveId: string;
  /** Date de cette réunion (AAAA-MM-JJ), ou vide. */
  date: string;
  presents: string[];
}

/** Personnes présentes réellement écrites (les lignes vides, ajoutées mais pas remplies, ne comptent pas). */
export const presentsDe = (p: Pia, quel: QuelPv): string[] => p[quel].presents.map((x) => x.trim()).filter(Boolean);

/** Clé d'une personne : son nom (avant la virgule), sans accents ni majuscules. « Mme Dupont, titulaire » = « mme dupont ». */
export const cleDePersonne = (ligne: string): string => sansAccents(ligne.split(',')[0] ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Listes reprenables, la plus probable d'abord : même date de réunion que celle de ce PIA (même réunion),
 * puis la réunion la plus récente, puis le PIA modifié en dernier (l'élève qu'on vient d'encoder).
 */
export function sourcesDePresents(courant: Pia, autres: readonly Pia[], quel: QuelPv): SourcePresents[] {
  const date = courant[quel].date;
  return autres
    .filter((p) => p.annee === courant.annee && p.eleveId !== courant.eleveId && presentsDe(p, quel).length > 0)
    .sort((a, b) => {
      const memeA = date !== '' && a[quel].date === date ? 1 : 0;
      const memeB = date !== '' && b[quel].date === date ? 1 : 0;
      return memeB - memeA || b[quel].date.localeCompare(a[quel].date) || b.modifieLe.localeCompare(a.modifieLe);
    })
    .map((p) => ({ eleveId: p.eleveId, date: p[quel].date, presents: presentsDe(p, quel) }));
}

/** Ajoute à la liste les personnes qui n'y sont pas encore (même nom = même personne) ; les lignes vides disparaissent. */
export function fusionnerPresents(actuels: readonly string[], ajout: readonly string[]): string[] {
  const resultat = actuels.map((x) => x.trim()).filter(Boolean);
  const deja = new Set(resultat.map(cleDePersonne));
  for (const ligne of ajout.map((x) => x.trim()).filter(Boolean)) {
    const cle = cleDePersonne(ligne);
    if (deja.has(cle)) continue;
    deja.add(cle);
    resultat.push(ligne);
  }
  return resultat;
}

/** Ajoute ces personnes aux présents du procès-verbal, sans doublon. */
export const reprendrePresents = (p: Pia, quel: QuelPv, ajout: readonly string[]): Pia =>
  ({ ...p, [quel]: { ...p[quel], presents: fusionnerPresents(p[quel].presents, ajout) } });

/** Séparateurs de plusieurs titulaires dans une même case (« Mme A / M. B », « Mme A et M. B »). */
const SEPARATEURS_NOMS = /\s*[/;]\s*|\s+et\s+/;
/** Dans « Parent Dupont — 0470 … », le nom s'arrête au premier tiret long, signe de ponctuation ou chiffre. */
const FIN_DE_NOM = /[—–,;:(\d]/;

/** Nom tiré des coordonnées du responsable (sans téléphone ni adresse), ou vide. */
const nomDuResponsable = (coordonnees: string): string => (coordonnees.split(FIN_DE_NOM)[0] ?? '').trim();

/**
 * Personnes connues par le dossier de l'élève, au format « Nom, fonction » : titulaire(s) de classe,
 * enseignants des cours, responsable de l'élève (fiche Identité du PIA). Ce sont elles qui changent d'un élève à l'autre.
 */
export function personnesDuDossier(eleve: Pick<Eleve, 'titulaire' | 'enseignants'>, pia: Pia): string[] {
  const titulaires = eleve.titulaire.split(SEPARATEURS_NOMS).map((x) => x.trim()).filter(Boolean).map((n) => `${n}, titulaire de classe`);
  const enseignants = (eleve.enseignants ?? []).filter((e) => e.nom.trim() && e.matiere.trim()).map((e) => `${e.nom.trim()}, ${e.matiere.trim()}`);
  const responsable = nomDuResponsable(pia.identite.responsable);
  return fusionnerPresents([], [...titulaires, ...enseignants, ...(responsable ? [`${responsable}, responsable de l’élève`] : [])]);
}

/** Personnes du dossier qui ne sont pas encore dans la liste du procès-verbal (à ajouter d'un toucher). */
export function suggestionsDuDossier(eleve: Pick<Eleve, 'titulaire' | 'enseignants'>, pia: Pia, quel: QuelPv): string[] {
  const deja = new Set(presentsDe(pia, quel).map(cleDePersonne));
  return personnesDuDossier(eleve, pia).filter((x) => !deja.has(cleDePersonne(x)));
}
