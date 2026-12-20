<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

// Only allow POST requests.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

// Read login information.
$data = json_in();

$email = strtolower(trim((string)($data['email'] ?? '')));
$password = (string)($data['password'] ?? '');

// Validate required fields.
if ($email === '' || $password === '') {
    json_out([
        'error' => 'Email and password are required'
    ], 422);
}

// Find the account by email.
$stmt = db()->prepare(
    'SELECT id, full_name, email, password_hash, role
     FROM users
     WHERE email = ?
     LIMIT 1'
);

$stmt->execute([$email]);

$user = $stmt->fetch();

// Verify account and password.
if (!$user || !password_verify($password, $user['password_hash'])) {
    json_out([
        'error' => 'Invalid email or password'
    ], 401);
}

// Create the login session.
auth_login($user);

// Return account information without the password hash.
json_out([
    'message' => 'Login successful',
    'user' => [
        'id' => (int)$user['id'],
        'full_name' => $user['full_name'],
        'email' => $user['email'],
        'role' => $user['role']
    ]
]);
