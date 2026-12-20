
-- ============================================
-- FIXLUMINA DATABASE
-- Community Concern Reporting System
-- ============================================

-- Drop existing tables in dependency order.
-- This allows the script to be imported again.

DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS status_updates;
DROP TABLE IF EXISTS concerns;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS notes;


-- ============================================
-- 1. USERS TABLE
-- Stores residents, staff, and administrators.
-- ============================================

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,

    role ENUM(
        'resident',
        'staff',
        'admin'
    ) NOT NULL DEFAULT 'resident',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ============================================
-- 2. CATEGORIES TABLE
-- Stores types of community concerns.
-- ============================================

CREATE TABLE categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ============================================
-- 3. CONCERNS TABLE
-- Stores reports submitted by residents.
-- ============================================

CREATE TABLE concerns (
    id INT AUTO_INCREMENT PRIMARY KEY,

    resident_id INT NOT NULL,
    category_id INT NOT NULL,
    assigned_staff_id INT NULL,

    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    photo_path VARCHAR(255) NULL,

    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,

    status ENUM(
        'received',
        'in_progress',
        'resolved'
    ) NOT NULL DEFAULT 'received',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL DEFAULT NULL,

    CONSTRAINT fk_concerns_resident
        FOREIGN KEY (resident_id)
        REFERENCES users(id),

    CONSTRAINT fk_concerns_category
        FOREIGN KEY (category_id)
        REFERENCES categories(id),

    CONSTRAINT fk_concerns_staff
        FOREIGN KEY (assigned_staff_id)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_concerns_status (status),
    INDEX idx_concerns_resident (resident_id),
    INDEX idx_concerns_category (category_id),
    INDEX idx_concerns_staff (assigned_staff_id)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ============================================
-- 4. STATUS UPDATES TABLE
-- Records the history of concern status changes.
-- ============================================

CREATE TABLE status_updates (
    id INT AUTO_INCREMENT PRIMARY KEY,

    concern_id INT NOT NULL,
    updated_by INT NOT NULL,

    old_status ENUM(
        'received',
        'in_progress',
        'resolved'
    ) NULL,

    new_status ENUM(
        'received',
        'in_progress',
        'resolved'
    ) NOT NULL,

    remarks TEXT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_updates_concern
        FOREIGN KEY (concern_id)
        REFERENCES concerns(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_updates_user
        FOREIGN KEY (updated_by)
        REFERENCES users(id),

    INDEX idx_updates_concern (concern_id)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ============================================
-- 5. NOTIFICATIONS TABLE
-- Stores notifications sent to residents.
-- ============================================

CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,

    user_id INT NOT NULL,
    concern_id INT NULL,

    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_notifications_concern
        FOREIGN KEY (concern_id)
        REFERENCES concerns(id)
        ON DELETE CASCADE,

    INDEX idx_notifications_user (user_id)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ============================================
-- SAMPLE DATA
-- Initial concern categories.
-- ============================================

INSERT INTO categories (name, description) VALUES
('Streetlight', 'Broken or malfunctioning streetlights'),
('Road Damage', 'Potholes and damaged roads'),
('Drainage', 'Clogged drainage and water obstruction'),
('Other', 'Other community-related concerns');

-- END OF FIXLUMINA DATABASE

-- ============================================
-- DEMO ACCOUNTS
-- For instructor testing only.
-- Passwords are stored as secure hashes.
-- ============================================

INSERT INTO users (full_name, email, password_hash, role) VALUES
(
    'FixLumina Demo Resident',
    'demo.resident@fixlumina.test',
    '$2y$12$JbT2NhYxVL2.h5cG4eOJXuQ7BgzAB/ygSGSePPxlmzeoBSTwH6oqG',
    'resident'
),
(
    'FixLumina Demo Staff',
    'demo.staff@fixlumina.test',
    '$2y$12$WRRmvMAmMSOcoQTY3Y8O5uWP6UjbSzO3PKD7wsdeSWfv97I2tlvAW',
    'staff'
),
(
    'FixLumina Demo Admin',
    'demo.admin@fixlumina.test',
    '$2y$12$TKm8Y0hVhqd8Cf2GXqHlZez4NhH0KpBrAiLRt6SJCt3jaEJp1EP0W',
    'admin'
)
ON DUPLICATE KEY UPDATE
    full_name = VALUES(full_name),
    password_hash = VALUES(password_hash),
    role = VALUES(role);

-- END OF DEMO ACCOUNTS


-- ============================================
-- SAMPLE CONCERNS
-- Sample data only, so the dashboards and the map are not empty.
-- Every concern belongs to the demo resident.
-- ============================================

SET @demo_resident = (SELECT id FROM users WHERE email = 'demo.resident@fixlumina.test');
SET @demo_staff    = (SELECT id FROM users WHERE email = 'demo.staff@fixlumina.test');
SET @cat_light     = (SELECT id FROM categories WHERE name = 'Streetlight');
SET @cat_road      = (SELECT id FROM categories WHERE name = 'Road Damage');
SET @cat_drain     = (SELECT id FROM categories WHERE name = 'Drainage');

-- 1. Received and not yet assigned (the admin can assign it).
INSERT INTO concerns
    (resident_id, category_id, assigned_staff_id, title, description,
     latitude, longitude, status, created_at)
VALUES
    (@demo_resident, @cat_light, NULL,
     'Broken streetlight near the barangay hall',
     'The streetlight in front of the barangay hall has been off for a week. The street is very dark at night.',
     8.4551000, 124.6322000, 'received', NOW() - INTERVAL 1 DAY);

INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks)
VALUES (LAST_INSERT_ID(), @demo_resident, NULL, 'received', 'Concern submitted by resident.');

-- 2. In progress and assigned to the demo staff.
INSERT INTO concerns
    (resident_id, category_id, assigned_staff_id, title, description,
     latitude, longitude, status, created_at)
VALUES
    (@demo_resident, @cat_road, @demo_staff,
     'Large pothole on the main road',
     'A deep pothole near the public market is damaging tricycle wheels.',
     8.4530000, 124.6301000, 'in_progress', NOW() - INTERVAL 3 DAY);

SET @concern_2 = LAST_INSERT_ID();

INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks, created_at)
VALUES
    (@concern_2, @demo_resident, NULL, 'received', 'Concern submitted by resident.', NOW() - INTERVAL 3 DAY),
    (@concern_2, @demo_staff, 'received', 'in_progress', 'Crew scheduled to patch the road this week.', NOW() - INTERVAL 2 DAY);

-- 3. Resolved, with the staff review (the admin can delete it).
INSERT INTO concerns
    (resident_id, category_id, assigned_staff_id, title, description,
     latitude, longitude, status, created_at, resolved_at)
VALUES
    (@demo_resident, @cat_drain, @demo_staff,
     'Clogged drainage beside the plaza',
     'Rainwater pools beside the plaza because the drain is blocked with garbage.',
     8.4562000, 124.6340000, 'resolved', NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 4 DAY);

SET @concern_3 = LAST_INSERT_ID();

INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks, created_at)
VALUES
    (@concern_3, @demo_resident, NULL, 'received', 'Concern submitted by resident.', NOW() - INTERVAL 6 DAY),
    (@concern_3, @demo_staff, 'received', 'in_progress', 'Inspection done. Cleaning crew requested.', NOW() - INTERVAL 5 DAY),
    (@concern_3, @demo_staff, 'in_progress', 'resolved', 'Drain cleared of debris and flow tested. Water now drains normally.', NOW() - INTERVAL 4 DAY);

INSERT INTO notifications (user_id, concern_id, message, created_at)
VALUES
    (@demo_resident, @concern_3,
     'Your concern "Clogged drainage beside the plaza" changed from In progress to Resolved. Staff review: Drain cleared of debris and flow tested. Water now drains normally.',
     NOW() - INTERVAL 4 DAY);

-- END OF SAMPLE CONCERNS
