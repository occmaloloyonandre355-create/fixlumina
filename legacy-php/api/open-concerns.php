<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

$user = require_login();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

// Retrieve unresolved concerns, limited to what this user may see:
// admins see every open concern, residents only their own,
// staff only the concerns assigned to them.
$sql = 'SELECT
            concerns.id,
            concerns.title,
            concerns.description,
            concerns.photo_path,
            concerns.latitude,
            concerns.longitude,
            concerns.status,
            concerns.created_at,
            categories.name AS category_name
        FROM concerns
        JOIN categories
            ON categories.id = concerns.category_id
        WHERE concerns.status IN (?, ?)';

$params = ['received', 'in_progress'];

if ($user['role'] === 'resident') {
    $sql .= ' AND concerns.resident_id = ?';
    $params[] = $user['id'];
} elseif ($user['role'] === 'staff') {
    $sql .= ' AND concerns.assigned_staff_id = ?';
    $params[] = $user['id'];
} elseif ($user['role'] !== 'admin') {
    json_out(['error' => 'You do not have permission to view concerns'], 403);
}

$sql .= ' ORDER BY concerns.created_at DESC';

$stmt = db()->prepare($sql);
$stmt->execute($params);

$concerns = $stmt->fetchAll();

json_out([
    'concerns' => $concerns,
    'total' => count($concerns)
]);
