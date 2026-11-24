
import "dotenv/config";
import path from "node:path";

export type StorageDriver = "local";

export interface StorageConfig {
  driver: StorageDriver;
  localDirectory: string;
}

function getStorageConfig(): StorageConfig {
  const driver = (
    process.env["CERTIFICATE_STORAGE_DRIVER"] ?? "local"
  ).trim().toLowerCase();

  if (driver !== "local") {
    throw new Error(
      `Unsupported certificate storage driver: ${driver}`,
    );
  }

  const configuredDirectory = (
    process.env["CERTIFICATE_STORAGE_LOCAL_DIR"] ??
    "storage/certificates"
  ).trim();

  if (!configuredDirectory) {
    throw new Error(
      "CERTIFICATE_STORAGE_LOCAL_DIR cannot be empty.",
    );
  }

  return {
    driver,
    localDirectory: path.resolve(process.cwd(), configuredDirectory),
  };
}

export const storageConfig = getStorageConfig();
