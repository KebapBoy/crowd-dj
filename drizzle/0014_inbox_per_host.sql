-- Session inboxes are gone: crowd-dj forgets them (their playlists stay in Spotify)
DELETE FROM `inbox_item` WHERE `inbox_id` IN (SELECT `id` FROM `inbox` WHERE `session_id` IS NOT NULL);--> statement-breakpoint
DELETE FROM `inbox` WHERE `session_id` IS NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_inbox` (
	`id` text PRIMARY KEY NOT NULL,
	`host_id` text NOT NULL,
	`owner_id` text,
	`invite_url` text,
	`snapshot_id` text,
	`complete` integer DEFAULT true NOT NULL,
	`synced_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`host_id`) REFERENCES `spotify_account`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`owner_id`) REFERENCES `spotify_account`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_inbox`("id", "host_id", "owner_id", "invite_url", "snapshot_id", "complete", "synced_at", "created_at") SELECT "id", "host_id", "owner_id", "invite_url", "snapshot_id", "complete", "synced_at", "created_at" FROM `inbox`;--> statement-breakpoint
DROP TABLE `inbox`;--> statement-breakpoint
ALTER TABLE `__new_inbox` RENAME TO `inbox`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `inbox_per_host` ON `inbox` (`host_id`);