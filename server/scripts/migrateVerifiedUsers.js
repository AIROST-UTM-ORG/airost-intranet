const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('../src/features/members/models/member.model');
const { escapeRegex } = require('../src/shared/utils/validators');

const normalizeEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

const normalizePositions = (doc) => {
  const raw = doc?.position ?? doc?.positions;
  const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
  const seen = new Set();
  const normalized = [];

  for (const item of list) {
    if (typeof item !== 'string') continue;
    const value = item.trim().toLowerCase();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    normalized.push(value);
  }

  return normalized;
};

const aggregateVerifiedUsers = (docs) => {
  const byEmail = new Map();
  let skipped = 0;

  for (const doc of docs) {
    const email = normalizeEmail(doc?.email);
    if (!email) {
      skipped += 1;
      continue;
    }

    const name = typeof doc?.name === 'string' ? doc.name.trim() : '';
    const positions = normalizePositions(doc);

    if (!byEmail.has(email)) {
      byEmail.set(email, {
        email,
        name: name || email,
        positions: [...positions],
      });
      continue;
    }

    const entry = byEmail.get(email);
    if (entry.name === entry.email && name) {
      entry.name = name;
    }
    for (const pos of positions) {
      if (!entry.positions.includes(pos)) {
        entry.positions.push(pos);
      }
    }
  }

  return { entries: [...byEmail.values()], skipped };
};

const migrateVerifiedUsers = async (connection = mongoose.connection, { dryRun = false } = {}) => {
  const collection = connection.collection('verifiedusers');
  const docs = await collection.find({}).toArray();

  const { entries, skipped } = aggregateVerifiedUsers(docs);
  const summary = {
    dryRun: Boolean(dryRun),
    scanned: docs.length,
    created: 0,
    updated: 0,
    unchanged: 0,
    skipped,
  };

  for (const entry of entries) {
    const existing = await User.findOne({
      email: new RegExp(`^${escapeRegex(entry.email)}$`, 'i'),
    }).select('_id email positions').lean();

    if (existing) {
      const existingPositions = new Set(
        (Array.isArray(existing.positions) ? existing.positions : [])
          .filter((p) => typeof p === 'string')
          .map((p) => p.trim().toLowerCase())
      );
      const missingPositions = entry.positions.filter((p) => !existingPositions.has(p));

      if (missingPositions.length === 0) {
        summary.unchanged += 1;
        continue;
      }

      summary.updated += 1;
      if (!dryRun) {
        await User.updateOne(
          { _id: existing._id },
          { $addToSet: { positions: { $each: missingPositions } } }
        );
      }
      continue;
    }

    summary.created += 1;
    if (!dryRun) {
      await User.create({
        name: entry.name,
        email: entry.email,
        positions: entry.positions,
      });
    }
  }

  return summary;
};

const main = async () => {
  dotenv.config();
  const dryRun = process.argv.includes('--dry-run');
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;

  if (!uri) {
    console.error('MONGODB_URI or MONGO_URI environment variable is required.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  try {
    const summary = await migrateVerifiedUsers(mongoose.connection, { dryRun });
    console.info(JSON.stringify(summary, null, 2));
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  main().catch((error) => {
    console.error('VerifiedUser migration failed:', error);
    process.exit(1);
  });
}

module.exports = {
  migrateVerifiedUsers,
  aggregateVerifiedUsers,
};
