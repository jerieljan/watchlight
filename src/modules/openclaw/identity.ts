import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign,
} from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  GatewayBrowserDeviceAuthLifecycle,
  type GatewayBrowserDeviceTokenStore,
} from "@openclaw/gateway-client/browser";

export const scope = "operator.read";
const keyName = "device.key";
const tokenName = "device.token";

function privateEntry(path: string, directory = false) {
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (
    entry &&
    ((directory ? !entry.isDirectory() : !entry.isFile()) || entry.mode & 0o077)
  )
    throw new Error(
      directory
        ? "OpenClaw module directory requires private permissions (700)"
        : "OpenClaw identity and token require private regular files (600)",
    );
  return entry;
}

export function sameScopes(
  actual: readonly string[],
  expected: readonly string[],
) {
  return (
    actual.length === expected.length &&
    expected.every((scope) => actual.includes(scope))
  );
}

export function hasPrivateIdentity(directory: string) {
  privateEntry(directory, true);
  const key = privateEntry(join(directory, keyName));
  const token = privateEntry(join(directory, tokenName));
  return Boolean(key && token);
}

export function deviceCredentials(directory: string, expectedScopes: string[]) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  privateEntry(directory, true);
  function read(name: string) {
    const path = join(directory, name);
    if (!privateEntry(path)) return undefined;
    return readFileSync(path, "utf8");
  }
  if (read(keyName) === undefined) {
    const { privateKey } = generateKeyPairSync("ed25519");
    writeFileSync(
      join(directory, keyName),
      privateKey.export({ format: "pem", type: "pkcs8" }),
      { mode: 0o600, flag: "wx" },
    );
  }
  const pem = read(keyName);
  if (!pem) throw new Error("Missing OpenClaw device key");
  const key = createPrivateKey(pem);
  const pub = createPublicKey(key);
  const raw = pub.export({ format: "jwk" }).x;
  if (key.asymmetricKeyType !== "ed25519" || !raw)
    throw new Error("Invalid OpenClaw device identity");
  const deviceId = createHash("sha256")
    .update(Buffer.from(raw, "base64url"))
    .digest("hex");
  const tokenPath = join(directory, tokenName);
  const tokenStore: GatewayBrowserDeviceTokenStore = {
    load: () => {
      const token = read(tokenName);
      return token ? { token, scopes: expectedScopes } : null;
    },
    store: ({ token, role, scopes }) => {
      if (role !== "operator" || !sameScopes(scopes, expectedScopes))
        throw new Error("Unexpected OpenClaw permissions");

      const tmp = `${tokenPath}.${randomUUID()}`;
      try {
        writeFileSync(tmp, token, { mode: 0o600, flag: "wx" });
        renameSync(tmp, tokenPath);
      } finally {
        rmSync(tmp, { force: true });
      }
    },
    clear: () => rmSync(tokenPath, { force: true }),
  };
  return {
    auth: new GatewayBrowserDeviceAuthLifecycle({
      loadIdentity: async () => ({
        deviceId,
        publicKey: raw,
        sign: async (payload) =>
          sign(null, Buffer.from(payload), key).toString("base64url"),
      }),
      tokenStore,
    }),
  };
}
