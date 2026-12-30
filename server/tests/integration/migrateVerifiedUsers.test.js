const mongoose = require('mongoose');
const { connect, clearDatabase, closeDatabase } = require('../setup/mongoSetup');
const User = require('../../src/features/members/models/member.model');
const { migrateVerifiedUsers } = require('../../scripts/migrateVerifiedUsers');

beforeAll(async () => {
  await connect();
});

afterEach(async () => {
  await clearDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe('migrateVerifiedUsers script', () => {
  test('supports --dry-run without modifying the User collection', async () => {
    const verifiedCollection = mongoose.connection.collection('verifiedusers');
    await verifiedCollection.insertMany([
      { name: 'Placeholder Member', email: 'placeholder@airost.com', position: ['member'] },
      { name: 'Existing Member', email: 'existing@airost.com', position: ['admin'] },
    ]);

    await User.create({
      googleId: 'gid-existing',
      name: 'Existing Profile Name',
      email: 'existing@airost.com',
      photoUrl: 'https://example.com/existing.png',
      course: 'Computer Science',
      year: 'Year 3',
      positions: ['member'],
    });

    const summary = await migrateVerifiedUsers(mongoose.connection, { dryRun: true });

    expect(summary).toEqual({
      dryRun: true,
      scanned: 2,
      created: 1,
      updated: 1,
      unchanged: 0,
      skipped: 0,
    });

    expect(await User.findOne({ email: 'placeholder@airost.com' })).toBeNull();
    const existing = await User.findOne({ email: 'existing@airost.com' });
    expect(existing.positions).toEqual(['member']);
  });

  test('migrates unlinked VerifiedUser records into placeholder User documents', async () => {
    const verifiedCollection = mongoose.connection.collection('verifiedusers');
    await verifiedCollection.insertOne({
      name: '  New Verified  ',
      email: '  NEW.VERIFIED@AIROST.COM  ',
      position: ['Member'],
    });

    const summary = await migrateVerifiedUsers(mongoose.connection, { dryRun: false });

    expect(summary).toEqual({
      dryRun: false,
      scanned: 1,
      created: 1,
      updated: 0,
      unchanged: 0,
      skipped: 0,
    });

    const created = await User.findOne({ email: 'new.verified@airost.com' });
    expect(created).not.toBeNull();
    expect(created.name).toBe('New Verified');
    expect(created.positions).toEqual(['member']);
    expect(created.googleId).toBeUndefined();
  });

  test('merges positions into existing User without overwriting profile fields', async () => {
    await User.create({
      googleId: 'gid-123',
      name: 'Original Name',
      email: 'member@airost.com',
      photoUrl: 'https://example.com/avatar.png',
      course: 'Robotics',
      year: 'Year 2',
      description: 'Keep this bio',
      positions: ['member'],
    });

    const verifiedCollection = mongoose.connection.collection('verifiedusers');
    await verifiedCollection.insertOne({
      name: 'Overwriting Name Attempt',
      email: '  MEMBER@AIROST.COM  ',
      position: ['admin', 'member'],
    });

    const summary = await migrateVerifiedUsers(mongoose.connection);

    expect(summary).toEqual({
      dryRun: false,
      scanned: 1,
      created: 0,
      updated: 1,
      unchanged: 0,
      skipped: 0,
    });

    const updated = await User.findOne({ email: 'member@airost.com' });
    expect(updated.name).toBe('Original Name');
    expect(updated.photoUrl).toBe('https://example.com/avatar.png');
    expect(updated.course).toBe('Robotics');
    expect(updated.year).toBe('Year 2');
    expect(updated.description).toBe('Keep this bio');
    expect(updated.positions.sort()).toEqual(['admin', 'member']);
  });

  test('deduplicates mixed-case VerifiedUser records, skips invalid emails, and is idempotent', async () => {
    const verifiedCollection = mongoose.connection.collection('verifiedusers');
    await verifiedCollection.insertMany([
      { name: 'Dup User', email: 'dup@airost.com', position: ['member'] },
      { name: 'Dup User Again', email: '  DUP@AIROST.COM  ', position: 'admin' },
      { name: 'No Email', email: '   ', position: ['member'] },
    ]);

    const firstRun = await migrateVerifiedUsers(mongoose.connection);
    expect(firstRun).toEqual({
      dryRun: false,
      scanned: 3,
      created: 1,
      updated: 0,
      unchanged: 0,
      skipped: 1,
    });

    const users = await User.find({ email: 'dup@airost.com' });
    expect(users).toHaveLength(1);
    expect(users[0].positions.sort()).toEqual(['admin', 'member']);

    const secondRun = await migrateVerifiedUsers(mongoose.connection);
    expect(secondRun).toEqual({
      dryRun: false,
      scanned: 3,
      created: 0,
      updated: 0,
      unchanged: 1,
      skipped: 1,
    });
  });
});
