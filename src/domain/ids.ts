import { randomBytes } from "node:crypto";

function randomHex(bytes: number): string {
  return randomBytes(bytes).toString("hex");
}

export function newId(prefix: string): string {
  return `${prefix}_${randomHex(6)}`;
}

// Alphabet avoids visually ambiguous characters (0/O, 1/I/L) to keep the code easy to type
// at the door, mirroring the brief's example codes (e.g. K7Q2M9XA).
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newTicketCode(length = 8): string {
  const bytes = randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return code;
}
