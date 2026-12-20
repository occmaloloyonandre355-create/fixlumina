<?php

// FixLumina business rules.

// Check whether a user owns a concern.
function rule_is_concern_owner(array $user, array $concern): bool {
    return (int)$user['id'] === (int)$concern['resident_id'];
}

// Check whether a staff member is assigned to a concern.
function rule_is_assigned_staff(array $user, array $concern): bool {
    return $user['role'] === 'staff'
        && (int)$user['id'] === (int)$concern['assigned_staff_id'];
}

// Check whether a user can view a concern.
function rule_can_view_concern(array $user, array $concern): bool {
    if ($user['role'] === 'admin') {
        return true;
    }

    if ($user['role'] === 'resident') {
        return rule_is_concern_owner($user, $concern);
    }

    if ($user['role'] === 'staff') {
        return rule_is_assigned_staff($user, $concern);
    }

    return false;
}

// Check whether a resident can edit concern details.
function rule_can_edit_concern(array $user, array $concern): bool {
    return $user['role'] === 'resident'
        && rule_is_concern_owner($user, $concern)
        && $concern['status'] === 'received';
}

// Check whether a user can update a concern's status.
function rule_can_update_status(array $user, array $concern): bool {
    if ($user['role'] === 'admin') {
        return true;
    }

    return rule_is_assigned_staff($user, $concern);
}

// Only admins can assign concerns to staff.
function rule_can_assign_concern(array $user): bool {
    return $user['role'] === 'admin';
}

// Only admins can manage categories.
function rule_can_manage_categories(array $user): bool {
    return $user['role'] === 'admin';
}

// Validate concern status.
function rule_valid_status(string $status): bool {
    return in_array(
        $status,
        ['received', 'in_progress', 'resolved'],
        true
    );
}
