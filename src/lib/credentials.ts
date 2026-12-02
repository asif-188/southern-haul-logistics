export function suggestUsername(name: string, email: string): string {
  const emailLocal = email.trim().split("@")[0] || "";
  const source = emailLocal || name.trim();
  const cleaned = source
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "")
    .replace(/^[._-]+|[._-]+$/g, "");
  return cleaned || `user${Math.floor(1000 + Math.random() * 9000)}`;
}

export function generateReadablePassword(length = 10): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%!";
  const all = upper + lower + digits + symbols;

  const pick = (pool: string): string => {
    if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      return pool[buf[0] % pool.length];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  };

  // Guarantee at least one char from each class
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function buildCreatorCredentialMessage(params: {
  companyName?: string;
  name: string;
  username: string;
  email: string;
  password: string;
  loginUrl: string;
}): string {
  const org = params.companyName || "FreightFlow TMS";
  return [
    `Hello ${params.name},`,
    ``,
    `Your Creator account has been created on ${org}.`,
    `Login URL: ${params.loginUrl}`,
    `Username: ${params.username || params.email}`,
    `Email: ${params.email}`,
    `Password: ${params.password || "(Use existing password)"}`,
    ``,
    `You can sign in using either your Username or Email along with the password above.`,
  ].join("\n");
}
