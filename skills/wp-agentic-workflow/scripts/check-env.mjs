#!/usr/bin/env node
/**
 * Checks the tools needed to develop a WordPress plugin or theme with this
 * skill, and that the current folder is a plugin or a theme whose folder name
 * matches its slug.
 *
 * Usage, from the plugin or theme repo root:
 *   node <skill>/scripts/check-env.mjs          Human-readable report.
 *   node <skill>/scripts/check-env.mjs --json   JSON report.
 *
 * Exit code: 0 if every required check passes, 1 otherwise.
 * It only reads: it never installs or changes anything.
 */
import { execSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findProject } from './project.mjs';

const platform = process.platform; // 'win32', 'darwin' or 'linux'.

// How to install each tool, per platform. Shown only when a tool is missing.
const installHints = {
	git: {
		win32: 'winget install --id Git.Git -e',
		darwin: 'xcode-select --install (or: brew install git)',
		linux: 'sudo apt install git (or your distribution\'s package manager)',
	},
	node: {
		win32: 'winget install --id OpenJS.NodeJS.LTS -e',
		darwin: 'brew install node (or the LTS installer from https://nodejs.org/)',
		linux: 'Node.js LTS from https://nodejs.org/ (distribution packages are often too old)',
	},
	wpcli: {
		win32: 'Download https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar to a folder in the PATH and add a wp.bat next to it containing: @php "%~dp0wp-cli.phar" %*',
		darwin: 'brew install wp-cli',
		linux: 'curl -O https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar && chmod +x wp-cli.phar && sudo mv wp-cli.phar /usr/local/bin/wp',
	},
	studioApp: {
		win32: 'Install WordPress Studio from https://developer.wordpress.com/studio/',
		darwin: 'Install WordPress Studio from https://developer.wordpress.com/studio/ and open it once',
		linux: 'WordPress Studio is not available for Linux: Playground covers every test site',
	},
	studio: {
		win32: 'Turn on the Studio CLI in the Studio app settings, then open a new terminal',
		darwin: 'Turn on the Studio CLI in the Studio app settings (or: curl -fsSL https://wordpress.studio/install.sh | bash), then open a new terminal',
		linux: 'WordPress Studio is not available for Linux: Playground covers every test site',
	},
	php: {
		win32: 'winget install --id PHP.PHP.NTS.8.4 -e, then run scripts/check-php.php to fix php.ini',
		darwin: 'brew install php',
		linux: 'sudo apt install php-cli php-curl php-mbstring php-xml php-zip',
	},
	composer: {
		win32: 'Run the installer from https://getcomposer.org/Composer-Setup.exe',
		darwin: 'brew install composer',
		linux: 'Follow https://getcomposer.org/download/ (or: sudo apt install composer)',
	},
	svn: {
		win32: 'winget install --id TortoiseSVN.TortoiseSVN -e, choosing "command line client tools" in the installer (they are not installed by default)',
		darwin: 'brew install subversion',
		linux: 'sudo apt install subversion',
	},
	chrome: {
		win32: 'winget install --id Google.Chrome -e (or set CHROME_PATH to another Chromium browser)',
		darwin: 'Install Google Chrome (or set CHROME_PATH to another Chromium browser)',
		linux: 'Install Google Chrome or Chromium (or set CHROME_PATH)',
	},
};

/**
 * Runs a command and returns its trimmed output, or null if it fails.
 * A shell is used so that Windows finds .bat and .cmd wrappers (studio, npm).
 */
function run( command ) {
	try {
		return execSync( command, { encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'ignore' ], timeout: 60000 } ).trim();
	} catch ( error ) {
		return null;
	}
}

/**
 * Returns the first version number (x.y or x.y.z) found in a text, or null.
 */
function findVersion( text ) {
	if ( ! text ) {
		return null;
	}
	const match = text.match( /\d+\.\d+(\.\d+)?/ );
	return match ? match[ 0 ] : null;
}

/**
 * Compares two version strings. Returns true if `version` >= `minimum`.
 */
function isAtLeast( version, minimum ) {
	const a = version.split( '.' ).map( Number );
	const b = minimum.split( '.' ).map( Number );
	for ( let i = 0; i < b.length; i++ ) {
		const partA = a[ i ] || 0;
		if ( partA !== b[ i ] ) {
			return partA > b[ i ];
		}
	}
	return true;
}

/**
 * Finds a Chrome executable: CHROME_PATH first, then the usual locations.
 */
function findChrome() {
	if ( process.env.CHROME_PATH ) {
		return existsSync( process.env.CHROME_PATH ) ? process.env.CHROME_PATH : null;
	}
	const chromeExe = path.join( 'Google', 'Chrome', 'Application', 'chrome.exe' );
	const candidates = {
		win32: [
			path.join( process.env.PROGRAMFILES || 'C:/Program Files', chromeExe ),
			path.join( process.env[ 'PROGRAMFILES(X86)' ] || 'C:/Program Files (x86)', chromeExe ),
			path.join( process.env.LOCALAPPDATA || '', chromeExe ),
		],
		darwin: [ '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ],
		linux: [ '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser' ],
	};
	for ( const candidate of candidates[ platform ] || [] ) {
		if ( existsSync( candidate ) ) {
			return candidate;
		}
	}
	return null;
}

/**
 * Finds the WordPress Studio app in its usual install location, or returns
 * null. The Windows locations are not tested yet.
 */
function findStudioApp() {
	const candidates = {
		win32: [
			path.join( process.env.LOCALAPPDATA || '', 'studio', 'Studio.exe' ),
			path.join( process.env.LOCALAPPDATA || '', 'Programs', 'Studio', 'Studio.exe' ),
		],
		darwin: [ '/Applications/Studio.app', path.join( process.env.HOME || '', 'Applications', 'Studio.app' ) ],
		linux: [],
	};
	for ( const candidate of candidates[ platform ] || [] ) {
		if ( existsSync( candidate ) ) {
			return candidate;
		}
	}
	return null;
}

/**
 * Asks WP-CLI for its version and the path of its .phar file, which
 * Playground mounts to run WP-CLI inside a site. Returns null if `wp` is
 * missing. WP-CLI may print PHP deprecation notices before the JSON, so only
 * the line that starts with "{" is read.
 */
function findWpCli() {
	const output = run( 'wp --info --format=json' );
	if ( ! output ) {
		return null;
	}
	const jsonLine = output.split( /\r?\n/ ).find( ( line ) => line.startsWith( '{' ) );
	if ( ! jsonLine ) {
		return null;
	}
	try {
		const info = JSON.parse( jsonLine );
		return {
			version: info.wp_cli_version,
			phar: info.wp_cli_phar_path ? info.wp_cli_phar_path.replace( /^phar:\/\//, '' ) : null,
		};
	} catch ( error ) {
		return null;
	}
}

const checks = [];

function addCheck( id, label, required, ok, detail ) {
	const check = { id, label, required, ok, detail };
	if ( ! ok && installHints[ id ] ) {
		check.install = installHints[ id ][ platform ];
	}
	checks.push( check );
}

// Git.
const gitVersion = findVersion( run( 'git --version' ) );
addCheck( 'git', 'Git', true, null !== gitVersion, gitVersion || 'not found' );

// Node.js and npm. Playground CLI needs Node.js 20.18 or later.
const nodeVersion = process.versions.node;
const nodeOk = isAtLeast( nodeVersion, '20.18.0' );
addCheck( 'node', 'Node.js', true, nodeOk, nodeVersion + ( nodeOk ? '' : ' (needs 20.18 or later)' ) );
const npmVersion = findVersion( run( 'npm --version' ) );
addCheck( 'npm', 'npm / npx', true, null !== npmVersion, npmVersion || 'not found (it comes with Node.js)' );

// PHP and Composer: PHPCS with the WordPress Coding Standards, and WP-CLI.
const phpVersion = run( 'php -r "echo PHP_VERSION;"' );
const phpOk = null !== phpVersion && isAtLeast( phpVersion, '7.4.0' );
addCheck( 'php', 'PHP CLI', true, phpOk, phpVersion ? phpVersion + ( phpOk ? '' : ' (needs 7.4 or later)' ) : 'not found' );

// PHP's configuration: php.ini, memory limit and extensions. A PHP update can
// bring a new php.ini with the default values, so the version is not enough.
if ( phpOk ) {
	const checkPhp = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'check-php.php' );
	const phpSetup = spawnSync( 'php', [ checkPhp ], { encoding: 'utf8' } );
	const problems = ( phpSetup.stdout || '' )
		.split( /\r?\n/ )
		.filter( ( line ) => line.includes( '[FAIL]' ) )
		.map( ( line ) => line.replace( '[FAIL]', '' ).trim().replace( /\s+/g, ' ' ) );
	const phpSetupOk = 0 === phpSetup.status;
	addCheck( 'phpSetup', 'PHP setup', true, phpSetupOk, phpSetupOk ? 'php.ini, memory limit and extensions' : ( problems.join( '; ' ) || 'the check failed' ) + `. To fix it, run: php "${ checkPhp }"` );
}

// WP-CLI: tasks on the repo alone (i18n), and, mounted into Playground, any
// command on a test site. The .phar path is what scripts/playground-wp.mjs mounts.
const wpCli = findWpCli();
const wpCliOk = null !== wpCli && null !== wpCli.phar;
let wpCliDetail = 'not found';
if ( wpCli ) {
	wpCliDetail = wpCli.version + ( wpCli.phar ? ', ' + wpCli.phar : ' (not a .phar install: Playground can\'t mount it)' );
}
addCheck( 'wpcli', 'WP-CLI', true, wpCliOk, wpCliDetail );

// WordPress Studio: recommended, not required. Only for a persistent site
// that stays running with a fixed domain; Playground covers everything else.
const studioApp = findStudioApp();
addCheck( 'studioApp', 'Studio app', false, null !== studioApp, studioApp || 'not found (recommended, for a persistent test site)' );
const studioVersion = findVersion( run( 'studio --version' ) );
addCheck( 'studio', 'Studio CLI', false, null !== studioVersion, studioVersion || 'not found (recommended, for a persistent test site)' );
const composerVersion = findVersion( run( 'composer --version --no-ansi' ) );
addCheck( 'composer', 'Composer', true, null !== composerVersion, composerVersion || 'not found' );

// Subversion: only for publishing on WordPress.org.
const svnVersion = findVersion( run( 'svn --version --quiet' ) );
addCheck( 'svn', 'Subversion', false, null !== svnVersion, svnVersion || 'not found (only needed to publish on WordPress.org)' );

// Chrome: only for WordPress.org screenshots and banners.
const chrome = findChrome();
addCheck( 'chrome', 'Chrome', false, null !== chrome, chrome || 'not found (only needed for WordPress.org assets)' );

// The plugin or theme: folder name must match the slug (Text Domain).
const folder = process.cwd();
const folderName = path.basename( folder );
const found = findProject( folder );
const project = { folder, folderName, ...found, slugMatches: false };
if ( found.error ) {
	addCheck( 'project', 'Project', true, false, found.error );
} else {
	project.slugMatches = found.slug === folderName;
	let detail = `${ found.type } "${ found.name }", ${ found.mainFile }, Text Domain: ${ found.textDomain || '(missing)' }`;
	if ( ! project.slugMatches ) {
		detail += ' -- the folder is "' + folderName + '" but the slug is "' + found.slug + '": rename the folder';
	}
	addCheck( 'project', 'Project', true, project.slugMatches, detail );
}

const ready = checks.every( ( check ) => check.ok || ! check.required );

if ( process.argv.includes( '--json' ) ) {
	console.log( JSON.stringify( { platform, ready, checks, project }, null, 2 ) );
} else {
	for ( const check of checks ) {
		let status = 'OK  ';
		if ( ! check.ok ) {
			status = check.required ? 'FAIL' : 'WARN';
		}
		console.log( `  [${ status }] ${ check.label.padEnd( 12 ) } ${ check.detail }` );
		if ( check.install ) {
			console.log( `         ${ ''.padEnd( 12 ) } Install: ${ check.install }` );
		}
	}
	console.log( '\n' + ( ready ? 'Result: READY' : 'Result: NOT READY' ) );
}

process.exit( ready ? 0 : 1 );
