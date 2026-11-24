
// Importation de la configuration centralisée du stockage.
import { storageConfig } from "../../../config/storage.config.js";

// Importation du contrat commun que tous les fournisseurs de stockage devront respecter.
import type { CertificateStorage } from "../certificate.storage.interface.js";

// Importation de l'implémentation du stockage local.
import { LocalCertificateStorage } from "./local.storage.js";

/**
 * Factory responsable de créer le fournisseur de stockage des certificats.
 *
 * Cette fonction permet de découpler les services métier de l'implémentation
 * physique du stockage. Un futur fournisseur cloud pourra être ajouté ici
 * sans modifier les services qui utilisent l'interface CertificateStorage.
 *
 * @returns Une instance respectant le contrat CertificateStorage.
 */
export function createCertificateStorage(): CertificateStorage {
  // Sélection du fournisseur en fonction de la configuration de l'application.
  switch (storageConfig.driver) {
    // Utilisation du système de fichiers local.
    case "local":
      return new LocalCertificateStorage(
        storageConfig.localDirectory,
      );

    // Vérification TypeScript garantissant que tous les fournisseurs
    // déclarés dans StorageDriver sont correctement pris en charge.
    default: {
      const unsupportedDriver: never = storageConfig.driver;

      throw new Error(
        `Unsupported certificate storage driver: ${unsupportedDriver}`,
      );
    }
  }
}

// Création de l'instance unique du fournisseur de stockage.
export const certificateStorage = createCertificateStorage();
