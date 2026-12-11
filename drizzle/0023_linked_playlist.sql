CREATE TABLE `playlist` (
	`profile_id` text PRIMARY KEY NOT NULL,
	`playlist_id` text NOT NULL,
	`name` text,
	`cover_url` text,
	`snapshot_id` text,
	`synced_at` integer,
	`unreadable_at` integer,
	`linked_at` integer NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `playlist_item` (
	`profile_id` text NOT NULL,
	`track_id` text NOT NULL,
	`added_at` integer NOT NULL,
	PRIMARY KEY(`profile_id`, `track_id`),
	FOREIGN KEY (`profile_id`) REFERENCES `profile`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `track`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `pool_item` ADD `manual` integer DEFAULT true NOT NULL;