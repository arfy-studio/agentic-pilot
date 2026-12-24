// A made-up version that goes from scoping to release, to show the page without a project.
// It feeds the real model with the same inputs GitHub and the version folder would give.
import { buildModel, readConfig } from "./model.mjs";

const REPO = { nameWithOwner: "acme/shop-app", url: "https://github.com/acme/shop-app" };
const SHA = "7c41e9a";
const WS = [["A", "Checkout"], ["B", "Offline cart"], ["C", "Order tracking"], ["D", "Accessibility"]];
// number, title, workstream, frame its PR opens, frame Codex answers, frame it merges
const WORK = [
  [210, "One-page checkout", "A", 2, 3, 4], [211, "Saved addresses", "A", 4, 5, 6], [212, "Apple Pay and Google Pay", "A", 6, 7, 8], [213, "Order confirmation screen", "A", 7, 8, 8],
  [214, "Keep the cart offline", "B", 2, 3, 5], [215, "Sync the cart on reconnect", "B", 5, 6, 7], [216, "Price change notice", "B", 7, 8, 8],
  [217, "Live delivery status", "C", 3, 4, 6], [218, "Delivery notifications", "C", 6, 7, 8], [219, "Reorder in one tap", "C", 7, 7, 8],
  [220, "Screen reader labels", "D", 4, 5, 6], [221, "Large text on every screen", "D", 6, 6, 7],
];
const DESIGN = [[205, "Checkout mockups", 2], [206, "Tracking screen mockups", 3]];
// id, title, area, platform, frame it starts, frame it passes, severity
const TESTS = [
  ["T-01", "Pay with a saved card", "Checkout", "iOS", 9, 10], ["T-02", "Pay with a saved card", "Checkout", "Android", 9, 10], ["T-03", "Apple Pay sheet", "Checkout", "iOS", 9, 10], ["T-04", "Google Pay sheet", "Checkout", "Android", 10, 11],
  ["T-05", "Declined card shows a clear message", "Checkout", "iOS", 10, 13, "P1"], ["T-06", "Add an address during checkout", "Checkout", "iOS", 9, 10], ["T-07", "Add an address during checkout", "Checkout", "Android", 9, 10],
  ["T-08", "Cart survives a restart offline", "Cart", "iOS", 9, 10], ["T-09", "Cart survives a restart offline", "Cart", "Android", 9, 10], ["T-10", "Cart syncs after reconnect", "Cart", "iOS", 10, 11], ["T-11", "Cart syncs after reconnect", "Cart", "Android", 10, 13, "P1"], ["T-12", "Price change notice", "Cart", "iOS", 10, 11],
  ["T-13", "Delivery status updates live", "Tracking", "iOS", 10, 11], ["T-14", "Delivery status updates live", "Tracking", "Android", 11, 12], ["T-15", "Notification opens the order", "Tracking", "iOS", 11, 12], ["T-16", "Notification opens the order", "Tracking", "Android", 11, 12], ["T-17", "Reorder a past order", "Tracking", "iOS", 11, 12],
  ["T-18", "Checkout with VoiceOver", "Accessibility", "iOS", 11, 12], ["T-19", "Checkout with TalkBack", "Accessibility", "Android", 11, 12], ["T-20", "Largest text size, every screen", "Accessibility", "iOS", 12, 13],
  ["T-21", "First launch to first order", "Journeys", "iOS", 12, 13], ["T-22", "First launch to first order", "Journeys", "Android", 12, 13], ["T-23", "Restore an account", "Journeys", "iOS", 12, 13], ["T-24", "Restore an account", "Journeys", "Android", 12, 13],
];
const NOTES = { "T-05": "Expected \"Card declined\", the spinner never stops", "T-11": "2 items in the cart after sync, expected 3" };
const BUGS = [[231, "T-05: spinner never stops after a declined card", "P1", 11, 12, 13], [232, "T-11: one item lost when the cart syncs", "P1", 12, 12, 13], [229, "Total flickers when the address changes", "P3", 8, 9, 10]];
const LOG = [
  "Scope read: 12 tickets, 2 mockups", "4 workstreams planned", "A and B launched", "C launched, checkout mockups approved", "One-page checkout merged", "Offline cart merged", "Live delivery status merged", "Large text merged",
  "Every ticket merged, content frozen", `Candidate ${SHA} built, tests started`, "T-05 failed on iOS", "T-11 failed on Android, ticket for T-05 created", "Both fixes in review", "Every test passed", "Beta sent to testers", "Submitted to both stores", "Version released",
];

function frame(f) {
  const day = (n, h = 10) => new Date(Date.UTC(2026, 4, 4 + n, h)).toISOString();
  const issue = (number, title, labels, done) => ({ number, title, url: `${REPO.url}/issues/${number}`, state: done <= f ? "CLOSED" : "OPEN", labels: labels.map((name) => ({ name })), createdAt: day(0), closedAt: done <= f ? day(done) : null });
  const issues = [
    ...WORK.map(([n, t, , , , m]) => issue(n, t, ["feature"], m)), ...DESIGN.map(([n, t, m]) => issue(n, t, ["design"], m)),
    ...BUGS.filter((b) => b[3] <= f).map(([n, t, p, , , m]) => issue(n, t, ["bug", p], m)),
  ];
  const pr = (n, title, open, reviewed, merged) => ({
    number: n + 40, title, url: `${REPO.url}/pull/${n + 40}`, state: merged <= f ? "MERGED" : "OPEN", isDraft: false, closes: [n], additions: 120, deletions: 18, mergedAt: merged <= f ? day(merged) : null,
    checks: { total: 6, failed: 0, pending: open === f ? 2 : 0 },
    ...(reviewed <= f ? { codex: { onHead: true, verdict: reviewed === f && merged > f && n % 2 === 0 ? "changes" : "favorable", findings: reviewed === f && merged > f && n % 2 === 0 ? 2 : 0 } } : {}),
  });
  const prs = [...WORK.filter((w) => w[3] <= f).map(([n, t, , o, r, m]) => pr(n, t, o, r, m)), ...BUGS.filter((b) => b[4] <= f).map(([n, t, , , o, m]) => pr(n, `Fix ${t}`, o, o, m))];
  const state = (letter) => {
    const mine = WORK.filter((w) => w[2] === letter);
    if (mine.every((w) => w[5] <= f)) return "merged";
    if (f < 1 || mine[0][3] > f + 1) return "to scope";
    return letter === "C" && f === 2 ? "waiting mockup" : "in progress";
  };
  const test = ([id, title, area, platform, start, pass, severity]) => {
    const failedAt = id === "T-05" ? 10 : id === "T-11" ? 11 : 99;
    const s = f >= pass ? "passed" : f >= failedAt ? (f === 12 ? "retesting (running)" : "failed") : f >= start ? "running" : "to run";
    return `| ${id} | ${title} | ${area} | ${platform} | Auto | ${severity || "P2"} | ${s} | ${s === "failed" || s === "passed" ? SHA : ""} | ${s === "failed" ? NOTES[id] : ""} |`;
  };
  const row = (name, start, done, wait) => `| ${name} | ${f >= done ? "done" : f >= start ? wait : "to do"} | | ${f >= done ? day(done).slice(0, 10) : ""} |`;
  const pilot = [
    "# Pilot v2.4.0 · Faster checkout", "", f >= 9 ? `Candidate SHA: ${SHA}` : "", "",
    ...(f >= 1 ? ["## Workstreams", "| L | Title | Issues (order) | State | PR | Profile |", "|---|---|---|---|---|---|", ...WS.map(([l, t]) => `| ${l} | ${t} | ${WORK.filter((w) => w[2] === l).map((w) => `#${w[0]}`).join(", ")} | ${state(l)} | | app-developer |`), ""] : []),
    "## Release", "| Step | State | Evidence | Date |", "|---|---|---|---|",
    row("Beta build", 14, 14, "processing"), row("Beta testers", 14, 15, "in progress"), row("Submission", 15, 16, "in review"), row("Release", 16, 16, ""), "",
    "## Next action", ["Split the tickets into workstreams", "Launch A and B", "Approve the checkout mockups", "Launch D", "Merge saved addresses", "Merge cart sync", "Review Apple Pay", "Freeze the content", "Build the candidate", "Run checkout and cart tests", "Create the ticket for T-05", "Fix T-05 and T-11", "Replay both failed tests", "Send the beta", "Wait for tester feedback", "Wait for store review", ""][f], "",
    "## Log", ...LOG.slice(0, f + 1).map((t, i) => `- ${day(i).slice(0, 10)}: ${t}`),
  ].join("\n");
  const decision = { 2: "Approve the tracking screen mockups before workstream C starts building.", 7: "Keep the old checkout available for one version? Recommended: no, the new one covers every case.", 14: "Try the beta on your phone and confirm the build can be submitted." }[f];
  return {
    ...buildModel({
      version: "2.4.0", repo: REPO, generatedAt: day(f, 15), releaseBranch: "release/2.4.0", config: readConfig('{"name":"Shop app"}'), issues, prs, pilot,
      decisions: `## Current\n${decision || ""}\n`, release: f >= 16 ? { url: `${REPO.url}/releases/tag/v2.4.0`, draft: false } : null,
      tests: { results: f >= 8 ? ["| ID | Case | Area | Platform | Mode | Severity | State | SHA | Note |", "|---|---|---|---|---|---|---|---|---|", ...TESTS.map(test)].join("\n") : "" },
    }),
    versions: ["2.4.0"], base: null, live: 0, demo: true,
  };
}

export const demoFrames = () => LOG.map((_, f) => frame(f));
