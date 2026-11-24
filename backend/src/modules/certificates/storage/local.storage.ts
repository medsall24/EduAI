
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import type { CertificateStorage } from "../certificate.storage.interface.js";

export class LocalCertificateStorage implements CertificateStorage {
  constructor(private readonly baseDirectory: string) {
    if (!baseDirectory.trim()) {
      throw new Error("Certificate storage directory cannot be empty.");
    }

    this.baseDirectory = path.resolve(baseDirectory);
  }

  private resolveKey(key: string): string {
    const normalizedKey = key.replace(/\\/g, "/");

    if (
      !normalizedKey.trim() ||
      path.posix.isAbsolute(normalizedKey) ||
      path.win32.isAbsolute(key) ||
      /^[a-zA-Z]:/.test(normalizedKey) ||
      normalizedKey.split("/").some(
        (segment) => !segment || segment === "." || segment === "..",
      )
    ) {
      throw new Error("Invalid certificate storage key.");
    }

    const resolvedPath = path.resolve(this.baseDirectory, normalizedKey);
    const relativePath = path.relative(this.baseDirectory, resolvedPath);

    if (
      !relativePath ||
      relativePath === ".." ||
      relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath)
    ) {
      throw new Error("Certificate storage path is not allowed.");
    }

    return resolvedPath;
  }

  private async assertNotSymlink(
    targetPath: string,
    allowMissing = false,
  ): Promise<void> {
    const relativePath = path.relative(this.baseDirectory, targetPath);

    const pathsToCheck = [
      this.baseDirectory,
      ...relativePath.split(path.sep).map((_, index, segments) =>
        path.join(this.baseDirectory, ...segments.slice(0, index + 1)),
      ),
    ];

    for (const currentPath of pathsToCheck) {
      try {
        const stats = await fs.lstat(currentPath);

        if (stats.isSymbolicLink()) {
          throw new Error(
            "Symbolic links are not allowed in certificate storage.",
          );
        }
      } catch (error) {
        if (
          allowMissing &&
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ENOENT"
        ) {
          return;
        }

        throw error;
      }
    }
  }

  private async ensureSafeDirectory(directory: string): Promise<void> {
    await fs.mkdir(this.baseDirectory, { recursive: true });
    await this.assertNotSymlink(this.baseDirectory);

    const relativeDirectory = path.relative(
      this.baseDirectory,
      directory,
    );

    let currentDirectory = this.baseDirectory;

    for (const segment of relativeDirectory.split(path.sep)) {
      if (!segment) continue;

      currentDirectory = path.join(currentDirectory, segment);

      await fs.mkdir(currentDirectory).catch((error: unknown) => {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "EEXIST"
        ) {
          return;
        }

        throw error;
      });

      const stats = await fs.lstat(currentDirectory);

      if (stats.isSymbolicLink() || !stats.isDirectory()) {
        throw new Error(
          "Invalid directory in certificate storage.",
        );
      }
    }
  }

  async save(key: string, content: Buffer): Promise<string> {
    if (!Buffer.isBuffer(content) || content.length === 0) {
      throw new Error("Certificate content cannot be empty.");
    }

    const filePath = this.resolveKey(key);
    const directory = path.dirname(filePath);

    await this.ensureSafeDirectory(directory);
    await this.assertNotSymlink(filePath, true);

    const temporaryPath = `${filePath}.${randomUUID()}.tmp`;

    try {
      await fs.writeFile(temporaryPath, content, {
        mode: 0o600,
        flag: "wx",
      });

      await this.assertNotSymlink(filePath, true);
      await fs.rename(temporaryPath, filePath);
    } catch (error) {
      await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }

    return key;
  }

  async read(key: string): Promise<Buffer> {
    const filePath = this.resolveKey(key);

    await this.assertNotSymlink(filePath);

    return fs.readFile(filePath);
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveKey(key);

    await this.assertNotSymlink(filePath, true);

    await fs.rm(filePath, { force: true });
  }

  async exists(key: string): Promise<boolean> {
    const filePath = this.resolveKey(key);

    try {
      await this.assertNotSymlink(filePath);
      await fs.access(filePath);
      return true;
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return false;
      }

      throw error;
    }
  }
}
