// Pin the TLS connection to a vetted address so DNS rebinding cannot change the destination.
import { request } from "node:https";
import { resolve4 } from "node:dns/promises";
export async function postBuddyWebhook(
  url: URL,
  headers: Record<string, string>,
  body: string,
): Promise<number> {
  const addresses = await resolve4(url.hostname);
  const publicAddress = addresses.find((ip) => {
    const [a, b, c] = ip.split(".").map(Number);
    return a > 0 && a < 224 && ![10, 127].includes(a) && !(a === 100 && b >= 64 && b <= 127) &&
      !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) &&
      !(a === 198 && (b === 18 || b === 19 || b === 51)) && !(a === 203 && b === 0);
  });
  if (!publicAddress) throw Error("non_public_endpoint");
  return await new Promise((resolve, reject) => {
    const req = request({
      method: "POST",
      hostname: publicAddress,
      servername: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      agent: false,
      headers: { ...headers, Host: url.host },
      signal: AbortSignal.timeout(8000),
    }, (res) => {
      res.destroy();
      const status = res.statusCode ?? 500;
      if (status >= 300 && status < 400) reject(Error("redirect_disabled"));
      else resolve(status);
    });
    req.on("error", reject);
    req.end(body);
  });
}
