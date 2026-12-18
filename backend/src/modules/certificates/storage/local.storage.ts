
import { randomUUID } from "node:crypto";
import fs, { type FileHandle } from "node:fs/promises";
import path from "node:path";

import type { CertificateStorage } from "../certificate.storage.interface.js";

export class LocalCertificateStorage implements CertificateStorage {
  constructor(private readonly baseDirectory: string) {
    if (!baseDirectory.trim()) {
      throw new Error("Certificate storage directory cannot be empty.");
    }

    const resolvedBaseDirectory = path.resolve(baseDirectory);
    if (resolvedBaseDirectory === path.parse(resolvedBaseDirectory).root) {
      throw new Error("Certificate storage directory cannot be a filesystem root.");
    }
    this.baseDirectory = resolvedBaseDirectory;
  }

  private resolveKey(key: string): string {
    const normalizedKey = key.replace(/\\/g, "/");
    const segments = normalizedKey.split("/");

    if (
      !normalizedKey.trim() ||
      normalizedKey.length > 1024 ||
      segments.length > 16 ||
      path.posix.isAbsolute(normalizedKey) ||
      path.win32.isAbsolute(key) ||
      /^[a-zA-Z]:/.test(normalizedKey) ||
      segments.some(
        (segment) =>
          !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(segment) ||
          segment === "." ||
          segment === "..",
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

  private async assertNoSymlinkComponents(
    targetPath: string,
    allowMissing = false,
  ): Promise<void> {
    const absolutePath = path.resolve(targetPath);
    const root = path.parse(absolutePath).root;
    const segments = path.relative(root, absolutePath)
      .split(path.sep)
      .filter(Boolean);
    const pathsToCheck = [
      root,
      ...segments.map((_, index) => path.join(root, ...segments.slice(0, index + 1))),
    ];

    for (const [index, currentPath] of pathsToCheck.entries()) {
      try {
        const stats = await fs.lstat(currentPath);

        if (stats.isSymbolicLink()) {
          throw new Error(
            "Symbolic links are not allowed in certificate storage.",
          );
        }
        if (index < pathsToCheck.length - 1 && !stats.isDirectory()) {
          throw new Error("Invalid directory in certificate storage.");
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
    // Check existing ancestors before recursive mkdir so a configured symlink
    // cannot cause directory creation outside the configured storage root.
    const relativeDirectories = path
      .relative(this.baseDirectory, directory)
      .split(path.sep)
      .filter(Boolean)
      .map((_, index, segments) =>
        path.join(this.baseDirectory, ...segments.slice(0, index + 1)),
      );
    const managedDirectories = [this.baseDirectory, ...relativeDirectories];
    const newlyCreatedDirectories: string[] = [];

    for (const managedDirectory of managedDirectories) {
      try {
        await fs.lstat(managedDirectory);
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ENOENT"
        ) {
          newlyCreatedDirectories.push(managedDirectory);
        } else {
          throw error;
        }
      }
    }

    await this.assertNoSymlinkComponents(directory, true);
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    await this.assertNoSymlinkComponents(directory);

    // Restrict only directories created by this operation. Existing configured
    // directories may be shared with other application data, so their modes
    // are left untouched and must be secured by deployment configuration.
    if (process.platform !== "win32") {
      for (const managedDirectory of newlyCreatedDirectories) {
        await fs.chmod(managedDirectory, 0o700);
      }
    }
  }

  private async openVerifiedFile(filePath: string): Promise<FileHandle> {
    await this.assertNoSymlinkComponents(filePath);
    const handle = await fs.open(filePath, "r");

    try {
      const openedFile = await handle.stat();
      const pathEntry = await fs.lstat(filePath);
      await this.assertNoSymlinkComponents(filePath);

      if (
        !openedFile.isFile() ||
        pathEntry.isSymbolicLink() ||
        openedFile.dev !== pathEntry.dev ||
        openedFile.ino !== pathEntry.ino
      ) {
        throw new Error("Certificate storage entry changed during access.");
      }

      return handle;
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  async save(key: string, content: Buffer): Promise<string> {
    if (!Buffer.isBuffer(content) || content.length === 0) {
      throw new Error("Certificate content cannot be empty.");
    }

    const filePath = this.resolveKey(key);
    const directory = path.dirname(filePath);

    await this.ensureSafeDirectory(directory);
    await this.assertNoSymlinkComponents(filePath, true);

    const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
    let temporaryHandle: FileHandle | undefined;

    try {
      temporaryHandle = await fs.open(temporaryPath, "wx", 0o600);
      await temporaryHandle.writeFile(content);
      await temporaryHandle.sync();
      await temporaryHandle.close();
      temporaryHandle = undefined;

      await this.assertNoSymlinkComponents(filePath, true);
      // link() publishes the fully written temporary inode atomically and
      // fails with EEXIST instead of replacing a previously stored PDF.
      await fs.link(temporaryPath, filePath);
    } catch (error) {
      await temporaryHandle?.close().catch(() => undefined);
      await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }

    await fs.unlink(temporaryPath).catch(() => undefined);

    return key;
  }

  async read(key: string): Promise<Buffer> {
    const filePath = this.resolveKey(key);

    const handle = await this.openVerifiedFile(filePath);
    try {
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveKey(key);

    await this.assertNoSymlinkComponents(filePath, true);

    try {
      const stats = await fs.lstat(filePath);
      if (stats.isSymbolicLink() || !stats.isFile()) {
        throw new Error("Invalid certificate storage file.");
      }
      await this.assertNoSymlinkComponents(filePath);
      // unlink never recursively removes a directory and does not follow a
      // leaf symlink if the entry changes after validation.
      await fs.unlink(filePath);
    } catch (error) {
      if (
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

  async exists(key: string): Promise<boolean> {
    const filePath = this.resolveKey(key);

    try {
      const handle = await this.openVerifiedFile(filePath);
      await handle.close();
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
