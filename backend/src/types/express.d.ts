
import type { AuthUser } from "./auth.types.js";
import type {
  SupportedLocale,
  TextDirection,
} from "../modules/i18n/i18n.types.js";

declare global {
  namespace Express {
    interface Request {
      // Utilisateur authentifié ajouté par le middleware JWT.
      user?: AuthUser;
    }

    interface Locals {
      // Langue détectée depuis le navigateur.
      browserLocale?: SupportedLocale;

      // Langue définitive utilisée pour la réponse.
      locale?: SupportedLocale;

      // Sens de lecture de la langue.
      direction?: TextDirection;
    }
  }
}

export {};
