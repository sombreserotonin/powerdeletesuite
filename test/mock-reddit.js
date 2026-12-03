// A small in-memory stand-in for the parts of old.reddit.com the script uses.
"use strict";

const USER = "tester";
const MODHASH = "modhash123";
const SUBS = ["AskReddit", "pics", "news", "Mine"];
const SPANS = {
  hour: 3600,
  day: 86400,
  week: 604800,
  month: 2592000,
  year: 31536000,
};

function createReddit(opts = {}) {
  const o = {
    comments: 0,
    posts: 0,
    cache: "live", // "stale": each listing is frozen the first time it is requested
    // "snapshot": every listing is built from the items alive at one moment, rebuilt after snapshotTtlMs
    snapshotTtlMs: 0,
    sameOrder: false, // every sort gives the same order, so nothing past the cap is reachable
    rotateModhashAfter: 0, // the session token changes after this many writes
    lockedEvery: 0, // every Nth comment is in a locked thread and can't be edited
    cap: 1000,
    budget: 1000, // requests per rate-limit window
    windowMs: 1000,
    headers: true,
    fail429Every: 0,
    rateLimitEdits: 0, // first N edits answer with a RATELIMIT error
    bodies: null, // optional function (i) => comment body
    ...opts,
  };
  const now = Math.floor(Date.now() / 1000);
  const items = new Map();
  for (let i = 0; i < o.comments; i++) {
    const sub = SUBS[i % SUBS.length];
    items.set(`t1_c${i}`, {
      kind: "t1",
      i,
      data: {
        name: `t1_c${i}`,
        id: `c${i}`,
        subreddit: sub,
        body: o.bodies ? o.bodies(i) : `comment ${i}`,
        link_title: `thread ${i}`,
        link_id: `t3_x${i}`,
        permalink: `/r/${sub}/comments/x${i}/_/c${i}/`,
        score: ((i * 7) % 60) - 10,
        created_utc: now - i * 3600 - 60,
        saved: i % 17 === 0,
        gilded: i % 23 === 0 ? 1 : 0,
        distinguished: sub === "Mine" && i % 5 === 0 ? "moderator" : null,
        archived: i % 40 === 39,
        locked: o.lockedEvery > 0 && i % o.lockedEvery === 1,
      },
    });
  }
  for (let j = 0; j < o.posts; j++) {
    const sub = SUBS[j % SUBS.length];
    items.set(`t3_p${j}`, {
      kind: "t3",
      i: j,
      data: {
        name: `t3_p${j}`,
        id: `p${j}`,
        subreddit: sub,
        title: `post ${j}`,
        is_self: j % 2 === 0,
        selftext: j % 2 === 0 ? `self text ${j}` : "",
        url: `https://example.com/${j}`,
        permalink: `/r/${sub}/comments/p${j}/post_${j}/`,
        score: (j * 13) % 40,
        created_utc: now - j * 7200 - 30,
        saved: false,
        gilded: 0,
        distinguished: null,
        archived: false,
      },
    });
  }

  const log = { requests: [], writes: [], status429: 0 };
  const deleted = new Set();
  const frozen = new Map();
  let windowStart = Date.now();
  let used = 0;
  let editRateLimits = o.rateLimitEdits;
  let modhash = MODHASH;
  let snapshot = null;
  let snapshotAt = 0;

  function ordered(kind, sort, t, selfOnly) {
    const alive = (it) =>
      snapshot ? snapshot.has(it.data.name) : !deleted.has(it.data.name);
    let list = [...items.values()].filter(
      (it) => it.kind === kind && alive(it),
    );
    if (selfOnly) list = list.filter((it) => it.data.is_self);
    if (t && t !== "all" && (sort === "top" || sort === "controversial")) {
      list = list.filter((it) => now - it.data.created_utc <= SPANS[t]);
    }
    const key = {
      new: (it) => -it.data.created_utc,
      hot: (it) => -(it.data.score * 3600 + it.data.created_utc / 10),
      top: (it) => -it.data.score,
      controversial: (it) => (it.i * 31) % 97,
      relevance: (it) => (it.i * 17) % 89,
      comments: (it) => (it.i * 13) % 83,
    }[o.sameOrder ? "new" : sort || "new"];
    list.sort((a, b) => key(a) - key(b) || a.i - b.i);
    return list.slice(0, o.cap).map((it) => it.data.name);
  }

  function listing(kind, params, selfOnly) {
    const sort = params.get("sort") || "new";
    const t = params.get("t");
    const cacheKey = `${kind}|${sort}|${t}|${selfOnly}`;
    let names;
    if (o.cache === "snapshot") {
      if (!snapshot || Date.now() - snapshotAt > o.snapshotTtlMs) {
        snapshotAt = Date.now();
        snapshot = new Set([...items.keys()].filter((n) => !deleted.has(n)));
      }
      names = ordered(kind, sort, t, selfOnly).filter((n) => !deleted.has(n));
    } else if (o.cache === "stale") {
      if (!frozen.has(cacheKey))
        frozen.set(cacheKey, ordered(kind, sort, t, selfOnly));
      names = frozen.get(cacheKey).filter((n) => !deleted.has(n));
    } else {
      names = ordered(kind, sort, t, selfOnly);
    }
    const limit = Math.min(parseInt(params.get("limit") || "25", 10), 100);
    const after = params.get("after");
    let start = 0;
    if (after) {
      const idx = names.indexOf(after);
      if (idx === -1)
        return { kind: "Listing", data: { children: [], after: null } };
      start = idx + 1;
    }
    const page = names.slice(start, start + limit);
    return {
      kind: "Listing",
      data: {
        after: start + limit < names.length ? page[page.length - 1] : null,
        children: page.map((n) => ({
          kind: items.get(n).kind,
          data: { ...items.get(n).data },
        })),
      },
    };
  }

  function rateHeaders() {
    const t = Date.now();
    if (t - windowStart >= o.windowMs) {
      windowStart = t;
      used = 0;
    }
    used++;
    const h = { "content-type": "application/json" };
    if (o.headers) {
      h["x-ratelimit-used"] = String(used);
      h["x-ratelimit-remaining"] = (Math.max(0, o.budget - used) + 0.0).toFixed(
        1,
      );
      h["x-ratelimit-reset"] = String(
        Math.max(1, Math.ceil((windowStart + o.windowMs - t) / 1000)),
      );
    }
    return { headers: h, over: used > o.budget };
  }

  function overviewHtml() {
    const rows = SUBS.map(
      (s) => `<tr><th>${s}</th><td>1</td><td>1</td></tr>`,
    ).join("");
    return `<!doctype html><html><head><title>overview for ${USER}</title></head><body>
<div id="header"><div id="header-bottom-right"><span class="user"><a href="/user/${USER}/">${USER}</a></span></div></div>
<div class="side"><table id="per-sr-karma"><tbody>${rows}</tbody></table>
<ul id="side-mod-list"><li><a href="/r/Mine">r/Mine</a></li></ul></div>
<div class="content" role="main"><div class="sitetable">old listing</div></div></body></html>`;
  }

  async function handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    log.requests.push({
      at: Date.now(),
      method: req.method(),
      path: url.pathname,
      params: url.searchParams.toString(),
    });

    if (url.pathname === `/user/${USER}/overview`) {
      return route.fulfill({
        status: 200,
        contentType: "text/html",
        body: overviewHtml(),
      });
    }
    if (url.pathname === "/api/me.json") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: { name: USER, modhash } }),
      });
    }

    const { headers, over } = rateHeaders();
    const forced = o.fail429Every && log.requests.length % o.fail429Every === 0;
    if (over || forced) {
      log.status429++;
      return route.fulfill({
        status: 429,
        headers: { ...headers, "retry-after": "1" },
        body: "{}",
      });
    }
    const json = (body) =>
      route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
    const p = url.searchParams;

    if (url.pathname === `/user/${USER}/comments.json`)
      return json(listing("t1", p, false));
    if (url.pathname === `/user/${USER}/submitted.json`)
      return json(listing("t3", p, false));
    if (url.pathname === "/search.json") {
      if (p.get("q").split(" ")[0] !== `author:${USER}`)
        return json({ data: { children: [], after: null } });
      return json(listing("t3", p, / self:1$/.test(p.get("q"))));
    }

    if (req.method() === "POST") {
      const form = new URLSearchParams(req.postData() || "");
      if (o.rotateModhashAfter && log.writes.length === o.rotateModhashAfter)
        modhash = "rotated456";
      if (form.get("uh") !== modhash) {
        log.status403 = (log.status403 || 0) + 1;
        return route.fulfill({ status: 403, headers, body: "{}" });
      }
      if (url.pathname === "/api/del") {
        const name = form.get("id");
        log.writes.push(["del", name]);
        deleted.add(name);
        return json({});
      }
      if (url.pathname === "/api/editusertext") {
        const name = form.get("thing_id");
        if (editRateLimits > 0) {
          editRateLimits--;
          return json({
            json: {
              ratelimit: 1,
              errors: [
                ["RATELIMIT", "you are doing that too much", "ratelimit"],
              ],
            },
          });
        }
        const it = items.get(name);
        if (it.data.archived)
          return json({
            json: { errors: [["TOO_OLD", "that's archived", "parent"]] },
          });
        if (it.data.locked)
          return json({
            json: { errors: [["THREAD_LOCKED", "that thread is locked", ""]] },
          });
        log.writes.push(["edit", name, form.get("text")]);
        if (it.kind === "t1") it.data.body = form.get("text");
        else it.data.selftext = form.get("text");
        return json({ json: { errors: [], data: { things: [] } } });
      }
    }
    return route.fulfill({ status: 404, body: "not found" });
  }

  // Every item that at least one listing shows: the most any client can reach.
  function reachable(kind) {
    const out = new Set();
    snapshot = null;
    for (const sort of ["new", "hot", "top", "controversial"]) {
      for (const t of ["all", ...Object.keys(SPANS)])
        ordered(kind, sort, t, false).forEach((n) => out.add(n));
    }
    return out;
  }

  return { handle, log, items, deleted, reachable, USER, now };
}

module.exports = { createReddit, USER, SUBS };
