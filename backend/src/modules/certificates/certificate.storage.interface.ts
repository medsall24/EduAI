
export interface CertificateStorage {
  /**
   * Enregistre un fichier PDF et retourne sa référence de stockage.
   */
  save(
    key: string,
    content: Buffer,
  ): Promise<string>;

  /**
   * Récupère le contenu d'un fichier PDF.
   */
  read(key: string): Promise<Buffer>;

  /**
   * Supprime un fichier PDF.
   */
  delete(key: string): Promise<void>;

  /**
   * Vérifie l'existence d'un fichier.
   */
  exists(key: string): Promise<boolean>;
}
