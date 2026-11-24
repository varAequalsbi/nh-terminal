export function canManage(role) {
  return role === 'admin' || role === 'owner';
}
