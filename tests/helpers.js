// Outils communs aux tests : application en mémoire + client HTTP avec cookie.
const crypto = require('crypto');
const path = require('path');
const { createApp } = require('../server');
const sec = require('../lib/security');

const ROOT = path.resolve(__dirname, '..');
const SUP_EMAIL = 'sup@pms.test';
const SUP_PASSWORD = 'Initial-Pass-2026';
const LEGACY_SECRET = 'legacy-secret-for-tests';

async function startApp(envOverrides = {}) {
  const env = {
    SUPERVISOR_EMAIL: SUP_EMAIL,
    SUPERVISOR_INITIAL_PASSWORD: SUP_PASSWORD,
    TEAM_KEYS_SECRET: LEGACY_SECRET,
    ...envOverrides,
  };
  const app = createApp({ memoryDb: true, env, quiet: true, rootDir: ROOT, encryptionKey: crypto.randomBytes(32).toString('base64') });
  const services = await app.ready;
  if (!services) throw new Error('Initialisation impossible');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    services,
    client: () => createClient(base),
    async close() {
      await new Promise((r) => server.close(r));
      await services.db.close();
    },
  };
}

function createClient(base) {
  let cookie = '';
  const client = {
    get cookie() {
      return cookie;
    },
    set cookie(v) {
      cookie = v;
    },
    lastSetCookie: '',
    async call(method, url, body, { headers = {}, raw = false } = {}) {
      const res = await fetch(base + url, {
        method,
        redirect: 'manual',
        headers: {
          'content-type': 'application/json',
          'x-pms-request': '1',
          origin: base,
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const sc = res.headers.get('set-cookie');
      if (sc) {
        client.lastSetCookie = sc;
        const pair = sc.split(';')[0];
        cookie = /=\s*$/.test(pair) || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(sc) ? '' : pair;
      }
      if (raw) return res;
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
      return { status: res.status, body: json, headers: res.headers };
    },
    get: (url, opts) => client.call('GET', url, undefined, opts),
    post: (url, body = {}, opts) => client.call('POST', url, body, opts),
    put: (url, body = {}, opts) => client.call('PUT', url, body, opts),
    patch: (url, body = {}, opts) => client.call('PATCH', url, body, opts),
    del: (url, opts) => client.call('DELETE', url, undefined, opts),
  };
  return client;
}

const totpNow = (secret) => sec.totpAt(String(secret).replace(/\s/g, ''), sec.currentTotpStep());
// Code de la fenêtre suivante (acceptée) : évite le refus anti-rejeu quand deux connexions tombent dans la même fenêtre de 30 s.
const totpNext = (secret, offset = 1) => sec.totpAt(String(secret).replace(/\s/g, ''), sec.currentTotpStep() + offset);

// Conduit un compte jusqu'à l'étape « active » (mot de passe personnel + 2FA si exigée).
async function loginActive(client, email, password, { newPassword = 'Mon-Nouveau-Pass-77', secret = null } = {}) {
  let r = await client.post('/api/auth/login', { email, password });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  let { stage } = r.body;
  const out = { secret, recoveryCodes: [], password };
  if (stage === 'mfa') {
    r = await client.post('/api/auth/mfa/verify', { code: totpNext(secret) });
    stage = r.body.stage;
  }
  if (stage === 'password') {
    r = await client.post('/api/auth/password', { next: newPassword });
    if (r.status !== 200) throw new Error(`password: ${JSON.stringify(r.body)}`);
    out.password = newPassword;
    stage = r.body.stage;
  }
  if (stage === 'mfa_setup') {
    const setup = await client.post('/api/auth/mfa/setup');
    out.secret = setup.body.secret.replace(/\s/g, '');
    r = await client.post('/api/auth/mfa/confirm', { code: totpNow(out.secret) });
    out.recoveryCodes = r.body.recoveryCodes;
    stage = r.body.stage;
  }
  if (stage !== 'active') throw new Error(`stage final inattendu : ${stage}`);
  return out;
}

const memberKey = (email, name) => sec.deriveLegacyMemberKey(LEGACY_SECRET, { email, name });

module.exports = { startApp, createClient, loginActive, totpNow, totpNext, memberKey, SUP_EMAIL, SUP_PASSWORD, LEGACY_SECRET, ROOT };
