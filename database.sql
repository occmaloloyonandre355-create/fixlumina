-- ============================================
-- FIXLUMINA DATABASE (PostgreSQL)
-- Community Concern Reporting System
--
-- Run it with:  npm run db:setup
-- or paste it into the Neon / Vercel Postgres SQL editor.
-- Safe to run more than once: it drops and recreates every table.
-- (The original MySQL version is kept in legacy-php/database.mysql.sql)
-- ============================================

DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS concern_photos CASCADE;
DROP TABLE IF EXISTS status_updates CASCADE;
DROP TABLE IF EXISTS concerns CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS users CASCADE;


-- 1. USERS: residents, staff and administrators.
CREATE TABLE users (
    id            INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name     VARCHAR(150) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          TEXT NOT NULL DEFAULT 'resident'
                  CHECK (role IN ('resident', 'staff', 'admin')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 2. CATEGORIES: types of community concerns (soft-deleted with is_active).
CREATE TABLE categories (
    id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 3. CONCERNS: reports submitted by residents.
CREATE TABLE concerns (
    id                INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    resident_id       INT NOT NULL REFERENCES users(id),
    category_id       INT NOT NULL REFERENCES categories(id),
    assigned_staff_id INT NULL REFERENCES users(id) ON DELETE SET NULL,

    title       VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,

    latitude    DECIMAL(10,7) NOT NULL,
    longitude   DECIMAL(10,7) NOT NULL,

    status      TEXT NOT NULL DEFAULT 'received'
                CHECK (status IN ('received', 'in_progress', 'resolved')),

    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_concerns_status   ON concerns (status);
CREATE INDEX idx_concerns_resident ON concerns (resident_id);
CREATE INDEX idx_concerns_category ON concerns (category_id);
CREATE INDEX idx_concerns_staff    ON concerns (assigned_staff_id);


-- 4. CONCERN PHOTOS: one optional photo per concern.
-- Vercel functions have no permanent disk, so the (compressed) photo is stored in the database.
CREATE TABLE concern_photos (
    concern_id INT PRIMARY KEY REFERENCES concerns(id) ON DELETE CASCADE,
    mime       VARCHAR(50) NOT NULL,
    data       BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 5. STATUS UPDATES: history of concern status changes.
CREATE TABLE status_updates (
    id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    concern_id INT NOT NULL REFERENCES concerns(id) ON DELETE CASCADE,
    updated_by INT NOT NULL REFERENCES users(id),

    old_status TEXT NULL CHECK (old_status IN ('received', 'in_progress', 'resolved')),
    new_status TEXT NOT NULL CHECK (new_status IN ('received', 'in_progress', 'resolved')),

    remarks    TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_updates_concern ON status_updates (concern_id);


-- 6. NOTIFICATIONS: messages sent to residents when a status changes.
CREATE TABLE notifications (
    id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    concern_id INT NULL REFERENCES concerns(id) ON DELETE CASCADE,

    message    TEXT NOT NULL,
    is_read    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user ON notifications (user_id);


-- ============================================
-- SAMPLE DATA
-- ============================================

INSERT INTO categories (name, description) VALUES
('Streetlight', 'Broken or malfunctioning streetlights'),
('Road Damage', 'Potholes and damaged roads'),
('Drainage', 'Clogged drainage and water obstruction'),
('Other', 'Other community-related concerns');

-- Demo accounts (for instructor testing only). Passwords are stored as bcrypt hashes.
INSERT INTO users (full_name, email, password_hash, role) VALUES
('FixLumina Demo Resident', 'demo.resident@fixlumina.test',
 '$2y$12$JbT2NhYxVL2.h5cG4eOJXuQ7BgzAB/ygSGSePPxlmzeoBSTwH6oqG', 'resident'),
('FixLumina Demo Staff', 'demo.staff@fixlumina.test',
 '$2y$12$WRRmvMAmMSOcoQTY3Y8O5uWP6UjbSzO3PKD7wsdeSWfv97I2tlvAW', 'staff'),
('FixLumina Demo Admin', 'demo.admin@fixlumina.test',
 '$2y$12$TKm8Y0hVhqd8Cf2GXqHlZez4NhH0KpBrAiLRt6SJCt3jaEJp1EP0W', 'admin');

-- Three sample concerns so the dashboards and the map are not empty.
DO $$
DECLARE
    demo_resident INT := (SELECT id FROM users WHERE email = 'demo.resident@fixlumina.test');
    demo_staff    INT := (SELECT id FROM users WHERE email = 'demo.staff@fixlumina.test');
    cat_light     INT := (SELECT id FROM categories WHERE name = 'Streetlight');
    cat_road      INT := (SELECT id FROM categories WHERE name = 'Road Damage');
    cat_drain     INT := (SELECT id FROM categories WHERE name = 'Drainage');
    c1 INT;
    c2 INT;
    c3 INT;
BEGIN
    -- 1. Received and not yet assigned (the admin can assign it).
    INSERT INTO concerns (resident_id, category_id, assigned_staff_id, title, description,
                          latitude, longitude, status, created_at, updated_at)
    VALUES (demo_resident, cat_light, NULL,
            'Broken streetlight near the barangay hall',
            'The streetlight in front of the barangay hall has been off for a week. The street is very dark at night.',
            8.4551000, 124.6322000, 'received', now() - interval '1 day', now() - interval '1 day')
    RETURNING id INTO c1;

    INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks, created_at)
    VALUES (c1, demo_resident, NULL, 'received', 'Concern submitted by resident.', now() - interval '1 day');

    -- 2. In progress and assigned to the demo staff.
    INSERT INTO concerns (resident_id, category_id, assigned_staff_id, title, description,
                          latitude, longitude, status, created_at, updated_at)
    VALUES (demo_resident, cat_road, demo_staff,
            'Large pothole on the main road',
            'A deep pothole near the public market is damaging tricycle wheels.',
            8.4530000, 124.6301000, 'in_progress', now() - interval '3 days', now() - interval '2 days')
    RETURNING id INTO c2;

    INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks, created_at) VALUES
        (c2, demo_resident, NULL, 'received', 'Concern submitted by resident.', now() - interval '3 days'),
        (c2, demo_staff, 'received', 'in_progress', 'Crew scheduled to patch the road this week.', now() - interval '2 days');

    -- 3. Resolved, with the staff review (the admin can delete it).
    INSERT INTO concerns (resident_id, category_id, assigned_staff_id, title, description,
                          latitude, longitude, status, created_at, updated_at, resolved_at)
    VALUES (demo_resident, cat_drain, demo_staff,
            'Clogged drainage beside the plaza',
            'Rainwater pools beside the plaza because the drain is blocked with garbage.',
            8.4562000, 124.6340000, 'resolved', now() - interval '6 days', now() - interval '4 days', now() - interval '4 days')
    RETURNING id INTO c3;

    INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks, created_at) VALUES
        (c3, demo_resident, NULL, 'received', 'Concern submitted by resident.', now() - interval '6 days'),
        (c3, demo_staff, 'received', 'in_progress', 'Inspection done. Cleaning crew requested.', now() - interval '5 days'),
        (c3, demo_staff, 'in_progress', 'resolved', 'Drain cleared of debris and flow tested. Water now drains normally.', now() - interval '4 days');

    INSERT INTO notifications (user_id, concern_id, message, created_at)
    VALUES (demo_resident, c3,
            'Your concern "Clogged drainage beside the plaza" changed from In progress to Resolved. Staff review: Drain cleared of debris and flow tested. Water now drains normally.',
            now() - interval '4 days');
END $$;

-- END OF FIXLUMINA DATABASE
