import { Component } from 'react';
import type { ReactNode } from 'react';

interface Props {
  /** Change quand on passe à autre chose (autre écran, autre élève) : le contenu est alors affiché de nouveau. */
  repere?: string;
  /** Ce qui s'affiche à la place du contenu qui a planté. */
  secours: (erreur: unknown, reessayer: () => void) => ReactNode;
  children: ReactNode;
}

interface Etat {
  /** L'erreur est rangée dans un objet : le code peut lever n'importe quelle valeur, `null` compris. */
  plantage: { erreur: unknown } | null;
  repere: string | undefined;
}

/**
 * Filet d'erreur : sans lui, une erreur pendant l'affichage d'un seul composant fait retirer toute l'application par
 * React, et la page devient blanche sans un mot. React ne le permet qu'avec une classe.
 */
export class FiletErreur extends Component<Props, Etat> {
  override state: Etat = { plantage: null, repere: this.props.repere };

  static getDerivedStateFromError(erreur: unknown): Partial<Etat> {
    return { plantage: { erreur } };
  }

  static getDerivedStateFromProps(props: Props, etat: Etat): Partial<Etat> | null {
    return props.repere === etat.repere ? null : { plantage: null, repere: props.repere };
  }

  reessayer = (): void => { this.setState({ plantage: null }); };

  override render(): ReactNode {
    const { plantage } = this.state;
    return plantage ? this.props.secours(plantage.erreur, this.reessayer) : this.props.children;
  }
}
