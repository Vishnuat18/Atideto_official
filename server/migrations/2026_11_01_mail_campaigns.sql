-- Atideto ERP - Events / Mails Management
-- Adds campaign history, recipient delivery tracking, suppressions and audit events.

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
