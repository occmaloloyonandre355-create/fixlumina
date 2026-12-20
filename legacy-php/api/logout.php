<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

// Only allow POST requests.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

// Check whether a user is logged in.
require_login();

// Destroy the current session.
auth_logout();

// Confirm logout.
json_out([
    'message' => 'Logout successful'
]);
