<?php

// Check whether the API and database are working.
require __DIR__ . '/_db.php';

try {
    db()->query('SELECT 1');
    $database_status = 'ok';
} catch (Throwable $e) {
    error_log($e->getMessage());
    $database_status = 'error';
}

json_out([
    'api' => 'ok',
    'db' => $database_status,
    'php' => PHP_VERSION,
    'time' => date('c')
]);
