<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

$user = require_login();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

if ($user['role'] !== 'admin') {
    json_out([
        'error' => 'Only admins can view reports'
    ], 403);
}

// Get total number of concerns.
$total_stmt = db()->query(
    'SELECT COUNT(*) AS total
     FROM concerns'
);

$total = (int)$total_stmt->fetch()['total'];

// Get concern counts grouped by category.
$category_stmt = db()->query(
    'SELECT
        categories.id AS category_id,
        categories.name AS category_name,
        COUNT(concerns.id) AS total
     FROM categories
     LEFT JOIN concerns
        ON concerns.category_id = categories.id
     GROUP BY categories.id, categories.name
     ORDER BY categories.name ASC'
);

$by_category = $category_stmt->fetchAll();

// Get concern counts grouped by status.
$status_stmt = db()->query(
    'SELECT
        status,
        COUNT(*) AS total
     FROM concerns
     GROUP BY status
     ORDER BY status ASC'
);

$by_status = $status_stmt->fetchAll();

// Calculate average resolution time in hours.
$average_stmt = db()->query(
    'SELECT
        ROUND(
            AVG(
                TIMESTAMPDIFF(
                    HOUR,
                    created_at,
                    resolved_at
                )
            ),
            2
        ) AS average_resolution_hours
     FROM concerns
     WHERE status = "resolved"
       AND resolved_at IS NOT NULL'
);

$average = $average_stmt->fetch();

json_out([
    'total_concerns' => $total,
    'by_category' => $by_category,
    'by_status' => $by_status,
    'average_resolution_hours' =>
        $average['average_resolution_hours'] !== null
            ? (float)$average['average_resolution_hours']
            : null
]);
