
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { LocalCertificateStorage } from "../src/modules/certificates/storage/local.storage.js";

describe("LocalCertificateStorage", () => {
  let temporaryDirectory: string;
  let symlinkTargetDirectory: string;
  let storage: LocalCertificateStorage;

  beforeEach(async () => {
    temporaryDirectory = await fs.mkdtemp(
      path.join(os.tmpdir(), "eduai-certificates-"),
    );
    symlinkTargetDirectory = await fs.mkdtemp(
      path.join(os.tmpdir(), "eduai-certificate-target-"),
    );

    storage = new LocalCertificateStorage(temporaryDirectory);
  });

  afterEach(async () => {
    await fs.rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });
    await fs.rm(symlinkTargetDirectory, {
      recursive: true,
      force: true,
    });
  });

  it("should reject a filesystem root as the storage directory", () => {
    const filesystemRoot = path.parse(path.resolve(path.sep)).root;
    expect(() => new LocalCertificateStorage(filesystemRoot)).toThrow(
      "Certificate storage directory cannot be a filesystem root.",
    );
  });

  describe("save()", () => {
    it("should save a PDF and return its storage key", async () => {
      const key = "tenant-1/certificate-1.pdf";
      const content = Buffer.from("%PDF-1.4 test content");

      const result = await storage.save(key, content);

      expect(result).toBe(key);
      expect(await storage.exists(key)).toBe(true);
      expect(await fs.readFile(path.join(temporaryDirectory, key))).toEqual(
        content,
      );
    });

    it("should create nested directories automatically", async () => {
      const key = "tenant-1/2026/certificate-1.pdf";

      await storage.save(key, Buffer.from("PDF content"));

      expect(await storage.exists(key)).toBe(true);
    });

    it("should reject empty content", async () => {
      await expect(
        storage.save("certificate.pdf", Buffer.alloc(0)),
      ).rejects.toThrow("Certificate content cannot be empty.");
    });

    it("should not replace a previously stored certificate", async () => {
      const key = "tenant-1/certificate-1.pdf";
      const originalContent = Buffer.from("original certificate PDF");
      await storage.save(key, originalContent);

      await expect(
        storage.save(key, Buffer.from("replacement PDF")),
      ).rejects.toMatchObject({ code: "EEXIST" });

      await expect(storage.read(key)).resolves.toEqual(originalContent);
    });

    it("should reject invalid storage keys", async () => {
      await expect(
        storage.save("../outside.pdf", Buffer.from("PDF")),
      ).rejects.toThrow("Invalid certificate storage key.");
    });
  });

  describe("read()", () => {
    it("should return the saved file content", async () => {
      const key = "certificate.pdf";
      const content = Buffer.from("PDF content");

      await storage.save(key, content);

      const result = await storage.read(key);

      expect(result).toEqual(content);
    });

    it("should reject when the file does not exist", async () => {
      await expect(storage.read("missing.pdf")).rejects.toMatchObject({
        code: "ENOENT",
      });
    });
  });

  describe("delete()", () => {
    it("should delete an existing file", async () => {
      const key = "certificate.pdf";

      await storage.save(key, Buffer.from("PDF content"));
      await storage.delete(key);

      expect(await storage.exists(key)).toBe(false);
    });

    it("should not fail when the file does not exist", async () => {
      await expect(storage.delete("missing.pdf")).resolves.toBeUndefined();
    });
  });

  describe("exists()", () => {
    it("should return false when the file does not exist", async () => {
      expect(await storage.exists("missing.pdf")).toBe(false);
    });

    it("should return true when the file exists", async () => {
      const key = "certificate.pdf";

      await storage.save(key, Buffer.from("PDF content"));

      expect(await storage.exists(key)).toBe(true);
    });
  });

  describe("security", () => {
    it("should reject path traversal attempts", async () => {
      await expect(storage.read("../outside.pdf")).rejects.toThrow(
        "Invalid certificate storage key.",
      );

      await expect(storage.read("tenant-1/../../outside.pdf")).rejects.toThrow(
        "Invalid certificate storage key.",
      );
    });

    it("should reject absolute paths", async () => {
      const absolutePath = path.join(
        temporaryDirectory,
        "outside.pdf",
      );

      await expect(storage.read(absolutePath)).rejects.toThrow(
        "Invalid certificate storage key.",
      );
    });

    it("should reject Windows alternate streams and malformed key segments", async () => {
      await expect(storage.read("certificate.pdf:secret")).rejects.toThrow(
        "Invalid certificate storage key.",
      );
      await expect(storage.read("tenant-1//certificate.pdf")).rejects.toThrow(
        "Invalid certificate storage key.",
      );
    });

    it("should reject a symlinked ancestor before creating a storage directory", async () => {
      const linkPath = path.join(temporaryDirectory, "linked-root");
      await fs.symlink(
        symlinkTargetDirectory,
        linkPath,
        process.platform === "win32" ? "junction" : "dir",
      );

      const linkedStorage = new LocalCertificateStorage(
        path.join(linkPath, "certificates"),
      );

      await expect(
        linkedStorage.save("certificate.pdf", Buffer.from("PDF")),
      ).rejects.toThrow(
        "Symbolic links are not allowed in certificate storage.",
      );

      await expect(
        fs.access(path.join(symlinkTargetDirectory, "certificates")),
      ).rejects.toMatchObject({ code: "ENOENT" });
    });

    it("should not read or delete a certificate through a symlinked directory", async () => {
      const outsideCertificate = path.join(
        symlinkTargetDirectory,
        "certificate.pdf",
      );
      const originalContent = Buffer.from("outside certificate");
      await fs.writeFile(outsideCertificate, originalContent);
      await fs.symlink(
        symlinkTargetDirectory,
        path.join(temporaryDirectory, "linked-tenant"),
        process.platform === "win32" ? "junction" : "dir",
      );

      const key = "linked-tenant/certificate.pdf";
      await expect(storage.read(key)).rejects.toThrow(
        "Symbolic links are not allowed in certificate storage.",
      );
      await expect(storage.delete(key)).rejects.toThrow(
        "Symbolic links are not allowed in certificate storage.",
      );
      await expect(fs.readFile(outsideCertificate)).resolves.toEqual(
        originalContent,
      );
    });

    it.skipIf(process.platform === "win32")(
      "should create private POSIX directories and files",
      async () => {
        const key = "tenant-1/certificate.pdf";
        await storage.save(key, Buffer.from("PDF"));

        const directoryMode =
          (await fs.stat(temporaryDirectory)).mode & 0o777;
        const nestedDirectoryMode =
          (await fs.stat(path.join(temporaryDirectory, "tenant-1"))).mode & 0o777;
        const fileMode =
          (await fs.stat(path.join(temporaryDirectory, key))).mode & 0o777;

        expect(directoryMode).toBe(0o700);
        expect(nestedDirectoryMode).toBe(0o700);
        expect(fileMode).toBe(0o600);
      },
    );
  });
});
