import { developper } from './alias.ts';
import { racines, racinesAdministratives } from './texte.ts';
import { groupesSansTypes, processusDuVerbe } from './processus.ts';
import type { Processus } from './processus.ts';
import { enVigueur } from './vigueur.ts';
import { ANNEES } from './types.ts';
import type { Annee, Contexte, EntreeReferentiel, Piste } from './types.ts';

interface Ligne {
  entree: EntreeReferentiel;
  attendu: Set<string>;
  theme: Set<string>;
  /** Mots du titre de la section d'un manuel (lignes `MAN` seulement) : un objectif qui reprend ce titre désigne cette section. */
  titre: Set<string>;
}

/** Index d'une matière : mots → poids (plus un mot est rare, plus il compte). */
/** Ce que la question « Fonctionnement observé » couvre déjà (consignes, concentration…) : inutile de le reproposer comme compétence. */
const DEJA_COUVERT = /consignes?|ce qui est demand/i;

/** Nombre de pistes affichées d'abord ; au-delà (« Voir d'autres pistes »), on complète avec le reste de la séquence. */
export const PISTES_PAR_DEFAUT = 4;
/** Part du meilleur score en dessous de laquelle une piste n'est plus proposée d'emblée. */
const SEUIL_RELATIF = 0.6;
/** Part du meilleur score qu'une piste d'un module doit atteindre pour que ce module soit nommé. */
const SEUIL_MODULE_NOMME = 0.85;
/** Lignes qui décident de la séquence du programme : la meilleure compte pleinement, les suivantes ne font qu'appuyer (une seule ligne chanceuse ne suffit pas, mais plusieurs lignes faibles ne doivent pas non plus l'emporter). */
const LIGNES_D_APPUI = 2;
const POIDS_D_APPUI = 0.25;
/** Part des mots de l'objectif, et part des mots du titre, qui doivent se recouvrir pour que l'objectif soit jugé « le titre de cette section » (« PGCD » n'est pas le titre de « PGCD et PPCM »). */
const PART_DU_TITRE_REPRISE = 0.75;
/** Les enseignants écrivent leurs objectifs avec les titres de leur manuel : une section dont le titre est repris passe devant les lignes officielles qui partagent seulement quelques mots. */
const BONUS_TITRE_DE_MANUEL = 2;
/** Nombre de tâches proches de l'objectif à partir duquel une séquence est jugée convaincante pour être complétée. */
const TACHES_PROCHES_MINIMUM = 2;
/** Années dont le programme est organisé en séquences (compétences terminales S3–S6) ; avant, le tronc commun et les Socles restent proposés ligne par ligne (une séquence de S3+ passerait sinon devant eux). */
const ANNEES_EN_SEQUENCES: ReadonlySet<Annee | undefined> = new Set<Annee>(['S3', 'S4', 'S5', 'S6']);
/** Ordre d'une séquence du programme : savoir (Connaître), savoir-faire (Appliquer), compétence (Transférer). Jamais affiché. */
const ORDRE_PROCESSUS: Readonly<Record<Processus, number>> = { s: 0, f: 1, c: 2 };

/** Une unité de programme plus petite n'est pas une séquence (chaque ligne y est seule) ; plus grande, c'est un thème entier, pas une séquence de tâches. */
const TAILLE_MIN_SEQUENCE = 4;
const TAILLE_MAX_SEQUENCE = 60;

interface SequenceDeLigne { cle: string; titre: string }

/** Clé du module de programme d'une ligne du tronc commun (null si la ligne n'en a pas) : référentiel, année et intitulé. */
/** Un thème du référentiel (intitulé `i`, sinon `u`) doit réunir au moins ce nombre de lignes pour servir de module quand le programme n'en donne pas. */
const TAILLE_MIN_THEME = 3;
const TAILLE_MAX_THEME = 40;
const MIN_CARACTERES_DE_TITRE = 6;

interface ModuleDeLigne { cle: string; titre: string; duProgramme: boolean }

/** Module du programme WBE d'une ligne (`sq`), ou null. */
function moduleDuProgramme(e: EntreeReferentiel): ModuleDeLigne | null {
  return e.sq ? { cle: `${e.r}|${e.n ?? ''}|${e.sq}`, titre: e.sq, duProgramme: true } : null;
}

/**
 * Modules de repli du tronc commun, pour les matières dont le programme n'est pas rangé en modules (français, langues modernes, philosophie…) :
 * le thème `u` du référentiel s'il réunit 3 à 40 lignes, sinon l'intitulé `i`. Une ligne sans thème de bonne taille n'a pas de module.
 */
function modulesDeRepli(entrees: readonly EntreeReferentiel[]): Map<EntreeReferentiel, ModuleDeLigne> {
  const clePar = (e: EntreeReferentiel, niveau: 'u' | 'ui'): string => `${e.r}|${e.n ?? ''}|${niveau === 'u' ? '' : (e.i ?? '')}|${e.u ?? ''}`;
  const comptes = new Map<string, number>();
  const candidates = entrees.filter((e) => e.f === 'TC' && !e.sq && (e.u || e.i));
  for (const e of candidates) {
    for (const niveau of ['u', 'ui'] as const) comptes.set(`${niveau}|${clePar(e, niveau)}`, (comptes.get(`${niveau}|${clePar(e, niveau)}`) ?? 0) + 1);
  }
  const convient = (n: number | undefined): boolean => n !== undefined && n >= TAILLE_MIN_THEME && n <= TAILLE_MAX_THEME;
  /** Un code (« HME2 ») ou un mot isolé ne dit rien à l'agent : il ne sert pas de titre. */
  const lisible = (t: string): boolean => t.trim().length >= MIN_CARACTERES_DE_TITRE && !/^[A-Z]{2,5}\d+$/.test(t.trim());
  const modules = new Map<EntreeReferentiel, ModuleDeLigne>();
  for (const e of candidates) {
    const nettoye = (t: string | undefined): string => (t ?? '').replace(/\.$/, '').trim();
    if (e.u && lisible(e.u) && convient(comptes.get(`u|${clePar(e, 'u')}`))) modules.set(e, { cle: `~u|${clePar(e, 'u')}`, titre: nettoye(e.u), duProgramme: false });
    else if (e.i && lisible(e.i) && convient(comptes.get(`ui|${clePar(e, 'ui')}`))) modules.set(e, { cle: `~ui|${clePar(e, 'ui')}`, titre: nettoye(e.i), duProgramme: false });
  }
  return modules;
}

/**
 * Compétence d'un module du programme : celle que le programme écrit en tête du module (`cd`, sciences) ; sinon l'intitulé (`i`) le plus
 * fréquent de ses lignes « compétence » (maths : « Articuler des propriétés géométriques… »), sans point final ; vide si rien ne convient.
 */
function competenceDuModule(module: readonly Ligne[]): string {
  const ecrite = module.find((l) => l.entree.cd)?.entree.cd;
  if (ecrite) return ecrite;
  const comptes = new Map<string, number>();
  for (const { entree } of module) if (entree.t === 'c' && entree.i) comptes.set(entree.i, (comptes.get(entree.i) ?? 0) + 1);
  const [premier = ''] = [...comptes].sort((a, b) => b[1] - a[1]).map(([intitule]) => intitule);
  return premier.replace(/\.$/, '');
}

/**
 * Séquence du programme d'une ligne (ou null).
 * - Maths S3–S6 : un tableau du PDF = une page d'un référentiel (le code « 4UAA4 » seul ne l'identifie pas : il revient
 *   d'une section à l'autre en qualification).
 * - Autres compétences terminales (HGT / HPT) : l'unité de programme = l'intitulé `i` (sinon le thème `u`) d'un référentiel.
 * Le tronc commun (S1–S3, primaire) n'a pas de séquences : essayé en regroupant par thème et par année, le corpus gelé baisse
 * (un cas de moins dans chaque lot), car les lignes y sont fines et les thèmes larges. Il reste proposé ligne par ligne.
 */
function sequenceDe(e: EntreeReferentiel): SequenceDeLigne | null {
  if (e.q) return { cle: `${e.r}|${e.p ?? ''}`, titre: e.u ?? '' };
  if (e.f !== 'HGT' && e.f !== 'HPT') return null;
  const unite = e.i ?? e.u;
  return unite ? { cle: `${e.r}|${unite}`, titre: unite } : null;
}

export class IndexReferentiel {
  private readonly lignes: Ligne[];
  private readonly poids = new Map<string, number>();
  /** Lignes de chaque séquence du programme, d'après `cleSequence` (voir les tailles minimale et maximale ci-dessus). */
  private readonly sequences = new Map<string, Ligne[]>();
  private readonly titres = new Map<string, string>();
  /** Lignes de chaque module du programme du tronc commun (champ `sq`), dans l'ordre du programme. */
  private readonly modules = new Map<string, Ligne[]>();
  /** Processus (Connaître, Appliquer, Transférer) de chaque ligne : son type `t`, ou son verbe quand le type ne distingue rien dans son groupe. */
  private readonly processus = new Map<EntreeReferentiel, Processus>();
  private readonly modulesDeRepli = new Map<EntreeReferentiel, ModuleDeLigne>();
  private moduleDe(e: EntreeReferentiel): ModuleDeLigne | null { return moduleDuProgramme(e) ?? this.modulesDeRepli.get(e) ?? null; }
  private readonly dansSequence: ReadonlySet<Ligne>;
  /** Matière du jeu (champ `m` des lignes) : choisit la table d'alias de terrain. */
  private readonly matiere: string | undefined;

  constructor(toutes: readonly EntreeReferentiel[]) {
    const entrees = toutes.filter((x) => typeof x.a === 'string' && x.a.length > 0);
    this.matiere = entrees[0]?.m;
    const df = new Map<string, number>();
    this.lignes = entrees.map((entree) => {
      const attendu = new Set(racines(entree.a));
      const theme = new Set(racines(`${entree.i ?? ''} ${entree.u ?? ''} ${entree.q ? (entree.cd ?? '') : ''}`));
      for (const t of new Set([...attendu, ...theme])) df.set(t, (df.get(t) ?? 0) + 1);
      const titre = new Set(entree.f === 'MAN' ? racines(entree.i ?? '').filter((m) => !racinesAdministratives.has(m)) : []);
      const ligne = { entree, attendu, theme, titre };
      const sequence = sequenceDe(entree);
      if (sequence) {
        this.sequences.set(sequence.cle, [...(this.sequences.get(sequence.cle) ?? []), ligne]);
        this.titres.set(sequence.cle, sequence.titre);
      }
      return ligne;
    });
    const sansTypes = groupesSansTypes(entrees);
    for (const e of entrees) this.processus.set(e, sansTypes.has(`${e.r}|${e.n ?? ''}`) ? processusDuVerbe(e.a) : e.t);
    for (const [e, m] of modulesDeRepli(entrees)) this.modulesDeRepli.set(e, m);
    for (const ligne of this.lignes) {
      const module = this.moduleDe(ligne.entree);
      if (module) this.modules.set(module.cle, [...(this.modules.get(module.cle) ?? []), ligne]);
    }
    for (const [cle, lignes] of this.sequences) {
      if (lignes.length < TAILLE_MIN_SEQUENCE || lignes.length > TAILLE_MAX_SEQUENCE) {
        this.sequences.delete(cle);
        this.titres.delete(cle);
      }
    }
    this.dansSequence = new Set([...this.sequences.values()].flat());
    const n = entrees.length;
    for (const [t, c] of df) this.poids.set(t, Math.log((n + 1) / (c + 0.5)));
  }

  private processusDe(entree: EntreeReferentiel): Processus { return this.processus.get(entree) ?? entree.t; }

  get taille(): number { return this.lignes.length; }

  /** La ligne peut-elle être proposée à cet élève (langue, forme d'enseignement, en vigueur, pas déjà couverte par Fonctionnement) ? */
  private admissible(entree: EntreeReferentiel, ctx: Contexte): boolean {
    if (entree.l && ctx.langue && entree.l !== ctx.langue) return false;
    return formeCompatible(entree, ctx) && !DEJA_COUVERT.test(entree.a) && enVigueur(entree, ctx.rentree);
  }

  /** Proximité d'une ligne avec les mots de l'objectif, année comprise ; 0 = pas proposable ou sans rapport. */
  private noter({ entree, attendu, theme, titre }: Ligne, ctx: Contexte, mots: readonly string[], saisis: readonly string[]): number {
    if (!this.admissible(entree, ctx)) return 0;
    let score = 0;
    for (const t of mots) {
      const w = this.poids.get(t) ?? 0;
      if (attendu.has(t)) score += w;
      else if (theme.has(t)) score += w * 0.7;
    }
    // Les mots saisis par l'enseignant (avant les alias de terrain, qui en ajoutent) décident si l'objectif reprend le titre de la section.
    const repris = saisis.filter((t) => titre.has(t));
    const titreRepris = titre.size > 0 && saisis.length > 0 && repris.length >= saisis.length * PART_DU_TITRE_REPRISE && repris.length >= titre.size * PART_DU_TITRE_REPRISE;
    if (titreRepris) {
      // Le titre compte plein poids, comme si ses mots étaient dans la compétence : un titre d'un seul mot (« Vocabulaire ») ne doit pas perdre contre une autre année qui l'écrit dans sa phrase.
      score = Math.max(score, repris.reduce((somme, t) => somme + (this.poids.get(t) ?? 0), 0));
    }
    return score * facteurAnnee(entree.n, entree.nf, ctx.annee) * (titreRepris ? BONUS_TITRE_DE_MANUEL : 1);
  }

  /**
   * Propose au plus `k` pistes, les plus proches de l'objectif.
   * Quand l'objectif correspond à une séquence du programme, toutes les pistes viennent de cette séquence (voir `depuisSequence`) ;
   * sinon une piste par intitulé et par année. Aucune piste quand l'objectif est vague (« révisions », « interro »…).
   */
  suggerer(ctx: Contexte, k = PISTES_PAR_DEFAUT): Piste[] {
    const mots = [...new Set(racines(developper(ctx.objectif, this.matiere)))].filter((t) => !racinesAdministratives.has(t));
    if (!mots.length) return [];
    const saisis = [...new Set(racines(ctx.objectif))].filter((t) => !racinesAdministratives.has(t));
    const notes = new Map<Ligne, number>(this.lignes.map((l) => [l, this.noter(l, ctx, mots, saisis)]));
    const meilleures = new Map<string, Piste>();
    for (const ligne of this.lignes) {
      const score = notes.get(ligne) ?? 0;
      if (score <= 0) continue;
      const { entree } = ligne;
      // Une section de manuel porte trois compétences (Connaître, Appliquer, Transférer) sous le même titre : chacune reste proposable.
      const cle = entree.f === 'MAN' ? entree.a : `${entree.i ?? entree.a.slice(0, 40)}|${entree.n ?? ''}`;
      const actuelle = meilleures.get(cle);
      if (!actuelle || score > actuelle.score) {
        meilleures.set(cle, { entree, score, ecartAnnee: entree.n && ctx.annee && !dans(entree, ctx.annee) ? entree.n : null });
      }
    }
    const triees = [...meilleures.values()].sort((a, b) => b.score - a.score);
    const premier = triees[0];
    if (!premier) return [];
    const duProgramme = ANNEES_EN_SEQUENCES.has(ctx.annee) ? this.depuisSequence(ctx, notes, k) : null;
    if (duProgramme) return duProgramme;
    const vus = new Set<string>();
    const choisies = triees.filter((p) => p.score >= premier.score * SEUIL_RELATIF && !vus.has(p.entree.a) && vus.add(p.entree.a)).slice(0, k);
    return this.avecModuleDuProgramme(choisies, ctx, notes, k);
  }

  /**
   * Tronc commun : le module du programme de la meilleure piste qui en a un est nommé, ses pistes passent en tête dans l'ordre Connaître, Appliquer,
   * Transférer, et « Voir d'autres pistes » le complète avec le reste du module (un module du tronc commun est petit : la ligne la plus proche suffit à le désigner). Les autres pistes restent proposées après lui, sans titre.
   * La sélection ligne par ligne ne change pas : un module trop large ferait perdre des pistes pertinentes (corpus gelé).
   */
  private avecModuleDuProgramme(pistes: Piste[], ctx: Contexte, notes: ReadonlyMap<Ligne, number>, k: number): Piste[] {
    // Un module n'est nommé que s'il contient une piste presque aussi bonne que la meilleure, ou au moins deux des pistes : sinon le titre décrirait un autre sujet.
    const meilleurScore = pistes[0]?.score ?? 0;
    const parModule = new Map<string, number>();
    for (const p of pistes) {
      const cleDeLaPiste = this.moduleDe(p.entree)?.cle;
      if (cleDeLaPiste) parModule.set(cleDeLaPiste, (parModule.get(cleDeLaPiste) ?? 0) + 1);
    }
    const convaincant = (p: Piste): boolean => {
      const cleDeLaPiste = this.moduleDe(p.entree)?.cle;
      return Boolean(cleDeLaPiste) && (p.score >= meilleurScore * SEUIL_MODULE_NOMME || (parModule.get(cleDeLaPiste ?? '') ?? 0) >= TACHES_PROCHES_MINIMUM);
    };
    const tete = pistes.find(convaincant)?.entree;
    const cle = tete ? (this.moduleDe(tete)?.cle ?? null) : null;
    const module = cle ? this.modules.get(cle) : undefined;
    if (!tete || !module) return pistes;
    const duModule = pistes.filter((p) => this.moduleDe(p.entree)?.cle === cle);
    const autres = pistes.filter((p) => this.moduleDe(p.entree)?.cle !== cle);
    const moduleDeLaTete = this.moduleDe(tete) as ModuleDeLigne;
    // Un module du programme est une séquence : on la complète en entier. Un thème de repli est large : on ne complète qu'avec les lignes qui ont un rapport avec l'objectif.
    const deja = new Set(pistes.map((p) => p.entree.a));
    const reste = k > PISTES_PAR_DEFAUT
      ? module.filter((l) => !deja.has(l.entree.a) && this.admissible(l.entree, ctx) && (moduleDeLaTete.duProgramme || (notes.get(l) ?? 0) > 0)).slice(0, k - pistes.length)
        .map((l) => ({ entree: l.entree, score: notes.get(l) ?? 0, ecartAnnee: l.entree.n && ctx.annee && !dans(l.entree, ctx.annee) ? l.entree.n : null }))
      : [];
    const description = this.moduleDe(tete);
    const sequence = { titre: description?.titre ?? '', competence: description?.duProgramme ? competenceDuModule(module) : '' };
    const rangees = [...duModule, ...reste]
      .map((p) => ({ ...p, sequence }))
      .sort((a, b) => ORDRE_PROCESSUS[this.processusDe(a.entree)] - ORDRE_PROCESSUS[this.processusDe(b.entree)]);
    return [...rangees, ...autres];
  }

  /**
   * Séquence du programme la plus proche de l'objectif (meilleure ligne, appuyée par les suivantes), à condition que sa meilleure ligne
   * ne soit pas battue par une ligne qui n'appartient à aucune séquence (tronc commun, autres référentiels). Pistes : celles qui correspondent à l'objectif, puis — pour
   * « Voir d'autres pistes » — le reste de la séquence ; toujours dans l'ordre Connaître, Appliquer, Transférer.
   */
  private depuisSequence(ctx: Contexte, notes: ReadonlyMap<Ligne, number>, k: number): Piste[] | null {
    let retenue: Ligne[] | null = null;
    let sommeRetenue = 0;
    let cleRetenue = '';
    for (const [cle, lignes] of this.sequences) {
      const [premiere = 0, ...suivantes] = lignes.map((l) => notes.get(l) ?? 0).sort((a, b) => b - a);
      const somme = premiere + POIDS_D_APPUI * suivantes.slice(0, LIGNES_D_APPUI).reduce((s, x) => s + x, 0);
      if (somme > sommeRetenue) { retenue = lignes; sommeRetenue = somme; cleRetenue = cle; }
    }
    if (!retenue) return null;
    const note = (l: Ligne): number => notes.get(l) ?? 0;
    const meilleur = Math.max(...retenue.map(note));
    const horsProgramme = Math.max(0, ...this.lignes.filter((l) => !this.dansSequence.has(l)).map((l) => notes.get(l) ?? 0));
    if (meilleur < horsProgramme) return null;
    const proposables = retenue.filter((l) => this.admissible(l.entree, ctx));
    const proches = proposables.filter((l) => note(l) >= meilleur * SEUIL_RELATIF).sort((a, b) => note(b) - note(a)).slice(0, k);
    // Compléter par le reste de la séquence n'a de sens que si elle correspond vraiment à l'objectif (au moins deux tâches proches) :
    // sinon une seule ligne chanceuse ferait défiler des tâches sans rapport.
    const convaincante = proches.length >= TACHES_PROCHES_MINIMUM;
    const reste = k > PISTES_PAR_DEFAUT && convaincante ? proposables.filter((l) => !proches.includes(l)).slice(0, k - proches.length) : [];
    const premiere = retenue[0]?.entree;
    const sequence = { titre: this.titres.get(cleRetenue) ?? '', competence: premiere?.cd ?? '' };
    const vus = new Set<string>();
    return [...proches, ...reste]
      .sort((a, b) => ORDRE_PROCESSUS[this.processusDe(a.entree)] - ORDRE_PROCESSUS[this.processusDe(b.entree)] || retenue.indexOf(a) - retenue.indexOf(b))
      .filter((l) => !vus.has(l.entree.a) && vus.add(l.entree.a))
      .map((l) => ({
        entree: l.entree,
        score: note(l),
        ecartAnnee: l.entree.n && ctx.annee && !dans(l.entree, ctx.annee) ? l.entree.n : null,
        sequence
      }));
  }
}

function formeCompatible(e: EntreeReferentiel, ctx: Contexte): boolean {
  if (e.f === 'TC' || e.f === 'SOC' || e.f === 'MAN' || !ctx.forme) return true;
  return e.f === 'HGT' ? ctx.forme === 'G' || ctx.forme === 'TTR' : ctx.forme === 'TQ' || ctx.forme === 'P';
}

/** Même année : plein poids ; année voisine : légèrement moins ; plus loin : nettement moins (mais jamais exclu). */
function dans(e: EntreeReferentiel, cible: Annee): boolean {
  if (!e.n) return true;
  const i = ANNEES.indexOf(cible);
  return i >= ANNEES.indexOf(e.n) && i <= ANNEES.indexOf(e.nf ?? e.n);
}

function facteurAnnee(a: Annee | undefined, fin: Annee | undefined, cible: Annee | undefined): number {
  if (!a || !cible) return 1;
  if (dans({ n: a, nf: fin } as EntreeReferentiel, cible)) return 1;
  const debut = ANNEES.indexOf(a);
  const d = ANNEES.indexOf(cible) - (ANNEES.indexOf(cible) > debut ? ANNEES.indexOf(fin ?? a) : debut);
  if (d === 0) return 1;
  if (d === 1) return 0.85;
  if (d === -1) return 0.8;
  return d > 1 ? 0.6 : 0.4;
}
