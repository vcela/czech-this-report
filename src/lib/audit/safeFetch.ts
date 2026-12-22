import { lookup } from "node:dns";
import { BlockList, isIP } from "node:net";
import { Agent, buildConnector, fetch as undiciFetch } from "undici";

/**
 * fetch() for addresses that strangers type in. The check sits on the socket,
 * not on the URL: every connection — each redirect hop and every DNS answer —
 * is refused when it would reach a private address. Checking the hostname alone
 * is bypassed by a redirect or by a public name that points at 10.x or 169.254.x.
 */
// IPv4-mapped IPv6 (::ffff:10.0.0.1) needs no rule: BlockList applies the IPv4 ones. Adding ::ffff:0:0/96 would block all of IPv4.
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 96], ["64:ff9b::", 96], ["2001:db8::", 32], ["2002::", 16],
  ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, bits, "ipv6");

export function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  return v === 0 || blocked.check(ip, v === 6 ? "ipv6" : "ipv4");
}

// Only for scripts/check-memory-caps.mjs, which audits a server on this machine. Never set it in production.
const allowPrivate = process.env.AUDIT_ALLOW_PRIVATE === "1";
const refuse = () => new Error("Private or local hosts cannot be audited");

const connect = buildConnector({
  timeout: 10_000,
  lookup: (hostname, options, cb) =>
    lookup(hostname, { ...options, all: true }, (err, found) => {
      if (err) return cb(err, "", 0);
      if (!allowPrivate && found.some((a) => isPrivateIp(a.address))) return cb(refuse(), "", 0);
      if (options.all) return (cb as unknown as (e: null, a: typeof found) => void)(null, found);
      cb(null, found[0].address, found[0].family);
    }),
});

const dispatcher = new Agent({
  connect: (opts, cb) => {
    // A literal IP never goes through lookup().
    const host = opts.hostname.replace(/^\[|\]$/g, "");
    if (!allowPrivate && isIP(host) && isPrivateIp(host)) return cb(refuse(), null);
    connect(opts, cb);
  },
});

export const safeFetch = (url: string, init?: RequestInit): Promise<Response> =>
  undiciFetch(url, { ...(init as object), dispatcher }) as unknown as Promise<Response>;
