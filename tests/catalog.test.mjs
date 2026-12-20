import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("the generated catalog owns both rows and help links during an outage", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "mirror-frontend-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  process.env.MIRROR_REPO_OWNERS_FILE = join(dir, "owners.json");
  process.env.ASTRO_NODE_AUTOSTART = "disabled";
  const owners = {
    anaconda: "ftp",
    "ubuntu-cd": "ftp",
    "crates.io": "ftp",
    "crates.io-index": "siyuan",
    cpan: "zhiyuan",
  };
  await writeFile(process.env.MIRROR_REPO_OWNERS_FILE, JSON.stringify(owners));

  const request = globalThis.fetch;
  let summaryRequests = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    const { hostname, pathname } = new URL(url);
    if (pathname.endsWith("index.xml")) {
      return new Response('<rss version="2.0"><channel><title>Help</title></channel></rss>');
    }
    summaryRequests++;
    if (hostname === "ftp.sjtu.edu.cn") throw new Error("offline");
    const status = { Idle: true, Result: true };
    return Response.json({ WorkerStatus: {
      "crates.io-index": status,
      anaconda: { ...status, RedirectTarget: "https://ftp.sjtu.edu.cn/anaconda" },
      cpan: status,
      obsolete: status,
    } });
  });

  const { handler } = await import("../dist/server/entry.mjs");
  const server = createServer(handler).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const [repo, target] of Object.entries({
    anaconda: "anaconda/?mirror=SJTU-FTP",
    "ubuntu-releases": "ubuntu-releases/?mirror=SJTU-FTP",
    "crates.io": "crates.io-index/?mirror=SJTUG-Siyuan",
    cpan: "CPAN/?mirror=SJTUG-Zhiyuan",
    mongodb: "mongodb/",
  })) {
    const res = await request(`${origin}/docs/${repo}`, { redirect: "manual" });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), `https://help.mirrors.cernet.edu.cn/${target}`);
  }
  assert.equal(summaryRequests, 0);

  const res = await request(`${origin}/api/lug-summary.json`);
  const { repos } = await res.json();
  assert.deepEqual(Object.fromEntries(repos.map(r => [r.name, r.server.toLowerCase()])), owners);
  assert.equal(repos.find(r => r.name === "anaconda").State, "unavailable");
  assert.equal(summaryRequests, 3);
});
