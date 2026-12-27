# Lessons learned: inbox

New lessons from the projects that use the skill, including dead ends and
wrong assumptions, as they happen, newest project first. Anyone working on a
project can add to it; what is here has not been reviewed yet, and some of
it may turn out to be wrong.

When a lesson is reviewed, it moves to `lessons-applied.md`: to its main
part once it is in the skill, or to "Reviewed, not in the skill" with the
reason.

## Machete (December 2026)

- **Wrong assumption: a log path in the blueprint puts `debug.log` on
  disk.** For a smoke test on several WordPress versions, the blueprint
  set `WP_DEBUG_LOG` to `/wordpress/wp-content/logs/debug.log` and that
  folder was mounted from disk. The folder stayed empty, and "debug.log
  empty" was reported as a clean result in several runs. A probe page
  showed why: `WP_DEBUG_LOG` was `true`, set by the CLI, and the log went
  to `/wordpress/wp-content/debug.log` in the virtual file system.
  `references/testing.md` already says where the log lives and how to read
  it; it wasn't checked before the test.
  What worked instead, without a throwaway PHP file in the plugin: start
  the server with `--define WP_DEBUG_LOG /wordpress/wp-content/logs/debug.log`
  and `--mount-dir <folder on disk> /wordpress/wp-content/logs`. The
  `--define` wins over the CLI's value (`ini_get( 'error_log' )` returned
  the new path), and the log is written to disk live for the whole test.
  Checked with Playground CLI 3.1.72. Before trusting an empty log, write
  a test notice (`trigger_error()` in the blueprint's `runPHP`) and check
  that it arrives.
- **Outdated: background servers are not killed after two hours.**
  `references/playground.md` says to give a Playground server run as a
  background task the maximum timeout, because Claude Code kills it after
  30 minutes by default and 2 hours at most. A review server was still
  running and answering after more than 18 hours (Claude Code 2.1.358,
  macOS, December 2026). The current description of the Bash tool gives a
  maximum only for foreground commands, and says background commands keep
  running across turns. The line has been in the skill since its first
  version and reads as a limit of Playground, which it is not: the
  developer understood it that way. It should be removed or corrected.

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
  `4.x` (reproduced with 3.13.6 and 4.0.4). Reported to PHPCS on
  2026-12-25: [PHPCSStandards/PHP_CodeSniffer#1607](https://github.com/PHPCSStandards/PHP_CodeSniffer/issues/1607),
  closed the same day. Its maintainer sees it as a problem of the
  environment, not of PHPCS, but would handle the `null` as part of
  [#1109](https://github.com/PHPCSStandards/PHP_CodeSniffer/issues/1109),
  only in 4.x: 3.x just gets security fixes, until the end of 2026. Wrong
  assumption: we suggested a fix in 3.x without checking whether it was
  still supported.
  So the fix has to come from Plugin Check, which bundles 3.13.6: reported
  as [WordPress/plugin-check#1603](https://github.com/WordPress/plugin-check/issues/1603)
  with two fixes tested in Playground (same results, no notice): add the
  notice to the error handler Plugin Check already has for another PHPCS
  notice, or leave `E_DEPRECATED` out of `error_reporting()` while PHPCS
  runs. Not reading STDIN, the maintainer's other hint, isn't possible from
  Plugin Check: PHPCS always checks it on the command line, except on
  Windows.
  With WP-CLI 3.0.1 (December 2026) the notice is still triggered but not
  shown: it turns `display_errors` off after WordPress loads (2.12.0 sent
  errors to stderr). To compare versions, count what reaches an error
  handler set with `--require`, not what is printed.
