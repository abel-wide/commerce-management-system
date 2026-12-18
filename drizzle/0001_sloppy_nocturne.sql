ALTER TABLE `sales` ADD `customer_id` int;--> statement-breakpoint
ALTER TABLE `sales` ADD `order_channel` enum('POS','ONLINE') DEFAULT 'POS' NOT NULL;--> statement-breakpoint
ALTER TABLE `sales` ADD `order_status` enum('COMPLETED','PENDING','PROCESSING','SHIPPED') DEFAULT 'COMPLETED' NOT NULL;--> statement-breakpoint
ALTER TABLE `sales` ADD `shipping_address` varchar(255);--> statement-breakpoint
ALTER TABLE `sales` ADD CONSTRAINT `sales_customer_id_users_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_sales_customer` ON `sales` (`customer_id`);