import {
  creer, editer, erreurRemplacement, heuresLibresDe, nbPeriodesUtilisees, periodesCouvertes, verifierHeuresLibres
} from '../../domain/agenda/index.ts';
import type { Activite, Changement, Ecole, Edition, Occurrence, Portee, TypeActivite } from '../../domain/agenda/index.ts';
import type { ChampsActivite } from '../../domain/brouillons/index.ts';

/** Tout ce que la personne peut changer dans le panneau d'une activité. */
export interface SaisieActivite extends ChampsActivite {
  /** Cours prévu à l'horaire quand il est remplacé ; `null` : pas de remplacement. */
  prevu: string | null;
  motif: string;
}

/** Le panneau tel qu'il s'ouvre : l'activité (ou ses valeurs de départ), à la date et aux périodes de la case touchée. */
export function saisieDepuis(base: Activite, occurrence: Occurrence | null): SaisieActivite {
  const libres = heuresLibresDe(base);
  return {
    type: base.type,
    eleveId: base.eleveId ?? '',
    nomLibre: base.nomLibre ?? '',
    titre: base.titre,
    matiere: base.matiere ?? '',
    lieu: base.lieu,
    note: base.note,
    date: occurrence?.date ?? base.date,
    debut: occurrence?.debut ?? base.debut,
    fin: occurrence?.fin ?? base.fin,
    repetition: base.repetition,
    jusquau: base.jusquau ?? '',
    couleur: base.couleur ?? null,
    ecoleId: base.ecoleId ?? '',
    libre: Boolean(libres),
    heureDebut: libres?.debut ?? '',
    heureFin: libres?.fin ?? '',
    prevu: base.matierePrevue ?? null,
    motif: base.motifRemplacement ?? ''
  };
}

/** Ce qui va dans le brouillon d'une nouvelle activité : un remplacement ne se note que sur un cours existant. */
export function champsDuBrouillon({ prevu: _prevu, motif: _motif, ...champs }: SaisieActivite): ChampsActivite {
  return champs;
}

/** Les heures libres ne concernent pas un accompagnement d'élève (il suit les périodes, comme sa séance). */
export const aHeuresLibres = (s: SaisieActivite): boolean => s.libre && s.type !== 'eleve';

/** Un remplacement ne se note que sur un cours déjà à l'horaire, et ne vaut que pour sa date. */
export const estRemplacement = (s: SaisieActivite): boolean => s.type === 'eleve' && s.prevu !== null;

export function erreurHeures(s: SaisieActivite): string | null {
  return aHeuresLibres(s) ? verifierHeuresLibres(s.heureDebut, s.heureFin) : null;
}

function elementManquant(s: SaisieActivite): string | undefined {
  if (s.type === 'eleve') return s.eleveId || s.nomLibre.trim() ? undefined : 'Choisissez d’abord l’élève.';
  if (!s.titre.trim()) return 'Indiquez d’abord le titre.';
  return s.date === '' ? 'Indiquez d’abord le jour.' : undefined;
}

/** Ce qui empêche d'enregistrer, en clair ; `undefined` quand la saisie est complète. */
export function raisonInvalide(s: SaisieActivite): string | undefined {
  return elementManquant(s) ?? erreurHeures(s) ?? (estRemplacement(s) ? erreurRemplacement(s.prevu ?? '', s.matiere) : undefined);
}

export interface OptionPeriode { i: number; texte: string }

/** Les périodes de l'école ; on garde aussi celle déjà choisie (une activité plus ancienne peut sortir des horaires actuels). */
export function optionsPeriodes(ecole: Ecole, debut: number, fin: number): OptionPeriode[] {
  const nombre = Math.max(nbPeriodesUtilisees(ecole.periodes), debut + 1, fin + 1);
  return ecole.periodes.slice(0, nombre).map((p, i) => ({
    i,
    texte: p.debut && p.fin ? `${p.label} (${p.debut} – ${p.fin})` : `${p.label} (pas d’horaire pour cette école)`
  }));
}

/** Champs enregistrés : les textes sans espaces autour, et seulement ce qui est renseigné pour ce type d'activité. */
function champsEnregistres(s: SaisieActivite, ecole: Ecole): Edition & { type: TypeActivite } {
  const libre = aHeuresLibres(s);
  const eleve = s.type === 'eleve';
  const couvertes = libre
    ? periodesCouvertes(ecole.periodes, { debut: s.heureDebut, fin: s.heureFin })
    : { debut: s.debut, fin: Math.max(s.debut, s.fin) };
  const motif = s.motif.trim();
  return {
    type: s.type,
    titre: s.titre.trim(),
    lieu: s.lieu.trim(),
    note: s.note.trim(),
    date: s.date,
    debut: couvertes.debut,
    fin: couvertes.fin,
    repetition: s.repetition,
    ...(libre ? { heureDebut: s.heureDebut, heureFin: s.heureFin } : {}),
    ...(eleve && s.eleveId ? { eleveId: s.eleveId } : {}),
    ...(eleve && !s.eleveId ? { nomLibre: s.nomLibre.trim() } : {}),
    ...(s.matiere.trim() ? { matiere: s.matiere.trim() } : {}),
    ...(estRemplacement(s) ? { matierePrevue: (s.prevu ?? '').trim() } : {}),
    ...(estRemplacement(s) && motif ? { motifRemplacement: motif } : {}),
    ...(s.repetition === 'hebdomadaire' && s.jusquau ? { jusquau: s.jusquau } : {}),
    ...(s.couleur !== null ? { couleur: s.couleur } : {}),
    ...(!eleve && s.ecoleId ? { ecoleId: s.ecoleId } : {})
  };
}

/** Champs vidés dans le panneau : `editer` part de l'ancienne activité, on enlève ce qui n'est plus renseigné. */
function retirerChampsVides(a: Activite, s: SaisieActivite): void {
  const eleve = s.type === 'eleve';
  if (!eleve || !s.eleveId) delete a.eleveId;
  if (!eleve || s.eleveId) delete a.nomLibre;
  if (!s.matiere.trim()) delete a.matiere;
  if (!estRemplacement(s)) delete a.matierePrevue;
  if (!estRemplacement(s) || !s.motif.trim()) delete a.motifRemplacement;
  if (s.couleur === null) delete a.couleur;
  if (eleve || !s.ecoleId) delete a.ecoleId;
  if (s.repetition === 'aucune') delete a.jusquau;
  if (!aHeuresLibres(s)) {
    delete a.heureDebut;
    delete a.heureFin;
  }
}

/** Changement à écrire dans l'agenda : une nouvelle activité, ou l'activité modifiée pour cette date ou toute la série. */
export function changementDeLaSaisie(s: SaisieActivite, ecole: Ecole, occurrence: Occurrence | null, portee: Portee): Changement {
  const champs = champsEnregistres(s, ecole);
  if (!occurrence) return { enregistrer: [creer(champs)], supprimer: [] };
  const changement = editer(occurrence, champs, portee);
  for (const a of changement.enregistrer) retirerChampsVides(a, s);
  return changement;
}
