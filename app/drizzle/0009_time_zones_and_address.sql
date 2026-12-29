-- ALLOW-DESTRUCTIVE: event times become exact moments, read in the time zone each was written for
ALTER TABLE festival_site ADD COLUMN time_zone text NOT NULL DEFAULT 'America/New_York';
--> statement-breakpoint
UPDATE festival_site SET time_zone = 'America/Chicago' WHERE festival_site_name = 'Camp Champions';
--> statement-breakpoint
UPDATE festival_site SET time_zone = 'America/Los_Angeles' WHERE festival_site_name = 'Lighthaven';
--> statement-breakpoint
ALTER TABLE festival_site ALTER COLUMN time_zone DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE event ADD COLUMN time_zone text NOT NULL DEFAULT 'America/New_York';
--> statement-breakpoint
-- the days around a festival count as part of it, as in festivalOf
UPDATE event SET time_zone = festival_site.time_zone
FROM festival JOIN festival_site USING (festival_site_id)
WHERE event.start_datetime >= festival.start_date - 1 AND event.start_datetime < festival.end_date + 2;
--> statement-breakpoint
-- meetups in Austin in the days before Vibeclipse
UPDATE event SET time_zone = 'America/Chicago' WHERE start_datetime >= '2024-04-01' AND start_datetime < '2024-04-04';
--> statement-breakpoint
UPDATE event SET time_zone = 'America/Los_Angeles' WHERE name = 'Decompression @ SF Office Hours';
--> statement-breakpoint
ALTER TABLE event
    ALTER COLUMN time_zone DROP DEFAULT,
    ALTER COLUMN start_datetime TYPE timestamptz USING start_datetime AT TIME ZONE time_zone,
    ALTER COLUMN end_datetime TYPE timestamptz USING end_datetime AT TIME ZONE time_zone;
--> statement-breakpoint
ALTER TABLE account ADD COLUMN address text CHECK (btrim(address) <> '');
