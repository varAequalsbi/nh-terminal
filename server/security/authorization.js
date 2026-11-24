import { ApiError } from '../api-error.js';

const memberPermissions = new Set(['forum.write', 'message.write']);
const managementPermissions = new Set([
  ...memberPermissions,
  'forum.moderate',
  'signal.publish',
  'signal.edit.any',
  'signal.delete',
  'announcement.publish',
  'live-session.manage',
]);

export const permissionsByRole = Object.freeze({
  member: memberPermissions,
  admin: managementPermissions,
  owner: managementPermissions,
});

export function hasPermission(role, permission) {
  return Object.hasOwn(permissionsByRole, role) && permissionsByRole[role].has(permission);
}

export function requirePermission(
  profile,
  permission,
  message = 'You do not have permission to perform this action'
) {
  if (!hasPermission(profile.role, permission)) throw new ApiError(403, 'FORBIDDEN', message);
}

export function requireOwnerOrPermission(
  profile,
  ownerId,
  permission,
  message = 'You do not have permission to modify this resource'
) {
  if (profile.id !== ownerId && !hasPermission(profile.role, permission))
    throw new ApiError(403, 'FORBIDDEN', message);
}
