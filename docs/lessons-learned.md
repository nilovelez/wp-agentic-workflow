# Lessons learned: inbox

New lessons from the projects that use the skill, including dead ends and
wrong assumptions, as they happen, newest project first. Anyone working on a
project can add to it; what is here has not been reviewed yet, and some of
it may turn out to be wrong.

When a lesson is reviewed, it moves to `lessons-applied.md`: to its main
part once it is in the skill, or to "Reviewed, not in the skill" with the
reason.

## Live preview on WordPress.org (Machete Share Block, December 2026)

- **The skill doesn't cover the live preview button of the plugin's page.**
  It needs `assets/blueprints/blueprint.json` in SVN, which is uploaded
  without a new version. Committers then see a "Test Preview" button, and
  make it public in the Advanced View of the plugin's page
  ([handbook](https://developer.wordpress.org/plugins/wordpress-org/previews-and-blueprints/)).
  It can be tested before uploading it: `https://playground.wordpress.net/#`
  followed by the URL-encoded JSON.
- **For a block, open the editor with the block already selected**, so that
  its settings are visible. Three details: create the post with `import_id`
  so that `landingPage` has a fixed ID; turn off the welcome guide in the
  `persisted_preferences` user meta; and select the block with a small
  must-use plugin that waits until the block is drawn in the canvas.
  Selecting it as soon as it is in the `core/block-editor` store doesn't
  work: the selection is lost while the editor loads. Possible change for
  the skill: a section in `references/release.md` and a template.

## Linting JavaScript and CSS (Machete Share Block, December 2026)

- **The skill only asks for the PHP linter.** `SKILL.md` says "Before every
  commit that touches PHP: `composer lint`", and nothing asks for the same
  with JavaScript and CSS, although the WordPress Coding Standards cover
  them and a project with `@wordpress/scripts` already has `lint:js` and
  `lint:css`. The block had 20 errors that nobody had noticed; they came up
  by chance while adding a feature. Possible change for the skill: ask for
  both commands before a commit that touches JS or CSS, when the project
  has them, and describe them in `references/quality.md`.

## Studio sites closed to other computers (Quevedo, December 2026)

- **Since Studio 2.5.0 (2026-12-02), its sites can't be opened from another
  computer.** The custom domain proxy closes every connection that doesn't
  come from the computer running Studio, as a security measure
  ([#6299](https://github.com/Automattic/studio/pull/6299),
  [#6357](https://github.com/Automattic/studio/pull/6357)), so the hosts
  line for other computers no longer helps. The IP address and port don't
  work either: the site's server only listens on `localhost`. Checked on
  bender with 2.5.0 and 2.7.1, over Tailscale and the LAN; there is no
  setting to allow it.
- **On macOS it looks like a network problem.** Port 80 is open on every
  interface (`lsof` shows `*:80`), and the connection is reset right after
  it is accepted. It is not the firewall or Tailscale.
- **Use Playground when the developer is at another computer**, with
  `--site-url` and the address from `site-address.mjs`. Studio is only for
  working at the computer that runs it.
- We asked for a per-site setting to allow it, off by default:
  [Automattic/studio#7056](https://github.com/Automattic/studio/issues/7056).
  Possible change for the skill: until that is solved, correct what
  `references/studio.md` ("From another machine") and step 3 of `SKILL.md`
  say about opening Studio sites from other computers.

## Maintenance release 1.0.3 (Classic Honeypot for CF7, December 2026)

- **WordPress.org holds updates for 6 hours.** For some months now, the
  plugin and theme directories wait 6 hours, as a security measure, before
  offering a new version to sites. Right after the SVN commit, the plugin
  API (`plugins/info/1.2`) already showed 1.0.3 and
  `downloads.wordpress.org/plugin/<slug>.<version>.zip` answered 200 with
  the right files, so those checks pass at once; sites only see the update
  later. Possible change for the skill: say it in `references/release.md`,
  next to the post-release checks, so nobody reads the delay as a failed
  release or tells the user it is already rolled out.
- **The Playground cookie-jar lesson above (Pixi16) happened again, on the
  front end.** A smoke test that kept cookies only for the admin login got
  a 302 on the public form page, so the honeypot field "was missing" and
  every REST submission came back empty. A separate jar for the front-end
  requests (`curl -L -c jar -b jar`, and `-b jar` on the REST posts) fixed
  it. It also explains a "first run failed" on bender in November.
- **The agent used an outdated Plugin Check recipe from its own memory.**
  The project memory said Plugin Check needs a Studio site; the skill has
  used `playground-wp.mjs --plugin-check` since 2026-11-16. The agent ran
  `studio wp plugin check`, found Plugin Check missing on the Studio site
  and asked to install it, until the developer pointed to the skill.
  Possible change for the skill: in `SKILL.md`, say that the skill's
  commands win over project notes or memory written before it.

## A theme and a plugin in one repo (Pixi16, December 2026)

- **The skill works on a repo that holds both a theme and a plugin, one
  folder each.** Pixi16 keeps its block theme in `themes/pixi16/` and will
  keep its plugin in `plugins/<slug>/`, next to docs that belong to neither.
  Run from the repo root, `check-env.mjs` says the folder is neither a
  plugin nor a theme (`NOT READY`); run from `themes/pixi16/` it finds the
  theme and says `READY`. Each folder then works as a project of its own:
  its own `blueprint.json`, `composer.json`, `phpcs.xml.dist` and
  `.gitattributes`, `composer lint` and Playground started from it. Not
  checked yet: `--theme-check` and `--plugin-check` build the zip with
  `git archive HEAD` from the current folder, which should archive only
  that subfolder, and the `.gitattributes` `export-ignore` lines of the
  subfolder should apply. Possible change for the skill: a short section on
  this layout, and a hint in `check-env.mjs` when the root has no project
  but a subfolder does.
- **Requests to Playground with curl loop on a 302 without a cookie jar.**
  With a `login` step, every request redirects to the same URL to set the
  auto-login cookies; curl without `-c`/`-b` never sends them back, so
  every page is a 302 and `-L` loops until it gives up. A headless browser
  keeps them on its own. With `curl -c jar -b jar` the pages answered 200.
  Possible change for the skill: say it in `references/testing.md`.
- **Playground answers before the site is ready** (Machete Share Block,
  December 2026). While it boots, the port is open and every request gets a
  502, "WordPress is not ready yet". A loop that waits with plain `curl`
  ends too early, and the tests run against nothing: use `curl -f`, or wait
  for the "Ready!" line. Filling in the login form in Playwright also timed
  out on a site whose blueprint has a `login` step: opening `/wp-admin/`
  was enough. Possible change for the skill: say both in
  `references/testing.md`.
- **The Site Editor never reaches "network idle".** Playwright's
  `waitUntil: 'networkidle'` timed out on `site-editor.php`. What worked:
  wait for `load`, then for `wp.data.select('core/block-editor')
  .getClientIdsWithDescendants()` to return blocks, then a few seconds.
- **Invalid blocks in templates and patterns can be found without looking.**
  In the Site Editor, every block whose `isValid` is `false` in
  `wp.data.select('core/block-editor').getBlock(id)` is one the editor shows
  as "unexpected or invalid content"; comparing its `originalContent` with
  `wp.blocks.getSaveContent(name, attributes, innerBlocks)` shows what the
  editor expected. The front end renders such blocks fine, so only this
  check catches them. Example: a group with `style.dimensions.maxWidth`
  (not a supported attribute) saved `max-width` inline, and the editor
  dropped it. Possible change for the skill: a script that opens each
  template and reports invalid blocks, for themes and for plugins that ship
  block markup.
- **`playground-wp.mjs` runs WP-CLI on a new disposable site, not on the
  server that is running.** Reading `debug.log` through it to check the
  site started with `server` reads an empty, fresh site (it said "no debug
  log"). For a running disposable site, check the pages for PHP output
  instead, or use a persistent site (`--site`), which both share.

## Setup of the developer's own computers (December 2026)

- **Upgrading WP-CLI with Homebrew can bring a new PHP with a fresh
  `php.ini`.** On macOS, `brew upgrade wp-cli` (2.12.0 to 3.0.1) also
  upgraded PHP from 8.5 to 8.6, since the formula depends on `php`. Each
  PHP minor version has its own `php.ini` (`/opt/homebrew/etc/php/8.6/`),
  created from scratch, so the `memory_limit = 512M` set for 8.5 was gone:
  back to 128M. `check-php.php` caught it (`NOT READY`), but `check-env.mjs`
  said `READY`, since it only checks versions. After a `brew upgrade`, run
  `check-php.php` again. With the limit fixed, `composer lint` and
  `wp i18n make-pot` ran on PHP 8.6.0 without notices (Classic Honeypot
  for CF7). Possible change for the skill: mention it in
  `references/environment.md`, or have `check-env.mjs` run the PHP checks.

## Themes in the skill (November 2026)

- **To check: Plugin Check 2.2.0 prints a PHP deprecation notice.** Running
  `playground-wp.mjs --plugin-check` on Classic Honeypot for CF7 printed
  `Deprecated: trim(): Passing null to parameter #1 ($string) of type string
  is deprecated` from its bundled PHP_CodeSniffer
  (`vendor/squizlabs/php_codesniffer/src/Util/Common.php`, line 220), on
  Playground's PHP 8.3, before "No errors found". Nothing breaks. Check
  whether it is already reported or fixed upstream, and report it if not.
  Cause, found in November 2026: PHPCS's `Common::isStdinATTY()` falls back
  to `trim(shell_exec("$which tty 2> $devnull"))` when `posix_isatty()`
  doesn't exist. Playground's PHP has no POSIX extension and no shell, so
  `shell_exec()` returns null. The code is unchanged on PHPCS `3.x` and
  `4.x`, and nothing is reported yet; the report belongs in PHPCS first,
  then a request to Plugin Check to update its bundled copy. With WP-CLI
  3.0.1 (December 2026) the notice no longer shows, but the bug is still
  there: in Playground, WP-CLI 3.0.1 runs with `display_errors` off
  (2.12.0 sent errors to stderr), so `trim(null)` in `wp eval` is silent
  too. Not checked yet: whether that also hides the plugin's own warnings
  during WP-CLI commands, and whether they still reach `debug.log`.
