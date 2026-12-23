const session = require('express-session');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const { createApp } = require('../../app');
const User = require('../../src/features/members/models/member.model');

let mongo;
let app;
let user;

beforeAll(async () => {
  mongoose.set('strictQuery', false);
  // Match server.js startup order, before a MongoClient is available.
  app = createApp();
  mongo = await MongoMemoryServer.create({
    binary: { version: process.env.MONGOMS_VERSION || '7.0.14' },
  });
  await mongoose.connect(mongo.getUri());
  user = await User.create({
    googleId: 'session-test',
    name: 'Session Test',
    email: 'session@example.com',
  });
});

afterEach(async () => {
  await mongoose.connection.db.collection('sessions').deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

async function login(instance) {
  const response = await request(instance)
    .post('/test/auth/login')
    .send({ userId: user.id })
    .expect(200);
  return response.headers['set-cookie'].find(value => value.startsWith('connect.sid='));
}

function checkLogin(instance, cookie) {
  return request(instance).get('/auth/login/success').set('Cookie', cookie.split(';')[0]);
}

test('the session has a native TTL index and matches the seven-day cookie expiry', async () => {
  const start = Date.now();
  const cookie = await login(app);
  const sessions = mongoose.connection.db.collection('sessions');
  const stored = await sessions.findOne();
  const lifetime = 7 * 24 * 60 * 60 * 1000;
  expect(stored.expires.getTime()).toBeGreaterThanOrEqual(start + lifetime);
  expect(stored.expires.getTime()).toBeLessThanOrEqual(Date.now() + lifetime);
  // HTTP cookie dates have second precision.
  expect(cookie).toContain(`Expires=${stored.expires.toUTCString()}`);
  expect(await sessions.indexes()).toContainEqual(
    expect.objectContaining({ key: { expires: 1 }, expireAfterSeconds: 0 })
  );
});

test('authenticated reads renew the cookie and MongoDB expiry together', async () => {
  const cookie = await login(app);
  const sessions = mongoose.connection.db.collection('sessions');
  const original = await sessions.findOne();
  // Wait past the cookie's one-second timestamp precision.
  await new Promise(resolve => setTimeout(resolve, 1100));

  const response = await checkLogin(app, cookie).expect(200);
  const renewed = await sessions.findOne({ _id: original._id });
  expect(renewed.expires.getTime()).toBeGreaterThan(original.expires.getTime());
  expect(response.headers['set-cookie']).toContainEqual(
    expect.stringContaining(`Expires=${renewed.expires.toUTCString()}`)
  );
});

test('an expired record cannot authenticate while awaiting TTL cleanup', async () => {
  const cookie = await login(app);
  const sessions = mongoose.connection.db.collection('sessions');
  const result = await sessions.updateOne({}, { $set: { expires: new Date(0) } });
  expect(result.modifiedCount).toBe(1);
  await checkLogin(app, cookie).expect(401);
});

test('an injected store keeps its sessions separate from the default MongoDB store', async () => {
  const sessionStore = new session.MemoryStore();
  const cookie = await login(createApp({ sessionStore }));
  await checkLogin(createApp({ sessionStore }), cookie).expect(200);
  await checkLogin(app, cookie).expect(401);
  expect(await mongoose.connection.db.collection('sessions').countDocuments()).toBe(0);
});

test('a fresh app and MongoDB client restore the original authenticated session', async () => {
  const cookie = await login(app);
  await mongoose.disconnect();
  await mongoose.connect(mongo.getUri());
  const restartedApp = createApp();

  const response = await checkLogin(restartedApp, cookie).expect(200);
  expect(response.body.user.email).toBe(user.email);
});
