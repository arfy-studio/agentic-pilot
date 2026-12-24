// The live dashboard: a small local web server that rebuilds the pages of one or more
// repositories when the version folder changes, and at least every minute for GitHub.
// Local only: it listens on 127.0.0.1 and refuses requests made for another host name.
import { createServer } from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, normalize, resolve, sep } from "node:path";

const EVERY = 60_000;

export async function serve({ script, repos, port, open }) {
  const work = mkdtempSync(join(tmpdir(), "pilot-dashboard-"));
  const projects = [];
  for (const path of repos) {
    const root = execFileSync("git", ["-C", resolve(path), "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
    let slug = basename(root).toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "project";
    while (projects.some((p) => p.slug === slug)) slug += "-2";
    projects.push({ slug, root, site: join(work, slug), error: "" });
  }

  // One build at a time per project; a change during a build triggers one more.
  function build(p) {
    if (p.running) { p.again = true; return p.running; }
    p.running = new Promise((done) => {
      const child = spawn(process.execPath, [script, "--site", p.site], {
        cwd: p.root, stdio: ["ignore", "ignore", "pipe"],
        env: { ...process.env, PILOT_DASHBOARD_SERVE: "1", PILOT_DASHBOARD_CACHE: join(work, `${p.slug}.cache.json`) },
      });
      let err = "";
      child.stderr.on("data", (d) => { err += d; });
      child.on("close", (code) => {
        p.error = code ? err.trim().split("\n").slice(-6).join("\n") || `exit ${code}` : "";
        if (code) console.error(`${p.slug}: ${p.error}`);
        p.running = null;
        done();
        if (p.again) { p.again = false; build(p); }
      });
    });
    return p.running;
  }

  const send = (res, code, type, body) => { res.writeHead(code, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" }); res.end(body); };
  const server = createServer((req, res) => {
    // A web page elsewhere cannot read this server through a host name it controls.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || "")) return send(res, 403, "text/plain", "Forbidden");
    let path;
    try { path = decodeURIComponent(new URL(req.url, "http://localhost").pathname); } catch { return send(res, 400, "text/plain", "Bad request"); }
    if (path === "/") { res.writeHead(302, { location: `/${projects[0].slug}/` }); return res.end(); }
    if (path === "/projects.json") {
      return send(res, 200, "application/json", JSON.stringify(projects.map((p) => {
        let d = {};
        try { d = JSON.parse(readFileSync(join(p.site, "data.json"), "utf8")); } catch { /* first build not finished */ }
        return { slug: p.slug, name: d.config?.name || d.repo?.nameWithOwner.split("/").pop() || p.slug, version: d.version || "", percent: d.percent ?? null, health: d.health || "", error: p.error };
      })));
    }
    const p = projects.find((x) => path === `/${x.slug}` || path.startsWith(`/${x.slug}/`));
    if (!p) return send(res, 404, "text/plain", "Not found");
    if (path === `/${p.slug}`) { res.writeHead(302, { location: `/${p.slug}/` }); return res.end(); }
    let file = normalize(join(p.site, path.slice(p.slug.length + 2)));
    if (file !== p.site && !file.startsWith(p.site + sep)) return send(res, 404, "text/plain", "Not found");
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return send(res, 503, "text/plain", p.error || "Building, reload in a few seconds.");
    send(res, 200, file.endsWith(".json") ? "application/json" : "text/html", readFileSync(file));
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", ok); });
  const address = `http://127.0.0.1:${server.address().port}/`;

  await Promise.all(projects.map(build));
  for (const p of projects) {
    setInterval(() => build(p), EVERY);
    let timer;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => build(p), 400); };
    for (const dir of [join("docs", "versions"), join("docs", "pilot"), join("e2e", "acceptance")])
      if (existsSync(join(p.root, dir))) try { watch(join(p.root, dir), { recursive: true }, soon); } catch { /* the minute timer still runs */ }
  }
  process.on("SIGINT", () => { rmSync(work, { recursive: true, force: true }); process.exit(0); });
  process.on("SIGTERM", () => { rmSync(work, { recursive: true, force: true }); process.exit(0); });

  console.log(`Live dashboard: ${address}`);
  if (open) {
    const [cmd, ...a] = process.platform === "darwin" ? ["open"] : process.platform === "win32" ? ["cmd", "/c", "start", ""] : ["xdg-open"];
    spawn(cmd, [...a, address], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
  }
}
