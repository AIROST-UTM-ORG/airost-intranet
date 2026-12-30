const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');
const { setTimeout: delay } = require('node:timers/promises');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

// Run from tests/ so dotenv cannot load server/.env. Inherit no local credentials.
const env = {
  NODE_ENV: 'test',
  GOOGLE_CLIENT_ID: 'entrypoint-test',
  GOOGLE_CLIENT_SECRET: 'entrypoint-test',
};

test('legacy imports expose the same app factory and Express instance without listening', () => {
  execFileSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const factory = require('../app');
    const app = require('../server');
    assert.equal(factory, require('../src/app'));
    assert.equal(typeof factory.createApp, 'function');
    assert.equal(app, require('../src/server'));
    assert.equal(typeof app.listen, 'function');
  `], { cwd: __dirname, env, timeout: 15000 });
});

describe('server startup', () => {
  let mongo;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
  });

  afterAll(async () => {
    await mongo?.stop();
  });

  test.each(['server.js', 'src/server.js'])('node %s serves the auth route', async (entry) => {
    const probe = net.createServer().listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const { port } = probe.address();
    await new Promise(resolve => probe.close(resolve));

    const child = spawn(process.execPath, [`../${entry}`], {
      cwd: __dirname,
      env: { ...env, MONGODB_URI: mongo.getUri(), PORT: String(port) },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    const closed = once(child, 'close');
    const client = request(`http://127.0.0.1:${port}`);
    const deadline = Date.now() + 15000;
    try {
      while (child.exitCode === null && child.signalCode === null) {
        try {
          await client.get('/auth/login/failed').timeout(2000)
            .expect(401, { success: false, message: 'Authentication failed' });
          return;
        } catch (error) {
          if (error.code !== 'ECONNREFUSED' || Date.now() >= deadline) throw error;
          await delay(100);
        }
      }
      throw new Error(`${entry} exited before responding (${child.exitCode ?? child.signalCode})`);
    } finally {
      child.kill();
      await closed;
    }
  });
});
