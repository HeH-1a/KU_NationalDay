-- =============================================================================
-- KU National Day System — database schema (Phase 2)
--
-- Works on MySQL 8.0.16+ and MariaDB 10.4+ (InnoDB, utf8mb4). Every connection must use strict
-- SQL mode (KUND_SQL_MODE in server/config.php) so values that break a rule are refused.
-- Run it ONLY through server/install.php: the installer creates the database named in .env,
-- refuses to run when that database already has tables, and then creates the first
-- administrator. This file never drops, empties or changes existing data.
--
-- Rules built into the tables:
--  * A Guest ID is permanent and never reused (guests.id AUTO_INCREMENT from 1001; a deleted
--    guest's number is not given out again). It belongs to no event year.
--  * Everything a guest does in one year is a participation row: UNIQUE (guest_id, event_year).
--  * Exactly one active event year (event_years.active_key is UNIQUE and NULL when inactive).
--  * A guest with any history can't be deleted (foreign keys RESTRICT); staff deactivate instead.
--  * Programme activities and announcements are shared across years (no event_year column).
--  * A prize is free text (winners.prize).
--  * A guest photo always points to the uploader's own photo consent (checked by the server too).
-- =============================================================================

SET NAMES utf8mb4;

-- -----------------------------------------------------------------------------
-- Event years: one row per National Day. The active year decides where new records go.
-- -----------------------------------------------------------------------------
CREATE TABLE event_years (
  year          SMALLINT UNSIGNED NOT NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 0,
  active_key    TINYINT GENERATED ALWAYS AS (IF(is_active = 1, 1, NULL)) STORED,
  max_games     TINYINT UNSIGNED NOT NULL DEFAULT 6,
  wins_needed   TINYINT UNSIGNED NOT NULL DEFAULT 4,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (year),
  UNIQUE KEY uq_event_years_one_active (active_key),
  CONSTRAINT ck_event_years_year  CHECK (year BETWEEN 2000 AND 2100),
  CONSTRAINT ck_event_years_games CHECK (max_games BETWEEN 1 AND 50 AND wins_needed BETWEEN 1 AND max_games)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Staff accounts. Two roles: admin (everything) and itdesk (every section except
-- Event content and System). Passwords: password_hash() (Argon2id). Sign-in locks for
-- 1 minute after 5 failed attempts (failed_attempts / locked_until).
-- -----------------------------------------------------------------------------
CREATE TABLE staff (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(120) NOT NULL,
  username         VARCHAR(60)  NOT NULL,
  role             ENUM('admin','itdesk') NOT NULL DEFAULT 'itdesk',
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  password_hash    VARCHAR(255) NOT NULL,
  failed_attempts  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until     DATETIME NULL,
  password_changed_at DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Guests: permanent Guest IDs (shown as "G-" + id). A family member points to the
-- account holder (one level only; checked by the server) and signs in through them.
-- -----------------------------------------------------------------------------
CREATE TABLE guests (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name                  VARCHAR(150) NOT NULL,
  category              ENUM('student','visitor','graduate','staff') NOT NULL,
  phone                 VARCHAR(30)  NULL,
  email                 VARCHAR(190) NULL,
  notes                 VARCHAR(300) NULL,
  parent_id             INT UNSIGNED NULL,
  source                ENUM('online','reception','admin') NOT NULL,
  is_active             TINYINT(1) NOT NULL DEFAULT 1,
  password_hash         VARCHAR(255) NULL,
  must_change_password  TINYINT(1) NOT NULL DEFAULT 0,
  created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guests_email (email),
  KEY ix_guests_phone (phone),
  KEY ix_guests_name (name),
  KEY ix_guests_parent (parent_id),
  CONSTRAINT fk_guests_parent FOREIGN KEY (parent_id) REFERENCES guests (id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=1001 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Years attended that were added by an administrator (for example, years before this system).
-- Years with a check-in come from participation. Not linked to event_years on purpose.
CREATE TABLE guest_attendance (
  guest_id   INT UNSIGNED NOT NULL,
  year       SMALLINT UNSIGNED NOT NULL,
  added_by   INT UNSIGNED NULL,
  added_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (guest_id, year),
  CONSTRAINT ck_guest_attendance_year CHECK (year BETWEEN 2000 AND 2100),
  CONSTRAINT fk_guest_attendance_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_guest_attendance_staff FOREIGN KEY (added_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Participation: what a guest did in one event year (check-in, game totals, award).
-- -----------------------------------------------------------------------------
CREATE TABLE participation (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  guest_id            INT UNSIGNED NOT NULL,
  event_year          SMALLINT UNSIGNED NOT NULL,
  checked_in_at       DATETIME NULL,
  checked_in_by       INT UNSIGNED NULL,
  games_played        TINYINT UNSIGNED NOT NULL DEFAULT 0,
  games_won           TINYINT UNSIGNED NOT NULL DEFAULT 0,
  results_at          DATETIME NULL,
  results_by          INT UNSIGNED NULL,
  award_collected_at  DATETIME NULL,
  award_collected_by  INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_participation_guest_year (guest_id, event_year),
  KEY ix_participation_year_checkin (event_year, checked_in_at),
  CONSTRAINT ck_participation_games CHECK (games_won <= games_played),
  CONSTRAINT fk_participation_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_participation_year  FOREIGN KEY (event_year) REFERENCES event_years (year) ON DELETE RESTRICT,
  CONSTRAINT fk_participation_checkin_by FOREIGN KEY (checked_in_by) REFERENCES staff (id) ON DELETE SET NULL,
  CONSTRAINT fk_participation_results_by FOREIGN KEY (results_by) REFERENCES staff (id) ON DELETE SET NULL,
  CONSTRAINT fk_participation_award_by   FOREIGN KEY (award_collected_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Online registrations (per event year) and the family members on each application.
-- shown as "R-" + id. Approving creates or links Guest IDs in one transaction.
-- -----------------------------------------------------------------------------
CREATE TABLE registrations (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_year     SMALLINT UNSIGNED NOT NULL,
  type           ENUM('student','visitor','graduate','staff') NOT NULL,
  name           VARCHAR(150) NOT NULL,
  email          VARCHAR(190) NULL,
  phone          VARCHAR(30)  NULL,
  sign_in        ENUM('email','mobile') NOT NULL,
  note           VARCHAR(300) NULL,
  password_hash  VARCHAR(255) NOT NULL,
  status         ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  submitted_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by    INT UNSIGNED NULL,
  reviewed_at    DATETIME NULL,
  reason         VARCHAR(300) NULL,
  guest_id       INT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY ix_registrations_year_status (event_year, status),
  KEY ix_registrations_email (email),
  KEY ix_registrations_phone (phone),
  CONSTRAINT ck_registrations_contact CHECK (email IS NOT NULL OR phone IS NOT NULL),
  CONSTRAINT fk_registrations_year  FOREIGN KEY (event_year) REFERENCES event_years (year) ON DELETE RESTRICT,
  CONSTRAINT fk_registrations_staff FOREIGN KEY (reviewed_by) REFERENCES staff (id) ON DELETE SET NULL,
  CONSTRAINT fk_registrations_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE registration_family (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  registration_id  INT UNSIGNED NOT NULL,
  position         TINYINT UNSIGNED NOT NULL,
  name             VARCHAR(150) NOT NULL,
  guest_id         INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_registration_family_position (registration_id, position),
  CONSTRAINT ck_registration_family_position CHECK (position BETWEEN 1 AND 12),
  CONSTRAINT fk_registration_family_reg   FOREIGN KEY (registration_id) REFERENCES registrations (id) ON DELETE CASCADE,
  CONSTRAINT fk_registration_family_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Grand prize draws (per event year). A Guest ID is drawn at most once per year.
-- -----------------------------------------------------------------------------
CREATE TABLE draws (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_year  SMALLINT UNSIGNED NOT NULL,
  draw_no     SMALLINT UNSIGNED NOT NULL,
  guest_id    INT UNSIGNED NOT NULL,
  entries     INT UNSIGNED NOT NULL,
  drawn_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  drawn_by    INT UNSIGNED NULL,
  status      ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
  decided_by  INT UNSIGNED NULL,
  decided_at  DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_draws_year_no (event_year, draw_no),
  UNIQUE KEY uq_draws_year_guest (event_year, guest_id),
  CONSTRAINT fk_draws_year    FOREIGN KEY (event_year) REFERENCES event_years (year) ON DELETE RESTRICT,
  CONSTRAINT fk_draws_guest   FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_draws_drawn   FOREIGN KEY (drawn_by) REFERENCES staff (id) ON DELETE SET NULL,
  CONSTRAINT fk_draws_decided FOREIGN KEY (decided_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Prize winners (per event year). The prize is free text. A confirmed draw adds a winner.
-- -----------------------------------------------------------------------------
CREATE TABLE winners (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_year    SMALLINT UNSIGNED NOT NULL,
  guest_id      INT UNSIGNED NOT NULL,
  draw_id       INT UNSIGNED NULL,
  prize         VARCHAR(150) NOT NULL,
  message       VARCHAR(300) NULL,
  announced_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  announced_by  INT UNSIGNED NULL,
  seen_at       DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_winners_draw (draw_id),
  KEY ix_winners_year (event_year),
  KEY ix_winners_guest (guest_id),
  CONSTRAINT fk_winners_year  FOREIGN KEY (event_year) REFERENCES event_years (year) ON DELETE RESTRICT,
  CONSTRAINT fk_winners_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_winners_draw  FOREIGN KEY (draw_id) REFERENCES draws (id) ON DELETE RESTRICT,
  CONSTRAINT fk_winners_staff FOREIGN KEY (announced_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Congratulations pop-ups for guests (award reached, grand prize won), shown once.
CREATE TABLE notifications (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  guest_id    INT UNSIGNED NOT NULL,
  type        ENUM('award','grand') NOT NULL,
  event_year  SMALLINT UNSIGNED NOT NULL,
  winner_id   INT UNSIGNED NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  seen_at     DATETIME NULL,
  PRIMARY KEY (id),
  KEY ix_notifications_guest_unseen (guest_id, seen_at),
  CONSTRAINT fk_notifications_guest  FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_notifications_year   FOREIGN KEY (event_year) REFERENCES event_years (year) ON DELETE RESTRICT,
  CONSTRAINT fk_notifications_winner FOREIGN KEY (winner_id) REFERENCES winners (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Guest photos: every upload needs the uploader's own agreed consent (current version).
-- Files are stored under storage/uploads (never in the database).
-- -----------------------------------------------------------------------------
CREATE TABLE photo_consents (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  guest_id    INT UNSIGNED NOT NULL,
  event_year  SMALLINT UNSIGNED NOT NULL,
  version     VARCHAR(40) NOT NULL,
  agreed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_photo_consents_guest (guest_id, version),
  CONSTRAINT fk_photo_consents_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_photo_consents_year  FOREIGN KEY (event_year) REFERENCES event_years (year) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE guest_photos (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  guest_id     INT UNSIGNED NOT NULL,
  consent_id   INT UNSIGNED NOT NULL,
  year_label   SMALLINT UNSIGNED NOT NULL,
  title        VARCHAR(100) NULL,
  caption      VARCHAR(300) NULL,
  file_name    VARCHAR(100) NOT NULL,
  width        SMALLINT UNSIGNED NULL,
  height       SMALLINT UNSIGNED NULL,
  status       ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  uploaded_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by  INT UNSIGNED NULL,
  reviewed_at  DATETIME NULL,
  reason       VARCHAR(300) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guest_photos_file (file_name),
  KEY ix_guest_photos_status (status, uploaded_at),
  KEY ix_guest_photos_guest (guest_id),
  CONSTRAINT fk_guest_photos_guest   FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_guest_photos_consent FOREIGN KEY (consent_id) REFERENCES photo_consents (id) ON DELETE RESTRICT,
  CONSTRAINT fk_guest_photos_staff   FOREIGN KEY (reviewed_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Gallery library (official photos): albums, categories, photos.
-- -----------------------------------------------------------------------------
CREATE TABLE albums (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug        VARCHAR(60)  NOT NULL,
  name_en     VARCHAR(120) NOT NULL,
  name_ar     VARCHAR(120) NOT NULL,
  year        SMALLINT UNSIGNED NULL,
  is_themed   TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_albums_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE categories (
  id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug     VARCHAR(60)  NOT NULL,
  name_en  VARCHAR(80)  NOT NULL,
  name_ar  VARCHAR(80)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  UNIQUE KEY uq_categories_name_en (name_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE photos (
  id                     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title                  VARCHAR(100) NOT NULL,
  caption                VARCHAR(300) NULL,
  album_id               INT UNSIGNED NULL,
  category_id            INT UNSIGNED NULL,
  deleted_category_name  VARCHAR(80) NULL,
  deleted_category_at    DATETIME NULL,
  file_name              VARCHAR(100) NOT NULL,
  width                  SMALLINT UNSIGNED NULL,
  height                 SMALLINT UNSIGNED NULL,
  format                 ENUM('jpg','png','webp') NOT NULL,
  uploaded_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  uploaded_by            INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_photos_file (file_name),
  KEY ix_photos_album (album_id),
  KEY ix_photos_category (category_id),
  CONSTRAINT fk_photos_album    FOREIGN KEY (album_id) REFERENCES albums (id) ON DELETE SET NULL,
  CONSTRAINT fk_photos_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  CONSTRAINT fk_photos_staff    FOREIGN KEY (uploaded_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Event content, shared across years: programme activities and announcements.
-- -----------------------------------------------------------------------------
CREATE TABLE activities (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title_en        VARCHAR(150) NOT NULL,
  title_ar        VARCHAR(150) NULL,
  location_en     VARCHAR(120) NULL,
  location_ar     VARCHAR(120) NULL,
  description_en  VARCHAR(500) NULL,
  description_ar  VARCHAR(500) NULL,
  category        ENUM('Ceremony','Performance','Heritage','Games','Talk','Food','Other') NOT NULL DEFAULT 'Other',
  activity_date   DATE NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NULL,
  is_visible      TINYINT(1) NOT NULL DEFAULT 1,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_activities_when (activity_date, start_time),
  CONSTRAINT ck_activities_time CHECK (end_time IS NULL OR end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE announcements (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title_en      VARCHAR(150) NOT NULL,
  title_ar      VARCHAR(150) NULL,
  body_en       TEXT NOT NULL,
  body_ar       TEXT NULL,
  is_published  TINYINT(1) NOT NULL DEFAULT 0,
  author_id     INT UNSIGNED NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_announcements_published (is_published, updated_at),
  CONSTRAINT fk_announcements_staff FOREIGN KEY (author_id) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Settings (one row per key, value as JSON): "event" (name, date, venue, email, phone,
-- university email domains) and "ranks" (attendance thresholds).
-- -----------------------------------------------------------------------------
CREATE TABLE settings (
  setting_key  VARCHAR(60) NOT NULL,
  value        LONGTEXT NOT NULL,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by   INT UNSIGNED NULL,
  PRIMARY KEY (setting_key),
  CONSTRAINT ck_settings_json CHECK (JSON_VALID(value)),
  CONSTRAINT fk_settings_staff FOREIGN KEY (updated_by) REFERENCES staff (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Activity (audit) log: an action code with its values, so it can be shown in English
-- or Arabic. Never edited; kept when the actor's account is removed (actor_name stays).
-- -----------------------------------------------------------------------------
CREATE TABLE audit_log (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actor_type  ENUM('staff','guest','system') NOT NULL,
  actor_id    INT UNSIGNED NULL,
  actor_name  VARCHAR(150) NULL,
  action      VARCHAR(60) NOT NULL,
  target      VARCHAR(40) NULL,
  detail      LONGTEXT NULL,
  ip          VARCHAR(45) NULL,
  PRIMARY KEY (id),
  KEY ix_audit_log_at (at),
  KEY ix_audit_log_action (action),
  KEY ix_audit_log_target (target),
  CONSTRAINT ck_audit_log_detail CHECK (detail IS NULL OR JSON_VALID(detail))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Sign-in throttling for unknown usernames and guest identifiers (per IP + name):
-- 5 failures lock that pair for 1 minute.
-- -----------------------------------------------------------------------------
CREATE TABLE login_throttle (
  throttle_key   CHAR(64) NOT NULL,
  failures       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until   DATETIME NULL,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (throttle_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
