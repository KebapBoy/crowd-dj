-- Players are gone: crowd-dj forgets them and the inboxes in their accounts (the playlists stay in Spotify)
DELETE FROM `inbox_item` WHERE `inbox_id` IN (SELECT `id` FROM `inbox` WHERE `owner_id` IS NOT NULL);--> statement-breakpoint
DELETE FROM `inbox` WHERE `owner_id` IS NOT NULL;--> statement-breakpoint
DELETE FROM `spotify_account` WHERE `player_of` IS NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_inbox` (
	`id` text PRIMARY KEY NOT NULL,
	`host_id` text NOT NULL,
	`invite_url` text,
	`snapshot_id` text,
	`complete` integer DEFAULT true NOT NULL,
	`synced_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`host_id`) REFERENCES `spotify_account`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_inbox`("id", "host_id", "invite_url", "snapshot_id", "complete", "synced_at", "created_at") SELECT "id", "host_id", "invite_url", "snapshot_id", "complete", "synced_at", "created_at" FROM `inbox`;--> statement-breakpoint
DROP TABLE `inbox`;--> statement-breakpoint
ALTER TABLE `__new_inbox` RENAME TO `inbox`;--> statement-breakpoint
CREATE UNIQUE INDEX `inbox_per_host` ON `inbox` (`host_id`);--> statement-breakpoint
CREATE TABLE `__new_spotify_account` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text,
	`image_url` text,
	`refresh_token` text NOT NULL,
	`access_token` text,
	`access_token_expires_at` integer,
	`scope` text NOT NULL,
	`authorized_at` integer NOT NULL,
	`revoked_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_spotify_account`("id", "display_name", "image_url", "refresh_token", "access_token", "access_token_expires_at", "scope", "authorized_at", "revoked_at", "created_at") SELECT "id", "display_name", "image_url", "refresh_token", "access_token", "access_token_expires_at", "scope", "authorized_at", "revoked_at", "created_at" FROM `spotify_account`;--> statement-breakpoint
DROP TABLE `spotify_account`;--> statement-breakpoint
ALTER TABLE `__new_spotify_account` RENAME TO `spotify_account`;--> statement-breakpoint
PRAGMA foreign_keys=ON;