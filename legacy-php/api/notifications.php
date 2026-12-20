<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

$user = require_login();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

if ($user['role'] !== 'resident') {
    json_out([
        'error' => 'Only residents can view their notifications'
    ], 403);
}

$stmt = db()->prepare(
    'SELECT
        id,
        user_id,
        concern_id,
        message,
        is_read,
        created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC'
);

$stmt->execute([$user['id']]);

$notifications = $stmt->fetchAll();

json_out([
    'notifications' => $notifications,
    'total' => count($notifications)
]);
