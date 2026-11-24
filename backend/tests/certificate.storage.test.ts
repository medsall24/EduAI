
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { LocalCertificateStorage } from "../src/modules/certificates/storage/local.storage.js";

describe("LocalCertificateStorage", () => {
  let temporaryDirectory: string;
  let storage: LocalCertificateStorage;

  beforeEach(async () => {
    temporaryDirectory = await fs.mkdtemp(
      path.join(os.tmpdir(), "eduai-certificates-"),
    );

    storage = new LocalCertificateStorage(temporaryDirectory);
  });

  afterEach(async () => {
    await fs.rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });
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
  });
});
