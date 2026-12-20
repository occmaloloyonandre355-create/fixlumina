<?php

// Authentication and session helpers for FixLumina.

// Start a secure PHP session.
function auth_start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $is_https = !empty($_SERVER['HTTPS']) &&
                $_SERVER['HTTPS'] !== 'off';

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $is_https,
        'httponly' => true,
        'samesite' => 'Lax'
    ]);

    session_start();
}

// Store the authenticated user's information.
function auth_login(array $user): void {
    auth_start_session();

    session_regenerate_id(true);

    $_SESSION['user'] = [
        'id' => (int)$user['id'],
        'full_name' => $user['full_name'],
        'email' => $user['email'],
        'role' => $user['role']
    ];
}

// Get the currently logged-in user.
function auth_user(): ?array {
    auth_start_session();

    if (!isset($_SESSION['user'])) {
        return null;
    }

    return $_SESSION['user'];
}

// Require a logged-in user.
function require_login(): array {
    $user = auth_user();

    if ($user === null) {
        json_out([
            'error' => 'Authentication required'
        ], 401);
    }

    return $user;
}

// Require a specific user role.
function require_role(array $allowed_roles): array {
    $user = require_login();

    if (!in_array($user['role'], $allowed_roles, true)) {
        json_out([
            'error' => 'You do not have permission to perform this action'
        ], 403);
    }

    return $user;
}

// Log out the current user.
function auth_logout(): void {
    auth_start_session();

    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            [
                'expires' => time() - 42000,
                'path' => $params['path'],
                'domain' => $params['domain'],
                'secure' => $params['secure'],
                'httponly' => $params['httponly'],
                'samesite' => $params['samesite']
            ]
        );
    }

    session_destroy();
}
