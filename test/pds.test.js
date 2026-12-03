// End-to-end tests: run powerdeletesuite.js in Chromium against the mock Reddit.
"use strict";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const playwright = require("playwright");
const { createReddit, USER } = require("./mock-reddit");

const SCRIPT = fs.readFileSync(
  path.join(__dirname, "..", "powerdeletesuite.js"),
  "utf8",
);
const FAST = { minGapMs: 0, fallbackGapMs: 0, maxBackoffMs: 200 };

let browser;
before(async () => {
  browser = await playwright[process.env.PDS_BROWSER || "chromium"].launch();
});
after(async () => {
  await browser.close();
});

// Opens the profile, loads the script, applies `setup` to the form and runs it to the end.
async function runPds(
  reddit,
  setup,
  { config = FAST, timeout = 120000, whileRunning } = {},
) {
  const context = await browser.newContext({ acceptDownloads: true });
  await context.route("https://old.reddit.com/**", reddit.handle);
  const page = await context.newPage();
  const dialogs = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.goto(`https://old.reddit.com/user/${USER}/overview`);
  await page.evaluate((cfg) => (window.PDS_CONFIG = cfg), config);
  await page.addScriptTag({ content: SCRIPT });
  await page.waitForSelector("#pds-form");
  await setup(page);
  await page.click("#pds-form button[type=submit]");
  if (whileRunning) await whileRunning(page);
  await page.waitForSelector(".pds-done:not([hidden])", { timeout });
  const stats = await page.evaluate(() => window.__pds.stats);
  const errors = await page.$$eval(".pds-errors li", (lis) =>
    lis.map((li) => li.textContent),
  );
  return { page, context, stats, errors, dialogs };
}

const writes = (reddit, kind) =>
  reddit.log.writes.filter((w) => w[0] === kind).map((w) => w[1]);
const listingRequests = (reddit) =>
  reddit.log.requests.filter(
    (r) =>
      r.method === "GET" &&
      r.path.endsWith(".json") &&
      r.path !== "/api/me.json",
  );

test("deletes every comment and post past the 1000-item cap, without a single 429", async () => {
  const reddit = createReddit({
    comments: 1500,
    posts: 300,
    budget: 300,
    windowMs: 1000,
  });
  const { stats, errors, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.check("input[name=deletePosts]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  await context.close();
  assert.deepEqual(errors, []);
  assert.equal(reddit.deleted.size, 1800);
  assert.equal(
    writes(reddit, "del").length,
    1800,
    "each item deleted exactly once",
  );
  assert.equal(reddit.log.status429, 0);
  assert.equal(stats.deleted, 1800);
  assert.ok(
    listingRequests(reddit).every(
      (r) => new URLSearchParams(r.params).get("limit") === "100",
    ),
  );
});

test("small history: one listing per source proves completion, search is skipped", async () => {
  const reddit = createReddit({ comments: 150, posts: 40 });
  const { context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.check("input[name=deletePosts]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  const warn = await context.pages()[0].$(".pds-warn");
  await context.close();
  assert.equal(reddit.deleted.size, 190);
  const listings = listingRequests(reddit);
  assert.ok(
    listings.every((r) => new URLSearchParams(r.params).get("sort") === "new"),
    "only the new listing was needed",
  );
  assert.ok(!listings.some((r) => r.path === "/search.json"));
  assert.ok(
    listings.length <= 6,
    `expected few page requests, got ${listings.length}`,
  );
  assert.equal(warn, null, "no 1000-cap warning when completion is proven");
});

test("stale listings: other sorts reach items hidden behind the cap", async () => {
  const reddit = createReddit({ comments: 1300, cache: "stale" });
  const { context, page } = await runPds(reddit, async (p) => {
    await p.check("input[name=deleteComments]");
    await p.uncheck("input[name=skipSaved]");
    await p.uncheck("input[name=skipDistinguished]");
  });
  const warn = await page.$(".pds-warn");
  await context.close();
  assert.equal(reddit.deleted.size, 1300);
  assert.ok(warn, "warns that more items may surface later");
});

test("filters decide exactly which items are touched", async () => {
  const reddit = createReddit({ comments: 400 });
  const expected = [...reddit.items.values()]
    .filter((it) => {
      const d = it.data;
      const ageDays = (Date.now() / 1000 - d.created_utc) / 86400;
      return (
        d.subreddit !== "pics" &&
        d.score < 25 &&
        ageDays > 2 &&
        !d.saved &&
        !d.gilded &&
        !d.distinguished
      );
    })
    .map((it) => it.data.name)
    .sort();
  const { stats, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.selectOption("select[name=subMode]", "except");
    await page.check("input[name=sub][value=pics]");
    await page.check("input[name=scoreOn]");
    await page.selectOption("select[name=scoreDir]", "below");
    await page.fill("input[name=scoreNum]", "25");
    await page.check("input[name=dateOn]");
    await page.selectOption("select[name=dateDir]", "older");
    await page.fill("input[name=dateDays]", "2");
    await page.check("input[name=skipGilded]");
  });
  await context.close();
  assert.deepEqual([...reddit.deleted].sort(), expected);
  assert.equal(stats.deleted + stats.ignored, 400);
});

test("'newer than' date filter stops the new listing early and finishes", async () => {
  const reddit = createReddit({ comments: 900 });
  const { context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
    await page.check("input[name=dateOn]");
    await page.selectOption("select[name=dateDir]", "newer");
    await page.fill("input[name=dateDays]", "1");
  });
  await context.close();
  assert.equal(reddit.deleted.size, 24, "comments from the last 24 hours");
  assert.ok(listingRequests(reddit).length <= 2);
});

test("edits before deleting, skips archived edits, and treats each item once", async () => {
  const reddit = createReddit({ comments: 120, rateLimitEdits: 2 });
  const { stats, errors, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.check("input[name=edit]");
    await page.fill("textarea[name=editText]", "gone");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  await context.close();
  assert.deepEqual(errors, []);
  const order = reddit.log.writes.map((w) => w[0] + ":" + w[1]);
  for (const it of reddit.items.values()) {
    const del = order.indexOf("del:" + it.data.name);
    const edit = order.indexOf("edit:" + it.data.name);
    assert.ok(del >= 0);
    if (it.data.archived) assert.equal(edit, -1);
    else
      assert.ok(
        edit >= 0 && edit < del,
        `${it.data.name} edited before delete`,
      );
  }
  assert.equal(stats.edited, 117);
  assert.ok(stats.retries >= 2, "RATELIMIT errors were retried");
});

test("edit-only past the cap edits every item exactly once across all listings", async () => {
  const reddit = createReddit({ comments: 1100, budget: 400 });
  const { context } = await runPds(reddit, async (page) => {
    await page.check("input[name=edit]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  await context.close();
  const edits = writes(reddit, "edit");
  assert.equal(edits.length, new Set(edits).size, "no item edited twice");
  const expected = [...reddit.reachable("t1")].filter(
    (n) => !reddit.items.get(n).data.archived,
  );
  assert.deepEqual(
    edits.sort(),
    expected.sort(),
    "every reachable, non-archived comment",
  );
  assert.equal(reddit.deleted.size, 0);
});

test("dry run sends no writes", async () => {
  const reddit = createReddit({ comments: 80, posts: 20 });
  const { stats, dialogs, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.check("input[name=deletePosts]");
    await page.check("input[name=edit]");
    await page.check("input[name=dryRun]");
  });
  await context.close();
  assert.equal(
    reddit.log.requests.filter((r) => r.method === "POST").length,
    0,
  );
  assert.ok(stats.deleted > 0);
  assert.equal(
    dialogs.length,
    0,
    "no destructive-action confirmation in a dry run",
  );
});

test("export downloads correct CSV and JSON, even for awkward text", async () => {
  const awkward = [
    'He said "hi", then left',
    "line one\nline two",
    "100% #hashtag 'quoted'",
    "=SUM(A1)",
  ];
  const reddit = createReddit({ comments: 4, bodies: (i) => awkward[i] });
  const { page, context, stats } = await runPds(reddit, async (p) => {
    await p.check("input[name=export]");
    await p.uncheck("input[name=skipSaved]");
    await p.uncheck("input[name=skipDistinguished]");
  });
  const [csvDl] = await Promise.all([
    page.waitForEvent("download"),
    page.click("text=Download CSV"),
  ]);
  const csv = fs.readFileSync(await csvDl.path(), "utf8");
  const [jsonDl] = await Promise.all([
    page.waitForEvent("download"),
    page.click("text=Download JSON"),
  ]);
  const rows = JSON.parse(fs.readFileSync(await jsonDl.path(), "utf8"));
  await context.close();

  assert.equal(
    reddit.log.requests.filter((r) => r.method === "POST").length,
    0,
  );
  assert.deepEqual(rows.map((r) => r.body).sort(), [...awkward].sort());
  assert.ok(csv.startsWith('﻿"type","subreddit"'));
  assert.ok(csv.includes('"He said ""hi"", then left"'));
  assert.ok(csv.includes('"line one\nline two"'));
  assert.ok(csv.includes("\"100% #hashtag 'quoted'\""));
  assert.equal(stats.exported, 4);
});

test("recovers from 429 responses", async () => {
  const reddit = createReddit({ comments: 60, fail429Every: 9 });
  const { stats, errors, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  await context.close();
  assert.deepEqual(errors, []);
  assert.equal(reddit.deleted.size, 60);
  assert.ok(stats.retries > 0);
});

test("without rate-limit headers, requests are paced by the fallback gap", async () => {
  const reddit = createReddit({ comments: 15, headers: false });
  const { context } = await runPds(
    reddit,
    async (page) => {
      await page.check("input[name=deleteComments]");
      await page.uncheck("input[name=skipSaved]");
      await page.uncheck("input[name=skipDistinguished]");
    },
    { config: { ...FAST, fallbackGapMs: 150 } },
  );
  await context.close();
  const times = reddit.log.requests
    .filter((r) => r.path.endsWith(".json") && r.path !== "/api/me.json")
    .map((r) => r.at);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  assert.ok(Math.min(...gaps) >= 140, `smallest gap ${Math.min(...gaps)}ms`);
});

test("stop button ends the run early", async () => {
  const reddit = createReddit({ comments: 600 });
  const { context, page } = await runPds(
    reddit,
    async (p) => {
      await p.check("input[name=deleteComments]");
      await p.uncheck("input[name=skipSaved]");
      await p.uncheck("input[name=skipDistinguished]");
    },
    {
      config: { ...FAST, minGapMs: 20 },
      whileRunning: async (p) => {
        await p.waitForFunction(() => window.__pds.stats.deleted >= 20);
        await p.click(".pds-stop");
      },
    },
  );
  const where = await page.textContent(".pds-where");
  await context.close();
  assert.equal(where, "Stopped.");
  assert.ok(reddit.deleted.size < 600);
});

test("settings are remembered between runs", async () => {
  const reddit = createReddit({ comments: 1 });
  const context = await browser.newContext();
  await context.route("https://old.reddit.com/**", reddit.handle);
  const page = await context.newPage();
  await page.goto(`https://old.reddit.com/user/${USER}/overview`);
  await page.addScriptTag({ content: SCRIPT });
  await page.check("input[name=deletePosts]");
  await page.check("input[name=sub][value=news]");
  await page.fill("textarea[name=editText]", "bye");
  await page.dispatchEvent("textarea[name=editText]", "change");
  await page.reload();
  await page.addScriptTag({ content: SCRIPT });
  assert.ok(await page.isChecked("input[name=deletePosts]"));
  assert.ok(await page.isChecked("input[name=sub][value=news]"));
  assert.equal(await page.inputValue("textarea[name=editText]"), "bye");
  await context.close();
});

test("bookmarklet, README one-liner and userscript all load the tool from the fork", async () => {
  const readme = fs.readFileSync(
    path.join(__dirname, "..", "README.md"),
    "utf8",
  );
  const loaders = {
    "bookmarklet.js": fs.readFileSync(
      path.join(__dirname, "..", "bookmarklet.js"),
      "utf8",
    ),
    "README.md": readme.match(/```\n(javascript:.*)\n```/)[1],
  };
  const load = async (run) => {
    const reddit = createReddit({ comments: 1 });
    const context = await browser.newContext();
    await context.route("https://old.reddit.com/**", reddit.handle);
    const fetched = [];
    await context.route("https://raw.githubusercontent.com/**", (route) => {
      fetched.push(route.request().url());
      route.fulfill({
        status: 200,
        contentType: "text/plain",
        body: SCRIPT,
        headers: { "access-control-allow-origin": "*" },
      });
    });
    const page = await context.newPage();
    await page.goto(`https://old.reddit.com/user/${USER}/overview`);
    await run(page);
    await page.waitForSelector("#pds-form");
    await context.close();
    assert.match(
      fetched[0],
      /^https:\/\/raw\.githubusercontent\.com\/sombreserotonin\/powerdeletesuite\/master\/powerdeletesuite\.js\?\d+$/,
    );
  };
  for (const code of Object.values(loaders)) {
    await load((page) => page.evaluate(code.replace(/^javascript:/, "")));
  }
  await load(async (page) => {
    await page.addScriptTag({
      path: path.join(__dirname, "..", "powerdeletesuite.user.js"),
    });
    await page.click("#pd-delete");
  });
});

test("a session token that rotates mid-run is fetched again and writes carry on", async () => {
  const reddit = createReddit({ comments: 50, rotateModhashAfter: 20 });
  const { errors, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  await context.close();
  assert.deepEqual(errors, []);
  assert.equal(reddit.deleted.size, 50);
  assert.equal(reddit.log.status403, 1);
});

test("text filter keeps or drops items by what they say", async () => {
  const reddit = createReddit({
    comments: 40,
    bodies: (i) => (i % 4 === 0 ? `My Secret number ${i}` : `ordinary ${i}`),
  });
  const { stats, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
    await page.selectOption("select[name=textMode]", "contains");
    await page.fill("input[name=textQuery]", "secret NUMBER");
  });
  await context.close();
  assert.equal(reddit.deleted.size, 10);
  assert.ok([...reddit.deleted].every((n) => Number(n.slice(4)) % 4 === 0));
  assert.equal(stats.reasons.text, 30);
});

test("keep-going mode rechecks until Reddit stops revealing hidden items", async () => {
  const reddit = createReddit({
    comments: 250,
    cap: 100,
    cache: "snapshot",
    snapshotTtlMs: 300,
    sameOrder: true,
  });
  const { page, context } = await runPds(
    reddit,
    async (p) => {
      await p.check("input[name=deleteComments]");
      await p.uncheck("input[name=skipSaved]");
      await p.uncheck("input[name=skipDistinguished]");
      await p.check("input[name=repeat]");
    },
    { config: { ...FAST, listingCap: 100, repeatDelayMs: 500 } },
  );
  const warn = await page.$(".pds-warn");
  await context.close();
  assert.equal(reddit.deleted.size, 250);
  assert.ok(warn, "still notes that Reddit may surface more later");
});

test("without keep-going, a single pass stops at what Reddit showed", async () => {
  const reddit = createReddit({
    comments: 250,
    cap: 100,
    cache: "snapshot",
    snapshotTtlMs: 60000,
    sameOrder: true,
  });
  const { page, context } = await runPds(
    reddit,
    async (p) => {
      await p.check("input[name=deleteComments]");
      await p.uncheck("input[name=skipSaved]");
      await p.uncheck("input[name=skipDistinguished]");
    },
    { config: { ...FAST, listingCap: 100 } },
  );
  const warn = await page.textContent(".pds-warn");
  await context.close();
  assert.equal(reddit.deleted.size, 100);
  assert.match(warn, /Keep going/);
});

test("an edit Reddit refuses still lets the item be deleted", async () => {
  const reddit = createReddit({ comments: 60, lockedEvery: 20 });
  const { stats, errors, context } = await runPds(reddit, async (page) => {
    await page.check("input[name=deleteComments]");
    await page.check("input[name=edit]");
    await page.fill("textarea[name=editText]", "gone");
    await page.uncheck("input[name=skipSaved]");
    await page.uncheck("input[name=skipDistinguished]");
  });
  await context.close();
  assert.equal(reddit.deleted.size, 60);
  assert.equal(errors.length, 3);
  assert.ok(
    errors.every((e) =>
      /edit refused: THREAD_LOCKED.*\(deleted anyway\)/.test(e),
    ),
  );
  assert.equal(
    stats.edited,
    60 - 3 - 1,
    "all but the locked and archived ones",
  );
});

test("export-only of a history past the cap says what was not reachable", async () => {
  const reddit = createReddit({ comments: 1100, budget: 400 });
  const { page, context } = await runPds(reddit, async (p) => {
    await p.check("input[name=export]");
    await p.uncheck("input[name=skipSaved]");
    await p.uncheck("input[name=skipDistinguished]");
  });
  const warn = await page.textContent(".pds-warn");
  await context.close();
  assert.match(warn, /data request/);
  assert.doesNotMatch(warn, /Keep going/);
});
