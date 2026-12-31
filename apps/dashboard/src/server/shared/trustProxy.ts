import { BlockList, isIPv4, isIPv6 } from "node:net";

/** Networks a reverse proxy in front of the dashboard can sit on. */
const privateNetworks = new BlockList();
privateNetworks.addSubnet("127.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("10.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("172.16.0.0", 12, "ipv4");
privateNetworks.addSubnet("192.168.0.0", 16, "ipv4");
privateNetworks.addAddress("::1", "ipv6");
privateNetworks.addSubnet("fc00::", 7, "ipv6");

function isPrivateAddress(address: string): boolean {
  if (isIPv4(address)) return privateNetworks.check(address, "ipv4");
  // Also matches IPv4-mapped addresses (::ffff:172.18.0.3) against the IPv4 rules.
  if (isIPv6(address)) return privateNetworks.check(address, "ipv6");
  return false;
}

/**
 * Production terminates TLS at Caddy (docker/Caddyfile: reverse_proxy
 * dashboard:3000), so request.ip is Caddy's container address unless we trust
 * the forwarded header. Without this every client shares one rate limit bucket.
 *
 * Only the nearest hop is trusted: trusting the whole X-Forwarded-For chain
 * would let a client spoof its own address. Raise the hop limit if another
 * proxy (a CDN, say) is ever put in front of Caddy. The address is checked too,
 * so a client that reaches the server directly from the internet is not believed.
 *
 * Do not replace this with a hop count such as `trustProxy: 1`. Since Fastify
 * 5.12 a number is accepted at runtime but trusts nobody.
 */
export function trustNearestProxy(address: string, hop: number): boolean {
  return hop === 0 && isPrivateAddress(address);
}

/** Options the dashboard server is created with. */
export const serverOptions = { logger: false, trustProxy: trustNearestProxy } as const;
