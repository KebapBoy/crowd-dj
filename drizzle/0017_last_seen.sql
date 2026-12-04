ALTER TABLE `profile` ADD `last_seen_at` integer;--> statement-breakpoint
UPDATE `profile` SET `last_seen_at` = unixepoch() * 1000;