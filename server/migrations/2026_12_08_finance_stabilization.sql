-- Atideto ERP - Phase 1 Finance & Security Stabilization Migration
-- Non-destructive, idempotent table definitions (MySQL 5.7 / 8.0 InnoDB compatible).

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `filename` VARCHAR(255) NOT NULL UNIQUE,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1. QR Campaigns (persistent source of truth for QR fees & active status)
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

-- 2. QR Submissions (tracks intake linked to qr_campaigns + duplicate prevention)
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

-- 3. Authoritative Payment & Revenue Ledger (paise-exact, idempotent, auditable)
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

-- 4. Student Assigned Fee Modification History (preserves prior values & reasons)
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

-- 5. Authoritative Company Expenses (member attribution, workflow, idempotency)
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

-- 6. Immutable Financial Audit Log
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
