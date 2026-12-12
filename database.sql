-- ============================================================================
-- Valient Laundry Smart Dispatch & Priority Logistics System (v2)
-- MySQL Database Schema & Seed Data (phpMyAdmin / InfinityFree Compatible)
--
-- Note for InfinityFree / shared hosting:
--   Select your created database in phpMyAdmin first, then import this file.
--   Do NOT add CREATE DATABASE or USE statements here so shared-host imports
--   succeed without privilege errors.
-- ============================================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+07:00";

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

-- ----------------------------------------------------------------------------
-- Drop existing tables in reverse dependency order for clean fresh install
-- ----------------------------------------------------------------------------
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `login_attempts`;
DROP TABLE IF EXISTS `proof_of_delivery`;
DROP TABLE IF EXISTS `delivery_status`;
DROP TABLE IF EXISTS `courier_assignments`;
DROP TABLE IF EXISTS `couriers`;
DROP TABLE IF EXISTS `orders`;
DROP TABLE IF EXISTS `customers`;
DROP TABLE IF EXISTS `staff_profiles`;
DROP TABLE IF EXISTS `users`;
SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. users (Authentication, Approval Workflow, Lockout Security & RBAC)
-- ----------------------------------------------------------------------------
CREATE TABLE `users` (
    `user_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` ENUM('Admin', 'Courier') NOT NULL DEFAULT 'Courier',
    `approval_status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    `approved_by` INT UNSIGNED DEFAULT NULL,
    `approved_at` DATETIME DEFAULT NULL,
    `rejected_reason` VARCHAR(255) DEFAULT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `failed_attempts` INT UNSIGNED NOT NULL DEFAULT 0,
    `locked_until` DATETIME DEFAULT NULL,
    `last_failed_at` DATETIME DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`user_id`),
    UNIQUE KEY `uq_users_email` (`email`),
    KEY `idx_users_role_active` (`role`, `is_active`),
    KEY `idx_users_approval` (`approval_status`, `role`),
    CONSTRAINT `fk_users_approved_by` FOREIGN KEY (`approved_by`)
        REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. login_attempts (IP + Email rate-limiting & security audit)
-- ----------------------------------------------------------------------------
CREATE TABLE `login_attempts` (
    `attempt_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `ip_address` VARCHAR(45) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `success` TINYINT(1) NOT NULL DEFAULT 0,
    `attempted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`attempt_id`),
    KEY `idx_login_ip_time` (`ip_address`, `attempted_at`),
    KEY `idx_login_email_time` (`email`, `attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. staff_profiles (Admin & Courier personal details)
-- ----------------------------------------------------------------------------
CREATE TABLE `staff_profiles` (
    `profile_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `full_name` VARCHAR(150) NOT NULL,
    `phone_number` VARCHAR(30) NOT NULL,
    `assigned_zone` VARCHAR(100) DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`profile_id`),
    UNIQUE KEY `uq_staff_user` (`user_id`),
    UNIQUE KEY `uq_staff_phone` (`phone_number`),
    CONSTRAINT `fk_staff_user` FOREIGN KEY (`user_id`)
        REFERENCES `users` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. customers (Customer contact, address, zone & GIS coordinates)
-- ----------------------------------------------------------------------------
CREATE TABLE `customers` (
    `customer_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `full_name` VARCHAR(150) NOT NULL,
    `phone_number` VARCHAR(30) NOT NULL,
    `address` TEXT NOT NULL,
    `zone_area` VARCHAR(100) NOT NULL,
    `latitude` DECIMAL(10, 7) DEFAULT NULL,
    `longitude` DECIMAL(10, 7) DEFAULT NULL,
    `whatsapp_opt_in` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`customer_id`),
    KEY `idx_customers_phone` (`phone_number`),
    KEY `idx_customers_zone` (`zone_area`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. orders (Laundry dispatch orders, priority & SLA deadlines)
-- ----------------------------------------------------------------------------
CREATE TABLE `orders` (
    `order_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_code` VARCHAR(24) NOT NULL,
    `customer_id` INT UNSIGNED NOT NULL,
    `service_type` ENUM('Express', 'Regular', 'Next Day') NOT NULL DEFAULT 'Regular',
    `priority` ENUM('Express', 'Regular') NOT NULL DEFAULT 'Regular',
    `pickup_method` ENUM('COURIER_PICKUP', 'CUSTOMER_DROPOFF') NOT NULL DEFAULT 'COURIER_PICKUP',
    `return_method` ENUM('COURIER_DELIVERY', 'CUSTOMER_PICKUP') NOT NULL DEFAULT 'COURIER_DELIVERY',
    `weight_kg` DECIMAL(6, 2) NOT NULL DEFAULT 1.00,
    `total_price` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `payment_status` VARCHAR(50) NOT NULL DEFAULT 'PAID - CASH',
    `package_details` VARCHAR(255) NOT NULL DEFAULT '1 sealed bag',
    `received_at` DATETIME DEFAULT NULL,
    `service_deadline` DATETIME DEFAULT NULL,
    `delivery_eligible_at` DATETIME DEFAULT NULL,
    `status` ENUM(
        'Awaiting pickup',
        'Awaiting drop-off',
        'On the way to pickup',
        'Picked up',
        'At branch',
        'Processing',
        'Ready for delivery',
        'On the way to customer',
        'Delivered',
        'Cancelled'
    ) NOT NULL DEFAULT 'Awaiting pickup',
    `notes` TEXT DEFAULT NULL,
    `created_by` INT UNSIGNED DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`order_id`),
    UNIQUE KEY `uq_orders_code` (`order_code`),
    KEY `idx_orders_customer` (`customer_id`),
    KEY `idx_orders_status` (`status`),
    KEY `idx_orders_priority_service` (`priority`, `service_type`),
    KEY `idx_orders_created_at` (`created_at`),
    CONSTRAINT `fk_orders_customer` FOREIGN KEY (`customer_id`)
        REFERENCES `customers` (`customer_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `fk_orders_creator` FOREIGN KEY (`created_by`)
        REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. couriers (Courier fleet profiles & availability)
-- ----------------------------------------------------------------------------
CREATE TABLE `couriers` (
    `courier_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `staff_profile_id` INT UNSIGNED NOT NULL,
    `vehicle_type` VARCHAR(50) NOT NULL DEFAULT 'Motorcycle',
    `plate_number` VARCHAR(30) DEFAULT NULL,
    `availability_status` ENUM('Available', 'Busy', 'Offline') NOT NULL DEFAULT 'Available',
    `current_zone` VARCHAR(100) DEFAULT 'Jababeka I',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`courier_id`),
    UNIQUE KEY `uq_couriers_profile` (`staff_profile_id`),
    KEY `idx_couriers_availability` (`availability_status`),
    CONSTRAINT `fk_couriers_profile` FOREIGN KEY (`staff_profile_id`)
        REFERENCES `staff_profiles` (`profile_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. courier_assignments (Pickup & Delivery task assignments)
-- ----------------------------------------------------------------------------
CREATE TABLE `courier_assignments` (
    `assignment_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_id` INT UNSIGNED NOT NULL,
    `courier_id` INT UNSIGNED NOT NULL,
    `task_type` ENUM('PICKUP', 'DELIVERY') NOT NULL DEFAULT 'DELIVERY',
    `priority_rank` INT NOT NULL DEFAULT 3,
    `shift_date` DATE NOT NULL,
    `assignment_status` ENUM('Assigned', 'On the Way', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Assigned',
    `assigned_by` INT UNSIGNED DEFAULT NULL,
    `assigned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `completed_at` DATETIME DEFAULT NULL,
    PRIMARY KEY (`assignment_id`),
    KEY `idx_assign_order_task` (`order_id`, `task_type`, `assignment_status`),
    KEY `idx_assign_courier_shift` (`courier_id`, `shift_date`, `assignment_status`),
    CONSTRAINT `fk_assign_order` FOREIGN KEY (`order_id`)
        REFERENCES `orders` (`order_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_assign_courier` FOREIGN KEY (`courier_id`)
        REFERENCES `couriers` (`courier_id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `fk_assign_admin` FOREIGN KEY (`assigned_by`)
        REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. delivery_status (Audit trail of every order & delivery status change)
-- ----------------------------------------------------------------------------
CREATE TABLE `delivery_status` (
    `status_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_id` INT UNSIGNED NOT NULL,
    `assignment_id` INT UNSIGNED DEFAULT NULL,
    `status` VARCHAR(50) NOT NULL,
    `updated_by` INT UNSIGNED DEFAULT NULL,
    `notes` TEXT DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`status_id`),
    KEY `idx_status_order` (`order_id`, `created_at`),
    KEY `idx_status_assignment` (`assignment_id`),
    CONSTRAINT `fk_status_order` FOREIGN KEY (`order_id`)
        REFERENCES `orders` (`order_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_status_assignment` FOREIGN KEY (`assignment_id`)
        REFERENCES `courier_assignments` (`assignment_id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_status_user` FOREIGN KEY (`updated_by`)
        REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. proof_of_delivery (Photo proof, recipient name, notes)
-- ----------------------------------------------------------------------------
CREATE TABLE `proof_of_delivery` (
    `proof_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_id` INT UNSIGNED NOT NULL,
    `assignment_id` INT UNSIGNED DEFAULT NULL,
    `courier_id` INT UNSIGNED DEFAULT NULL,
    `proof_type` ENUM('PICKUP', 'DELIVERY') NOT NULL DEFAULT 'DELIVERY',
    `recipient_name` VARCHAR(150) NOT NULL,
    `photo_path` VARCHAR(255) NOT NULL,
    `notes` TEXT DEFAULT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`proof_id`),
    KEY `idx_proof_order` (`order_id`),
    KEY `idx_proof_courier` (`courier_id`),
    CONSTRAINT `fk_proof_order` FOREIGN KEY (`order_id`)
        REFERENCES `orders` (`order_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_proof_assignment` FOREIGN KEY (`assignment_id`)
        REFERENCES `courier_assignments` (`assignment_id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_proof_courier` FOREIGN KEY (`courier_id`)
        REFERENCES `couriers` (`courier_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Seed Data (Initial Admin + Approved Courier "Ade Samuel" + Sample Orders)
-- Default Passwords (change before production):
--   admin@valientlaundry.local       -> Admin@1234
--   ade.samuel@valientlaundry.local  -> Courier@1234
-- ============================================================================

INSERT INTO `users` (`user_id`, `email`, `password_hash`, `role`, `approval_status`, `approved_by`, `approved_at`, `is_active`) VALUES
(1, 'admin@valientlaundry.local', '$2y$10$RviTkW4aiqKpJX9AvK3JuOrHKAjyZeFG2nCP2XgtlTNSmIaWWV/0m', 'Admin', 'Approved', 1, NOW(), 1),
(2, 'ade.samuel@valientlaundry.local', '$2y$10$9M3aHX.d.JIkJZ5VsnRRguWYBs./wqP/lA7qO9eaK7m8N.qBXa2Du', 'Courier', 'Approved', 1, NOW(), 1);

INSERT INTO `staff_profiles` (`profile_id`, `user_id`, `full_name`, `phone_number`, `assigned_zone`) VALUES
(1, 1, 'Admin Valient Jababeka', '+628111000001', 'Jababeka I'),
(2, 2, 'Ade Samuel', '+628121000002', 'Jababeka I');

INSERT INTO `couriers` (`courier_id`, `staff_profile_id`, `vehicle_type`, `plate_number`, `availability_status`, `current_zone`) VALUES
(1, 2, 'Motorcycle', 'B 4120 FVL', 'Available', 'Jababeka I');

INSERT INTO `customers` (`customer_id`, `full_name`, `phone_number`, `address`, `zone_area`, `latitude`, `longitude`, `whatsapp_opt_in`) VALUES
(1, 'Budi Santoso', '081234567890', 'Jl. Kenari 12, Jababeka I, Cikarang', 'Jababeka I', -6.2868000, 107.1435000, 1),
(2, 'Sari Wulandari', '082233445566', 'Ruko Mutiara B7, Jababeka II, Cikarang', 'Jababeka II', -6.2942000, 107.1578000, 1),
(3, 'Andi Pratama', '085512345678', 'Jl. Melati 3, Jababeka III, Cikarang', 'Jababeka III', -6.3025000, 107.1684000, 0),
(4, 'Dewi Lestari', '087712349876', 'Perum Harmoni C21, Jababeka I, Cikarang', 'Jababeka I', -6.2831000, 107.1492000, 1);

INSERT INTO `orders` (
    `order_id`, `order_code`, `customer_id`, `service_type`, `priority`,
    `pickup_method`, `return_method`, `weight_kg`, `total_price`,
    `payment_status`, `package_details`, `received_at`, `service_deadline`,
    `delivery_eligible_at`, `status`, `notes`, `created_by`
) VALUES
(1, 'VL-0249', 1, 'Regular', 'Regular', 'COURIER_PICKUP', 'COURIER_DELIVERY', 3.50, 40000.00, 'PAID - CASH', '1 sealed bag', NULL, NULL, NULL, 'Awaiting pickup', 'Gate code 12A', 1),
(2, 'VL-0250', 2, 'Express', 'Express', 'CUSTOMER_DROPOFF', 'COURIER_DELIVERY', 2.00, 55000.00, 'PAID - QRIS', '1 express bag', DATE_SUB(NOW(), INTERVAL 1 HOUR), DATE_ADD(NOW(), INTERVAL 3 HOUR), DATE_SUB(NOW(), INTERVAL 1 HOUR), 'Ready for delivery', 'Urgent uniform wash', 1),
(3, 'VL-0251', 3, 'Regular', 'Regular', 'CUSTOMER_DROPOFF', 'CUSTOMER_PICKUP', 5.00, 60000.00, 'PAID - CASH', '2 sealed bags', DATE_SUB(NOW(), INTERVAL 40 HOUR), DATE_ADD(NOW(), INTERVAL 8 HOUR), DATE_SUB(NOW(), INTERVAL 40 HOUR), 'Processing', 'Separate whites', 1),
(4, 'VL-0252', 4, 'Express', 'Express', 'COURIER_PICKUP', 'COURIER_DELIVERY', 4.00, 80000.00, 'PAID - TRANSFER', '1 large bag', DATE_SUB(NOW(), INTERVAL 2 HOUR), DATE_ADD(NOW(), INTERVAL 2 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR), 'On the way to customer', 'Call on arrival', 1);

INSERT INTO `courier_assignments` (`assignment_id`, `order_id`, `courier_id`, `task_type`, `priority_rank`, `shift_date`, `assignment_status`, `assigned_by`) VALUES
(1, 1, 1, 'PICKUP', 3, CURDATE(), 'Assigned', 1),
(2, 4, 1, 'DELIVERY', 1, CURDATE(), 'On the Way', 1);

INSERT INTO `delivery_status` (`order_id`, `assignment_id`, `status`, `updated_by`, `notes`) VALUES
(1, NULL, 'Awaiting pickup', 1, 'Order created by Admin'),
(1, 1, 'Assigned', 1, 'Pickup assigned to Ade Samuel'),
(2, NULL, 'At branch', 1, 'Customer dropped off at Jababeka outlet'),
(2, NULL, 'Processing', 1, 'Express 4-hour timer started'),
(2, NULL, 'Ready for delivery', 1, 'Ready for courier dispatch'),
(3, NULL, 'Processing', 1, 'Washing in progress'),
(4, NULL, 'Ready for delivery', 1, 'Express order ready'),
(4, 2, 'On the way to customer', 2, 'Courier Ade Samuel en route to Jababeka I');

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
