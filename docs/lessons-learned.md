# Lessons learned: inbox

New lessons from the projects that use the skill, including dead ends and
wrong assumptions, as they happen, newest project first. Anyone working on a
project can add to it; what is here has not been reviewed yet, and some of
it may turn out to be wrong.

When a lesson is reviewed, it moves to `lessons-applied.md`: to its main
part once it is in the skill, or to "Reviewed, not in the skill" with the
reason.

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
  2026-12-25: [PHPCSStandards/PHP_CodeSniffer#1607](https://github.com/PHPCSStandards/PHP_CodeSniffer/issues/1607).
  Once a release fixes it, ask Plugin Check to update its bundled copy. With WP-CLI
  3.0.1 (December 2026) the notice no longer shows, but the bug is still
  there: in Playground, WP-CLI 3.0.1 runs with `display_errors` off
  (2.12.0 sent errors to stderr), so `trim(null)` in `wp eval` is silent
  too. Not checked yet: whether that also hides the plugin's own warnings
  during WP-CLI commands, and whether they still reach `debug.log`.
