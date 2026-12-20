-- Atideto Technologies Enterprise ERP Database Schema
-- Host: localhost:3306
-- Database: atideto
-- User: root

CREATE DATABASE IF NOT EXISTS `atideto` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `atideto`;

-- 1. USERS TABLE (Supports both SQL Login and Google OAuth)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `uid` VARCHAR(128) UNIQUE NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) UNIQUE NOT NULL,
  `password` VARCHAR(255) DEFAULT NULL,
  `role` VARCHAR(50) DEFAULT 'student',
  `provider` VARCHAR(50) DEFAULT 'sql',
  `avatar_url` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. STUDENTS TABLE (Mahendra Engineering College Cohort + Registrations)
CREATE TABLE IF NOT EXISTS `students` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `student_id` VARCHAR(50) UNIQUE NOT NULL,
  `register_number` VARCHAR(100) DEFAULT NULL,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) DEFAULT NULL,
  `college` VARCHAR(255) DEFAULT 'Mahendra Engineering College',
  `degree` VARCHAR(255) DEFAULT 'B.Tech Information Technology',
  `department` VARCHAR(255) DEFAULT NULL,
  `grad_year` VARCHAR(10) DEFAULT '2027',
  `academic_batch` VARCHAR(100) DEFAULT NULL,
  `gender` VARCHAR(50) DEFAULT NULL,
  `course` VARCHAR(255) NOT NULL,
  `domain` VARCHAR(255) NOT NULL,
  `mode` VARCHAR(100) DEFAULT NULL,
  `start_date` VARCHAR(50) DEFAULT '25 Oct 2026',
  `end_date` VARCHAR(50) DEFAULT NULL,
  `batch` VARCHAR(50) DEFAULT '2026-MEC',
  `qr_campaign_id` VARCHAR(128) DEFAULT NULL,
  `status` VARCHAR(50) DEFAULT 'Verified Enrolled',
  `internship_status` VARCHAR(100) DEFAULT 'Active Industrial Track',
  `internship_duration` VARCHAR(50) DEFAULT '3 Months',
  `mentor` VARCHAR(255) DEFAULT 'Karthik Ramanathan (AI & Web Lead)',
  `attendance` INT DEFAULT 95,
  `total_working_days` INT DEFAULT NULL,
  `present_days` INT DEFAULT NULL,
  `holiday_calendar` VARCHAR(50) DEFAULT NULL,
  `score` INT DEFAULT 95,
  `enrolled_date` VARCHAR(50) DEFAULT '2026-10-21',
  `fee_paid` VARCHAR(50) DEFAULT '₹0',
  `fee_total` VARCHAR(50) DEFAULT 'To Be Decided by Admin',
  `assigned_fee_paise` BIGINT DEFAULT NULL,
  `paid_amount_paise` BIGINT NOT NULL DEFAULT 0,
  `legacy_opening_paid_paise` BIGINT NOT NULL DEFAULT 0,
  `fee_waived` TINYINT(1) NOT NULL DEFAULT 0,
  `fee_version` INT UNSIGNED NOT NULL DEFAULT 1,
  `fee_backfilled` TINYINT(1) NOT NULL DEFAULT 0,
  `payment_status` VARCHAR(50) DEFAULT 'Fee Not Set',
  `tools` JSON DEFAULT NULL,
  `area` JSON DEFAULT NULL,
  `cert_id` VARCHAR(100) DEFAULT NULL,
  `offer_no` VARCHAR(100) DEFAULT NULL,
  `attendance_cert_id` VARCHAR(100) DEFAULT NULL,
  `project` VARCHAR(255) DEFAULT NULL,
  `issue_date` VARCHAR(50) DEFAULT NULL,
  `cert_generated` TINYINT(1) DEFAULT 0,
  `cert_hold` TINYINT(1) NOT NULL DEFAULT 0,
  `sent_to_administration` TINYINT(1) DEFAULT 0,
  `offer_letter_status` VARCHAR(50) DEFAULT NULL,
  `offer_letter_date` VARCHAR(50) DEFAULT NULL,
  `course_completion_status` VARCHAR(50) DEFAULT NULL,
  `course_completion_date` VARCHAR(50) DEFAULT NULL,
  `internship_completion_status` VARCHAR(50) DEFAULT NULL,
  `internship_completion_date` VARCHAR(50) DEFAULT NULL,
  `attendance_certificate_status` VARCHAR(50) DEFAULT NULL,
  `attendance_certificate_date` VARCHAR(50) DEFAULT NULL,
  `project_completion_status` VARCHAR(50) DEFAULT NULL,
  `project_completion_date` VARCHAR(50) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_students_email` (`email`),
  KEY `idx_students_qr_campaign` (`qr_campaign_id`),
  KEY `idx_students_payment_status` (`payment_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. REGISTRATIONS TABLE (4-Stepper Submissions)
CREATE TABLE IF NOT EXISTS `registrations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `reg_id` VARCHAR(50) UNIQUE NOT NULL,
  `student_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) NOT NULL,
  `college` VARCHAR(255) DEFAULT 'Mahendra Engineering College',
  `degree` VARCHAR(255) DEFAULT 'B.Tech Information Technology',
  `grad_year` VARCHAR(10) DEFAULT '2027',
  `course_interest` VARCHAR(255) DEFAULT 'Full Stack Web Development',
  `domain` VARCHAR(255) DEFAULT 'Full Stack Development',
  `mode` VARCHAR(50) DEFAULT 'Industrial Hybrid',
  `step_status` VARCHAR(50) DEFAULT 'Completed (Step 4/4)',
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_registrations_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. COURSES TABLE
CREATE TABLE IF NOT EXISTS `courses` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `course_code` VARCHAR(50) UNIQUE NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `duration` VARCHAR(50) NOT NULL,
  `level` VARCHAR(50) NOT NULL,
  `price` VARCHAR(50) NOT NULL,
  `rating` DECIMAL(3,2) DEFAULT 4.90,
  `students_count` INT DEFAULT 120,
  `status` VARCHAR(50) DEFAULT 'Active',
  `description` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. INTERNSHIPS TABLE
CREATE TABLE IF NOT EXISTS `internships` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `internship_code` VARCHAR(50) UNIQUE NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `domain` VARCHAR(100) NOT NULL,
  `company` VARCHAR(255) DEFAULT 'Atideto Technologies',
  `duration` VARCHAR(50) NOT NULL,
  `stipend` VARCHAR(50) DEFAULT 'Performance Based Stipend',
  `mode` VARCHAR(50) DEFAULT 'Hybrid / Remote',
  `vacancies` INT DEFAULT 15,
  `status` VARCHAR(50) DEFAULT 'Open',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. STAFF / EMPLOYEES TABLE
CREATE TABLE IF NOT EXISTS `staff` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `emp_id` VARCHAR(50) UNIQUE NOT NULL,
  `user_uid` VARCHAR(128) DEFAULT NULL,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) DEFAULT NULL,
  `role` VARCHAR(100) NOT NULL,
  `department` VARCHAR(100) NOT NULL,
  `status` VARCHAR(50) DEFAULT 'Active',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `finance_role` ENUM('admin','member','viewer') NOT NULL DEFAULT 'admin',
  `assigned_students` INT DEFAULT 0,
  `account_holder` VARCHAR(255) DEFAULT NULL,
  `account_no` VARCHAR(100) DEFAULT NULL,
  `ifsc_code` VARCHAR(50) DEFAULT NULL,
  `branch` VARCHAR(255) DEFAULT NULL,
  `upi_link` VARCHAR(255) DEFAULT NULL,
  `scanner_image` MEDIUMTEXT DEFAULT NULL,
  `instagram` VARCHAR(255) DEFAULT NULL,
  `facebook` VARCHAR(255) DEFAULT NULL,
  `linkedin` VARCHAR(255) DEFAULT NULL,
  `portfolio` VARCHAR(255) DEFAULT NULL,
  `other_socials` JSON DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_staff_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. CLIENTS & ACCOUNTS TABLE
CREATE TABLE IF NOT EXISTS `clients` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `client_id` VARCHAR(50) UNIQUE NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `industry` VARCHAR(255) NOT NULL,
  `contact_person` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) DEFAULT NULL,
  `project` VARCHAR(255) DEFAULT NULL,
  `mou_status` VARCHAR(50) DEFAULT 'Active MOU',
  `active_projects` INT DEFAULT 1,
  `contract_value` VARCHAR(50) DEFAULT '₹5,00,000',
  `quotation_amount_paise` BIGINT DEFAULT NULL,
  `received_amount_paise` BIGINT NOT NULL DEFAULT 0,
  `pipeline_status` VARCHAR(100) DEFAULT 'In Progress',
  `tools` JSON DEFAULT NULL,
  `area` JSON DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. TASKS TABLE
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `task_id` VARCHAR(50) UNIQUE NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `assignee` VARCHAR(255) NOT NULL,
  `priority` VARCHAR(50) DEFAULT 'Medium',
  `status` VARCHAR(50) DEFAULT 'In Progress',
  `due_date` VARCHAR(50) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. CERTIFICATES TABLE
CREATE TABLE IF NOT EXISTS `certificates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `cert_id` VARCHAR(100) UNIQUE NOT NULL,
  `student_name` VARCHAR(255) NOT NULL,
  `college` VARCHAR(255) NOT NULL,
  `degree` VARCHAR(255) NOT NULL,
  `domain` VARCHAR(255) NOT NULL,
  `issue_date` VARCHAR(50) NOT NULL,
  `start_date` VARCHAR(50) DEFAULT NULL,
  `end_date` VARCHAR(50) DEFAULT NULL,
  `duration` VARCHAR(50) NOT NULL,
  `total_working_days` INT DEFAULT NULL,
  `present_days` INT DEFAULT NULL,
  `holiday_calendar` VARCHAR(50) DEFAULT NULL,
  `grade` VARCHAR(50) NOT NULL,
  `verify_url` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. PAYMENTS TABLE
CREATE TABLE IF NOT EXISTS `payments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `txn_id` VARCHAR(100) UNIQUE NOT NULL,
  `student_name` VARCHAR(255) NOT NULL,
  `amount` VARCHAR(50) NOT NULL,
  `method` VARCHAR(50) DEFAULT 'UPI / NetBanking',
  `status` VARCHAR(50) DEFAULT 'Success',
  `course` VARCHAR(255) NOT NULL,
  `date` VARCHAR(50) NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. SYSTEM SETTINGS TABLE
CREATE TABLE IF NOT EXISTS `system_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `setting_key` VARCHAR(100) UNIQUE NOT NULL,
  `setting_value` TEXT NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. EVENTS / MAILS CAMPAIGNS
CREATE TABLE IF NOT EXISTS `mail_campaigns` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `campaign_code` VARCHAR(64) NOT NULL UNIQUE,
  `campaign_name` VARCHAR(255) NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `category` VARCHAR(64) NOT NULL DEFAULT 'custom',
  `status` ENUM('draft','queued','sending','sent','partial','failed','scheduled','cancelled')
    NOT NULL DEFAULT 'draft',
  `content_json` LONGTEXT NULL,
  `audience_json` LONGTEXT NULL,
  `generated_html` LONGTEXT NULL,
  `generated_text` LONGTEXT NULL,
  `recipient_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `selected_categories` VARCHAR(255) NULL,
  `filters_json` LONGTEXT NULL,
  `created_by` VARCHAR(255) NOT NULL DEFAULT '',
  `idempotency_key` VARCHAR(128) NULL,
  `queued_at` DATETIME NULL,
  `sent_at` DATETIME NULL,
  `last_error` TEXT NULL,
  `deleted_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_mail_campaigns_status` (`status`, `created_at`),
  KEY `idx_mail_campaigns_deleted` (`deleted_at`),
  UNIQUE KEY `uq_mail_campaigns_idempotency` (`idempotency_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `mail_campaign_recipients` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `campaign_id` BIGINT UNSIGNED NOT NULL,
  `recipient_type` VARCHAR(32) NOT NULL DEFAULT 'user',
  `recipient_ref` VARCHAR(128) NULL,
  `name` VARCHAR(255) NULL,
  `email` VARCHAR(320) NOT NULL,
  `department` VARCHAR(255) NULL,
  `role_or_course` VARCHAR(255) NULL,
  `batch` VARCHAR(100) NULL,
  `status` ENUM('pending','queued','sending','accepted','failed','skipped','unsubscribed')
    NOT NULL DEFAULT 'queued',
  `provider_message_id` VARCHAR(255) NULL,
  `provider_response` TEXT NULL,
  `error_message` TEXT NULL,
  `retryable` TINYINT(1) NOT NULL DEFAULT 1,
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `next_attempt_at` DATETIME NULL,
  `last_attempt_at` DATETIME NULL,
  `sent_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_mail_campaign_email` (`campaign_id`, `email`),
  KEY `idx_mail_recipient_status` (`campaign_id`, `status`),
  KEY `idx_mail_recipient_worker` (`status`, `next_attempt_at`),
  CONSTRAINT `fk_mail_recipient_campaign`
    FOREIGN KEY (`campaign_id`) REFERENCES `mail_campaigns` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `mail_suppressions` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `email` VARCHAR(320) NOT NULL UNIQUE,
  `reason` VARCHAR(255) NOT NULL DEFAULT 'unsubscribed',
  `source_campaign_id` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `mail_campaign_events` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `campaign_id` BIGINT UNSIGNED NOT NULL,
  `recipient_id` BIGINT UNSIGNED NULL,
  `event_type` VARCHAR(64) NOT NULL,
  `detail` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_mail_events_campaign` (`campaign_id`, `created_at`),
  CONSTRAINT `fk_mail_event_campaign`
    FOREIGN KEY (`campaign_id`) REFERENCES `mail_campaigns` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `mail_assets` (
  `id` VARCHAR(48) PRIMARY KEY,
  `file_name` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(120) NOT NULL,
  `size_bytes` INT UNSIGNED NOT NULL,
  `data` LONGBLOB NOT NULL,
  `created_by` VARCHAR(320) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 13. SCHEMA MIGRATIONS, QR INTAKE & FINANCE STABILIZATION LEDGERS
CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `filename` VARCHAR(255) NOT NULL UNIQUE,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `qr_campaigns` (
  `id` VARCHAR(128) PRIMARY KEY,
  `college_name` VARCHAR(255) NOT NULL,
  `label` VARCHAR(255) NULL,
  `amount_paise` BIGINT NULL,
  `start_date` VARCHAR(50) NULL,
  `end_date` VARCHAR(50) NULL,
  `duration` VARCHAR(100) NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `expires_at` DATETIME NULL,
  `archived_at` DATETIME NULL,
  `submission_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_by_uid` VARCHAR(128) NULL,
  `created_by_member_id` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_qr_campaigns_active` (`active`, `archived_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `qr_submissions` (
  `id` VARCHAR(128) PRIMARY KEY,
  `qr_id` VARCHAR(128) NOT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `gender` VARCHAR(50) NULL,
  `email` VARCHAR(255) NOT NULL,
  `country_code` VARCHAR(20) NOT NULL DEFAULT '+91',
  `phone` VARCHAR(50) NOT NULL,
  `college_name` VARCHAR(255) NOT NULL,
  `degree` VARCHAR(255) NULL,
  `department` VARCHAR(255) NULL,
  `register_no` VARCHAR(100) NULL,
  `academic_batch` VARCHAR(100) NULL,
  `domain` VARCHAR(255) NOT NULL,
  `mode` VARCHAR(100) NULL,
  `start_date` VARCHAR(50) NULL,
  `end_date` VARCHAR(50) NULL,
  `duration` VARCHAR(100) NULL,
  `attendance_pct` INT NOT NULL DEFAULT 100,
  `amount_paise` BIGINT NULL,
  `student_id` VARCHAR(64) NULL,
  `imported` TINYINT(1) NOT NULL DEFAULT 0,
  `offer_no` VARCHAR(100) NULL,
  `offer_letter_sent` TINYINT(1) NOT NULL DEFAULT 0,
  `offer_letter_sent_at` DATETIME NULL,
  `submitted_at` VARCHAR(50) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_qr_sub_email` (`qr_id`, `email`),
  KEY `idx_qr_sub_qr` (`qr_id`),
  KEY `idx_qr_sub_student` (`student_id`),
  CONSTRAINT `fk_qr_submission_campaign`
    FOREIGN KEY (`qr_id`) REFERENCES `qr_campaigns` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_transactions` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `txn_id` VARCHAR(128) NOT NULL UNIQUE,
  `idempotency_key` VARCHAR(128) NULL UNIQUE,
  `source_type` ENUM('internship_fee','client_service','other') NOT NULL DEFAULT 'internship_fee',
  `student_id` VARCHAR(50) NULL,
  `client_id` VARCHAR(50) NULL,
  `qr_campaign_id` VARCHAR(128) NULL,
  `entry_type` ENUM('payment','refund','adjustment') NOT NULL DEFAULT 'payment',
  `amount_paise` BIGINT NOT NULL,
  `method` VARCHAR(100) NOT NULL DEFAULT 'UPI',
  `status` ENUM('confirmed','pending','failed','reversed') NOT NULL DEFAULT 'confirmed',
  `payment_date` VARCHAR(32) NOT NULL,
  `payer_name` VARCHAR(255) NOT NULL DEFAULT '',
  `reference_no` VARCHAR(128) NULL,
  `notes` TEXT NULL,
  `proof_url` TEXT NULL,
  `reverses_txn_id` VARCHAR(128) NULL,
  `recorded_by_uid` VARCHAR(128) NOT NULL DEFAULT '',
  `recorded_by_member_id` VARCHAR(64) NULL,
  `recorded_by_name` VARCHAR(255) NOT NULL DEFAULT '',
  `recorded_by_email` VARCHAR(255) NOT NULL DEFAULT '',
  `is_legacy_seed` TINYINT(1) NOT NULL DEFAULT 0,
  `reconciliation_status` VARCHAR(64) NOT NULL DEFAULT 'verified',
  `version` INT UNSIGNED NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_pay_student` (`student_id`, `status`),
  KEY `idx_pay_client` (`client_id`, `status`),
  KEY `idx_pay_source_date` (`source_type`, `status`, `payment_date`),
  KEY `idx_pay_date` (`payment_date`),
  KEY `idx_pay_member` (`recorded_by_member_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `student_fee_history` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `student_id` VARCHAR(50) NOT NULL,
  `previous_fee_paise` BIGINT NULL,
  `updated_fee_paise` BIGINT NULL,
  `previous_waived` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_waived` TINYINT(1) NOT NULL DEFAULT 0,
  `paid_at_change_paise` BIGINT NOT NULL DEFAULT 0,
  `reason` VARCHAR(500) NOT NULL,
  `resolution_note` VARCHAR(500) NULL,
  `changed_by_uid` VARCHAR(128) NOT NULL DEFAULT '',
  `changed_by_member_id` VARCHAR(64) NULL,
  `changed_by_email` VARCHAR(255) NOT NULL DEFAULT '',
  `changed_by_name` VARCHAR(255) NOT NULL DEFAULT '',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_fee_hist_student` (`student_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_expenses` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `expense_id` VARCHAR(64) NOT NULL UNIQUE,
  `idempotency_key` VARCHAR(128) NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(120) NOT NULL,
  `description` TEXT NOT NULL,
  `expense_date` VARCHAR(32) NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  `status` ENUM('pending_review','approved','rejected') NOT NULL DEFAULT 'pending_review',
  `funding_source` ENUM('company_account','member_personal') NOT NULL DEFAULT 'company_account',
  `reimbursement_status` ENUM('not_applicable','pending','reimbursed') NOT NULL DEFAULT 'not_applicable',
  `spent_by_member_id` VARCHAR(64) NULL,
  `spent_by_name` VARCHAR(255) NOT NULL DEFAULT '',
  `spent_by_email` VARCHAR(255) NOT NULL DEFAULT '',
  `recorded_by_uid` VARCHAR(128) NOT NULL DEFAULT '',
  `recorded_by_member_id` VARCHAR(64) NULL,
  `recorded_by_name` VARCHAR(255) NOT NULL DEFAULT '',
  `recorded_by_email` VARCHAR(255) NOT NULL DEFAULT '',
  `approved_by_member_id` VARCHAR(64) NULL,
  `approved_by_email` VARCHAR(255) NULL,
  `approved_at` DATETIME NULL,
  `rejection_reason` TEXT NULL,
  `vendor` VARCHAR(255) NULL,
  `method` VARCHAR(100) NULL,
  `txn_ref` VARCHAR(128) NULL,
  `notes` TEXT NULL,
  `proof_url` TEXT NULL,
  `proof_name` VARCHAR(255) NULL,
  `proof_type` VARCHAR(120) NULL,
  `is_legacy_seed` TINYINT(1) NOT NULL DEFAULT 0,
  `version` INT UNSIGNED NOT NULL DEFAULT 1,
  `deleted_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_exp_status_date` (`status`, `expense_date`),
  KEY `idx_exp_spent_member` (`spent_by_member_id`, `deleted_at`),
  KEY `idx_exp_category` (`category`),
  KEY `idx_exp_deleted` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_audit_logs` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `entity_type` VARCHAR(64) NOT NULL,
  `entity_id` VARCHAR(128) NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `actor_uid` VARCHAR(128) NOT NULL DEFAULT '',
  `actor_member_id` VARCHAR(64) NULL,
  `actor_email` VARCHAR(255) NOT NULL DEFAULT '',
  `actor_name` VARCHAR(255) NOT NULL DEFAULT '',
  `before_json` LONGTEXT NULL,
  `after_json` LONGTEXT NULL,
  `reason` VARCHAR(500) NULL,
  `ip_address` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_audit_entity` (`entity_type`, `entity_id`, `created_at`),
  KEY `idx_audit_actor` (`actor_member_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
