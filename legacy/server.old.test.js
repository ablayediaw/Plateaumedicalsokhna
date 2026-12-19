const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp, isBlockedPath } = require('./server');
const { TEAM_DIRECTORY, createAuthManager, hashPassword, verifyPasswordHash } = require('./lib/auth');

function requestJson(baseUrl, pathname, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseUrl);
    const bodyStr = options.body !== undefined ? JSON.stringify(options.body) : null;
    const headers = {
      ...(bodyStr ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) } : {}),
      ...(options.headers || {}),
    };

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: options.method || 'GET',
        headers,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, body: raw, json });
        });
      },
    );
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

test('isBlockedPath blocks internal server/config/lib files and dotfiles', () => {
  assert.equal(isBlockedPath('/server.js'), true);
  assert.equal(isBlockedPath('/server.test.js'), true);
  assert.equal(isBlockedPath('/lib/auth.js'), true);
  assert.equal(isBlockedPath('/package.json'), true);
  assert.equal(isBlockedPath('/package-lock.json'), true);
  assert.equal(isBlockedPath('/metadata.json'), true);
  assert.equal(isBlockedPath('/node_modules/express/package.json'), true);
  assert.equal(isBlockedPath('/.nojekyll'), true);
  assert.equal(isBlockedPath('/.env.example'), true);
  assert.equal(isBlockedPath('/%2e%2e/etc/passwd'), true);

  assert.equal(isBlockedPath('/'), false);
  assert.equal(isBlockedPath('/index.html'), false);
  assert.equal(isBlockedPath('/admin'), false);
  assert.equal(isBlockedPath('/assets/pms/admin-setup.js'), false);
  assert.equal(isBlockedPath('/assets/pms/logo.webp'), false);
});

test('scrypt password hashing verifies valid passwords and rejects invalid ones', () => {
  const { salt, hash } = hashPassword('Sokhna2026!Secure');
  assert.equal(verifyPasswordHash('Sokhna2026!Secure', salt, hash), true);
  assert.equal(verifyPasswordHash('WrongPassword123', salt, hash), false);
});

test('auth manager provisions unique passwords for all 9 team members, locks setup, and honors env override', () => {
  let fakeEnv = {};
  const auth = createAuthManager({ getEnv: () => fakeEnv });

  assert.equal(TEAM_DIRECTORY.length, 9);
  assert.equal(auth.getSetupStatus().configured, false);
  assert.equal(auth.verifyAdminPasscode('anything'), null);

  const tooShort = auth.claimInitialAdmin({ email: 'moussa.gaye@pms.com', password: '123' });
  assert.equal(tooShort.ok, false);
  assert.equal(tooShort.status, 400);

  const claimed = auth.claimInitialAdmin({
    email: 'moussa.gaye@pms.com',
    password: 'MonMotDePasse2026!',
    provisionAllTeam: true,
  });
  assert.equal(claimed.ok, true);
  assert.equal(claimed.teamCredentials.length, 9);
  assert.equal(auth.getSetupStatus().configured, true);
  assert.equal(auth.getSetupStatus().source, 'claimed');

  // All 9 emails end with @pms.com and every team member has a distinct name-related password
  assert.ok(claimed.teamCredentials.every((c) => c.email.endsWith('@pms.com')));
  const uniquePasswords = new Set(claimed.teamCredentials.map((c) => c.password));
  assert.equal(uniquePasswords.size, 9);

  // Every team member can log in with their own credentials, and NOT with another member's password
  const drKebe = claimed.teamCredentials.find((c) => c.email === 'idy.kebe@pms.com');
  const mmeAdama = claimed.teamCredentials.find((c) => c.email === 'adama.diop@pms.com');
  assert.ok(drKebe && mmeAdama);
  assert.ok(drKebe.password.startsWith('IdyKebe-'));
  assert.ok(mmeAdama.password.startsWith('AdamaDiop-'));
  assert.equal(auth.verifyCredentials(drKebe.email, drKebe.password).role, 'medecin');
  assert.equal(auth.verifyCredentials(drKebe.email, mmeAdama.password), null);
  assert.equal(auth.verifyCredentials(drKebe.email, 'MonMotDePasse2026!'), null);

  // Second claim must be locked
  const secondClaim = auth.claimInitialAdmin({ email: 'other@pms.com', password: 'AnotherPassword99' });
  assert.equal(secondClaim.ok, false);
  assert.equal(secondClaim.status, 409);

  // Configured env passcode always overrides that admin email
  fakeEnv = { ADMIN_EMAIL: 'moussa.gaye@pms.com', ADMIN_PASSWORD: 'EnvSecretPassword99!' };
  assert.equal(auth.getSetupStatus().source, 'env');
  assert.equal(auth.verifyCredentials('moussa.gaye@pms.com', 'MonMotDePasse2026!'), null);
  assert.ok(auth.verifyCredentials('moussa.gaye@pms.com', 'EnvSecretPassword99!'));
});

test('Express clinic API starts at zero, enforces per-member auth, RBAC, team management, and dashboard reset', async (t) => {
  const app = createApp({ authOptions: { getEnv: () => ({}) } });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  // Static routes & blocked paths
  const home = await requestJson(baseUrl, '/');
  assert.equal(home.status, 200);
  assert.match(home.body, /Plateau Médical SOKHNA/);
  assert.equal((await requestJson(baseUrl, '/lib/auth.js')).status, 404);

  // Protected routes fail closed before setup
  assert.equal((await requestJson(baseUrl, '/api/appointments')).status, 401);
  assert.equal((await requestJson(baseUrl, '/api/admin/stats')).status, 401);

  // Cross-origin setup rejected (CSRF)
  const crossOriginSetup = await requestJson(baseUrl, '/api/admin/setup', {
    method: 'POST',
    headers: { Origin: 'https://evil.example.com' },
    body: { email: 'moussa.gaye@pms.com', password: 'ClinicPassword2026!' },
  });
  assert.equal(crossOriginSetup.status, 403);

  // Valid same-origin setup provisions all 9 team accounts
  const setupRes = await requestJson(baseUrl, '/api/admin/setup', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: {
      email: 'moussa.gaye@pms.com',
      password: 'ClinicPassword2026!',
      provisionAllTeam: true,
    },
  });
  assert.equal(setupRes.status, 200);
  assert.equal(setupRes.json.user.email, 'moussa.gaye@pms.com');
  assert.equal(setupRes.json.teamCredentials.length, 9);

  const setCookie = Array.isArray(setupRes.headers['set-cookie'])
    ? setupRes.headers['set-cookie'][0]
    : setupRes.headers['set-cookie'];
  assert.ok(setCookie && setCookie.includes('HttpOnly'));
  const adminCookie = setCookie.split(';')[0];

  // Dashboard starts completely at zero (0 RDVs, 0 devis/ordonnances, 0 patients, 0 messages)
  const initialStats = await requestJson(baseUrl, '/api/admin/stats', {
    headers: { Cookie: adminCookie },
  });
  assert.equal(initialStats.status, 200);
  assert.equal(initialStats.json.kpis.rdvsEnAttente, 0);
  assert.equal(initialStats.json.kpis.rdvsConfirmes, 0);
  assert.equal(initialStats.json.kpis.devisEnAttente, 0);
  assert.equal(initialStats.json.kpis.messagesNonLus, 0);
  assert.equal(initialStats.json.kpis.patientsTotal, 0);
  assert.equal(initialStats.json.alertes.length, 0);
  assert.equal(initialStats.json.derniersRdvs.length, 0);

  const initialQuotes = await requestJson(baseUrl, '/api/quotes', {
    headers: {
      'x-admin-email': 'moussa.gaye@pms.com',
      'x-admin-pass': 'ClinicPassword2026!',
    },
  });
  assert.equal(initialQuotes.status, 200);
  assert.equal(initialQuotes.json.quotes.length, 0);

  // Second team member (Dr Idy Kébé) logs in with his own unique email + password
  const drKebeCred = setupRes.json.teamCredentials.find((c) => c.email === 'idy.kebe@pms.com');
  assert.ok(drKebeCred);
  assert.ok(drKebeCred.password.startsWith('IdyKebe-'));

  // Mismatched email + password on #gestion is rejected
  const mismatchRes = await requestJson(baseUrl, '/api/appointments', {
    headers: {
      'x-admin-email': drKebeCred.email,
      'x-admin-pass': 'ClinicPassword2026!',
    },
  });
  assert.equal(mismatchRes.status, 401);

  // Valid member email + personal access key works on #gestion
  const memberGestionRes = await requestJson(baseUrl, '/api/appointments', {
    headers: {
      'x-admin-email': drKebeCred.email,
      'x-admin-pass': drKebeCred.password,
    },
  });
  assert.equal(memberGestionRes.status, 200);
  assert.equal(memberGestionRes.json.appointments.length, 0);

  // Valid member login on /admin returns medecin role and blocks admin-only team/reset routes (403)
  const memberLogin = await requestJson(baseUrl, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: { email: drKebeCred.email, password: drKebeCred.password },
  });
  assert.equal(memberLogin.status, 200);
  assert.equal(memberLogin.json.user.role, 'medecin');
  const memberSetCookie = Array.isArray(memberLogin.headers['set-cookie'])
    ? memberLogin.headers['set-cookie'][0]
    : memberLogin.headers['set-cookie'];
  const memberCookie = memberSetCookie.split(';')[0];

  const memberTeamAttempt = await requestJson(baseUrl, '/api/admin/team', {
    headers: { Cookie: memberCookie },
  });
  assert.equal(memberTeamAttempt.status, 403);

  const memberResetAttempt = await requestJson(baseUrl, '/api/admin/reset-dashboard', {
    method: 'POST',
    headers: { Cookie: memberCookie, Origin: baseUrl },
    body: {},
  });
  assert.equal(memberResetAttempt.status, 403);

  // Admin can list team members (without leaking password hashes), rotate a member's key, and reset dashboard
  const teamList = await requestJson(baseUrl, '/api/admin/team', {
    headers: { Cookie: adminCookie },
  });
  assert.equal(teamList.status, 200);
  assert.equal(teamList.json.members.length, 9);
  assert.equal(teamList.body.includes('hash'), false);

  const rotated = await requestJson(
    baseUrl,
    `/api/admin/team/${encodeURIComponent(drKebeCred.email)}/reset-password`,
    {
      method: 'POST',
      headers: { Cookie: adminCookie, Origin: baseUrl },
      body: {},
    },
  );
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.json.credential.password, drKebeCred.password);

  // Old password stops working, new password works
  const oldPassAttempt = await requestJson(baseUrl, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: { email: drKebeCred.email, password: drKebeCred.password },
  });
  assert.equal(oldPassAttempt.status, 401);

  const newPassAttempt = await requestJson(baseUrl, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: { email: drKebeCred.email, password: rotated.json.credential.password },
  });
  assert.equal(newPassAttempt.status, 200);

  // Deactivating a member immediately invalidates their existing session cookie
  const suspendRes = await requestJson(
    baseUrl,
    `/api/admin/team/${encodeURIComponent(drKebeCred.email)}`,
    {
      method: 'PATCH',
      headers: { Cookie: adminCookie, Origin: baseUrl },
      body: { active: false },
    },
  );
  assert.equal(suspendRes.status, 200);
  const revokedCheck = await requestJson(baseUrl, '/api/admin/stats', {
    headers: { Cookie: memberCookie },
  });
  assert.equal(revokedCheck.status, 401);

  // Add a quote + appointment, then verify reset-dashboard wipes them back to 0
  await requestJson(baseUrl, '/api/appointments', {
    method: 'POST',
    body: { name: 'Awa Ndiaye', phone: '77 111 22 33', specialty: 'Pédiatrie' },
  });
  await requestJson(baseUrl, '/api/quotes', {
    method: 'POST',
    body: { name: 'Moussa Diop', phone: '77 222 33 44', fileName: 'ordonnance.pdf' },
  });

  const resetRes = await requestJson(baseUrl, '/api/admin/reset-dashboard', {
    method: 'POST',
    headers: { Cookie: adminCookie, Origin: baseUrl },
    body: {},
  });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.json.stats.kpis.rdvsEnAttente, 0);
  assert.equal(resetRes.json.stats.kpis.devisEnAttente, 0);

  const quotesAfterReset = await requestJson(baseUrl, '/api/quotes', {
    headers: { Cookie: adminCookie },
  });
  assert.equal(quotesAfterReset.status, 200);
  assert.equal(quotesAfterReset.json.quotes.length, 0);
});

test('Vercel entrypoint, config, stateless derived 9-member keys, and proxy CSRF checks work cleanly', async (t) => {
  const fs = require('fs');
  const path = require('path');

  for (const blocked of ['/vercel.json', '/api/index.js', '/scripts/build.js', '/public/index.html', '/bun.lock']) {
    assert.equal(isBlockedPath(blocked), true, `Expected ${blocked} to be blocked`);
  }

  const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8'));
  assert.equal(vercelCfg.outputDirectory, 'public');
  assert.equal(vercelCfg.buildCommand, 'npm run build');
  assert.equal(vercelCfg.installCommand, 'npm install');
  assert.equal(vercelCfg.cleanUrls, true);
  assert.equal(vercelCfg.trailingSlash, false);
  assert.ok(
    Array.isArray(vercelCfg.rewrites) &&
      vercelCfg.rewrites.some((r) => r.destination === '/api?__path=$1'),
  );

  // Two independent app instances simulating two separate Vercel serverless containers
  const vercelEnv = () => ({
    VERCEL: '1',
    ADMIN_EMAIL: 'admin@pms-sokhna.com',
    ADMIN_PASSWORD: 'MasterClinicKey-2026!',
  });

  const appA = createApp({ authOptions: { getEnv: vercelEnv } });
  const appB = createApp({ authOptions: { getEnv: vercelEnv } });

  const serverA = await new Promise((resolve) => {
    const s = appA.listen(0, '127.0.0.1', () => resolve(s));
  });
  const serverB = await new Promise((resolve) => {
    const s = appB.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    serverA.close();
    serverB.close();
  });

  const baseA = `http://127.0.0.1:${serverA.address().port}`;
  const baseB = `http://127.0.0.1:${serverB.address().port}`;

  const health = await requestJson(baseA, '/api?__path=health');
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);

  const setupStatus = await requestJson(baseA, '/api?__path=admin/setup-status');
  assert.equal(setupStatus.status, 200);
  assert.equal(setupStatus.json.configured, true);
  assert.equal(setupStatus.json.runtime, 'vercel');
  assert.equal(setupStatus.json.emailHint, 'moussa.gaye@pms.com');

  // Admin logs in on Container A behind Vercel proxy headers (x-forwarded-host + origin)
  const adminLogin = await requestJson(baseA, '/api?__path=admin/auth', {
    method: 'POST',
    headers: {
      'X-Forwarded-Host': 'pms-sokhna.vercel.app',
      Origin: 'https://pms-sokhna.vercel.app',
    },
    body: { email: 'moussa.gaye@pms.com', password: ' MasterClinicKey-2026! ' },
  });
  assert.equal(adminLogin.status, 200);
  const adminSetCookie = Array.isArray(adminLogin.headers['set-cookie'])
    ? adminLogin.headers['set-cookie'][0]
    : adminLogin.headers['set-cookie'];
  const adminCookie = adminSetCookie.split(';')[0];

  // Session cookie issued by Container A is accepted by Container B (stateless Vercel)
  const statsOnB = await requestJson(baseB, '/api?__path=admin/stats', {
    headers: { Cookie: adminCookie },
  });
  assert.equal(statsOnB.status, 200);

  // Admin retrieves all 9 permanent derived team keys on Container B
  const keysRes = await requestJson(baseB, '/api?__path=admin/team/access-keys', {
    method: 'POST',
    headers: { Cookie: adminCookie, Origin: baseB },
    body: {},
  });
  assert.equal(keysRes.status, 200);
  assert.equal(keysRes.json.credentials.length, 9);

  // Every single one of the 9 team members can log in on BOTH /admin and /#gestion on Container A
  const uniqueDerivedKeys = new Set();
  for (const cred of keysRes.json.credentials) {
    uniqueDerivedKeys.add(cred.password);
    const loginRes = await requestJson(baseA, '/api?__path=admin/auth', {
      method: 'POST',
      headers: { Origin: baseA },
      body: { email: cred.email, password: cred.password },
    });
    assert.equal(loginRes.status, 200, `Expected /admin login 200 for ${cred.email}`);
    assert.equal(loginRes.json.user.email, cred.email);

    const gestionRes = await requestJson(baseA, '/api?__path=appointments', {
      headers: {
        'x-admin-email': cred.email,
        'x-admin-pass': cred.password,
      },
    });
    assert.equal(gestionRes.status, 200, `Expected /#gestion 200 for ${cred.email}`);

    // Non-admin member cannot call /api/admin/team/access-keys
    if (cred.role === 'medecin') {
      const mCookie = (
        Array.isArray(loginRes.headers['set-cookie'])
          ? loginRes.headers['set-cookie'][0]
          : loginRes.headers['set-cookie']
      ).split(';')[0];
      const forbiddenKeys = await requestJson(baseB, '/api?__path=admin/team/access-keys', {
        method: 'POST',
        headers: { Cookie: mCookie, Origin: baseB },
        body: {},
      });
      assert.equal(forbiddenKeys.status, 403);
    }
  }
  assert.equal(uniqueDerivedKeys.size, 9);

  // Wrong password or cross-origin POST is rejected
  const badPass = await requestJson(baseA, '/api?__path=admin/auth', {
    method: 'POST',
    headers: { Origin: baseA },
    body: { email: 'moussa.gaye@pms.com', password: 'WrongPassword!' },
  });
  assert.equal(badPass.status, 401);

  const crossOrigin = await requestJson(baseA, '/api?__path=admin/auth', {
    method: 'POST',
    headers: {
      'X-Forwarded-Host': 'pms-sokhna.vercel.app',
      Origin: 'https://evil.example.com',
    },
    body: { email: 'moussa.gaye@pms.com', password: 'MasterClinicKey-2026!' },
  });
  assert.equal(crossOrigin.status, 403);

  // Unconfigured Vercel returns clear French guidance mentioning ADMIN_PASSWORD
  const unconfiguredVercel = createApp({ authOptions: { getEnv: () => ({ VERCEL: '1' }) } });
  const serverC = await new Promise((resolve) => {
    const s = unconfiguredVercel.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => serverC.close());
  const baseC = `http://127.0.0.1:${serverC.address().port}`;
  const unconfLogin = await requestJson(baseC, '/api?__path=admin/auth', {
    method: 'POST',
    headers: { Origin: baseC },
    body: { email: 'moussa.gaye@pms.com', password: 'SomePassword123' },
  });
  assert.equal(unconfLogin.status, 403);
  assert.match(unconfLogin.json.error, /ADMIN_PASSWORD/);

  // Verify api/index.js module exports an Express app cleanly
  const vercelApp = require('./api/index.js');
  assert.equal(typeof vercelApp, 'function');
});

test('Local SEO (Dakar / Rufisque / Almadies 2 / Keur Massar / Sangalkam): robots.txt, 9-URL sitemap, GBP alignment, JSON-LD, and dedicated local landing pages', async (t) => {
  const { applyRuntimeSeoToHtml, buildRobotsTxt, buildSitemapXml } = require('./lib/seo');
  const { LOCAL_SEO_PAGES, CLINIC_PROFILE } = require('./lib/local-seo-pages');
  const app = createApp({ authOptions: { getEnv: () => ({}) } });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const proxyHeaders = {
    'X-Forwarded-Host': 'pms-sokhna.vercel.app',
    'X-Forwarded-Proto': 'https',
  };

  // 1. Dynamic robots.txt via direct route and Vercel rewrite route
  for (const route of ['/robots.txt', '/api?__path=__seo/robots.txt']) {
    const res = await requestJson(baseUrl, route, { headers: proxyHeaders });
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /text\/plain/);
    assert.match(res.body, /Allow: \//);
    assert.match(res.body, /Disallow: \/admin/);
    assert.match(res.body, /Disallow: \/api\//);
    assert.match(res.body, /Sitemap: https:\/\/pms-sokhna\.vercel\.app\/sitemap\.xml/);
  }

  // 2. Dynamic sitemap.xml lists homepage + all 8 dedicated local SEO pages
  for (const route of ['/sitemap.xml', '/api?__path=__seo/sitemap.xml']) {
    const res = await requestJson(baseUrl, route, { headers: proxyHeaders });
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /application\/xml/);
    assert.match(res.body, /<loc>https:\/\/pms-sokhna\.vercel\.app\/<\/loc>/);
    assert.match(res.body, /<image:loc>https:\/\/pms-sokhna\.vercel\.app\/assets\/pms\/og-share\.jpg<\/image:loc>/);
    assert.match(res.body, /<image:loc>https:\/\/pms-sokhna\.vercel\.app\/assets\/pms\/logo-square-512\.png<\/image:loc>/);
    for (const page of LOCAL_SEO_PAGES) {
      assert.ok(
        res.body.includes(`<loc>https://pms-sokhna.vercel.app/${page.slug}</loc>`),
        `Expected sitemap to include /${page.slug}`,
      );
    }
  }

  // 3. Homepage renders complete local SEO head tags, exact GBP link/geo, Google favicons, footer hub, and Schema.org JSON-LD
  const home = await requestJson(baseUrl, '/', { headers: proxyHeaders });
  assert.equal(home.status, 200);
  assert.match(home.body, /<title>Plateau Médical SOKHNA – Clinique Almadies 2, Rufisque Dakar<\/title>/);
  assert.match(home.body, /Keur Massar et Sangalkam/);
  assert.match(home.body, /<link rel="canonical" href="https:\/\/pms-sokhna\.vercel\.app\/"\/>/);
  assert.match(home.body, /<meta property="og:url" content="https:\/\/pms-sokhna\.vercel\.app\/"\/>/);
  assert.match(home.body, /<meta property="og:image" content="https:\/\/pms-sokhna\.vercel\.app\/assets\/pms\/og-share\.jpg"\/>/);
  assert.match(home.body, /<meta property="og:image" content="https:\/\/pms-sokhna\.vercel\.app\/assets\/pms\/logo-square-512\.png"\/>/);
  assert.match(home.body, /<meta name="twitter:card" content="summary_large_image"\/>/);
  assert.match(home.body, /<meta name="geo\.placename" content="Almadies 2, Rufisque, Keur Massar, Sangalkam, Dakar, Sénégal"\/>/);
  assert.match(home.body, /<link rel="icon" href="https:\/\/pms-sokhna\.vercel\.app\/favicon\.ico" sizes="48x48"\/>/);
  assert.match(home.body, /<link rel="icon" type="image\/png" sizes="48x48" href="https:\/\/pms-sokhna\.vercel\.app\/assets\/pms\/favicon-48x48\.png"\/>/);
  assert.match(home.body, /<link rel="icon" type="image\/png" sizes="192x192" href="https:\/\/pms-sokhna\.vercel\.app\/assets\/pms\/favicon-192x192\.png"\/>/);
  assert.ok(home.body.indexOf('rel="icon"') < home.body.indexOf('application/ld+json'), 'Expected favicon links near top of <head> before JSON-LD');
  assert.ok(home.body.includes(CLINIC_PROFILE.mapsShortUrl), 'Expected official Google Maps short link on homepage');
  assert.equal(home.body.includes('mcjJBpZoyTgFyvfg7'), false, 'Old Maps link should be fully replaced');
  assert.equal(home.body.includes('__PMS_SITE_ORIGIN__'), false);
  assert.equal(home.body.includes('Zones &amp; Pôles'), false, 'Expected visible Zones & Pôles footer bar to be removed');
  assert.equal(home.body.includes('Zones & Pôles'), false, 'Expected visible Zones & Pôles footer bar to be removed');
  assert.match(buildRobotsTxt('https://pms-sokhna.vercel.app'), /User-agent: Googlebot-Image\nAllow: \//);
  assert.match(buildRobotsTxt('https://pms-sokhna.vercel.app'), /User-agent: Google Favicon\nAllow: \//);

  // All favicon & logo files are publicly reachable (200 OK)
  for (const assetPath of [
    '/favicon.ico',
    '/assets/pms/favicon.png',
    '/assets/pms/favicon-48x48.png',
    '/assets/pms/favicon-96x96.png',
    '/assets/pms/favicon-144x144.png',
    '/assets/pms/favicon-192x192.png',
    '/assets/pms/logo-square-512.png',
    '/assets/pms/logo.webp',
    '/assets/pms/logo-light.webp',
    '/assets/pms/og-share.jpg',
  ]) {
    const assetRes = await requestJson(baseUrl, assetPath);
    assert.equal(assetRes.status, 200, `Expected 200 for ${assetPath}`);
  }

  // Manifest uses valid root-relative paths
  const manifestRes = await requestJson(baseUrl, '/assets/manifest.webmanifest');
  assert.equal(manifestRes.status, 200);
  assert.equal(manifestRes.json.start_url, '/');
  assert.ok(manifestRes.json.icons.every((ic) => ic.src.startsWith('/assets/pms/')));

  const ldMatch = home.body.match(/<script type="application\/ld\+json" id="pms-structured-data">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'Expected Schema.org JSON-LD script block');
  const parsedLd = JSON.parse(ldMatch[1]);
  assert.ok(Array.isArray(parsedLd['@graph']) && parsedLd['@graph'].length === 4);
  const clinic = parsedLd['@graph'][0];
  assert.ok(clinic['@type'].includes('Organization'));
  assert.equal(clinic.logo['@type'], 'ImageObject');
  assert.equal(clinic.logo.url, 'https://pms-sokhna.vercel.app/assets/pms/logo-square-512.png');
  assert.equal(clinic.logo.width, 512);
  assert.equal(clinic.logo.height, 512);
  assert.ok(Array.isArray(clinic.image) && clinic.image.length === 2);
  assert.equal(clinic.image[0].url, 'https://pms-sokhna.vercel.app/assets/pms/og-share.jpg');
  assert.equal(clinic.address.addressLocality, 'Rufisque');
  assert.equal(clinic.address.addressRegion, 'Dakar');
  assert.match(clinic.address.streetAddress, /Pharmacie Darou Salam/);
  assert.equal(clinic.geo.latitude, CLINIC_PROFILE.latitude);
  assert.equal(clinic.geo.longitude, CLINIC_PROFILE.longitude);
  assert.equal(clinic.hasMap, CLINIC_PROFILE.mapsCidUrl);
  assert.ok(clinic.sameAs.includes(CLINIC_PROFILE.mapsShortUrl));
  assert.ok(clinic.areaServed.some((a) => a['@type'] === 'GeoCircle' && a.geoRadius === 25000));
  assert.ok(clinic.areaServed.some((a) => a.name === 'Keur Massar'));
  assert.ok(clinic.areaServed.some((a) => a.name === 'Sangalkam'));
  assert.equal(clinic.url, 'https://pms-sokhna.vercel.app/');
  assert.ok(clinic.availableService.length >= 16);
  assert.ok(parsedLd['@graph'].some((n) => n['@type'] === 'Optician'));
  assert.ok(parsedLd['@graph'].some((n) => n['@type'] === 'FAQPage' && n.mainEntity.length >= 6));

  // 4. Every dedicated local SEO landing page returns 200 with unique metadata, valid JSON-LD, BreadcrumbList & FAQPage
  const seenTitles = new Set();
  const seenDescriptions = new Set();
  for (const page of LOCAL_SEO_PAGES) {
    assert.ok(
      page.title.length >= 30 && page.title.length <= 65,
      `Title length out of SEO bounds for ${page.slug}: ${page.title.length}`,
    );
    assert.ok(
      page.description.length >= 120 && page.description.length <= 165,
      `Description length out of SEO bounds for ${page.slug}: ${page.description.length}`,
    );
    assert.equal(seenTitles.has(page.title), false, `Duplicate title on ${page.slug}`);
    assert.equal(seenDescriptions.has(page.description), false, `Duplicate description on ${page.slug}`);
    seenTitles.add(page.title);
    seenDescriptions.add(page.description);

    const res = await requestJson(baseUrl, `/${page.slug}`, { headers: proxyHeaders });
    assert.equal(res.status, 200, `Expected 200 for /${page.slug}`);
    assert.match(res.headers['content-type'], /text\/html/);
    assert.ok(res.body.includes(`<link rel="canonical" href="https://pms-sokhna.vercel.app/${page.slug}"/>`));
    assert.ok(res.body.includes(`<link rel="alternate" hreflang="fr-SN" href="https://pms-sokhna.vercel.app/${page.slug}"/>`));
    assert.ok(res.body.includes(CLINIC_PROFILE.mapsShortUrl));
    assert.equal((res.body.match(/<h1[\s>]/g) || []).length, 1, `Expected single <h1> on /${page.slug}`);

    const pageLdMatch = res.body.match(/<script type="application\/ld\+json" id="pms-local-structured-data">([\s\S]*?)<\/script>/);
    assert.ok(pageLdMatch, `Expected JSON-LD on /${page.slug}`);
    const pageLd = JSON.parse(pageLdMatch[1]);
    assert.ok(pageLd['@graph'].some((n) => Array.isArray(n['@type']) && n['@type'].includes('MedicalClinic')));
    assert.ok(pageLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList'));
    assert.ok(pageLd['@graph'].some((n) => n['@type'] === 'FAQPage' && n.mainEntity.length >= 2));
  }

  // 5. Private /admin and /api routes carry X-Robots-Tag: noindex, nofollow
  const adminRes = await requestJson(baseUrl, '/admin');
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers['x-robots-tag'], 'noindex, nofollow');

  const healthRes = await requestJson(baseUrl, '/api/health');
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers['x-robots-tag'], 'noindex, nofollow');

  // 6. Optional Google verification tag accepts safe token and rejects malicious input
  const safeHtml = applyRuntimeSeoToHtml('<head></head>', 'https://pms-sokhna.com', {
    googleSiteVerification: 'abcDEF1234567890_xyz-99',
  });
  assert.match(safeHtml, /<meta name="google-site-verification" content="abcDEF1234567890_xyz-99"\/>/);

  const unsafeHtml = applyRuntimeSeoToHtml('<head></head>', 'https://pms-sokhna.com', {
    googleSiteVerification: '"><script>alert(1)</script>',
  });
  assert.equal(unsafeHtml.includes('google-site-verification'), false);
  assert.match(buildRobotsTxt('https://pms-sokhna.com'), /Sitemap: https:\/\/pms-sokhna\.com\/sitemap\.xml/);
  assert.match(buildSitemapXml('https://pms-sokhna.com'), /<loc>https:\/\/pms-sokhna\.com\/<\/loc>/);
});

test('Finance store pure billing math, official 19-service PMS & PMS Optique catalog, supplements/details, notifications, rankings, monthly P&L and CSV export', () => {
  const {
    createFinanceStore,
    computeVisitFinancials,
    buildPatientNotificationMessage,
    formatFcfa,
  } = require('./lib/finance-store');

  assert.equal(formatFcfa(25000), '25 000 FCFA');

  const calc = computeVisitFinancials(
    [
      { serviceName: 'Échographie', category: 'Imagerie', unitPrice: 25000, quantity: 1, details: 'Obstétricale T2' },
      { serviceName: 'Gynécologie', category: 'Consultations', unitPrice: 20000, quantity: 1 },
      { serviceName: 'Verres anti-lumière bleue', category: 'Suppléments', unitPrice: 15000, quantity: 1, details: 'Traitement OD/OG', isSupplement: true },
    ],
    5000,
    10000,
    30000,
  );
  assert.equal(calc.grossAmount, 60000);
  assert.equal(calc.discount, 5000);
  assert.equal(calc.totalAmount, 55000);
  assert.equal(calc.insuranceCoverage, 10000);
  assert.equal(calc.patientDue, 45000);
  assert.equal(calc.amountPaid, 30000);
  assert.equal(calc.balanceDue, 15000);
  assert.equal(calc.paymentStatus, 'partiel');
  assert.equal(calc.items[0].details, 'Obstétricale T2');
  assert.equal(calc.items[0].isSupplement, false);
  assert.equal(calc.items[2].isSupplement, true);
  assert.equal(calc.items[2].details, 'Traitement OD/OG');

  const finance = createFinanceStore({ persistToDisk: false });
  const tariffs = finance.listTariffs();
  // Strictly the 19 official Plateau Médical SOKHNA & PMS Optique services — no invented extra services
  assert.equal(tariffs.length, 19);
  const names = tariffs.map((t) => t.name);
  assert.ok(names.includes('Médecine Générale'));
  assert.ok(names.includes('Échographie'));
  assert.ok(names.includes('Lunetterie médicale'));
  assert.ok(names.includes('PMS Optique'));
  assert.equal(names.some((n) => /ECG|Test Rapide|Soins Infirmiers|Urgence/i.test(n)), false);

  const echoTariff = tariffs.find((t) => t.code === 'PMS-ECH');
  const consGenTariff = tariffs.find((t) => t.code === 'PMS-MED');
  const optTariff = tariffs.find((t) => t.code === 'PMS-OPT');
  assert.ok(echoTariff && consGenTariff && optTariff);

  // Visit 1: New patient doing Échographie (with inline detail) + Médecine Générale + Custom Supplement
  const v1 = finance.recordVisit(
    {
      patient: { name: 'Aminata Diop', phone: '77 456 78 90', address: 'Almadies 2, Rufisque' },
      visitDate: '2026-05-10',
      practitioner: 'Dr Moussa Gaye (Radiologue)',
      items: [
        { tariffId: echoTariff.id, quantity: 1, details: 'Échographie pelvienne' },
        { tariffId: consGenTariff.id, quantity: 1 },
        { serviceName: 'Cliché couleur supplémentaire', category: 'Suppléments', unitPrice: 5000, quantity: 1, details: 'Impression haute définition', isSupplement: true },
      ],
      paymentMethod: 'wave',
    },
    'admin@pms.com',
  );
  assert.ok(v1.visit && v1.patient);
  assert.equal(v1.patient.code, 'PMS-PAT-0001');
  assert.equal(v1.visit.invoiceNumber, 'FAC-202605-0001');
  assert.equal(v1.visit.totalAmount, 40000);
  assert.equal(v1.visit.amountPaid, 40000);
  assert.equal(v1.visit.paymentStatus, 'paye');

  const notifMsg = buildPatientNotificationMessage(v1.visit);
  assert.ok(notifMsg.includes('Aminata Diop'));
  assert.ok(notifMsg.includes('PMS-PAT-0001'));
  assert.ok(notifMsg.includes('Échographie (Échographie pelvienne)'));
  assert.ok(notifMsg.includes('[Supplément] Cliché couleur supplémentaire (Impression haute définition)'));
  assert.ok(notifMsg.includes('25 000 FCFA'));
  assert.ok(notifMsg.includes('40 000 FCFA'));

  // Visit 2 & 3: Two more consultations (so Médecine Générale is #1 most requested: 3x),
  // plus 1 PMS Optique equipment (45 000 FCFA -> #1 highest revenue service)
  finance.recordVisit(
    {
      patientId: v1.patient.id,
      visitDate: '2026-05-11',
      practitioner: 'Dr Idy Kébé (Médecin généraliste)',
      items: [{ tariffId: consGenTariff.id, quantity: 2 }],
      paymentMethod: 'especes',
    },
    'secretaire@pms.com',
  );

  finance.recordVisit(
    {
      patient: { name: 'Mamadou Fall', phone: '77 999 88 77', address: 'Keur Massar' },
      visitDate: '2026-05-12',
      practitioner: 'PMS Optique (Opticien)',
      items: [{ tariffId: optTariff.id, quantity: 1, details: 'Monture titane + verres progressifs' }],
      amountPaid: 30000,
      paymentMethod: 'orange_money',
    },
    'secretaire@pms.com',
  );

  // Add an operating expense of 20 000 FCFA in 2026-05
  const exp = finance.addExpense(
    {
      label: 'Réactifs glycémie et bandelettes',
      category: 'Réactifs laboratoire',
      amount: 20000,
      date: '2026-05-12',
      paymentMethod: 'especes',
    },
    'admin@pms.com',
  );
  assert.ok(exp.expense);

  const analytics = finance.getAnalytics('2026-05', { pendingRdvs: 2, totalRdvs: 5, pendingQuotes: 1, totalQuotes: 2 });
  assert.equal(analytics.kpis.totalBilled, 105000);
  assert.equal(analytics.kpis.totalCollected, 90000);
  assert.equal(analytics.kpis.totalPatientBalance, 15000);
  assert.equal(analytics.kpis.totalExpenses, 20000);
  assert.equal(analytics.kpis.netResult, 70000);
  assert.equal(analytics.kpis.visitCount, 3);
  assert.equal(analytics.kpis.totalActs, 6);
  assert.equal(analytics.kpis.totalRegisteredPatients, 2);
  assert.equal(analytics.kpis.pendingRdvs, 2);
  assert.equal(analytics.kpis.collectionRatePct, 86);
  assert.equal(analytics.monthlyTrend.length, 6);
  assert.equal(analytics.monthlyTrend[5].month, '2026-05');
  assert.equal(analytics.monthlyTrend[5].collected, 90000);
  assert.equal(analytics.monthlyTrend[5].expenses, 20000);
  assert.equal(analytics.monthlyTrend[5].net, 70000);
  const may12 = analytics.dailySeries.find((d) => d.date === '2026-05-12');
  assert.ok(may12);
  assert.equal(may12.expenses, 20000);
  assert.equal(may12.collected, 30000);
  assert.equal(may12.net, 10000);
  assert.equal(analytics.expensesByCategory[0].sharePct, 100);
  assert.equal(analytics.unpaidVisits.length, 1);
  assert.equal(analytics.unpaidVisits[0].patientName, 'Mamadou Fall');
  assert.equal(analytics.unpaidVisits[0].balanceDue, 15000);

  assert.equal(analytics.topRequestedService.serviceName, consGenTariff.name);
  assert.equal(analytics.topRequestedService.count, 3);
  assert.equal(analytics.topRevenueService.serviceName, optTariff.name);
  assert.equal(analytics.topRevenueService.revenue, 45000);

  const csv = finance.buildMonthlyCsv('2026-05');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('Aminata Diop'));
  assert.ok(csv.includes('[Supplément] Cliché couleur supplémentaire'));
  assert.ok(csv.includes('Échographie pelvienne'));
  assert.ok(csv.includes('Réactifs glycémie et bandelettes'));

  finance.resetAll('admin@pms.com');
  const afterReset = finance.getAnalytics('2026-05');
  assert.equal(afterReset.kpis.totalBilled, 0);
  assert.equal(afterReset.kpis.totalRegisteredPatients, 0);
});

test('Clinic financial & patient API routes (/api/clinic/*) enforce auth, RBAC, billing, supplements, notifications, and data/ protection', async (t) => {
  assert.equal(isBlockedPath('/data/clinic-finance.json'), true);

  const auth = createAuthManager({
    persistToDisk: false,
    getEnv: () => ({}),
  });
  const claim = auth.claimInitialAdmin({
    email: 'moussa.gaye@pms.com',
    password: 'ClinicAdmin-2026!',
    name: 'Dr Moussa Gaye',
    provisionAllTeam: true,
  });
  assert.equal(claim.ok, true);

  const lecteurCreate = auth.createTeamMember({
    email: 'lecteur@pms.com',
    name: 'Auditeur Lecture',
    role: 'lecteur',
    password: 'LecteurPass-2026!',
  });
  assert.equal(lecteurCreate.ok, true);

  const medecinCred = claim.teamCredentials.find((c) => c.email === 'idy.kebe@pms.com');
  assert.ok(medecinCred);

  const app = createApp({ auth, persistFinance: false });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const dataLeak = await requestJson(baseUrl, '/data/clinic-finance.json');
  assert.equal(dataLeak.status, 404);

  const unauthDash = await requestJson(baseUrl, '/api/clinic/dashboard');
  assert.equal(unauthDash.status, 401);

  const adminHeaders = {
    'x-admin-pass': 'ClinicAdmin-2026!',
    'x-admin-email': 'moussa.gaye@pms.com',
    'X-Requested-With': 'XMLHttpRequest',
    Origin: baseUrl,
  };
  const medecinHeaders = {
    'x-admin-pass': medecinCred.password,
    'x-admin-email': medecinCred.email,
    'X-Requested-With': 'XMLHttpRequest',
    Origin: baseUrl,
  };
  const lecteurHeaders = {
    'x-admin-pass': 'LecteurPass-2026!',
    'x-admin-email': 'lecteur@pms.com',
    'X-Requested-With': 'XMLHttpRequest',
    Origin: baseUrl,
  };

  const initDash = await requestJson(baseUrl, '/api/clinic/dashboard', { headers: adminHeaders });
  assert.equal(initDash.status, 200);
  assert.equal(initDash.json.analytics.kpis.totalCollected, 0);
  assert.equal(initDash.json.tariffs.length, 19);
  const echoTariff = initDash.json.tariffs.find((x) => x.code === 'PMS-ECH');
  assert.ok(echoTariff);

  const lecteurRead = await requestJson(baseUrl, '/api/clinic/dashboard', { headers: lecteurHeaders });
  assert.equal(lecteurRead.status, 200);
  const lecteurWrite = await requestJson(baseUrl, '/api/clinic/visits', {
    method: 'POST',
    headers: lecteurHeaders,
    body: {
      patient: { name: 'Test Blocked', phone: '770001122' },
      items: [{ tariffId: echoTariff.id, quantity: 1 }],
    },
  });
  assert.equal(lecteurWrite.status, 403);

  const medVisit = await requestJson(baseUrl, '/api/clinic/visits', {
    method: 'POST',
    headers: medecinHeaders,
    body: {
      patient: { name: 'Ousmane Sarr', phone: '77 321 65 43', address: 'Sangalkam' },
      practitioner: 'Dr Moussa Gaye (Radiologue)',
      items: [
        { tariffId: echoTariff.id, quantity: 1, details: 'Échographie abdominale' },
      ],
      amountPaid: 15000,
      paymentMethod: 'wave',
    },
  });
  assert.equal(medVisit.status, 201);
  assert.equal(medVisit.json.visit.totalAmount, 25000);
  assert.equal(medVisit.json.visit.balanceDue, 10000);
  assert.equal(medVisit.json.visit.paymentStatus, 'partiel');
  assert.ok(medVisit.json.visit.notificationMessage.includes('Ousmane Sarr'));
  assert.ok(medVisit.json.visit.notificationMessage.includes('Échographie abdominale'));
  assert.ok(medVisit.json.visit.notificationMessage.includes('25 000 FCFA'));

  const medNotify = await requestJson(baseUrl, `/api/clinic/visits/${medVisit.json.visit.id}`, {
    method: 'PATCH',
    headers: medecinHeaders,
    body: { markNotified: true, notifiedChannel: 'whatsapp' },
  });
  assert.equal(medNotify.status, 200);
  assert.equal(medNotify.json.visit.notifiedChannel, 'whatsapp');

  const medExpDenied = await requestJson(baseUrl, '/api/clinic/expenses', {
    method: 'POST',
    headers: medecinHeaders,
    body: { label: 'Loyer', amount: 100000 },
  });
  assert.equal(medExpDenied.status, 403);

  const medVoidDenied = await requestJson(baseUrl, `/api/clinic/visits/${medVisit.json.visit.id}`, {
    method: 'PATCH',
    headers: medecinHeaders,
    body: { voided: true },
  });
  assert.equal(medVoidDenied.status, 403);

  const settled = await requestJson(baseUrl, `/api/clinic/visits/${medVisit.json.visit.id}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: { settleBalance: true },
  });
  assert.equal(settled.status, 200);
  assert.equal(settled.json.visit.paymentStatus, 'paye');
  assert.equal(settled.json.visit.balanceDue, 0);

  const expRes = await requestJson(baseUrl, '/api/clinic/expenses', {
    method: 'POST',
    headers: adminHeaders,
    body: { label: 'Gel échographie', category: 'Consommables médicaux', amount: 5000 },
  });
  assert.equal(expRes.status, 201);

  const liveDash = await requestJson(baseUrl, '/api/clinic/dashboard?month=all', { headers: adminHeaders });
  assert.equal(liveDash.status, 200);
  assert.equal(liveDash.json.analytics.kpis.totalCollected, 25000);
  assert.equal(liveDash.json.analytics.kpis.totalExpenses, 5000);
  assert.equal(liveDash.json.analytics.kpis.netResult, 20000);
  assert.equal(liveDash.json.analytics.topRequestedService.serviceName, echoTariff.name);

  const csvRes = await requestJson(baseUrl, '/api/clinic/report.csv?month=all', { headers: adminHeaders });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers['content-type'], /text\/csv/);
  assert.ok(csvRes.body.includes('Ousmane Sarr'));
  assert.ok(csvRes.body.includes('Gel échographie'));

  // Recording a visit without practitioner defaults to optional "Non précisé"
  const optPracVisit = await requestJson(baseUrl, '/api/clinic/visits', {
    method: 'POST',
    headers: adminHeaders,
    body: {
      patient: { name: 'Mariama Ba', phone: '77 555 44 33' },
      items: [{ tariffId: echoTariff.id, quantity: 1 }],
    },
  });
  assert.equal(optPracVisit.status, 201);
  assert.equal(optPracVisit.json.visit.practitioner, 'Non précisé');
  assert.equal(optPracVisit.json.visit.amountPaid, 25000);
});

test('Team access suspend/reactivate/role-update/delete work across env-derived accounts and block revoked logins', async (t) => {
  const app = createApp({
    authOptions: {
      getEnv: () => ({
        ADMIN_EMAIL: 'moussa.gaye@pms.com',
        ADMIN_PASSWORD: 'MasterClinicEnv-2026!',
      }),
    },
    persistFinance: false,
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const adminLogin = await requestJson(baseUrl, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: { email: 'moussa.gaye@pms.com', password: 'MasterClinicEnv-2026!' },
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = (
    Array.isArray(adminLogin.headers['set-cookie'])
      ? adminLogin.headers['set-cookie'][0]
      : adminLogin.headers['set-cookie']
  ).split(';')[0];

  const keysRes = await requestJson(baseUrl, '/api/admin/team/access-keys', {
    method: 'POST',
    headers: { Cookie: adminCookie, Origin: baseUrl },
    body: {},
  });
  assert.equal(keysRes.status, 200);
  const saliouCred = keysRes.json.credentials.find((c) => c.email === 'serigne.saliou.fall@pms.com');
  const idyCred = keysRes.json.credentials.find((c) => c.email === 'idy.kebe@pms.com');
  assert.ok(saliouCred && idyCred);

  // Suspend an env-derived admin AND an env-derived doctor (previously failed with 404!)
  for (const target of [saliouCred, idyCred]) {
    const susp = await requestJson(baseUrl, `/api/admin/team/${encodeURIComponent(target.email)}`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, Origin: baseUrl },
      body: { active: false },
    });
    assert.equal(susp.status, 200, `Expected 200 suspending ${target.email}`);
    const listed = susp.json.members.find((m) => m.email === target.email);
    assert.equal(listed.active, false);

    // Login & #gestion header access blocked immediately while suspended
    const blockedLogin = await requestJson(baseUrl, '/api/admin/auth', {
      method: 'POST',
      headers: { Origin: baseUrl },
      body: { email: target.email, password: target.password },
    });
    assert.equal(blockedLogin.status, 401);

    const blockedApi = await requestJson(baseUrl, '/api/clinic/dashboard', {
      headers: { 'x-admin-email': target.email, 'x-admin-pass': target.password },
    });
    assert.equal(blockedApi.status, 401);
  }

  // Master password alias login for suspended serigne.saliou.fall is also blocked
  const blockedAlias = await requestJson(baseUrl, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: { email: 'serigne.saliou.fall@pms.com', password: 'MasterClinicEnv-2026!' },
  });
  assert.equal(blockedAlias.status, 401);

  // Change role & reactivate Idy Kébé -> login returns updated role
  const roleAndReactivate = await requestJson(baseUrl, `/api/admin/team/${encodeURIComponent(idyCred.email)}`, {
    method: 'PATCH',
    headers: { Cookie: adminCookie, Origin: baseUrl },
    body: { active: true, role: 'secretaire' },
  });
  assert.equal(roleAndReactivate.status, 200);
  const reLogin = await requestJson(baseUrl, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl },
    body: { email: idyCred.email, password: idyCred.password },
  });
  assert.equal(reLogin.status, 200);
  assert.equal(reLogin.json.user.role, 'secretaire');

  // Cannot self-suspend
  const selfSusp = await requestJson(baseUrl, '/api/admin/team/moussa.gaye%40pms.com', {
    method: 'PATCH',
    headers: { Cookie: adminCookie, Origin: baseUrl },
    body: { active: false },
  });
  assert.equal(selfSusp.status, 400);

  // Create & delete a custom member
  const customAdd = await requestJson(baseUrl, '/api/admin/team', {
    method: 'POST',
    headers: { Cookie: adminCookie, Origin: baseUrl },
    body: { email: 'temp.stagiaire@pms.com', name: 'Stagiaire Test', role: 'lecteur' },
  });
  assert.equal(customAdd.status, 201);
  const delCustom = await requestJson(baseUrl, '/api/admin/team/temp.stagiaire%40pms.com', {
    method: 'DELETE',
    headers: { Cookie: adminCookie, Origin: baseUrl },
  });
  assert.equal(delCustom.status, 200);
  assert.equal(delCustom.json.members.some((m) => m.email === 'temp.stagiaire@pms.com'), false);
});

test('Immediate disk persistence survives full server restart across auth, clinic ops, patients, receipts, and expenses', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pms-persist-'));
  t.after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const authDataFile = path.join(tmpDir, 'clinic-auth.json');
  const clinicDataFile = path.join(tmpDir, 'clinic-ops.json');
  const financeDataFile = path.join(tmpDir, 'clinic-finance.json');

  const appConfig = () => ({
    authOptions: {
      dataFile: authDataFile,
      persistToDisk: true,
      getEnv: () => ({}),
    },
    persistAuth: true,
    clinicDataFile,
    persistClinic: true,
    financeDataFile,
    persistFinance: true,
  });

  // Instance 1: claim admin, suspend member, add appointment, create visit receipt + expense
  const app1 = createApp(appConfig());
  const server1 = await new Promise((resolve) => {
    const s = app1.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    server1.closeAllConnections?.();
    server1.close();
  });
  const baseUrl1 = `http://127.0.0.1:${server1.address().port}`;

  const claimRes = await requestJson(baseUrl1, '/api/admin/setup', {
    method: 'POST',
    headers: { Origin: baseUrl1 },
    body: { password: 'RestartSafePassword2026!' },
  });
  assert.equal(claimRes.status, 200);

  const loginRes = await requestJson(baseUrl1, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl1 },
    body: { email: 'moussa.gaye@pms.com', password: 'RestartSafePassword2026!' },
  });
  assert.equal(loginRes.status, 200);
  const adminHeaders = {
    Origin: baseUrl1,
    'x-admin-email': 'moussa.gaye@pms.com',
    'x-admin-pass': 'RestartSafePassword2026!',
  };

  // Provision team keys & suspend one member
  const provRes = await requestJson(baseUrl1, '/api/admin/team/provision-all', {
    method: 'POST',
    headers: adminHeaders,
    body: { rotateAll: true },
  });
  assert.equal(provRes.status, 200);
  const idyCred = provRes.json.credentials.find((c) => c.email === 'idy.kebe@pms.com');
  assert.ok(idyCred);

  const suspRes = await requestJson(baseUrl1, `/api/admin/team/${encodeURIComponent(idyCred.email)}`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: { active: false },
  });
  assert.equal(suspRes.status, 200);

  // Add appointment + visit + expense
  const rdvRes = await requestJson(baseUrl1, '/api/appointments', {
    method: 'POST',
    body: { name: 'Khadija Fall', phone: '77 444 88 99', specialty: 'Cardiologie' },
  });
  assert.equal(rdvRes.status, 201);

  const dash1 = await requestJson(baseUrl1, '/api/clinic/dashboard?month=all', { headers: adminHeaders });
  assert.equal(dash1.status, 200);
  const tariff = dash1.json.tariffs.find((x) => x.active);
  assert.ok(tariff);

  const visitRes = await requestJson(baseUrl1, '/api/clinic/visits', {
    method: 'POST',
    headers: adminHeaders,
    body: {
      patient: { name: 'Khadija Fall', phone: '77 444 88 99', address: 'Rufisque' },
      items: [{ tariffId: tariff.id, quantity: 1, details: 'Bilan complet' }],
      paymentMethod: 'wave',
    },
  });
  assert.equal(visitRes.status, 201);

  const expRes = await requestJson(baseUrl1, '/api/clinic/expenses', {
    method: 'POST',
    headers: adminHeaders,
    body: { label: 'Papeterie reçus', amount: 3500, category: 'Fournitures de bureau' },
  });
  assert.equal(expRes.status, 201);

  server1.closeAllConnections?.();
  await new Promise((resolve) => server1.close(resolve));

  // Instance 2: fresh app reading the exact same JSON files
  const app2 = createApp(appConfig());
  const server2 = await new Promise((resolve) => {
    const s = app2.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    server2.closeAllConnections?.();
    server2.close();
  });
  const baseUrl2 = `http://127.0.0.1:${server2.address().port}`;

  // Suspended member remains blocked after restart
  const blockedLogin = await requestJson(baseUrl2, '/api/admin/auth', {
    method: 'POST',
    headers: { Origin: baseUrl2 },
    body: { email: idyCred.email, password: idyCred.password },
  });
  assert.equal(blockedLogin.status, 401);

  // All clinic records & financials survived restart
  const dash2 = await requestJson(baseUrl2, '/api/clinic/dashboard?month=all', { headers: adminHeaders });
  assert.equal(dash2.status, 200);
  assert.equal(dash2.json.appointments.some((a) => a.name === 'Khadija Fall'), true);
  assert.equal(dash2.json.analytics.kpis.totalCollected, tariff.price);
  assert.equal(dash2.json.analytics.kpis.totalExpenses, 3500);

  const visits2 = await requestJson(baseUrl2, '/api/clinic/visits?month=all', { headers: adminHeaders });
  assert.equal(visits2.status, 200);
  assert.equal(visits2.json.visits.length, 1);
  assert.equal(visits2.json.visits[0].invoiceNumber, visitRes.json.visit.invoiceNumber);

  const patients2 = await requestJson(baseUrl2, '/api/clinic/patients', { headers: adminHeaders });
  assert.equal(patients2.status, 200);
  assert.equal(patients2.json.patients.length, 1);
  assert.equal(patients2.json.patients[0].code, visitRes.json.patient.code);
});

test('POST /api/clinic/sync restores missing snapshots idempotently and rejects stale snapshots after reset', async (t) => {
  const app = createApp({
    authOptions: {
      getEnv: () => ({
        ADMIN_EMAIL: 'moussa.gaye@pms.com',
        ADMIN_PASSWORD: 'SyncSnapshotPassword2026!',
      }),
    },
    persistFinance: false,
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const adminHeaders = {
    Origin: baseUrl,
    'x-admin-email': 'moussa.gaye@pms.com',
    'x-admin-pass': 'SyncSnapshotPassword2026!',
  };

  const oldTs = new Date(Date.now() - 5000).toISOString();
  const snapshot = {
    savedAt: oldTs,
    patients: [
      {
        id: 'pat_sync_1',
        code: 'PMS-PAT-0012',
        name: 'Cheikh Diouf',
        phone: '77 999 11 22',
        address: 'Almadies 2',
      },
    ],
    visits: [
      {
        id: 'vis_sync_1',
        invoiceNumber: 'FAC-2026-0018',
        patientId: 'pat_sync_1',
        patientCode: 'PMS-PAT-0012',
        patientName: 'Cheikh Diouf',
        patientPhone: '77 999 11 22',
        visitDate: '2026-12-10',
        practitioner: 'Non précisé',
        items: [
          {
            serviceCode: 'PMS-MG',
            serviceName: 'Médecine Générale',
            category: 'Consultations',
            unitPrice: 5000,
            quantity: 1,
          },
        ],
        amountPaid: 5000,
        paymentMethod: 'especes',
      },
    ],
    expenses: [
      {
        id: 'exp_sync_1',
        date: '2026-12-10',
        label: 'Achat gants',
        category: 'Consommables médicaux',
        amount: 2000,
        paymentMethod: 'especes',
      },
    ],
  };

  // First sync restores records
  const sync1 = await requestJson(baseUrl, '/api/clinic/sync', {
    method: 'POST',
    headers: adminHeaders,
    body: snapshot,
  });
  assert.equal(sync1.status, 200);
  assert.equal(sync1.json.synced.patients, 1);
  assert.equal(sync1.json.synced.visits, 1);
  assert.equal(sync1.json.synced.expenses, 1);
  assert.equal(sync1.json.analytics.kpis.totalCollected, 5000);

  // Second identical sync is idempotent
  const sync2 = await requestJson(baseUrl, '/api/clinic/sync', {
    method: 'POST',
    headers: adminHeaders,
    body: snapshot,
  });
  assert.equal(sync2.status, 200);
  assert.equal(sync2.json.synced.patients, 0);
  assert.equal(sync2.json.synced.visits, 0);
  assert.equal(sync2.json.synced.expenses, 0);

  // Next natural patient & invoice respect restored sequences (> 12 and > 18)
  const nextVisit = await requestJson(baseUrl, '/api/clinic/visits', {
    method: 'POST',
    headers: adminHeaders,
    body: {
      patient: { name: 'Ndeye Ndiaye', phone: '77 111 22 33' },
      items: [
        {
          serviceCode: 'PMS-MG',
          serviceName: 'Médecine Générale',
          category: 'Consultations',
          unitPrice: 5000,
          quantity: 1,
        },
      ],
    },
  });
  assert.equal(nextVisit.status, 201);
  assert.equal(nextVisit.json.patient.code, 'PMS-PAT-0013');
  assert.match(nextVisit.json.visit.invoiceNumber, /-0019$/);

  // Admin resets dashboard -> older snapshot is ignored!
  const resetRes = await requestJson(baseUrl, '/api/admin/reset-dashboard', {
    method: 'POST',
    headers: adminHeaders,
    body: {},
  });
  assert.equal(resetRes.status, 200);
  assert.ok(resetRes.json.lastResetAt);

  const staleSync = await requestJson(baseUrl, '/api/clinic/sync', {
    method: 'POST',
    headers: adminHeaders,
    body: snapshot,
  });
  assert.equal(staleSync.status, 200);
  assert.equal(staleSync.json.ignoredStale, true);
  assert.equal(staleSync.json.patients.length, 0);
});

test('Thermal receipt (ticket de caisse) embeds permanent full-color original logo.webp and targets Epson TM-T20II 80mm/58mm with sync print', () => {
  const suiteCode = fs.readFileSync(path.join(__dirname, 'assets', 'pms', 'clinic-finance-suite.js'), 'utf8');
  const expectedLogoDataUri = `data:image/webp;base64,${fs.readFileSync(path.join(__dirname, 'assets', 'pms', 'logo.webp')).toString('base64')}`;
  assert.match(suiteCode, /TICKET DE CAISSE/);
  assert.match(suiteCode, /Epson TM-T20II/);
  assert.match(suiteCode, /size:\s*'\s*\+\s*pageRollMm\s*\+\s*' auto; margin: 2mm 3mm;/);
  assert.match(suiteCode, /width:\s*'\s*\+\s*printableMm/);
  assert.ok(suiteCode.includes("'72mm'") && suiteCode.includes("'48mm'"));
  assert.ok(suiteCode.includes(expectedLogoDataUri), 'Expected exact original color logo.webp embedded permanently as data URI');
  assert.equal(/grayscale\(/i.test(suiteCode), false, 'Logo must remain in full original color without grayscale filters');
  assert.ok(suiteCode.includes('executeDirectPrint'));
  assert.ok(suiteCode.includes('window.print()'));
});
