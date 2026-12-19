const fs = require('fs');
const path = require('path');
const express = require('express');
const { createApiRouter } = require('./lib/api');
const {
  resolveSiteUrlFromRequest,
  buildRobotsTxt,
  buildSitemapXml,
  applyRuntimeSeoToHtml,
} = require('./lib/seo');
const { LOCAL_SEO_PAGE_MAP, renderLocalSeoPageHtml } = require('./lib/local-seo-pages');

const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const BLOCKED_TOP_LEVEL = new Set([
  'server.js',
  'server.test.js',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'vercel.json',
  'metadata.json',
  'node_modules',
  'workspace',
  'readme.md',
  'lib',
  'api',
  'scripts',
  'public',
  'data',
  'legacy',
  'tests',
  'acces-equipe.txt',
  'docs',
]);

function isBlockedPath(requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath || '/');
  } catch {
    return true;
  }

  const normalized = decoded.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return false;

  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    return true;
  }

  const first = segments[0].toLowerCase();
  if (BLOCKED_TOP_LEVEL.has(first)) {
    return true;
  }

  if (first.endsWith('.test.js') || first.endsWith('.test.ts') || first.endsWith('.md') || (first.endsWith('.txt') && first !== 'robots.txt')) {
    return true;
  }

  return false;
}

/** En-têtes de sécurité stricts de l'Espace Clinique (aucun script externe, aucun cadre, aucun cache). */
const ADMIN_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function setAdminSecurityHeaders(res) {
  res.setHeader('Content-Security-Policy', ADMIN_CSP);
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');
}

function createApp(options = {}) {
  const rootDir = typeof options === 'string' ? options : options.rootDir || ROOT_DIR;
  const api =
    options.api ||
    createApiRouter({
      rootDir,
      env: options.env,
      db: options.db,
      memoryDb: options.memoryDb,
      encryptionKey: options.encryptionKey,
      quiet: options.quiet,
    });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.ready = api.ready;

  // Restore original /api/* path when invoked via Vercel rewrite (/api?__path=... or /api/index.js?__path=...)
  app.use((req, _res, next) => {
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      let rewrittenPath = parsed.searchParams.get('__path');
      if (
        rewrittenPath === null &&
        req.query &&
        typeof req.query.__path === 'string' &&
        (parsed.pathname === '/api' ||
          parsed.pathname === '/api/' ||
          parsed.pathname === '/api/index' ||
          parsed.pathname === '/api/index.js')
      ) {
        rewrittenPath = req.query.__path;
      }
      if (rewrittenPath !== null) {
        parsed.searchParams.delete('__path');
        const qs = parsed.searchParams.toString();
        const cleanPath = String(rewrittenPath).replace(/^\/+/, '');
        req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // Ignore malformed URLs and let Express handle them normally
    }
    return next();
  });

  // Socle de sécurité commun à tout le site.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    return next();
  });

  // Corps JSON (Vercel peut fournir un corps déjà lu : chaîne, Buffer ou objet).
  const jsonParser = express.json({ limit: '200kb' });
  app.use((req, res, next) => {
    if (req.body !== undefined) {
      const raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null;
      if (raw !== null) {
        const trimmed = raw.trim();
        if (!trimmed) {
          req.body = {};
          return next();
        }
        if (Buffer.byteLength(trimmed, 'utf8') > 200 * 1024) return res.status(413).json({ error: 'Requête trop volumineuse.' });
        try {
          req.body = JSON.parse(trimmed);
        } catch {
          return res.status(400).json({ error: 'Corps JSON invalide.' });
        }
        return next();
      }
      if (typeof req.body === 'object' && req.body !== null) return next();
    }
    return jsonParser(req, res, (err) => {
      if (err) return res.status(err.status === 413 ? 413 : 400).json({ error: 'Corps JSON invalide.' });
      return next();
    });
  });

  const notFoundPage = path.join(rootDir, '404.html');

  function sendNotFound(res) {
    if (fs.existsSync(notFoundPage)) {
      return res.status(404).sendFile(notFoundPage);
    }
    return res.status(404).send('Not Found');
  }

  // --- Dynamic SEO routes (robots.txt & sitemap.xml) ---
  function sendDynamicRobots(req, res) {
    const siteUrl = resolveSiteUrlFromRequest(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buildRobotsTxt(siteUrl));
  }

  function sendDynamicSitemap(req, res) {
    const siteUrl = resolveSiteUrlFromRequest(req);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buildSitemapXml(siteUrl));
  }

  app.get('/robots.txt', sendDynamicRobots);
  app.get('/sitemap.xml', sendDynamicSitemap);
  app.get('/api/__seo/robots.txt', sendDynamicRobots);
  app.get('/api/__seo/sitemap.xml', sendDynamicSitemap);

  // --- API de l'Espace Clinique + formulaires publics ---
  app.use('/api', api);

  // --- Espace Clinique (interface unique) ---
  app.get(['/admin.html', '/gestion', '/espace-clinique'], (_req, res) => res.redirect(301, '/admin'));
  app.get(['/admin', '/admin/'], (_req, res) => {
    setAdminSecurityHeaders(res);
    return res.sendFile(path.join(rootDir, 'admin', 'index.html'));
  });
  app.use('/admin', (req, res, next) => {
    setAdminSecurityHeaders(res);
    return next();
  });

  // --- Static site serving ---
  app.use((req, res, next) => {
    if (isBlockedPath(req.path)) {
      return sendNotFound(res);
    }
    return next();
  });

  const indexPagePath = path.join(rootDir, 'index.html');
  let cachedIndexHtml = null;
  function getRawIndexHtml() {
    if (cachedIndexHtml === null && fs.existsSync(indexPagePath)) {
      cachedIndexHtml = fs.readFileSync(indexPagePath, 'utf8');
    }
    return cachedIndexHtml;
  }

  app.get(['/', '/index.html'], (req, res, next) => {
    const rawHtml = getRawIndexHtml();
    if (!rawHtml) return next();
    const siteUrl = resolveSiteUrlFromRequest(req);
    const rendered = applyRuntimeSeoToHtml(rawHtml, siteUrl, {
      googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).send(rendered);
  });

  app.get('/:seoSlug', (req, res, next) => {
    const rawSlug = String(req.params.seoSlug || '').replace(/\.html$/i, '');
    const page = LOCAL_SEO_PAGE_MAP.get(rawSlug);
    if (!page) return next();
    const siteUrl = resolveSiteUrlFromRequest(req);
    const html = renderLocalSeoPageHtml(page, siteUrl, {
      googleSiteVerification: process.env.GOOGLE_SITE_VERIFICATION,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).send(html);
  });

  app.use(
    express.static(rootDir, {
      extensions: ['html'],
      dotfiles: 'ignore',
      index: 'index.html',
      maxAge: 0,
    }),
  );

  app.use((_req, res) => {
    return sendNotFound(res);
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`Serveur prêt : http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  —  Espace clinique : /admin`);
  });
}

module.exports = { createApp, isBlockedPath, ADMIN_CSP };
