import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { isPrivateIp, safeFetch } from "./safeFetch";

test("private, link-local, metadata and mapped addresses are recognised", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fd12::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:a00:1", "64:ff9b::a00:1", "garbage"])
    assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ["1.1.1.1", "93.184.216.34", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPrivateIp(ip), false, ip);
});

test("no socket is opened to a local server, however the address is written", async () => {
  let hits = 0;
  const server = createServer((_, res) => { hits++; res.end("secret"); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  for (const h of ["127.0.0.1", "localhost", "2130706433", "0x7f.1", "[::ffff:127.0.0.1]"])
    await assert.rejects(safeFetch(`http://${h}:${port}/`), h);
  assert.equal(hits, 0);
  server.close();
});
