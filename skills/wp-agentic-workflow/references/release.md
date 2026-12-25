# Release and WordPress.org

This covers plugins. For a theme, the zip and the translated strings work the same way, and `.gitattributes` too, except for `assets/` (see below); its submission and review on WordPress.org are different and not covered yet.

## The repo holds the plugin and its development files

The repo holds only the plugin plus its configuration and development files. Development files are kept out of the release zip with `export-ignore` in `.gitattributes` (start from `templates/gitattributes` and add any other development file or folder).

`git archive` reads `.gitattributes` from the commit it archives: commit changes to it before building the zip.

To ship only part of an ignored folder, ignore the folder and then un-ignore what ships, one line per path:

```
/resources/icons/*.svg export-ignore
/resources/icons/arrow.svg -export-ignore
```

In a plugin, `assets/` is reserved for the WordPress.org images (see below) and always `export-ignore`d, even for a plugin that is only on GitHub today: it may go to the directory later. Files the plugin uses at runtime (icons, images, fonts) go in another folder, such as `resources/`.

In a theme, `assets/` is a regular theme folder (CSS, JS, fonts, images), as in the default themes: themes have no SVN assets folder, and their only directory image is `screenshot.png`. Remove the template's `assets` lines, or the folder is left out of the zip and the theme breaks.

## Translations

Plugins hosted on WordPress.org are translated on translate.wordpress.org and get language packs from there. They don't need a `languages/` folder, a `Domain Path` header or a `load_plugin_textdomain()` call. To see whether a plugin already has language packs: `https://api.wordpress.org/translations/plugins/1.0/?slug=<slug>`. To check the strings, generate a POT outside the repo, with the plain `wp` (no site needed):

```bash
wp i18n make-pot . <temp>/<slug>.pot --exclude=vendor,node_modules
```

For a theme, the same applies to `load_theme_textdomain()`, and its language packs are at `https://api.wordpress.org/translations/themes/1.0/?slug=<slug>`.

The POT is only for checking: the plugin doesn't ship it.

## Published or not

Whether the plugin is published on WordPress.org decides how its translated strings are treated (see "Translated strings of a published plugin" in `SKILL.md`). It can't be deduced: the slug may exist on WordPress.org for another plugin. Ask the developer, and write it in the project's `CLAUDE.md` in words that anyone understands, without knowing this skill.

Not published:

> This plugin is not published on WordPress.org yet: its strings can change freely. Check that they are translatable before each release.

Published:

> This plugin is published on WordPress.org: https://wordpress.org/plugins/<slug>/. This repository is where it is developed; each release is copied to WordPress.org's SVN.
>
> Its strings are translated by volunteers on translate.wordpress.org. Adding a string is fine, but changing or removing one from the last published version drops its translations in every language, so only do it when there is a good reason, with the developer's approval.

For a theme, the same with "theme" and `https://wordpress.org/themes/<slug>/`. When the plugin is published, the README also says where: "This is the development repository of <Plugin Name>, published at https://wordpress.org/plugins/<slug>/."

## Check the strings before a release

For a published plugin, before each release, compare its strings with the last published version's, as a last check that none was changed or removed by mistake. The source is always the Git repository, never SVN: the tag of the last release or, in a pull request, the branch it goes to.

```bash
git archive --format=tar --prefix=<slug>/ -o <temp>/<slug>-release.tar <last release tag>
tar -xf <temp>/<slug>-release.tar -C <temp>
wp i18n make-pot <temp>/<slug> <temp>/release.pot
wp i18n make-pot . <temp>/current.pot --exclude=vendor,node_modules
```

`<temp>` is a folder outside the repo. Compare the sorted `msgid` lines of both files: `msgid` lines only in `release.pot` are strings that lose their translations. Each one needs the developer's approval (see `SKILL.md`). Strings only in `current.pot` are new, which is fine.

For a plugin that is not published, check that the strings are translatable before each release.

## Build the zip

With Git only, from the repo root:

```bash
git archive --format=zip --prefix=<slug>/ -o <slug>-<version>.zip HEAD
```

- Only committed files are included: commit first.
- `export-ignore` paths are left out.
- In PowerShell, always write to a file with `-o`: piping binary output corrupts it (`git archive | tar -t` fails with a malformed header).

Check its contents (`unzip -l` or open it) before submitting: no development files, nothing missing.

## Before submitting

- WPCS clean and Plugin Check clean (see `quality.md`).
- `readme.txt`: short description of 150 characters or less; `Stable tag` equal to the plugin's `Version`; `Tested up to` the current WordPress version.
- Explain anything reviewers may question, in two places: in the code (`phpcs:ignore` with its reason) and in the submission form's "Additional Information" field.
- Review the directory guidelines with the official `wp-plugin-directory-guidelines` skill.

## After submitting

The automated scan runs first; then the plugin waits in the manual review queue (it can take weeks).

Several emails can arrive close together: an AI-assisted pre-review ("Let's improve your plugin") and the approval ("Your review has been successfully completed"). Read them all, in order, before acting. Once approved, the slug is final and no reply is needed. From then on the plugin is published: change its text in the project's `CLAUDE.md` and add the sentence to the README (see "Published or not"). Still go through each pre-review finding: fix the real ones in the next version (they will come up again in later reviews) and leave the rest.

## Upload to SVN

WordPress.org hosts plugins in Subversion, used as a release system: only commit versions ready to use. After approval, an email gives the SVN URL (`https://plugins.svn.wordpress.org/<slug>`). The SVN password is not the WordPress.org password: set it in the profile, under "Account & Security". Write access can take up to an hour after the email.

It needs a command-line `svn` (see `environment.md`). On Windows, TortoiseSVN alone is not enough: its command-line tools are an option of its installer, not installed by default.

Check out the SVN repository outside the Git repo, in its own folder with the slug as name, never inside the Git working tree. For a plugin with many versions, a sparse checkout avoids downloading every old tag and still allows tagging:

```bash
svn checkout --depth immediates https://plugins.svn.wordpress.org/<slug> <svn-folder>/<slug>
cd <svn-folder>/<slug>
svn update --set-depth infinity trunk assets
```

For each version, after WPCS and Plugin Check are clean and the release is committed in Git:

1. Check that the tag doesn't exist yet: `svn ls https://plugins.svn.wordpress.org/<slug>/tags/`.
2. Build the zip with `git archive` (see above) and extract it.
3. Replace the contents of `trunk/` with the extracted plugin: delete everything in `trunk/` and copy the release in, don't copy over the old files. Old trunks often carry development files (`README.md`, `phpcs.xml`, even an `assets/` folder) that reach users; replacing cleans them up. `svn add` new files and `svn delete` removed ones.
4. Compare the repo's `assets/` with the SVN `assets/` (by file hash). If they differ, copy the repo's over and set `svn:mime-type` on new images (`svn propset svn:mime-type image/png assets/*.png`), so browsers show them instead of downloading them.
5. Tag the version: `svn copy trunk tags/<version>`. The readme's `Stable tag` must name that tag.
6. Check `svn status`, and compare `trunk/` and `tags/<version>/` with the zip.
7. Commit: `svn commit -m "Release <version>"`. It publishes the plugin, so it is the developer's call: prepare everything, show what will be committed, and commit only when they say so, or give them the command.

The commit needs the developer's SVN password. It may be cached (the `svn` from TortoiseSVN shares its credential store): check with `svn auth plugins.svn.wordpress.org` before committing. If nothing is cached, the developer enters it in a terminal or makes the commit. Never ask for the password in the chat: the conversation is stored, and that password lets anyone publish a version of the plugin to every site that uses it.

Afterwards, check the published plugin, not just the commit:

- The plugin API (`https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request[slug]=<slug>`) shows the new version. It lags the commit by a few minutes: wait for it in a loop.
- `https://downloads.wordpress.org/plugin/<slug>.<version>.zip` has the same files as the `git archive` zip (`diff -r` on both, extracted).
- WordPress.org then delays updates for about six hours before sites see them.

## WordPress.org assets

The images of the plugin's page go in an `assets/` folder in the repo root, `export-ignore`d. It is uploaded as is to the `assets/` folder of the plugin's SVN repository:

| File | Size |
|---|---|
| `icon-128x128.png`, `icon-256x256.png` | Icon |
| `banner-772x250.png`, `banner-1544x500.png` | Banner |
| `screenshot-N.png` | One per entry in the readme's `== Screenshots ==`, in the same order |

The live preview's blueprint goes there too, in `assets/blueprints/blueprint.json` (see "Live preview" below).

Their sources go in an `assets-src/` folder, also `export-ignore`d, never in `assets/` (it is uploaded whole). Copy `templates/assets-src/` to the repo:

- `icon.html` and `banner.html`: the icon and banner as web pages, designed at the large size. As they come, they are placeholders with the plugin name; design them later.
- `render-assets.mjs`: renders both pages at both sizes into `../assets/`.
- `screenshots.mjs`: logs in to a running test site and takes the screenshots at 1280x800. Edit its list.

A designed example: the [assets-src of Classic Honeypot for CF7](https://github.com/nilovelez/classic-honeypot-for-cf7/tree/main/assets-src), with web fonts and the icon image cleaned up on a canvas.

They use `playwright-core` driving the installed Chrome (no browser download):

```bash
cd assets-src
npm install
node render-assets.mjs
node screenshots.mjs http://<slug>.local    # or the Playground URL
```

Add `node_modules/` to `.gitignore`.

## Live preview

The plugin's page can have a button that opens the plugin in Playground ([handbook](https://developer.wordpress.org/plugins/wordpress-org/previews-and-blueprints/)). It is optional, and good for plugins that show what they do in seconds.

1. Write its blueprint in `assets/blueprints/blueprint.json`. It is not the repo's `blueprint.json`: nothing is mounted here, so it installs the plugin from WordPress.org (`installPlugin` with the `wordpress.org/plugins` resource), and it has no debug constants or test data. Point `landingPage` to the screen that best shows the plugin, with some sample content.
2. Test it before uploading it: open `https://playground.wordpress.net/#` followed by the URL-encoded JSON.
3. Upload it to the SVN `assets/` folder. It needs no new version of the plugin.
4. The committers then see a "Test Preview" button on the plugin's page. Once it works there, a committer makes it public from the page's Advanced View. That is the developer's decision, and theirs to do.

For a block, opening the editor with the block already selected shows its settings at once, but takes some work: see the [blueprint of Machete Social Share Block](https://plugins.svn.wordpress.org/machete-share-block/assets/blueprints/blueprint.json).
