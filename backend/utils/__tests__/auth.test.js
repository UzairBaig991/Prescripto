import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256-signing';
process.env.ADMIN_EMAIL = 'admin@example.com';
process.env.ADMIN_PASSWORD = 'correct-horse-battery-staple';

const { signAdminToken, signRoleToken, verifyRoleToken, safeEqual } = await import('../tokens.js');
const { createAuthUser } = await import('../../middlewares/userAuth.js');
// Stub the DB lookup: the account currently has tokenVersion 0 unless overridden.
let storedVersions = {};
const authUser = createAuthUser({ getTokenVersion: async (id) => (id in storedVersions ? storedVersions[id] : 0) });
const { createAuthDoctor } = await import('../../middlewares/authDoctor.js');
const authDoctor = createAuthDoctor({ getTokenVersion: async () => 0 });
const { default: authAdmin } = await import('../../middlewares/authAdmin.js');
const { default: createRateLimiter } = await import('../../middlewares/rateLimit.js');

const OBJECT_ID = '64b7f0c2a1b2c3d4e5f60718';

const runMiddleware = (middleware, headers) =>
  new Promise((resolve) => {
    const req = { headers };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ passed: false, statusCode: this.statusCode, body, req });
      },
    };
    middleware(req, res, () => resolve({ passed: true, req }));
  });

test('patient tokens pass authUser and carry the user id', async () => {
  const token = signRoleToken({ id: OBJECT_ID }, 'user');
  const result = await runMiddleware(authUser, { authorization: `Bearer ${token}` });
  assert.equal(result.passed, true);
  assert.equal(result.req.userId, OBJECT_ID);
});

test('legacy patient tokens without a role claim are still accepted as patient tokens', async () => {
  const legacy = jwt.sign({ id: OBJECT_ID }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const result = await runMiddleware(authUser, { authorization: `Bearer ${legacy}` });
  assert.equal(result.passed, true);
});

test('a doctor token cannot be used as a patient token (cross-portal confusion)', async () => {
  const doctorToken = signRoleToken({ id: OBJECT_ID }, 'doctor');
  const result = await runMiddleware(authUser, { authorization: `Bearer ${doctorToken}` });
  assert.equal(result.passed, false);
  assert.equal(result.statusCode, 401);
});

test('a patient token cannot reach the doctor or admin portals', async () => {
  const userToken = signRoleToken({ id: OBJECT_ID }, 'user');
  assert.equal((await runMiddleware(authDoctor, { dtoken: userToken })).passed, false);
  assert.equal((await runMiddleware(authAdmin, { atoken: userToken })).passed, false);
});

test('doctor tokens pass authDoctor', async () => {
  const doctorToken = signRoleToken({ id: OBJECT_ID }, 'doctor');
  const result = await runMiddleware(authDoctor, { dtoken: doctorToken });
  assert.equal(result.passed, true);
  assert.equal(result.req.docId, OBJECT_ID);
});

test('admin tokens must be role-scoped and match the configured admin email', async () => {
  const good = signAdminToken('admin@example.com');
  assert.equal((await runMiddleware(authAdmin, { atoken: good })).passed, true);

  const before = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = 'a-new-password';
  assert.equal((await runMiddleware(authAdmin, { atoken: good })).passed, false, 'a password change ends old sessions');
  process.env.ADMIN_PASSWORD = before;

  const otherEmail = signAdminToken('intruder@example.com');
  assert.equal((await runMiddleware(authAdmin, { atoken: otherEmail })).passed, false);
});

test('the legacy "email + password" admin token is rejected', async () => {
  const legacy = jwt.sign(process.env.ADMIN_EMAIL + process.env.ADMIN_PASSWORD, process.env.JWT_SECRET);
  assert.equal((await runMiddleware(authAdmin, { atoken: legacy })).passed, false);
});

test('tokens signed with another secret or the "none" algorithm are rejected', () => {
  const forged = jwt.sign({ id: OBJECT_ID, role: 'user' }, 'some-other-secret');
  assert.equal(verifyRoleToken(forged, 'user'), null);

  const unsigned = jwt.sign({ id: OBJECT_ID, role: 'user' }, null, { algorithm: 'none' });
  assert.equal(verifyRoleToken(unsigned, 'user'), null);
});

test('safeEqual compares secrets correctly', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', undefined), false);
});

test('rate limiter blocks after the limit and sweeps expired entries', async () => {
  const limiter = createRateLimiter({ windowMs: 20, max: 2 });
  const call = () =>
    new Promise((resolve) => {
      const res = {
        headers: {},
        setHeader(name, value) {
          this.headers[name] = value;
        },
        status(code) {
          this.code = code;
          return this;
        },
        json() {
          resolve(this.code);
        },
      };
      limiter({ ip: '10.0.0.1', socket: {} }, res, () => resolve(200));
    });

  assert.equal(await call(), 200);
  assert.equal(await call(), 200);
  assert.equal(await call(), 429);
  assert.equal(limiter.size(), 1);

  await new Promise((resolve) => setTimeout(resolve, 30));
  limiter.sweep();
  assert.equal(limiter.size(), 0);
  limiter.stop();
});

test('changing the password (tokenVersion bump) revokes older patient tokens', async () => {
  const oldToken = signRoleToken({ id: OBJECT_ID, tv: 0 }, 'user');
  storedVersions = { [OBJECT_ID]: 1 };
  const rejected = await runMiddleware(authUser, { authorization: `Bearer ${oldToken}` });
  assert.equal(rejected.passed, false);
  assert.equal(rejected.statusCode, 401);

  const fresh = signRoleToken({ id: OBJECT_ID, tv: 1 }, 'user');
  assert.equal((await runMiddleware(authUser, { authorization: `Bearer ${fresh}` })).passed, true);
  storedVersions = {};
});

test('tokens for deleted accounts are rejected', async () => {
  const noAccount = createAuthUser({ getTokenVersion: async () => null });
  const token = signRoleToken({ id: OBJECT_ID, tv: 0 }, 'user');
  assert.equal((await runMiddleware(noAccount, { authorization: `Bearer ${token}` })).passed, false);
});

test('doctor sessions end when the password version changes or the doctor is removed', async () => {
  const oldToken = signRoleToken({ id: OBJECT_ID, tv: 0 }, 'doctor');
  const newToken = signRoleToken({ id: OBJECT_ID, tv: 1 }, 'doctor');
  const changed = createAuthDoctor({ getTokenVersion: async () => 1 });
  const removed = createAuthDoctor({ getTokenVersion: async () => null });
  assert.equal((await runMiddleware(changed, { dtoken: oldToken })).passed, false);
  assert.equal((await runMiddleware(changed, { dtoken: newToken })).passed, true);
  assert.equal((await runMiddleware(removed, { dtoken: newToken })).passed, false);
});
