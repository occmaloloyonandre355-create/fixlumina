<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

// Only allow GET requests.
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

// Check the current login session.
$user = auth_user();

if ($user === null) {
    json_out([
        'error' => 'Authentication required'
    ], 401);
}

// Return the logged-in user's information.
json_out([
    'message' => 'User authenticated',
    'user' => $user
]);
