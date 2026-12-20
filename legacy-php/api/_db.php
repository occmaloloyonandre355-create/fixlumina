<?php

// Shared helpers for every API endpoint.

// Load database settings.
function load_config(): array {
    $server = __DIR__ . '/../../config.php';

    if (is_file($server)) {
        return require $server;
    }

    $local = __DIR__ . '/config.local.php';

    if (is_file($local)) {
        return require $local;
    }

    json_out([
        'error' => 'No database config. Copy api/config.local.example.php to api/config.local.php'
    ], 500);
}

// Connect to the database.
function db(): PDO {
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $c = load_config();

    $pdo = new PDO(
        "mysql:host={$c['db_host']};dbname={$c['db_name']};charset=utf8mb4",
        $c['db_user'],
        $c['db_pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]
    );

    return $pdo;
}

// Send a JSON response and stop execution.
function json_out($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');

    echo json_encode($data);
    exit;
}

// Read JSON request data.
function json_in(): array {
    $data = json_decode(
        file_get_contents('php://input') ?: '',
        true
    );

    return is_array($data) ? $data : [];
}

// Handle unexpected errors without exposing technical details.
set_exception_handler(function (Throwable $e) {
    error_log(
        $e->getMessage() . ' in ' .
        $e->getFile() . ':' . $e->getLine()
    );

    json_out([
        'error' => 'Server error'
    ], 500);
});
