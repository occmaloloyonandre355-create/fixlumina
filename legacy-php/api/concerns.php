<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';
require __DIR__ . '/_rules.php';

/**
 * Receive and validate an optional concern photo.
 */
function receive_concern_photo(): ?string
{
    if (!isset($_FILES['photo'])) {
        return null;
    }

    $file = $_FILES['photo'];

    if (!is_array($file) || !isset($file['error'])) {
        json_out(['error' => 'Invalid photo upload'], 422);
    }

    if ($file['error'] === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    if ($file['error'] === UPLOAD_ERR_INI_SIZE ||
        $file['error'] === UPLOAD_ERR_FORM_SIZE) {
        json_out(['error' => 'Photo exceeds the allowed upload size'], 413);
    }

    if ($file['error'] !== UPLOAD_ERR_OK) {
        json_out(['error' => 'Photo upload failed'], 422);
    }

    $max_size = 5 * 1024 * 1024;

    if (!isset($file['size']) || $file['size'] > $max_size) {
        json_out(['error' => 'Photo must not exceed 5 MB'], 413);
    }

    if (!isset($file['tmp_name']) ||
        !is_uploaded_file($file['tmp_name'])) {
        json_out(['error' => 'Invalid uploaded photo'], 422);
    }

    $finfo = finfo_open(FILEINFO_MIME_TYPE);

    if ($finfo === false) {
        json_out(['error' => 'Unable to validate photo type'], 500);
    }

    $mime = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);

    $allowed_types = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp'
    ];

    if (!isset($allowed_types[$mime])) {
        json_out([
            'error' => 'Only JPEG, PNG, and WebP photos are allowed'
        ], 422);
    }

    if (@getimagesize($file['tmp_name']) === false) {
        json_out(['error' => 'Uploaded file is not a valid image'], 422);
    }

    $upload_dir = __DIR__ . '/../uploads/concerns';

    if (!is_dir($upload_dir) || !is_writable($upload_dir)) {
        json_out(['error' => 'Photo upload directory is unavailable'], 500);
    }

    try {
        $filename = bin2hex(random_bytes(16)) . '.' . $allowed_types[$mime];
    } catch (Throwable $e) {
        json_out(['error' => 'Unable to prepare photo upload'], 500);
    }

    $destination = $upload_dir . '/' . $filename;

    if (!move_uploaded_file($file['tmp_name'], $destination)) {
        json_out(['error' => 'Unable to save uploaded photo'], 500);
    }

    return 'uploads/concerns/' . $filename;
}

/**
 * Remove a photo belonging to the concerns upload directory.
 */
function remove_concern_photo(?string $photo_path): void
{
    if ($photo_path === null || $photo_path === '') {
        return;
    }

    $prefix = 'uploads/concerns/';

    if (strpos($photo_path, $prefix) !== 0) {
        return;
    }

    $filename = substr($photo_path, strlen($prefix));

    if ($filename === '' || basename($filename) !== $filename) {
        return;
    }

    $file = __DIR__ . '/../uploads/concerns/' . $filename;

    if (is_file($file)) {
        unlink($file);
    }
}

/**
 * Validate the fields shared by "create" and "edit".
 * Sends a 422 response and stops if anything is invalid.
 */
function read_concern_fields(array $data): array
{
    $category_id = filter_var($data['category_id'] ?? null, FILTER_VALIDATE_INT);
    $title = trim((string)($data['title'] ?? ''));
    $description = trim((string)($data['description'] ?? ''));
    $latitude = $data['latitude'] ?? null;
    $longitude = $data['longitude'] ?? null;

    if (!$category_id || $category_id < 1) {
        json_out(['error' => 'A valid category ID is required'], 422);
    }

    if ($title === '' || mb_strlen($title) > 200) {
        json_out(['error' => 'Title is required (maximum 200 characters)'], 422);
    }

    if ($description === '') {
        json_out(['error' => 'Description is required'], 422);
    }

    if (
        !is_numeric($latitude) || !is_numeric($longitude) ||
        (float)$latitude < -90 || (float)$latitude > 90 ||
        (float)$longitude < -180 || (float)$longitude > 180
    ) {
        json_out(['error' => 'Valid latitude and longitude are required'], 422);
    }

    $category_stmt = db()->prepare(
        'SELECT id FROM categories WHERE id = ? AND is_active = 1'
    );
    $category_stmt->execute([$category_id]);

    if (!$category_stmt->fetch()) {
        json_out(['error' => 'Category not found or inactive'], 422);
    }

    return [$category_id, $title, $description, (float)$latitude, (float)$longitude];
}

/**
 * Resident creates a new concern.
 */
function create_concern(array $user, array $data): void
{
    [$category_id, $title, $description, $latitude, $longitude] =
        read_concern_fields($data);

    $photo_path = receive_concern_photo();
    $pdo = db();

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            'INSERT INTO concerns
             (resident_id, category_id, title, description,
              photo_path, latitude, longitude)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );

        $stmt->execute([
            $user['id'], $category_id, $title, $description,
            $photo_path, $latitude, $longitude
        ]);

        $concern_id = (int)$pdo->lastInsertId();

        // First entry of the status history.
        $history = $pdo->prepare(
            'INSERT INTO status_updates
             (concern_id, updated_by, old_status, new_status, remarks)
             VALUES (?, ?, NULL, ?, ?)'
        );

        $history->execute([
            $concern_id, $user['id'], 'received', 'Concern submitted by resident.'
        ]);

        $pdo->commit();

    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        remove_concern_photo($photo_path);
        throw $e;
    }

    json_out([
        'message' => 'Concern submitted successfully',
        'concern_id' => $concern_id,
        'status' => 'received',
        'photo_path' => $photo_path
    ], 201);
}

/**
 * Resident edits their own concern while it is still "received".
 */
function edit_concern(array $user, array $data, int $id): void
{
    if ($user['role'] !== 'resident') {
        json_out(['error' => 'Only residents can edit concern details'], 403);
    }

    [$category_id, $title, $description, $latitude, $longitude] =
        read_concern_fields($data);

    $pdo = db();
    $new_photo_path = null;

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT * FROM concerns WHERE id = ? FOR UPDATE');
        $stmt->execute([$id]);
        $concern = $stmt->fetch();

        if (!$concern) {
            $pdo->rollBack();
            json_out(['error' => 'Concern not found'], 404);
        }

        if (!rule_can_edit_concern($user, $concern)) {
            $pdo->rollBack();
            json_out([
                'error' => 'You can only edit your own concerns while their status is received'
            ], 403);
        }

        $new_photo_path = receive_concern_photo();
        $photo_path = $new_photo_path ?? $concern['photo_path'];

        $update = $pdo->prepare(
            'UPDATE concerns
             SET category_id = ?, title = ?, description = ?,
                 latitude = ?, longitude = ?, photo_path = ?
             WHERE id = ?'
        );

        $update->execute([
            $category_id, $title, $description,
            $latitude, $longitude, $photo_path, $id
        ]);

        $pdo->commit();

        if ($new_photo_path !== null && $concern['photo_path'] !== $new_photo_path) {
            remove_concern_photo($concern['photo_path']);
        }

        json_out([
            'message' => 'Concern updated successfully',
            'concern_id' => $id,
            'photo_path' => $photo_path
        ]);

    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        remove_concern_photo($new_photo_path);
        throw $e;
    }
}

/**
 * Admin assigns a concern to a staff member.
 */
function assign_concern(array $user, array $data, int $id): void
{
    if (!rule_can_assign_concern($user)) {
        json_out(['error' => 'Only admins can assign concerns'], 403);
    }

    $staff_id = filter_var($data['staff_id'] ?? null, FILTER_VALIDATE_INT);

    if (!$staff_id || $staff_id < 1) {
        json_out(['error' => 'A valid staff ID is required'], 422);
    }

    $pdo = db();

    $staff_stmt = $pdo->prepare(
        "SELECT id FROM users WHERE id = ? AND role = 'staff' LIMIT 1"
    );
    $staff_stmt->execute([$staff_id]);

    if (!$staff_stmt->fetch()) {
        json_out(['error' => 'Staff account not found'], 404);
    }

    $check = $pdo->prepare('SELECT id FROM concerns WHERE id = ? LIMIT 1');
    $check->execute([$id]);

    if (!$check->fetch()) {
        json_out(['error' => 'Concern not found'], 404);
    }

    $update = $pdo->prepare('UPDATE concerns SET assigned_staff_id = ? WHERE id = ?');
    $update->execute([$staff_id, $id]);

    json_out(['message' => 'Concern assigned successfully']);
}

/**
 * Assigned staff (or admin) updates the status and writes a review.
 */
function update_concern_status(array $user, array $data, int $id): void
{
    $pdo = db();

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT * FROM concerns WHERE id = ? FOR UPDATE');
        $stmt->execute([$id]);
        $concern = $stmt->fetch();

        if (!$concern) {
            $pdo->rollBack();
            json_out(['error' => 'Concern not found'], 404);
        }

        if (!rule_can_update_status($user, $concern)) {
            $pdo->rollBack();
            json_out(['error' => 'You cannot update this concern status'], 403);
        }

        $new_status = (string)($data['status'] ?? '');
        $remarks = trim((string)($data['remarks'] ?? ''));

        if (!rule_valid_status($new_status)) {
            $pdo->rollBack();
            json_out(['error' => 'Invalid concern status'], 422);
        }

        $old_status = $concern['status'];

        if ($old_status === $new_status) {
            $pdo->rollBack();
            json_out(['error' => 'Concern already has this status'], 409);
        }

        // Staff cannot re-open a resolved concern.
        if ($user['role'] === 'staff' && $old_status === 'resolved') {
            $pdo->rollBack();
            json_out(['error' => 'A resolved concern cannot be changed by staff'], 409);
        }

        // A review is required to close a concern.
        if ($new_status === 'resolved' && $remarks === '') {
            $pdo->rollBack();
            json_out([
                'error' => 'Please write a review of the work done before marking the concern as resolved'
            ], 422);
        }

        if (mb_strlen($remarks) > 2000) {
            $pdo->rollBack();
            json_out(['error' => 'The review must not exceed 2000 characters'], 422);
        }

        $update = $pdo->prepare(
            "UPDATE concerns
             SET status = ?,
                 resolved_at = CASE WHEN ? = 'resolved' THEN CURRENT_TIMESTAMP ELSE NULL END
             WHERE id = ?"
        );
        $update->execute([$new_status, $new_status, $id]);

        $history = $pdo->prepare(
            'INSERT INTO status_updates
             (concern_id, updated_by, old_status, new_status, remarks)
             VALUES (?, ?, ?, ?, ?)'
        );
        $history->execute([
            $id, $user['id'], $old_status, $new_status,
            $remarks !== '' ? $remarks : null
        ]);

        $labels = [
            'received' => 'Received',
            'in_progress' => 'In progress',
            'resolved' => 'Resolved'
        ];

        $message = 'Your concern "' . $concern['title'] . '" changed from '
                 . $labels[$old_status] . ' to ' . $labels[$new_status] . '.';

        if ($remarks !== '') {
            $message .= ' Staff review: ' . $remarks;
        }

        $notification = $pdo->prepare(
            'INSERT INTO notifications (user_id, concern_id, message)
             VALUES (?, ?, ?)'
        );
        $notification->execute([$concern['resident_id'], $id, $message]);

        $pdo->commit();

        json_out([
            'message' => 'Concern status updated successfully',
            'old_status' => $old_status,
            'new_status' => $new_status
        ]);

    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

$method = $_SERVER['REQUEST_METHOD'];
$user = require_login();

switch ($method) {

    // GET: View concerns according to the user's role.
    case 'GET':

        $select = 'SELECT concerns.*,
                          categories.name AS category_name,
                          residents.full_name AS resident_name,
                          staff.full_name AS assigned_staff_name
                   FROM concerns
                   JOIN categories ON categories.id = concerns.category_id
                   JOIN users AS residents ON residents.id = concerns.resident_id
                   LEFT JOIN users AS staff ON staff.id = concerns.assigned_staff_id';

        if ($user['role'] === 'admin') {

            $stmt = db()->query($select . ' ORDER BY concerns.created_at DESC, concerns.id DESC');

        } elseif ($user['role'] === 'resident') {

            $stmt = db()->prepare(
                $select . ' WHERE concerns.resident_id = ?
                            ORDER BY concerns.created_at DESC, concerns.id DESC'
            );
            $stmt->execute([$user['id']]);

        } elseif ($user['role'] === 'staff') {

            $stmt = db()->prepare(
                $select . ' WHERE concerns.assigned_staff_id = ?
                            ORDER BY concerns.created_at DESC, concerns.id DESC'
            );
            $stmt->execute([$user['id']]);

        } else {
            json_out(['error' => 'You do not have permission to view concerns'], 403);
        }

        json_out(['concerns' => $stmt->fetchAll()]);

        break;


    // POST: Residents submit new concerns (and edit them, see below).
    case 'POST':

        require_role(['resident']);

        $content_type = $_SERVER['CONTENT_TYPE'] ?? '';
        $data = stripos($content_type, 'multipart/form-data') === 0
            ? $_POST
            : json_in();

        // Editing is sent as a POST with action=edit. PHP only fills
        // $_POST and $_FILES for POST requests, so this works on every PHP version.
        if (($data['action'] ?? '') === 'edit') {
            $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);

            if (!$id || $id < 1) {
                json_out(['error' => 'A valid concern ID is required'], 422);
            }

            edit_concern($user, $data, $id);
        }

        create_concern($user, $data);

        break;


    // PUT: Assign staff, update status (JSON), or edit (PHP 8.4+ multipart).
    case 'PUT':

        $content_type = $_SERVER['CONTENT_TYPE'] ?? '';

        if (stripos($content_type, 'multipart/form-data') === 0) {

            if (!function_exists('request_parse_body')) {
                json_out([
                    'error' => 'Use POST with action=edit to edit a concern with a photo'
                ], 415);
            }

            try {
                [$data, $_FILES] = request_parse_body();
            } catch (Throwable $e) {
                json_out(['error' => 'Invalid multipart request body'], 422);
            }

        } else {
            $data = json_in();
        }

        $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);

        if (!$id || $id < 1) {
            json_out(['error' => 'A valid concern ID is required'], 422);
        }

        $action = $data['action'] ?? '';

        if ($action === 'edit') {
            edit_concern($user, $data, $id);
        }

        if ($action === 'assign') {
            assign_concern($user, $data, $id);
        }

        if ($action === 'status') {
            update_concern_status($user, $data, $id);
        }

        json_out(['error' => 'Invalid action. Use edit, assign, or status'], 422);

        break;


    // DELETE: Admins delete a resolved concern.
    case 'DELETE':

        require_role(['admin']);

        $data = json_in();
        $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);

        if (!$id || $id < 1) {
            json_out(['error' => 'A valid concern ID is required'], 422);
        }

        $pdo = db();

        try {
            $pdo->beginTransaction();

            $stmt = $pdo->prepare(
                'SELECT id, status, photo_path FROM concerns WHERE id = ? FOR UPDATE'
            );
            $stmt->execute([$id]);
            $concern = $stmt->fetch();

            if (!$concern) {
                $pdo->rollBack();
                json_out(['error' => 'Concern not found'], 404);
            }

            // Business rule: only finished work can be removed.
            if ($concern['status'] !== 'resolved') {
                $pdo->rollBack();
                json_out(['error' => 'Only resolved concerns can be deleted'], 409);
            }

            // status_updates and notifications are removed by ON DELETE CASCADE.
            $delete = $pdo->prepare('DELETE FROM concerns WHERE id = ?');
            $delete->execute([$id]);

            $pdo->commit();

            // Remove the photo file only after the database delete succeeded.
            remove_concern_photo($concern['photo_path']);

            json_out(['message' => 'Concern deleted successfully']);

        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        break;


    default:

        json_out(['error' => 'Method not allowed'], 405);
}
