function getEffectivePlan(user) {
  if (!user.membershipExpiry || user.membershipExpiry <= new Date()) return "free";
  return user.membershipType;
}

module.exports = { getEffectivePlan };
