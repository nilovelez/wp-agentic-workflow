# Testing the plugin

Test on a running site before handing work over: a change that builds and passes WPCS can still fail at runtime. Use Playground unless the test needs Studio (see `playground.md`). Prefer measured results ("the form returned `spam`") to guesses.

## One site, one address

WordPress builds every link, redirect and script URL from the address the site was started with, and sets its login cookies for the address of each request. Reach a site only through that address: on any other one, the login redirects to the site's address, the browser arrives there without the cookie, and every admin page goes back to the login.

- **A site the developer will open** is started with this computer's address (`--site-url`, see "Run it" in `playground.md`). Test it through that same URL, with curl and in the browser, never through `127.0.0.1`.
- **A site only for your own tests**, started for a check and stopped afterwards, is started without `--site-url`: its address is `http://127.0.0.1:<port>`. Use another port if the developer's site is running.

WP-CLI through `scripts/playground-wp.mjs` starts no web server and uses no address.

## Wait until the site is ready

Playground opens its port before WordPress is ready, and answers every request with a 502 ("WordPress is not ready yet") meanwhile. A loop that waits with plain `curl` ends at the first 502, and the tests run against nothing. Wait with `curl -f`, which fails on a 502, or for the "Ready!" line in the server's output.

## With HTTP requests

Most behavior can be tested without a browser: request the page, read what you need, post to the endpoint, check the response. One request per case is quick to repeat after each change. For example, for a form plugin: read the hidden fields from the form page, post to the form's REST endpoint once per case (a human, a bot, a missing field...) and check the status each time.

Keep the cookies:

- **Playground's auto-login** redirects to the same URL until the client keeps its cookie, so a plain `curl -L` loops, on public pages too. Use a cookie jar for every request: `curl -c jar.txt -b jar.txt -L <url>`.
- **Admin pages**: log in by posting to `wp-login.php` (`log`, `pwd`, `wp-submit`, `testcookie=1`) with the cookie jar, then request the admin page with the same jar. Use `curl`, not PowerShell's `Invoke-WebRequest`: its `WebRequestSession` drops the `wp-admin` auth cookie when WordPress sends several `Set-Cookie` headers, and every admin page redirects to the login.

## In a headless browser

For what needs a real browser (JavaScript, dialogs, generated files), write a throwaway script outside the repo (in the scratchpad) with `playwright-core` or `puppeteer-core` driving the installed Chrome, as `templates/assets-src/screenshots.mjs` does: log in as `admin` / `password`, act on the page, read the result. Collect the page's console errors and failed requests too: they show runtime errors that the build doesn't.

- Don't use `chrome --headless --dump-dom` to test asynchronous code (fetch, image decoding, `canvas.toBlob`): it dumps the page at a different point on each run, which looks like a hang in the code under test. Drive the browser with Playwright or Puppeteer, or connect to Chrome's DevTools Protocol (`--remote-debugging-port`) and poll `Runtime.evaluate` until the page reports it is done.
- With a `login` step in the blueprint, the browser is already logged in: open `/wp-admin/` directly. Filling in the login form can time out, because the form may never show.
- Don't wait for "network idle" in the block editor or the Site Editor: they keep making requests and never reach it. Wait for `load`, then until `wp.data.select( 'core/block-editor' ).getClientIdsWithDescendants()` returns blocks, then a few seconds more.
- ES modules need the page served over HTTP, not `file://`.
- Secure-context APIs (`crypto.subtle`, clipboard...) only exist on HTTPS or `localhost`, not on a LAN or Tailscale address. Test them on a site of your own, started without `--site-url` on another port, at `http://127.0.0.1:<port>` (see "One site, one address").

## Find invalid blocks

A theme's templates and patterns, and any block markup a plugin ships, can hold blocks that the editor reports as "unexpected or invalid content". The front end renders them fine, so only the editor shows the problem. Open each template or pattern in the editor with a headless browser and list the blocks that are not valid:

```js
const { select } = wp.data;
const invalid = select( 'core/block-editor' )
	.getClientIdsWithDescendants()
	.map( ( id ) => select( 'core/block-editor' ).getBlock( id ) )
	.filter( ( block ) => block && ! block.isValid );
```

For each one, compare `block.originalContent` (what the file has) with `wp.blocks.getSaveContent( block.name, block.attributes, block.innerBlocks )` (what the editor expects). A usual cause is an attribute the block doesn't support, written by hand.

## Prove a security fix

Show the problem before fixing it and its absence after. Add a throwaway mu-plugin to the test site that feeds the attack to the plugin (for example, a filter returning `</style><script>alert(1)</script>`), request the page, check whether the payload reaches the HTML, apply the fix, check again. Remove the mu-plugin afterwards.

## Read the debug log

With `WP_DEBUG_LOG` on (the blueprint template sets it), PHP notices go to `wp-content/debug.log`. On a disposable Playground site it lives in the virtual file system, not on disk: the quickest way to read it is a throwaway PHP file in the mounted plugin folder that prints it, requested once and deleted right after. `scripts/playground-wp.mjs` can't read it: without `--site` it builds a new site, with an empty log of its own. On a persistent Playground site and on Studio it is a normal file in the site folder.

WP-CLI 3 doesn't show the plugin's PHP warnings on a Playground site, nor on any site with `WP_DEBUG_DISPLAY` off, so a command can look clean when it isn't. Add `--debug` to see them (all but deprecations), or read `debug.log` afterwards on a site that is kept.

Filter the log by the plugin's path before judging it. An old WordPress on a recent PHP (for example, WordPress 6.1 on PHP 8.2) fills it with deprecation notices from core itself.

## Check assumptions at the source

- **Before deciding a WordPress site has no API, read its REST index.** `/wp-json/` lists every namespace and route the site exposes, including custom ones.
- **Check what upstream code does in the code**, not from memory, a backlog note or old documentation. Reading the current file takes a minute and can change the decision.

## After WordPress or a dependency changes

For a maintenance release, check the plugin against the current WordPress and the current versions of the plugins it depends on:

- **Test old features against the current WordPress**, not the one they were written for. Core changes under old code: since 6.4 new sites redirect attachment pages to the file, since 6.1 lists are made of `core/list-item` blocks.
- **Diff the dependency, don't trust its changelog.** On a persistent Playground site (see `playground.md`), copy the dependency's folder from `<site folder>/wp-content/plugins/<dependency>`, update it (`node <skill>/scripts/playground-wp.mjs --site <site folder> -- plugin update <dependency>`), and compare the two folders with `git diff --no-index --stat <old> <new>`. Then search the plugin for every function, hook and class of the dependency it uses, and read only the diffs that could touch them.
