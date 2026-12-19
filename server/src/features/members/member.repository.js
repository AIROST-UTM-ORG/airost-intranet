const User = require('./models/member.model');
const VerifiedUser = require('./models/verifiedUser.model');
const projectProjection = { path: 'featuredProjectIds', select: '_id projectId title description lead' };

const findDirectoryUsers = (filter, { skip, limit, sort = { name: 1, _id: 1 } } = {}) => User.find(filter)
  .select('_id email name photoUrl positions year course origin description instagramUrl linkedinUrl githubUrl featuredProjectIds googleId isActive')
  .populate(projectProjection)
  .sort(sort)
  .skip(skip)
  .limit(limit)
  .lean();

const countDirectoryUsers = (filter) => User.countDocuments(filter);

const findById = (id) => User.findById(id);

const findUsersByIds = (ids, session) =>
  User.find({ _id: { $in: ids } })
    .select("_id name email photoUrl")
    .session(session || null)
    .lean();

const findUsersForLegacyIdentity = (value, session) => {
  const escaped = String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const conditions = [
    { email: { $regex: `^${escaped}$`, $options: 'i' } },
    { name: { $regex: `^${escaped}$`, $options: 'i' } },
  ];
  if (/^[a-f\d]{24}$/i.test(String(value))) conditions.push({ _id: value });
  return User.find({ $or: conditions }).select('_id name email').session(session || null).lean();
};

const buildProfileUpdate = (updates) => Object.entries(updates).reduce((set, [field, value]) => {
  if (field === 'origin' && value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [originField, originValue] of Object.entries(value)) {
      if (originField === 'state' || originField === 'country') set[`origin.${originField}`] = originValue;
    }
    return set;
  }

  set[field] = value;
  return set;
}, {});

const findByIdAndUpdate = (id, updates) => User.findByIdAndUpdate(
  id,
  { $set: buildProfileUpdate(updates) },
  { new: true, runValidators: true },
).populate(projectProjection);

const findAllUsers = () => User.find().select('_id email name photoUrl positions googleId').lean();

const findAllVerifiedUsers = () => VerifiedUser.find().lean();

const findUserByEmail = (email) => User.findOne({
  email: typeof email === 'string' ? email.toLowerCase().trim() : email,
});

const addPositionToUser = (id, position) => User.updateOne({ _id: id }, { $addToSet: { positions: position } });

const createUser = (doc) => User.create(doc);

const upsertVerifiedUser = async ({ name, email, position }) => {
  const normalizedEmail = typeof email === 'string' ? email.toLowerCase().trim() : email;
  const normalizedName = typeof name === 'string' ? name.trim() : name;
  const normalizedPosition = typeof position === 'string' ? position.toLowerCase().trim() : position;

  const filter = { email: normalizedEmail };
  const update = {
    $setOnInsert: {
      name: normalizedName,
      email: normalizedEmail,
    },
    $addToSet: {
      positions: normalizedPosition,
    },
  };

  try {
    return await User.updateOne(filter, update, { upsert: true, runValidators: true });
  } catch (error) {
    if (error?.code === 11000) {
      const retryResult = await User.updateOne(filter, { $addToSet: { positions: normalizedPosition } });
      if (retryResult.matchedCount === 0) {
        throw error;
      }
      return retryResult;
    }
    throw error;
  }
};

module.exports = {
  findDirectoryUsers,
  countDirectoryUsers,
  findById,
  findUsersByIds,
  findUsersForLegacyIdentity,
  findByIdAndUpdate,
  findAllUsers,
  findAllVerifiedUsers,
  findUserByEmail,
  addPositionToUser,
  createUser,
  upsertVerifiedUser,
};
