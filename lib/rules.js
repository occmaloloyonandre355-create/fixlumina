// FixLumina business rules (who may do what). Enforced on the server for every request.

export const STATUSES = ['received', 'in_progress', 'resolved']

export const isConcernOwner = (user, concern) => Number(user.id) === Number(concern.resident_id)

export const isAssignedStaff = (user, concern) =>
  user.role === 'staff' && concern.assigned_staff_id != null && Number(user.id) === Number(concern.assigned_staff_id)

export function canViewConcern(user, concern) {
  if (user.role === 'admin') return true
  if (user.role === 'resident') return isConcernOwner(user, concern)
  if (user.role === 'staff') return isAssignedStaff(user, concern)
  return false
}

export const canEditConcern = (user, concern) =>
  user.role === 'resident' && isConcernOwner(user, concern) && concern.status === 'received'

export const canUpdateStatus = (user, concern) => user.role === 'admin' || isAssignedStaff(user, concern)

export const canAssignConcern = (user) => user.role === 'admin'

export const canManageCategories = (user) => user.role === 'admin'

export const isValidStatus = (status) => STATUSES.includes(status)
