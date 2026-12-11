DROP TABLE `inbox`;--> statement-breakpoint
DROP TABLE `inbox_item`;--> statement-breakpoint
DROP INDEX `profile_spotify_user_id_unique`;--> statement-breakpoint
ALTER TABLE `profile` DROP COLUMN `spotify_user_id`;--> statement-breakpoint
ALTER TABLE `profile` DROP COLUMN `spotify_verified_until`;