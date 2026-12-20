<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

$user = require_login();

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {

    // GET: View the status history of one concern.
    case 'GET':

        // Get the concern ID from the URL.
        $concern_id = filter_var(
            $_GET['concern_id'] ?? null,
            FILTER_VALIDATE_INT
        );

        if (!$concern_id || $concern_id < 1) {
            json_out([
                'error' => 'A valid concern ID is required'
            ], 422);
        }

        // Find the concern and check the user's permission.
        $concern_stmt = db()->prepare(
            'SELECT id, resident_id, assigned_staff_id
             FROM concerns
             WHERE id = ?
             LIMIT 1'
        );

        $concern_stmt->execute([$concern_id]);

        $concern = $concern_stmt->fetch();

        if (!$concern) {
            json_out([
                'error' => 'Concern not found'
            ], 404);
        }

        // Residents can only view their own concern history.
        if (
            $user['role'] === 'resident' &&
            (int)$concern['resident_id'] !== (int)$user['id']
        ) {
            json_out([
                'error' => 'You cannot view this concern history'
            ], 403);
        }

        // Staff can only view concerns assigned to them.
        if (
            $user['role'] === 'staff' &&
            (int)$concern['assigned_staff_id'] !== (int)$user['id']
        ) {
            json_out([
                'error' => 'You cannot view this concern history'
            ], 403);
        }

        // Only residents, staff, and admins are allowed.
        if (!in_array($user['role'], ['resident', 'staff', 'admin'], true)) {
            json_out([
                'error' => 'You do not have permission to view history'
            ], 403);
        }

        // Retrieve the status history.
        $stmt = db()->prepare(
            'SELECT
                status_updates.id,
                status_updates.concern_id,
                status_updates.old_status,
                status_updates.new_status,
                status_updates.remarks,
                status_updates.created_at,
                users.full_name AS updated_by_name,
                users.role AS updated_by_role
             FROM status_updates
             JOIN users ON users.id = status_updates.updated_by
             WHERE status_updates.concern_id = ?
             ORDER BY status_updates.created_at DESC'
        );

        $stmt->execute([$concern_id]);

        json_out([
            'concern_id' => (int)$concern_id,
            'history' => $stmt->fetchAll()
        ]);

        break;


    // PUT: Edit a status update record (admin only).
    // This corrects the history record. It does not change the concern's current status.
    case 'PUT':

        require_role(['admin']);

        $data = json_in();

        $id = filter_var(
            $data['id'] ?? null,
            FILTER_VALIDATE_INT
        );

        $new_status = (string)($data['new_status'] ?? '');
        $remarks = trim((string)($data['remarks'] ?? ''));

        if (!$id || $id < 1) {
            json_out(['error' => 'A valid status update ID is required'], 422);
        }

        if (!rule_valid_status($new_status)) {
            json_out(['error' => 'Invalid concern status'], 422);
        }

        $check = db()->prepare(
            'SELECT id FROM status_updates WHERE id = ? LIMIT 1'
        );

        $check->execute([$id]);

        if (!$check->fetch()) {
            json_out(['error' => 'Status update not found'], 404);
        }

        $stmt = db()->prepare(
            'UPDATE status_updates
             SET new_status = ?, remarks = ?
             WHERE id = ?'
        );

        $stmt->execute([
            $new_status,
            $remarks !== '' ? $remarks : null,
            $id
        ]);

        json_out(['message' => 'Status update edited successfully']);

        break;


    // DELETE: Remove a status update record (admin only).
    case 'DELETE':

        require_role(['admin']);

        $data = json_in();

        $id = filter_var(
            $data['id'] ?? null,
            FILTER_VALIDATE_INT
        );

        if (!$id || $id < 1) {
            json_out(['error' => 'A valid status update ID is required'], 422);
        }

        $stmt = db()->prepare(
            'DELETE FROM status_updates WHERE id = ?'
        );

        $stmt->execute([$id]);

        if ($stmt->rowCount() === 0) {
            json_out(['error' => 'Status update not found'], 404);
        }

        json_out(['message' => 'Status update deleted successfully']);

        break;


    default:

        json_out(['error' => 'Method not allowed'], 405);
}
