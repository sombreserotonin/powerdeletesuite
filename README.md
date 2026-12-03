# Power Delete Suite

Bulk edit, delete and export your own Reddit comments and posts. It runs in your browser on old Reddit, using the session you are already logged in with: no password, no third-party servers, no tracking. It only talks to Reddit, and to GitHub once to download the script.

This is a fork of [j0be/PowerDeleteSuite](https://github.com/j0be/PowerDeleteSuite), rewritten in version 2.

![The Power Delete Suite panel](docs/screenshot.png)

## What it does

- **Delete** comments, posts, or both.
- **Edit** comments and self posts first (to your own text, or a random harmless sentence), so archived copies show the edit rather than the original.
- **Export** everything that matches your filters as CSV and JSON, with or without changing anything.
- **Filter** by subreddit (only these, or all except these), score, age, text (contains or doesn't contain a word or phrase), and skip saved, gilded or mod-distinguished items.
- **Dry run** to see what would happen without changing anything, and a **Stop** button to end a run at any time.
- **Keep going** for big histories: rechecks every 10 minutes until a pass finds nothing more to delete.

## How it finds everything

Reddit shows at most about 1000 items in any one listing. To reach further back, the script walks your comments and posts sorted by new, hot, top and controversial (top and controversial across every time range), and searches your posts as well. Each item is handled once, however many listings it appears in.

If the first listing ends before 1000 items, that listing held your whole history, so the script stops there instead of walking the rest. If you have more than 1000 items, some old ones may only become visible after Reddit refreshes its listings: the script tells you when that may be the case, and running it again later picks them up. Tick **Keep going** to have it do that by itself: it waits 10 minutes between passes and stops after a pass that deletes nothing. Reddit doesn't document how long its listings take to refresh, so a later manual run can still find more.

## Rate limits

The script follows Reddit's rate-limit headers (`X-Ratelimit-Remaining` and `X-Ratelimit-Reset`): it works at full speed while your budget lasts, then waits for the window to reset. If Reddit answers "too many requests" or "you are doing that too much", it waits as long as Reddit asks and retries. If Reddit sends no rate-limit headers, it paces itself at one request a second. If your session token changes during a long run, it fetches the new one and carries on. Listings are read 100 items at a time, the most Reddit allows.

## Install

Make a bookmark with this as its address (URL):

```
javascript: (function () { if ( !/(^|\.)reddit\.com$/.test(location.hostname) || location.pathname.indexOf("/user/") !== 0 ) { if ( confirm("Power Delete Suite runs on your Reddit profile. Go there now?") ) { location.href = "https://old.reddit.com/user/me/overview"; } return; } fetch( "https://raw.githubusercontent.com/sombreserotonin/powerdeletesuite/master/powerdeletesuite.js?" + Date.now(), ) .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.text(); }) .then(function (code) { var script = document.createElement("script"); script.id = "pd-script"; script.textContent = code; document.head.appendChild(script); }) .catch(function (err) { alert("Couldn't download Power Delete Suite from GitHub: " + err.message); }); })();
```

<details>
<summary>Firefox</summary>

1. Open the hamburger menu
1. Click "Bookmarks"
1. Click "Manage Bookmarks"
1. Right click on empty space
1. Click "Add Bookmark"
1. Paste the above code into the URL field
1. Click "Save"

</details>
<details>
<summary>Chrome, Chromium and Brave</summary>

1. Go to `chrome://bookmarks/`
1. Right click on empty space
1. Click "Add new bookmark"
1. Paste the above code into the URL field
1. Click "Save"

</details>
<details>
<summary>Edge</summary>

1. Press the three dots
1. Click "Favorites"
1. Click on the star with a plus icon
1. Right click the new favourite
1. Click "Edit"
1. Paste the above code into the URL field
1. Click "Save"

</details>

Prefer a userscript manager (Tampermonkey, Violentmonkey)? Install [`powerdeletesuite.user.js`](powerdeletesuite.user.js) instead: it adds a **PDS** link to the header of profile pages in the old Reddit layout.

## Use

1. Go to your profile on old Reddit: <https://old.reddit.com/user/me/overview>.
1. Click the bookmark (or the **PDS** link).
1. Choose actions and filters. Try a dry run with export first if you are unsure.
1. Click **Start**. Keep the tab open until it says it has finished.

Settings are remembered in your browser if "Remember these settings" is ticked.

## Security

The script runs inside your logged-in Reddit tab, so it can do anything you can do there. It only sends requests to Reddit, and builds its whole interface itself: nothing is loaded from wikis or other sites.

The bookmark downloads the latest `powerdeletesuite.js` from this repository's `master` branch each time you run it. Fixes reach you without reinstalling, but you are trusting whoever can push to this repository. To run a fixed version instead, replace `master` in the bookmark with a commit ID from the [history](https://github.com/sombreserotonin/powerdeletesuite/commits/master): it then stays the same until you edit the bookmark again.

## Development

The whole tool is `powerdeletesuite.js`, a single file with no dependencies. The tests run it in Chromium against a mock of the Reddit endpoints it uses (`test/mock-reddit.js`), including the 1000-item cap, stale listings, rate-limit headers and 429 responses:

```
npm test
```

Set up with `npm ci && npx playwright install chromium` (Node 18 or later). `npm run lint` runs Prettier and ESLint. Set `PDS_BROWSER=firefox` to run the tests in Firefox; GitHub Actions runs lint and the tests in both Chromium and Firefox on every pull request.
