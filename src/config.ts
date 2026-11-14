export interface Options {
  url: URL;
  ledCount: 2 | 8;
  duration: number | undefined;
  localSession: boolean;
  token: string | undefined;
  liveAnimations: boolean;
  livePower: boolean;
  device: string | undefined;
  animationDir: string | undefined;
}
export function options(args: string[]): Options {
  let endpoint = process.env.T3_URL;
  let ledCount: 2 | 8 = 8;
  let duration: number | undefined;
  let localSession = false;
  let liveAnimations = false;
  let livePower = false;
  let device: string | undefined;
  let animationDir: string | undefined;
  let explicitCount = false;
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === "--live-power") {
      livePower = true;
      continue;
    }
    if (key === "--live-animations") {
      liveAnimations = true;
      continue;
    }
    if (key === "--local-session") {
      localSession = true;
      continue;
    }
    if (
      key !== "--url" &&
      key !== "--led-count" &&
      key !== "--duration" &&
      key !== "--device" &&
      key !== "--animation-dir"
    )
      throw new Error("Unknown argument; use --help");
    const value = args[++i];
    if (!value) throw new Error(`Missing value for ${key}`);
    if (key === "--url") endpoint = value;
    if (key === "--device") device = value;
    if (key === "--animation-dir") animationDir = value;
    if (key === "--led-count") {
      if (value !== "2" && value !== "8")
        throw new Error("LED count must be 2 or 8");
      ledCount = Number(value) as 2 | 8;
      explicitCount = true;
    }
    if (key === "--duration") {
      duration = Number(value);
      if (!Number.isFinite(duration) || duration <= 0 || duration > 86400)
        throw new Error("Duration must be 1–86400 seconds");
    }
  }
  if (
    liveAnimations &&
    (!device ||
      !animationDir ||
      !explicitCount ||
      duration === undefined ||
      duration > 300)
  )
    throw new Error(
      "Live animations require --device, --animation-dir, --led-count, and --duration up to 300 seconds",
    );
  if (!liveAnimations && (device || animationDir))
    throw new Error("Device options require --live-animations");
  if (livePower && (duration === undefined || duration > 300))
    throw new Error("Live power requires --duration up to 300 seconds");
  if (!endpoint) throw new Error("Supply --url or T3_URL");
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error("Invalid T3 URL");
  }
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    !(url.protocol === "https:" || (url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error(
      "Use an HTTPS server origin, or HTTP on loopback, without credentials or query parameters",
    );
  }
  if (localSession && !loopback)
    throw new Error("--local-session requires a loopback URL");
  if (localSession && process.env.T3_TOKEN)
    throw new Error("Choose --local-session or T3_TOKEN, not both");
  if (!localSession && !process.env.T3_TOKEN)
    throw new Error("Supply T3_TOKEN or use --local-session");
  return {
    url,
    ledCount,
    duration,
    localSession,
    token: process.env.T3_TOKEN,
    liveAnimations,
    livePower,
    device,
    animationDir,
  };
}
