
/**
 * Erreur applicative contrôlée.
 *
 * Permet de définir :
 * - le statut HTTP ;
 * - un message de secours ;
 * - une clé de traduction facultative.
 *
 * Les détails internes ne doivent jamais être exposés au client.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly translationKey?: string,
  ) {
    super(message);

    this.name = "AppError";

    Object.setPrototypeOf(this, new.target.prototype);
  }
}
