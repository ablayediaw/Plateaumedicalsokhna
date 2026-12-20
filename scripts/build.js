const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  resolveSiteUrlFromEnv,
  buildRobotsTxt,
  buildSitemapXml,
  applyRuntimeSeoToHtml,
} = require('../lib/seo');
const { LOCAL_SEO_PAGES, renderLocalSeoPageHtml } = require('../lib/local-seo-pages');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const JS_FILES_TO_CHECK = [
  'server.js',
  'lib/api.js',
  'lib/audit.js',
  'lib/auth-service.js',
  'lib/clinic-service.js',
  'lib/db.js',
  'lib/permissions.js',
  'lib/schema.js',
  'lib/security.js',
  'lib/seo.js',
  'lib/local-seo-pages.js',
  'api/index.js',
  'scripts/build.js',
];

// Interface de l'espace clinique (modules ES, vérifiés séparément).
const ADMIN_JS_DIR = 'admin/js';

const STATIC_ENTRIES = [
  'index.html',
  'admin',
  '404.html',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  '.nojekyll',
  '_next',
  'assets',
];

for (const rel of JS_FILES_TO_CHECK) {
  const fullPath = path.join(ROOT_DIR, rel);
  execFileSync(process.execPath, ['-c', fullPath], { stdio: 'inherit' });
}
(function checkAdminModules(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) checkAdminModules(full);
    else if (entry.name.endsWith('.js')) execFileSync(process.execPath, ['--check', full], { stdio: 'inherit' });
  }
})(path.join(ROOT_DIR, ADMIN_JS_DIR));

if (process.argv.includes('--check-only')) {
  console.log('Vérification syntaxique : OK');
  process.exit(0);
}

fs.rmSync(PUBLIC_DIR, { recursive: true, force: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

for (const entry of STATIC_ENTRIES) {
  const src = path.join(ROOT_DIR, entry);
  if (!fs.existsSync(src)) continue;
  const dest = path.join(PUBLIC_DIR, entry);
  fs.cpSync(src, dest, { recursive: true });
}

// Espace clinique : chaque version publiée reçoit sa propre adresse (/admin/v-<empreinte>/…).
// Cloudflare demande aux navigateurs de garder les fichiers 4 heures : sans cela, ils
// continueraient d'afficher l'ancienne version après une mise à jour.
(function versionAdminAssets() {
  const adminDir = path.join(PUBLIC_DIR, 'admin');
  const indexPath = path.join(adminDir, 'index.html');
  if (!fs.existsSync(indexPath)) return;
  const hash = require('crypto').createHash('sha256');
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|css)$/.test(entry.name)) hash.update(entry.name).update(fs.readFileSync(full));
    }
  })(adminDir);
  const version = hash.digest('hex').slice(0, 10);
  const versioned = path.join(adminDir, `v-${version}`);
  fs.mkdirSync(versioned, { recursive: true });
  fs.cpSync(path.join(adminDir, 'js'), path.join(versioned, 'js'), { recursive: true });
  for (const css of ['app.css', 'theme.css']) {
    if (fs.existsSync(path.join(adminDir, css))) fs.copyFileSync(path.join(adminDir, css), path.join(versioned, css));
  }
  const html = fs.readFileSync(indexPath, 'utf8')
    .replace(/(["'])\/admin\/js\/main\.js\1/g, `$1/admin/v-${version}/js/main.js$1`)
    .replace(/(["'])\/admin\/(app|theme)\.css\1/g, `$1/admin/v-${version}/$2.css$1`);
  if (!html.includes(`/admin/v-${version}/js/main.js`)) throw new Error('Version de l’espace clinique : main.js introuvable dans admin/index.html');
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log(`Espace clinique : version ${version}`);
})();

// Stamp live deployment URL & optional Google verification tag into static public/ SEO files
const buildSiteUrl = resolveSiteUrlFromEnv(process.env);
const builtIndexPath = path.join(PUBLIC_DIR, 'index.html');
if (fs.existsSync(builtIndexPath)) {
  const rawHtml = fs.readFileSync(builtIndexPath, 'utf8');
  const stampedHtml = applyRuntimeSeoToHtml(rawHtml, buildSiteUrl, {
    googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION,
  });
  fs.writeFileSync(builtIndexPath, stampedHtml, 'utf8');
}

// Pre-render all dedicated local SEO landing pages for instant Edge CDN delivery on Vercel
for (const page of LOCAL_SEO_PAGES) {
  const pageHtml = renderLocalSeoPageHtml(page, buildSiteUrl, {
    googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION,
  });
  fs.writeFileSync(path.join(PUBLIC_DIR, `${page.slug}.html`), pageHtml, 'utf8');
}

if (buildSiteUrl) {
  fs.writeFileSync(path.join(PUBLIC_DIR, 'robots.txt'), buildRobotsTxt(buildSiteUrl), 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), buildSitemapXml(buildSiteUrl), 'utf8');
}

console.log(
  `Build complete: static site + ${LOCAL_SEO_PAGES.length} local SEO pages prepared in public/ and server syntax verified.`,
);
