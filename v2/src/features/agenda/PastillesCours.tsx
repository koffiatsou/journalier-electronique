interface Props {
  /** Cours donné. */
  donne: string;
  /** Cours qui était à l'horaire. */
  prevu: string;
  /** Repères écrits après le cours donné (lieu, mention « absence »). */
  apres?: string;
}

/**
 * Cours remplacé dans une case de l'agenda, sur deux lignes : le cours donné (bulle pleine), puis celui qu'il remplace
 * (bulle en pointillés, barré). Les périodes ne sont pas répétées : la place de la case les dit, et son nom accessible aussi.
 */
export function PastillesCours({ donne, prevu, apres }: Props) {
  return (
    <>
      <small className="evt-cours"><span className="evt-pastille">{donne}</span>{apres ? <span className="evt-apres">{apres}</span> : null}</small>
      <small className="evt-cours"><s className="evt-pastille prevu">{prevu}</s></small>
    </>
  );
}
