export function applyToJSON(_doc, ret) {
  if (ret._id !== undefined) {
    ret.id = String(ret._id);
    delete ret._id;
  }
  delete ret.__v;
  delete ret.passwordHash;
  return ret;
}
