-- A running session that was anonymous before keeps hiding whose tracks came meanwhile: the columns that remembered it go
UPDATE `session` SET `anonymous` = 1 WHERE `ended_at` IS NULL AND `anonymous` = 0 AND (EXISTS (SELECT 1 FROM `play` WHERE `play`.`session_id` = `session`.`id` AND `play`.`anonymous` = 1) OR EXISTS (SELECT 1 FROM `wish` WHERE `wish`.`session_id` = `session`.`id` AND `wish`.`anonymous` = 1));--> statement-breakpoint
ALTER TABLE `play` DROP COLUMN `anonymous`;--> statement-breakpoint
ALTER TABLE `session` DROP COLUMN `skip_votes`;--> statement-breakpoint
ALTER TABLE `session` DROP COLUMN `skip_percent`;--> statement-breakpoint
ALTER TABLE `wish` DROP COLUMN `anonymous`;