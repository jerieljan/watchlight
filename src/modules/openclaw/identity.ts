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
export function deviceCredentials(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const info = lstatSync(directory);
  if (!info.isDirectory() || info.mode & 0o077)
    throw new Error(
      "OpenClaw module directory requires private permissions (700)",
    );
  function read(name: string) {
    const path = join(directory, name);
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (!info) return undefined;
    if (!info.isFile() || info.mode & 0o077)
      throw new Error(
        "OpenClaw identity and token files require private permissions (600)",
      );
    return readFileSync(path, "utf8");
  }
  const keyName = "device.key";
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
  const tokenName = "device.token";
  const tokenPath = join(directory, tokenName);
  const tokenStore: GatewayBrowserDeviceTokenStore = {
    load: () => {
      const token = read(tokenName);
      return token ? { token, scopes: [scope] } : null;
    },
    store: ({ token, role, scopes }) => {
      if (role !== "operator" || scopes.length !== 1 || scopes[0] !== scope)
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
