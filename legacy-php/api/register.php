<?php

require __DIR__ . '/_db.php';

// Allow POST requests only.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out(['error' => 'Method not allowed'], 405);
}

// Read registration information.
$data = json_in();

$full_name = trim((string)($data['full_name'] ?? ''));
$email = strtolower(trim((string)($data['email'] ?? '')));
$password = (string)($data['password'] ?? '');

// Validate full name.
if ($full_name === '' || mb_strlen($full_name) > 150) {
    json_out([
        'error' => 'Full name is required (maximum 150 characters)'
    ], 422);
}

// Validate email.
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) {
    json_out([
        'error' => 'Please provide a valid email address'
    ], 422);
}

// Validate password.
if (strlen($password) < 8) {
    json_out([
        'error' => 'Password must be at least 8 characters'
    ], 422);
}

// Hash password before saving.
$password_hash = password_hash($password, PASSWORD_DEFAULT);

// Create resident account.
try {
    $stmt = db()->prepare(
        'INSERT INTO users (full_name, email, password_hash, role)
         VALUES (?, ?, ?, ?)'
    );

    $stmt->execute([
        $full_name,
        $email,
        $password_hash,
        'resident'
    ]);

    json_out([
        'message' => 'Registration successful'
    ], 201);

} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        json_out([
            'error' => 'This email address is already registered'
        ], 409);
    }

    throw $e;
}
