import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Jeton porteur imprévisible; seul son hash SHA-256 est persisté. */
export function createInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function invitationTokensMatch(
  candidate: string,
  storedHash: string,
): boolean {
  const candidateHash = Buffer.from(hashInvitationToken(candidate), "hex");
  const expectedHash = Buffer.from(storedHash, "hex");
  return candidateHash.length === expectedHash.length &&
    timingSafeEqual(candidateHash, expectedHash);
}
