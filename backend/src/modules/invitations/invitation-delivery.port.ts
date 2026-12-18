/** Contrat d'envoi à brancher sur le transport fourni par l'entreprise.
 * Aucun fournisseur concret n'est appelé par le backend dans cette livraison.
 */
export interface InvitationDeliveryMessage {
  recipient: string;
  organizationName: string;
  acceptanceToken: string;
  expiresAt: Date;
  locale: "FR" | "EN" | "AR";
}

export interface InvitationDeliveryPort {
  sendInvitation(message: InvitationDeliveryMessage): Promise<void>;
}
