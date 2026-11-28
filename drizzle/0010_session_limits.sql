ALTER TABLE `session` ADD `limits` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `session` SET `limits` = true WHERE `max_open_wishes` IS NOT NULL OR `max_session_wishes` IS NOT NULL OR `max_pool_size` IS NOT NULL;
