/*
 * Power Delete Suite: edit, delete and export your own Reddit comments and posts.
 *
 * Runs inside old.reddit.com with your logged-in session. It talks only to
 * Reddit; nothing is sent anywhere else. Originally by /u/j0be
 * (https://github.com/j0be/PowerDeleteSuite).
 *
 * Optional tuning: set window.PDS_CONFIG = { ... } before loading to override CONFIG.
 */
(function () {
  "use strict";

  const VERSION = "2.1.0";
  const REPO_URL = "https://github.com/sombreserotonin/powerdeletesuite";

  const CONFIG = Object.assign(
    {
      pageSize: 100, // the most Reddit returns per listing page
      listingCap: 1000, // Reddit stops every listing at about 1000 items
      minGapMs: 200, // floor between requests while Reddit reports budget left
      fallbackGapMs: 1000, // pacing when Reddit sends no rate-limit headers (60/min)
      reserve: 2, // requests kept unused in each rate-limit window
      maxRetries: 5,
      maxBackoffMs: 120000,
      repeatDelayMs: 10 * 60 * 1000, // wait between passes in "keep going" mode
    },
    window.PDS_CONFIG,
  );

  const TIMES = ["all", "year", "month", "week", "day", "hour"];
  // Each sort/time combination is a separate listing of up to 1000 items, so
  // walking several of them reaches items beyond the cap of any single one.
  const LISTING_COMBOS = [
    ["new"],
    ["hot"],
    ...TIMES.map((t) => ["top", t]),
    ...TIMES.map((t) => ["controversial", t]),
  ];
  const SEARCH_COMBOS = [
    ["new"],
    ["relevance"],
    ["hot"],
    ["comments"],
    ...TIMES.map((t) => ["top", t]),
  ];

  const EDIT_STRINGS = [
    "I love ice cream.",
    "I hate beer.",
    "My favorite color is blue.",
    "I enjoy reading books.",
    "I like to go hiking.",
    "My favorite movie is Inception.",
    "I enjoy playing video games.",
    "I like to travel.",
    "I'm learning to play the guitar.",
    "I enjoy cooking.",
    "I love listening to music.",
    "I enjoy watching the sunset.",
    "I like to explore new places.",
    "I find joy in reading a good book.",
    "I appreciate a good cup of coffee.",
    "I enjoy spending time with my friends.",
    "I like learning new things.",
    "I find peace in long walks.",
    "I enjoy the sound of rain.",
    "I love the smell of fresh bread.",
    "random string 1",
    "random string 2",
    "I like watching movies.",
    "I enjoy learning new languages.",
    "I love painting.",
    "I find joy in gardening.",
    "I like baking cookies.",
    "I enjoy swimming in the ocean.",
    "My favorite hobby is photography.",
    "I like playing chess.",
    "I enjoy going to the gym.",
    "I love spending time with family.",
    "I like riding my bike.",
    "I enjoy writing stories.",
    "My favorite sport is basketball.",
    "I like solving puzzles.",
    "I enjoy camping in the mountains.",
    "I love taking nature walks.",
    "I like listening to podcasts.",
    "I enjoy doing yoga.",
    "My favorite season is autumn.",
    "I like playing board games.",
    "I enjoy star gazing.",
    "I love watching documentaries.",
    "I like making crafts.",
    "I enjoy attending concerts.",
    "My favorite food is sushi.",
    "I like trying new restaurants.",
    "I enjoy going to the beach.",
    "I love practicing mindfulness.",
    "I like learning about history.",
    "I enjoy playing the piano.",
    "My favorite drink is tea.",
    "I like volunteering in my community.",
    "I enjoy visiting museums.",
    "I love taking road trips.",
    "I like working on DIY projects.",
    "I enjoy playing with my pets.",
    "My favorite dessert is cheesecake.",
    "I like listening to audiobooks.",
    "I enjoy doing crossword puzzles.",
    "I love spending time in nature.",
    "I like visiting art galleries.",
    "I enjoy attending theater plays.",
    "My favorite flower is the sunflower.",
    "I like practicing meditation.",
    "I enjoy cooking new recipes.",
    "I love exploring national parks.",
    "I like collecting stamps.",
    "I enjoy attending festivals.",
    "My favorite tree is the oak.",
    "I like gardening in my backyard.",
    "I enjoy learning new skills.",
    "I love making pottery.",
    "I like watching wildlife.",
    "I enjoy going to farmers markets.",
    "My favorite animal is the dolphin.",
    "I like playing tennis.",
    "I enjoy going on picnics.",
    "I love watching the stars.",
    "I like bird watching.",
    "I enjoy making jewelry.",
    "My favorite place is the mountains.",
    "I like trying new hobbies.",
    "I enjoy going on adventures.",
    "I love sailing on the lake.",
    "I like attending sports events.",
    "I enjoy taking dance classes.",
    "My favorite book is Pride and Prejudice.",
    "I like doing photography walks.",
    "I enjoy visiting historical sites.",
    "I love learning about astronomy.",
    "I like playing with children.",
    "I enjoy taking bubble baths.",
    "My favorite band is The Beatles.",
    "I like creating digital art.",
    "I enjoy practicing archery.",
    "I love watching animated movies.",
    "I like doing science experiments.",
    "I enjoy learning about marine life.",
    "My favorite snack is popcorn.",
    "I like building model airplanes.",
    "I enjoy doing tai chi.",
    "I love attending wine tastings.",
    "I like knitting scarves.",
    "I enjoy going to amusement parks.",
    "My favorite TV show is Friends.",
    "I like making homemade gifts.",
    "I enjoy exploring caves.",
    "I love listening to classical music.",
    "I like making soap.",
    "I enjoy trying new cuisines.",
    "My favorite superhero is Spider-Man.",
    "I like going to book clubs.",
    "I enjoy doing escape rooms.",
    "I love learning about different cultures.",
    "I like practicing calligraphy.",
    "I enjoy attending art workshops.",
    "My favorite fruit is mango.",
    "I like making candles.",
    "I enjoy playing frisbee.",
    "I love visiting botanical gardens.",
    "I like going to the zoo.",
    "I enjoy watching ballet.",
    "My favorite author is J.K. Rowling.",
    "I like practicing magic tricks.",
    "I enjoy rock climbing.",
    "I love learning about physics.",
    "I like doing community service.",
    "I enjoy making flower arrangements.",
    "My favorite comedian is Robin Williams.",
    "I like doing woodwork.",
    "I enjoy going on nature hikes.",
    "I love listening to jazz.",
    "I like playing with Legos.",
    "I enjoy attending live shows.",
    "My favorite instrument is the violin.",
    "I like learning new software.",
    "I enjoy doing pottery classes.",
    "I love participating in trivia nights.",
    "I like going to the planetarium.",
    "I enjoy learning about geology.",
    "My favorite holiday is Christmas.",
    "I like watching foreign films.",
    "I enjoy writing poetry.",
    "I love exploring abandoned places.",
    "I like practicing martial arts.",
    "I enjoy doing mindfulness exercises.",
    "I love learning about space exploration.",
    "I like going to flea markets.",
    "I enjoy collecting vintage items.",
    "My favorite painter is Van Gogh.",
    "I like making origami.",
    "I enjoy going to car shows.",
    "I love learning about ancient civilizations.",
    "I like watching magic shows.",
    "I enjoy doing jigsaw puzzles.",
    "My favorite vegetable is broccoli.",
    "I like attending science fairs.",
    "I enjoy playing card games.",
    "I love visiting aquariums.",
    "I like practicing playing drums.",
    "I enjoy making scrapbooks.",
    "My favorite poet is Robert Frost.",
    "I like visiting bookstores.",
    "I enjoy doing improv comedy.",
    "I love learning about psychology.",
    "I like attending lectures.",
    "I enjoy going on scenic drives.",
    "My favorite cuisine is Italian.",
    "I like creating comic strips.",
    "I enjoy going to the opera.",
    "I love watching musicals.",
    "I like practicing parkour.",
    "I enjoy learning about architecture.",
    "My favorite drink is hot chocolate.",
    "I like attending workshops.",
    "I enjoy playing darts.",
    "I love exploring forests.",
    "I like learning about meteorology.",
    "I enjoy going to the circus.",
    "My favorite gemstone is sapphire.",
    "I like practicing public speaking.",
    "I enjoy doing charity work.",
    "I love watching wildlife documentaries.",
    "I like learning about mythology.",
    "I enjoy doing metalworking.",
    "My favorite planet is Saturn.",
    "I like creating graphic designs.",
    "I enjoy going to comedy clubs.",
    "I love learning about economics.",
    "I like making quilts.",
    "I enjoy going to music festivals.",
    "My favorite sculpture is The Thinker.",
    "I like practicing yoga.",
    "I enjoy attending cultural festivals.",
    "I love learning about world history.",
    "I like visiting libraries.",
    "I enjoy doing voice acting.",
    "My favorite dance is the tango.",
    "I like making paper crafts.",
    "I enjoy going to food tastings.",
    "I love learning about anthropology.",
    "I like attending art exhibitions.",
    "I enjoy going to street fairs.",
    "My favorite insect is the butterfly.",
    "I like creating video content.",
    "I enjoy participating in hackathons.",
  ];

  if (window.__pds && window.__pds.running) {
    alert("Power Delete Suite is already running in this tab.");
    return;
  }
  const app = (window.__pds = { running: false });

  class Stopped extends Error {}
  class PermanentError extends Error {}

  /* ---------- timing and requests ---------- */

  let wake = null;
  function sleep(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(done, ms);
      function done() {
        clearTimeout(timer);
        wake = null;
        resolve();
      }
      wake = done;
    });
  }

  function throwIfStopped() {
    if (app.stopping) throw new Stopped("Stopped");
  }

  const limiter = {
    nextAt: 0,
    async wait() {
      const ms = this.nextAt - Date.now();
      if (ms > 0) {
        if (ms > 2000)
          ui.activity(
            `Waiting ${Math.ceil(ms / 1000)}s for Reddit's rate limit`,
          );
        await sleep(ms);
      }
    },
    // Burst while the window has budget left, then wait for it to reset.
    update(res) {
      const remaining = parseFloat(res.headers.get("x-ratelimit-remaining"));
      const reset = parseFloat(res.headers.get("x-ratelimit-reset"));
      let gap = CONFIG.fallbackGapMs;
      if (Number.isFinite(remaining) && Number.isFinite(reset)) {
        gap =
          remaining - CONFIG.reserve >= 1
            ? CONFIG.minGapMs
            : reset * 1000 + 500;
      }
      this.nextAt = Date.now() + gap;
    },
    pause(ms) {
      this.nextAt = Math.max(this.nextAt, Date.now() + ms);
    },
  };

  function backoff(attempt) {
    return Math.min(CONFIG.maxBackoffMs, 2000 * 2 ** attempt);
  }

  async function request(path, { params, form } = {}) {
    const url = new URL(path, location.origin);
    for (const [key, value] of Object.entries(params || {})) {
      if (value !== undefined && value !== null && value !== "")
        url.searchParams.set(key, value);
    }
    const init = {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    };
    const formBody = () =>
      new URLSearchParams({ ...form, api_type: "json", uh: app.modhash });
    if (form) {
      init.method = "POST";
      init.body = formBody();
    }

    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      await limiter.wait();
      throwIfStopped();
      app.stats.requests++;
      let problem;
      try {
        const res = await fetch(url, init);
        limiter.update(res);
        if (res.ok) {
          const data = await res.json();
          const errors = data && data.json && data.json.errors;
          if (!errors || errors.length === 0) return data;
          problem = errors.map((e) => e.join(": ")).join("; ");
          if (!errors.some((e) => e[0] === "RATELIMIT"))
            throw new PermanentError(problem);
          limiter.pause(((data.json.ratelimit || 60) + 1) * 1000);
        } else {
          problem = `HTTP ${res.status}`;
          // A 403 on a write usually means the session token (modhash) rotated: fetch it again once.
          if (res.status === 403 && form && !refreshed) {
            refreshed = true;
            const me = await fetchMe();
            if (me) {
              app.modhash = me.modhash;
              init.body = formBody();
              continue;
            }
          }
          if (res.status !== 429 && res.status < 500)
            throw new PermanentError(problem);
          const retryAfter = parseFloat(res.headers.get("retry-after"));
          limiter.pause(
            Number.isFinite(retryAfter) ? retryAfter * 1000 : backoff(attempt),
          );
        }
      } catch (err) {
        if (err instanceof PermanentError || err instanceof Stopped) throw err;
        problem = problem || err.message;
        limiter.pause(backoff(attempt));
      }
      if (attempt >= CONFIG.maxRetries) {
        throw new Error(`${problem} (gave up after ${attempt + 1} tries)`);
      }
      app.stats.retries++;
      ui.activity(
        `${problem}: retrying in ${Math.ceil((limiter.nextAt - Date.now()) / 1000)}s`,
      );
    }
  }

  /* ---------- deciding and acting ---------- */

  function skipReason(d, filters) {
    const sub = (d.subreddit || "").toLowerCase();
    if (filters.subMode === "only" && !filters.subs.has(sub))
      return "subreddit";
    if (filters.subMode === "except" && filters.subs.has(sub))
      return "subreddit";
    if (filters.scoreOn) {
      const pass =
        filters.scoreDir === "above"
          ? d.score > filters.scoreNum
          : d.score < filters.scoreNum;
      if (!pass) return "score";
    }
    if (filters.dateOn) {
      const older = d.created_utc < filters.dateCutoff;
      if (filters.dateDir === "older" ? !older : older) return "date";
    }
    if (filters.textMode && filters.textQuery) {
      const text = `${d.title || ""}\n${d.body || d.selftext || ""}`;
      const has = text.toLowerCase().includes(filters.textQuery);
      if (filters.textMode === "contains" ? !has : has) return "text";
    }
    if (filters.skipSaved && d.saved) return "saved";
    if (filters.skipGilded && d.gilded > 0) return "gilded";
    if (filters.skipDistinguished && d.distinguished) return "distinguished";
    return null;
  }

  function permalink(d) {
    if (d.permalink) return "https://www.reddit.com" + d.permalink;
    const post = (d.link_id || "").replace(/^t3_/, "");
    return `https://www.reddit.com/r/${d.subreddit}/comments/${post}/_/${d.id}/`;
  }

  async function processItem(item, plan) {
    const d = item.data;
    const stats = app.stats;
    const isComment = item.kind === "t1";
    const reason = skipReason(d, plan.filters);
    if (reason) {
      stats.ignored++;
      stats.reasons[reason] = (stats.reasons[reason] || 0) + 1;
      return { reason, removed: false };
    }

    const actions = [];
    const original = isComment ? d.body : d.selftext;
    const deletes = isComment ? plan.deleteComments : plan.deletePosts;
    try {
      if (plan.edit && (isComment || d.is_self) && !d.archived) {
        const text =
          plan.editText ||
          EDIT_STRINGS[Math.floor(Math.random() * EDIT_STRINGS.length)];
        if (text !== original) {
          try {
            if (!plan.dryRun)
              await request("/api/editusertext", {
                form: { thing_id: d.name, text },
              });
            stats.edited++;
            actions.push("edited");
          } catch (err) {
            // Reddit refusing an edit (locked thread, removed item) won't change on a retry,
            // so deleting is still the best outcome. Anything else skips the delete below.
            if (!(err instanceof PermanentError)) throw err;
            stats.errors++;
            ui.error(
              permalink(d),
              `edit refused: ${err.message}` +
                (deletes ? " (deleted anyway)" : ""),
            );
            actions.push("edit refused");
          }
        }
      }
      if (deletes) {
        if (!plan.dryRun) await request("/api/del", { form: { id: d.name } });
        stats.deleted++;
        actions.push("deleted");
      }
    } catch (err) {
      if (err instanceof Stopped) throw err;
      // A failed edit that might still work later skips the delete, so the original text isn't left behind.
      stats.errors++;
      ui.error(permalink(d), err.message);
      actions.push("error: " + err.message);
    }

    if (plan.export) {
      stats.exported++;
      app.exported.push({
        type: isComment ? "comment" : "post",
        subreddit: d.subreddit,
        title: d.title || d.link_title || "",
        body: original || "",
        url: isComment || d.is_self ? "" : d.url || "",
        permalink: permalink(d),
        score: d.score,
        created_utc: new Date(d.created_utc * 1000).toISOString(),
        actions: (plan.dryRun ? "dry run: " : "") + actions.join(", "),
      });
    }
    return {
      reason: null,
      removed: !plan.dryRun && actions.includes("deleted"),
    };
  }

  // Walks one listing to its end. Returns how many distinct items it showed.
  async function sweep(source, sort, t, plan) {
    const seen = new Set();
    const stopAtDate =
      sort === "new" && plan.filters.dateOn && plan.filters.dateDir === "newer";
    let after = null;
    for (;;) {
      const resp = await request(source.path, {
        params: {
          ...source.params,
          sort,
          t,
          after,
          limit: CONFIG.pageSize,
          raw_json: 1,
        },
      });
      app.stats.pages++;
      const listing = resp && resp.data;
      if (!listing || !Array.isArray(listing.children))
        throw new Error("Unexpected listing response");

      let lastKept = null;
      let removedNow = 0;
      for (const item of listing.children) {
        const name = item.data.name;
        seen.add(name);
        let outcome = app.handled.get(name);
        if (!outcome) {
          app.stats.seen++;
          outcome = await processItem(item, plan);
          app.handled.set(name, outcome);
          if (outcome.removed) removedNow++;
          ui.update();
        }
        if (stopAtDate && outcome.reason === "date")
          return { seen: seen.size, ended: true };
        if (!outcome.removed) lastKept = name;
      }

      if (!listing.after || listing.children.length === 0)
        return { seen: seen.size, ended: true };
      // Deleted items drop out of the listing, so resume after the last item that is still there.
      after = removedNow > 0 ? lastKept || after : listing.after;
    }
  }

  async function run(plan) {
    const sources = [];
    const user = encodeURIComponent(app.user);
    if (plan.deleteComments || plan.edit || plan.export) {
      sources.push({
        group: "comments",
        label: "comments",
        path: `/user/${user}/comments.json`,
        combos: LISTING_COMBOS,
        capped: true,
      });
    }
    if (plan.deletePosts || plan.edit || plan.export) {
      const selfOnly = !plan.deletePosts && !plan.export;
      sources.push({
        group: "posts",
        label: "posts",
        path: `/user/${user}/submitted.json`,
        combos: LISTING_COMBOS,
        capped: true,
      });
      sources.push({
        group: "posts",
        label: "posts (search)",
        path: "/search.json",
        params: {
          q: `author:${app.user}` + (selfOnly ? " self:1" : ""),
          include_over_18: "on",
          type: "link",
        },
        combos: SEARCH_COMBOS,
        capped: false,
      });
    }

    const complete = new Set();
    for (const source of sources) {
      if (complete.has(source.group)) continue;
      for (let i = 0; i < source.combos.length; i++) {
        const [sort, t] = source.combos[i];
        ui.where(
          `${source.label} · ${sort}${t ? " · " + t : ""} (${i + 1}/${source.combos.length})`,
        );
        const removalsBefore = app.removed[source.group] || 0;
        const deletedAtStart = app.stats.deleted;
        let result;
        try {
          result = await sweep(source, sort, t, plan);
        } catch (err) {
          if (err instanceof Stopped) throw err;
          app.stats.errors++;
          ui.error(`${source.label} ${sort} ${t || ""}`, err.message);
          continue;
        } finally {
          if (!plan.dryRun)
            app.removed[source.group] =
              removalsBefore + app.stats.deleted - deletedAtStart;
        }
        // A full-range listing that ended short of the cap held everything, as long as
        // nothing was deleted (in this run) before it was built: Reddit can serve stale listings.
        const fullRange = !t || t === "all";
        if (
          source.capped &&
          fullRange &&
          result.ended &&
          result.seen < CONFIG.listingCap &&
          removalsBefore === 0
        ) {
          complete.add(source.group);
          break;
        }
      }
    }
    app.provenComplete = sources.every((s) => complete.has(s.group));
  }

  /* ---------- settings ---------- */

  const STORAGE_KEY = "pds_settings";

  function readForm(form) {
    const values = { sub: [] };
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.name === "sub") {
        if (el.checked) values.sub.push(el.value);
      } else if (el.type === "checkbox") {
        values[el.name] = el.checked;
      } else {
        values[el.name] = el.value;
      }
    }
    return values;
  }

  function writeForm(form, values) {
    for (const el of form.elements) {
      if (!el.name || !(el.name in values)) continue;
      if (el.name === "sub") el.checked = values.sub.includes(el.value);
      else if (el.type === "checkbox") el.checked = !!values[el.name];
      else el.value = values[el.name];
    }
  }

  function saveSettings(form) {
    const values = readForm(form);
    if (values.remember)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    else localStorage.removeItem(STORAGE_KEY);
  }

  function buildPlan(values) {
    const subs = new Set(values.sub.map((s) => s.toLowerCase()));
    for (const s of values.extraSubs.split(/[\s,]+/)) {
      const name = s.replace(/^\/?r\//i, "").toLowerCase();
      if (name) subs.add(name);
    }
    return {
      deleteComments: values.deleteComments,
      deletePosts: values.deletePosts,
      edit: values.edit,
      editText: values.editText.trim(),
      export: values.export,
      dryRun: values.dryRun,
      repeat: values.repeat,
      filters: {
        subMode: values.subMode,
        subs,
        scoreOn: values.scoreOn,
        scoreDir: values.scoreDir,
        scoreNum: parseFloat(values.scoreNum),
        dateOn: values.dateOn,
        dateDir: values.dateDir,
        dateCutoff: Date.now() / 1000 - parseFloat(values.dateDays) * 86400,
        skipSaved: values.skipSaved,
        skipGilded: values.skipGilded,
        skipDistinguished: values.skipDistinguished,
        textMode: values.textMode,
        textQuery: values.textQuery.trim().toLowerCase(),
      },
    };
  }

  function validate(plan) {
    if (!(plan.deleteComments || plan.deletePosts || plan.edit || plan.export))
      return "Choose at least one action.";
    if (plan.filters.textMode && !plan.filters.textQuery)
      return "Enter the text to filter by, or set Text to any.";
    if (plan.filters.scoreOn && !Number.isFinite(plan.filters.scoreNum))
      return "Enter a score to filter by.";
    if (plan.filters.dateOn && !Number.isFinite(plan.filters.dateCutoff))
      return "Enter a number of days to filter by.";
    if (plan.filters.subMode !== "all" && plan.filters.subs.size === 0)
      return "Tick or type at least one subreddit, or set Subreddits to All.";
    return null;
  }

  /* ---------- export ---------- */

  const EXPORT_FIELDS = [
    "type",
    "subreddit",
    "title",
    "body",
    "url",
    "permalink",
    "score",
    "created_utc",
    "actions",
  ];

  function toCsv(rows) {
    const cell = (v) =>
      '"' +
      String(v === undefined || v === null ? "" : v).replace(/"/g, '""') +
      '"';
    const lines = [EXPORT_FIELDS.map(cell).join(",")];
    for (const row of rows)
      lines.push(EXPORT_FIELDS.map((f) => cell(row[f])).join(","));
    return "﻿" + lines.join("\r\n") + "\r\n";
  }

  function downloadLink(label, filename, type, content) {
    const a = document.createElement("a");
    a.className = "pds-button";
    a.textContent = label;
    a.download = filename;
    a.href = URL.createObjectURL(new Blob([content], { type }));
    return a;
  }

  /* ---------- UI ---------- */

  const CSS = `
#pds{background:#fff;border:1px solid #ccc;border-radius:8px;margin:20px 320px 20px 20px;padding:20px 24px;font-size:13px;line-height:1.6;max-width:760px}
#pds h2{font-size:20px;margin:0 0 12px}#pds h2 small{color:#888;font-size:12px;font-weight:normal}
#pds fieldset{border:1px solid #ddd;border-radius:6px;margin:0 0 14px;padding:8px 14px 12px}
#pds legend{font-weight:bold;padding:0 6px}
#pds label{display:block;margin:4px 0}#pds input[type=checkbox]{margin-right:6px;vertical-align:-2px}
#pds input,#pds select,#pds textarea{font-family:inherit;font-size:inherit}#pds input[type=number]{width:70px}#pds textarea{width:100%;min-height:48px;box-sizing:border-box;margin:2px 0 6px}
#pds input[name=extraSubs],#pds input[name=textQuery]{width:60%}
#pds .pds-subs{background:#f5f5f5;max-height:220px;overflow-y:auto;padding:6px 10px;margin:4px 0;columns:3}
#pds .pds-subs label{margin:0}#pds .pds-mod{color:#590;font-weight:bold;margin-left:4px}
#pds .pds-hint{color:#777}#pds .pds-warn{background:#fff4e0;border-left:3px solid #f90;padding:6px 10px;margin:8px 0}
#pds button,#pds .pds-button{background:#0079d3;border:0;border-radius:4px;color:#fff;cursor:pointer;display:inline-block;font-size:14px;font-weight:bold;margin:4px 8px 4px 0;padding:6px 16px;text-decoration:none}
#pds button.pds-secondary{background:#888}
#pds .pds-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;margin:10px 0}
#pds .pds-stats div{background:#f5f5f5;border-radius:6px;padding:6px 8px;text-align:center}
#pds .pds-stats b{display:block;font-size:18px}
#pds .pds-where{font-weight:bold}#pds .pds-activity{color:#777;min-height:1.6em}
#pds .pds-errors{color:#b00;max-height:200px;overflow-y:auto;padding-left:18px}`;

  const FORM_HTML = `
<h2>Power Delete Suite <small>v${VERSION}</small></h2>
<div class="pds-account"></div>
<form id="pds-form">
  <fieldset><legend>Actions</legend>
    <label><input type="checkbox" name="deleteComments">Delete comments</label>
    <label><input type="checkbox" name="deletePosts">Delete posts</label>
    <label><input type="checkbox" name="edit">Edit comments and self posts (before deleting them, if deleting)</label>
    <textarea name="editText" placeholder="Replacement text. Leave blank to use a random harmless sentence for each item."></textarea>
    <label><input type="checkbox" name="export">Export matching items (CSV and JSON download at the end)</label>
  </fieldset>
  <fieldset><legend>Filters</legend>
    <label>Subreddits:
      <select name="subMode">
        <option value="all">all subreddits</option>
        <option value="only">only the ones ticked or typed below</option>
        <option value="except">all except the ones ticked or typed below</option>
      </select></label>
    <div class="pds-sub-tools"><a href="#" data-sel="1">Select all</a> · <a href="#" data-sel="0">Select none</a>
      <span class="pds-hint">(from your karma breakdown; <span class="pds-mod">M</span> = you moderate it)</span></div>
    <div class="pds-subs"></div>
    <label>Also: <input name="extraSubs" placeholder="e.g. AskReddit, pics"></label>
    <label><input type="checkbox" name="scoreOn">Only items with a score
      <select name="scoreDir"><option value="below">below</option><option value="above">above</option></select>
      <input type="number" name="scoreNum" value="1"></label>
    <label><input type="checkbox" name="dateOn">Only items
      <select name="dateDir"><option value="older">older</option><option value="newer">newer</option></select>
      than <input type="number" name="dateDays" min="0" step="any" value="30"> days</label>
    <label>Text:
      <select name="textMode"><option value="">any</option><option value="contains">must contain</option><option value="excludes">must not contain</option></select>
      <input name="textQuery" placeholder="word or phrase, not case sensitive"></label>
    <label><input type="checkbox" name="skipSaved" checked>Skip items I have saved</label>
    <label><input type="checkbox" name="skipGilded">Skip gilded items</label>
    <label><input type="checkbox" name="skipDistinguished" checked>Skip mod-distinguished items</label>
  </fieldset>
  <fieldset><legend>Options</legend>
    <label><input type="checkbox" name="dryRun">Dry run: change nothing, just count and export what would happen</label>
    <label><input type="checkbox" name="repeat">Keep going: if you have more than 1000 items, check again every 10 minutes until a pass finds nothing more to delete</label>
    <label><input type="checkbox" name="remember" checked>Remember these settings in this browser</label>
  </fieldset>
  <button type="submit">Start</button>
</form>
<div class="pds-run" hidden>
  <div class="pds-where" role="status" aria-live="polite"></div>
  <div class="pds-activity" aria-live="polite"></div>
  <div class="pds-stats"></div>
  <div class="pds-controls"><button type="button" class="pds-stop">Stop</button></div>
  <div class="pds-done" hidden></div>
  <ol class="pds-errors"></ol>
</div>`;

  const STAT_LABELS = [
    ["seen", "Checked"],
    ["edited", "Edited"],
    ["deleted", "Deleted"],
    ["ignored", "Skipped by filters"],
    ["exported", "Exported"],
    ["errors", "Errors"],
    ["requests", "Requests"],
    ["pages", "Pages"],
    ["retries", "Retries"],
    ["elapsed", "Elapsed"],
  ];

  function clock(ms) {
    const s = Math.floor(ms / 1000);
    const pad = (n) => String(n).padStart(2, "0");
    return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  }

  const ui = {
    root: null,
    $(sel) {
      return this.root.querySelector(sel);
    },
    where(text) {
      this.$(".pds-where").textContent = text;
      this.activity("");
    },
    activity(text) {
      if (this.root) this.$(".pds-activity").textContent = text;
    },
    error(where, message) {
      const li = document.createElement("li");
      li.textContent = `${where}: ${message}`;
      this.$(".pds-errors").append(li);
    },
    update() {
      const stats = app.stats;
      const box = this.$(".pds-stats");
      box.textContent = "";
      for (const [key, label] of STAT_LABELS) {
        const div = document.createElement("div");
        const b = document.createElement("b");
        b.textContent =
          key === "elapsed" ? clock(Date.now() - app.started) : stats[key];
        div.append(b, label);
        if (key === "ignored" && stats.ignored) {
          div.title = Object.entries(stats.reasons)
            .map(([r, n]) => `${r}: ${n}`)
            .join("\n");
        }
        box.append(div);
      }
      document.title = `${stats.deleted} deleted · ${stats.seen} checked | Power Delete Suite`;
    },
  };

  function addSubreddits(container) {
    const subs = [...document.querySelectorAll("#per-sr-karma tbody th")]
      .map((th) => th.textContent.trim())
      .filter(Boolean);
    subs.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    const modded = new Set(
      [...document.querySelectorAll("#side-mod-list li")].map((li) =>
        li.textContent
          .trim()
          .replace(/^\/?r\//i, "")
          .toLowerCase(),
      ),
    );
    for (const sub of subs) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.name = "sub";
      box.value = sub;
      label.append(box, sub);
      if (modded.has(sub.toLowerCase())) {
        const m = document.createElement("span");
        m.className = "pds-mod";
        m.textContent = "M";
        label.append(m);
      }
      container.append(label);
    }
    if (subs.length === 0) {
      container.textContent =
        "No karma breakdown on this page; type subreddit names below instead.";
    }
  }

  function showForm() {
    ui.$("#pds-form").hidden = false;
    ui.$(".pds-run").hidden = true;
    document.title = `${app.user} | Power Delete Suite`;
  }

  async function start(form) {
    const values = readForm(form);
    const plan = buildPlan(values);
    const problem = validate(plan);
    if (problem) return alert(problem);
    const destructive =
      !plan.dryRun && (plan.deleteComments || plan.deletePosts || plan.edit);
    if (
      destructive &&
      !confirm(
        `This permanently changes content on u/${app.user}. It cannot be undone. Continue?`,
      )
    )
      return;

    app.stats = {
      seen: 0,
      edited: 0,
      deleted: 0,
      ignored: 0,
      errors: 0,
      requests: 0,
      pages: 0,
      retries: 0,
      exported: 0,
      reasons: {},
    };
    app.removed = {};
    app.started = Date.now();
    app.handled = new Map();
    app.exported = [];
    app.stopping = false;
    app.running = true;
    app.provenComplete = false;
    window.addEventListener("beforeunload", warnOnLeave);

    form.hidden = true;
    ui.$(".pds-run").hidden = false;
    ui.$(".pds-controls").hidden = false;
    ui.$(".pds-done").hidden = true;
    ui.$(".pds-errors").textContent = "";
    ui.update();
    const ticker = setInterval(() => ui.update(), 1000);

    let stopped = false;
    try {
      for (let pass = 1; ; pass++) {
        const deletedBefore = app.stats.deleted;
        await run(plan);
        const more = app.stats.deleted > deletedBefore && !app.provenComplete;
        if (!plan.repeat || plan.dryRun || !more) break;
        await countdown(CONFIG.repeatDelayMs, pass);
      }
    } catch (err) {
      if (!(err instanceof Stopped)) {
        app.stats.errors++;
        ui.error("run", err.message);
      }
      stopped = err instanceof Stopped;
    }
    clearInterval(ticker);
    app.running = false;
    window.removeEventListener("beforeunload", warnOnLeave);
    finish(plan, stopped, Date.now() - app.started);
  }

  async function countdown(ms, pass) {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      throwIfStopped();
      ui.where(
        `Pass ${pass} done. Checking again in ${clock(until - Date.now())} for items Reddit was hiding.`,
      );
      await sleep(Math.min(1000, until - Date.now()));
    }
    throwIfStopped();
  }

  function warnOnLeave(e) {
    e.preventDefault();
    e.returnValue = "";
  }

  function finish(plan, stopped, elapsedMs) {
    const stats = app.stats;
    ui.update();
    ui.where(
      stopped
        ? "Stopped."
        : plan.dryRun
          ? "Dry run finished. Nothing was changed."
          : "Finished.",
    );
    ui.$(".pds-controls").hidden = true;
    const done = ui.$(".pds-done");
    done.hidden = false;
    done.textContent = "";

    const p = document.createElement("p");
    const mins = Math.round(elapsedMs / 6000) / 10;
    p.textContent = `Checked ${stats.seen} items with ${stats.requests} requests in ${mins} min.`;
    done.append(p);

    if (!stopped && !app.provenComplete) {
      const warn = document.createElement("p");
      warn.className = "pds-warn";
      warn.textContent =
        !plan.dryRun && stats.deleted > 0
          ? "Reddit only shows about 1000 items per listing. If you had more than that, some older items may not have been reachable yet. Run it again later to catch them" +
            (plan.repeat
              ? "."
              : ', or tick "Keep going" to have it recheck by itself.')
          : "Reddit only shows about 1000 items per listing and your history looks longer than that, so older items Reddit doesn't list were not checked. Deleting newer items lets older ones surface; for a complete copy of everything, use Reddit's own data request.";
      done.append(warn);
    }

    if (plan.export && app.exported.length) {
      const stamp = new Date().toISOString().slice(0, 10);
      done.append(
        downloadLink(
          `Download CSV (${app.exported.length})`,
          `reddit-${app.user}-${stamp}.csv`,
          "text/csv;charset=utf-8",
          toCsv(app.exported),
        ),
        downloadLink(
          "Download JSON",
          `reddit-${app.user}-${stamp}.json`,
          "application/json",
          JSON.stringify(app.exported, null, 2),
        ),
      );
    }

    const again = document.createElement("button");
    again.type = "button";
    again.className = "pds-secondary";
    again.textContent = "Back to settings";
    again.addEventListener("click", showForm);
    done.append(document.createElement("br"), again);
  }

  function mount() {
    for (const el of document.querySelectorAll(
      ".sitetable, .neverEndingReddit, #pds, #pds-style",
    ))
      el.remove();
    const style = document.createElement("style");
    style.id = "pds-style";
    style.textContent = CSS;
    document.head.append(style);

    const root = document.createElement("div");
    root.id = "pds";
    root.innerHTML = FORM_HTML;
    (
      document.querySelector("body > .content[role='main']") || document.body
    ).append(root);
    ui.root = root;

    const account = root.querySelector(".pds-account");
    account.textContent = `Signed in as u/${app.user}. `;
    const link = document.createElement("a");
    link.href = REPO_URL;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Help and source";
    account.append(link);

    addSubreddits(root.querySelector(".pds-subs"));
    const form = root.querySelector("#pds-form");
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        writeForm(form, JSON.parse(saved));
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    form.addEventListener("change", () => saveSettings(form));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      start(form);
    });
    root.querySelector(".pds-sub-tools").addEventListener("click", (e) => {
      const sel = e.target.getAttribute("data-sel");
      if (sel === null) return;
      e.preventDefault();
      for (const box of root.querySelectorAll(".pds-subs input"))
        box.checked = sel === "1";
      saveSettings(form);
    });
    root.querySelector(".pds-stop").addEventListener("click", () => {
      app.stopping = true;
      ui.activity("Stopping after the current request…");
      if (wake) wake();
    });
    showForm();
  }

  async function fetchMe() {
    try {
      const res = await fetch("/api/me.json", { credentials: "same-origin" });
      const me = (await res.json()).data;
      return me && me.name && me.modhash ? me : null;
    } catch {
      return null;
    }
  }

  async function init() {
    if (!document.getElementById("header-bottom-right")) {
      if (
        confirm(
          "Power Delete Suite runs on old Reddit. Go to your old Reddit profile now?",
        )
      ) {
        location.href = "https://old.reddit.com/user/me/overview";
      }
      return;
    }
    const me = await fetchMe();
    if (!me) {
      alert(
        "Power Delete Suite couldn't find your Reddit login. Log in on old.reddit.com and try again.",
      );
      return;
    }
    app.user = me.name;
    app.modhash = me.modhash;
    mount();
  }

  init();
})();
