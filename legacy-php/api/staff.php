<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

// Only authenticated administrators may view the staff directory.
$user = require_login();
require_role(['admin']);

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out(['error' => 'Method not allowed'], 405);
}

$stmt = db()->query(
    "SELECT id, full_name
     FROM users
     WHERE role = 'staff'
     ORDER BY full_name ASC"
);

json_out([
    'staff' => $stmt->fetchAll()
]);
