<?php

require __DIR__ . '/_db.php';
require __DIR__ . '/_auth.php';

// Identify the HTTP request method.
$method = $_SERVER['REQUEST_METHOD'];

// Only allow logged-in users to access categories.
$user = require_login();

switch ($method) {

    // GET: View active categories. Admins can add ?all=1 to include inactive ones.
    case 'GET':

        if ($user['role'] === 'admin' && isset($_GET['all'])) {
            $stmt = db()->query(
                'SELECT categories.id, categories.name, categories.description,
                        categories.is_active,
                        (SELECT COUNT(*) FROM concerns
                         WHERE concerns.category_id = categories.id) AS concern_count
                 FROM categories
                 ORDER BY categories.is_active DESC, categories.name ASC'
            );
        } else {
            $stmt = db()->query(
                'SELECT id, name, description
                 FROM categories
                 WHERE is_active = 1
                 ORDER BY name ASC'
            );
        }

        json_out([
            'categories' => $stmt->fetchAll()
        ]);

        break;

    // POST: Add a category (admin only).
    case 'POST':

        require_role(['admin']);

        $data = json_in();

        $name = trim((string)($data['name'] ?? ''));
        $description = trim((string)($data['description'] ?? ''));

        if ($name === '' || mb_strlen($name) > 100) {
            json_out([
                'error' => 'Category name is required (maximum 100 characters)'
            ], 422);
        }

        try {
            $stmt = db()->prepare(
                'INSERT INTO categories (name, description)
                 VALUES (?, ?)'
            );

            $stmt->execute([
                $name,
                $description !== '' ? $description : null
            ]);

            json_out([
                'message' => 'Category created successfully',
                'id' => (int)db()->lastInsertId()
            ], 201);

        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                json_out([
                    'error' => 'This category already exists'
                ], 409);
            }

            throw $e;
        }

        break;

    // PUT: Update a category (admin only).
    case 'PUT':

        require_role(['admin']);

        $data = json_in();

        $id = filter_var(
            $data['id'] ?? null,
            FILTER_VALIDATE_INT
        );

        $name = trim((string)($data['name'] ?? ''));
        $description = trim((string)($data['description'] ?? ''));

        if (!$id || $id < 1) {
            json_out([
                'error' => 'A valid category ID is required'
            ], 422);
        }

        if ($name === '' || mb_strlen($name) > 100) {
            json_out([
                'error' => 'Category name is required (maximum 100 characters)'
            ], 422);
        }

        // Optional: restore (1) or hide (0) a category.
        $is_active = array_key_exists('is_active', $data)
            ? ((int)filter_var($data['is_active'], FILTER_VALIDATE_BOOLEAN))
            : null;

        try {
            $stmt = db()->prepare(
                'UPDATE categories
                 SET name = ?, description = ?, is_active = COALESCE(?, is_active)
                 WHERE id = ?'
            );

            $stmt->execute([
                $name,
                $description !== '' ? $description : null,
                $is_active,
                $id
            ]);

            if ($stmt->rowCount() === 0) {
                $check = db()->prepare(
                    'SELECT id FROM categories WHERE id = ?'
                );

                $check->execute([$id]);

                if (!$check->fetch()) {
                    json_out([
                        'error' => 'Category not found'
                    ], 404);
                }
            }

            json_out([
                'message' => 'Category updated successfully'
            ]);

        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                json_out([
                    'error' => 'This category name already exists'
                ], 409);
            }

            throw $e;
        }

        break;

    // DELETE: Deactivate a category (admin only).
    case 'DELETE':

        require_role(['admin']);

        $data = json_in();

        $id = filter_var(
            $data['id'] ?? null,
            FILTER_VALIDATE_INT
        );

        if (!$id || $id < 1) {
            json_out([
                'error' => 'A valid category ID is required'
            ], 422);
        }

        // Check whether the category exists.
        $check = db()->prepare(
            'SELECT id, is_active
             FROM categories
             WHERE id = ?
             LIMIT 1'
        );

        $check->execute([$id]);

        $category = $check->fetch();

        if (!$category) {
            json_out([
                'error' => 'Category not found'
            ], 404);
        }

        // Avoid updating an already inactive category.
        if (!(bool)$category['is_active']) {
            json_out([
                'message' => 'Category is already inactive'
            ]);
        }

        // Soft delete: preserve the category in the database.
        $stmt = db()->prepare(
            'UPDATE categories
             SET is_active = 0
             WHERE id = ?'
        );

        $stmt->execute([$id]);

        json_out([
            'message' => 'Category deactivated successfully'
        ]);

        break;

    // Reject unsupported methods.
    default:

        json_out([
            'error' => 'Method not allowed'
        ], 405);
}
