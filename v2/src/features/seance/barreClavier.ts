import { useEffect } from 'react';

/*
 * Barre « Enregistrer la séance » sur tablette : elle reste toujours visible, sauf quand le clavier virtuel est
 * réellement ouvert (une barre fixe remonterait alors au milieu de l'écran, au-dessus du clavier).
 * Avant (jusqu'au 03/12/2026), elle s'effaçait en descendant et dès qu'un champ avait le focus, menus compris :
 * après un choix dans une liste ou le clavier refermé, le champ gardait le focus et la barre restait cachée.
 */

/** Attribut posé sur `<html>` quand le clavier virtuel recouvre l'écran ; lu par `seance.css`. */
export const ATTRIBUT_CLAVIER = 'data-clavier';

/**
 * Perte de hauteur visible au-delà de laquelle le clavier est ouvert. Un clavier de tablette prend 250 px et plus ;
 * la barre d'adresse qui se replie ou se déplie en défilant, moins de 100 px.
 */
export const ECART_CLAVIER_PX = 150;

/** Types de champ `<input>` qui n'ouvrent pas de clavier (cases, boutons, sélecteurs de date ou d'heure, curseurs…). */
const SANS_CLAVIER = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'date', 'time', 'datetime-local', 'month', 'week', 'range', 'color', 'file', 'hidden', 'image']);

/** Élément tel que le décrit le navigateur : seul son nom de balise et son type comptent. */
interface Cible { tagName?: string; type?: string }

/** Vrai pour un champ qui ouvre le clavier virtuel : zone de texte, ou `<input>` à taper (pas une liste déroulante). */
export function ouvreLeClavier(cible: Cible | null | undefined): boolean {
  const balise = cible?.tagName?.toUpperCase();
  if (balise === 'TEXTAREA') return true;
  return balise === 'INPUT' && !SANS_CLAVIER.has((cible?.type ?? 'text').toLowerCase());
}

/** Vrai si la hauteur visible a perdu plus que `ECART_CLAVIER_PX` par rapport à la plus grande vue dans la même orientation. */
export function clavierOuvert(hauteurVisible: number, hauteurReference: number): boolean {
  return hauteurReference - hauteurVisible > ECART_CLAVIER_PX;
}

/**
 * Pose `data-clavier` sur `<html>` pendant que le clavier virtuel est ouvert sur un champ à taper.
 * Hauteur mesurée par `visualViewport` (multipliée par le zoom : un pincement n'est pas un clavier) ; la référence
 * repart à chaque changement de largeur (rotation de la tablette). Sans `visualViewport`, la barre ne se cache jamais.
 */
export function useBarreSousClavier(): void {
  useEffect(() => {
    const vue = window.visualViewport;
    if (!vue) return undefined;
    const racine = document.documentElement;
    let largeur = vue.width * vue.scale;
    let reference = vue.height * vue.scale;
    const mettreAJour = () => {
      const l = vue.width * vue.scale;
      const h = vue.height * vue.scale;
      if (Math.abs(l - largeur) > 1) { largeur = l; reference = h; }
      reference = Math.max(reference, h);
      const cache = ouvreLeClavier(document.activeElement) && clavierOuvert(h, reference);
      if (cache) racine.setAttribute(ATTRIBUT_CLAVIER, '');
      else racine.removeAttribute(ATTRIBUT_CLAVIER);
    };
    vue.addEventListener('resize', mettreAJour);
    document.addEventListener('focusin', mettreAJour);
    document.addEventListener('focusout', mettreAJour);
    return () => {
      vue.removeEventListener('resize', mettreAJour);
      document.removeEventListener('focusin', mettreAJour);
      document.removeEventListener('focusout', mettreAJour);
      racine.removeAttribute(ATTRIBUT_CLAVIER);
    };
  }, []);
}
