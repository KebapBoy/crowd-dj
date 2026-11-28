ALTER TABLE `play` ADD `anonymous` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `wish` ADD `anonymous` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `play` SET `anonymous` = (SELECT `anonymous` FROM `session` WHERE `session`.`id` = `play`.`session_id`);--> statement-breakpoint
UPDATE `wish` SET `anonymous` = (SELECT `anonymous` FROM `session` WHERE `session`.`id` = `wish`.`session_id`);
