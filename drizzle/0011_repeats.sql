DROP INDEX `play_once_per_session`;--> statement-breakpoint
CREATE INDEX `play_of_track` ON `play` (`session_id`,`track_id`);--> statement-breakpoint
DROP INDEX `wish_once_per_session`;--> statement-breakpoint
CREATE UNIQUE INDEX `wish_open_once` ON `wish` (`session_id`,`track_id`) WHERE played_at is null;--> statement-breakpoint
ALTER TABLE `session` ADD `repeats` integer DEFAULT false NOT NULL;