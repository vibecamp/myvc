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
-- a sales window and an application window are the same thing, so they get the same columns
ALTER TABLE purchase_type RENAME COLUMN available_from TO opens_at;
--> statement-breakpoint
ALTER TABLE purchase_type RENAME COLUMN available_to TO closes_at;
--> statement-breakpoint
ALTER TABLE purchase_type ADD COLUMN time_zone text;
--> statement-breakpoint
ALTER TABLE application_form ADD COLUMN time_zone text;
--> statement-breakpoint
UPDATE purchase_type SET time_zone = festival_site.time_zone
FROM festival JOIN festival_site USING (festival_site_id)
WHERE festival.festival_id = purchase_type.festival_id AND num_nonnulls(opens_at, closes_at) > 0;
--> statement-breakpoint
UPDATE application_form SET time_zone = festival_site.time_zone
FROM festival JOIN festival_site USING (festival_site_id)
WHERE festival.festival_id = application_form.festival_id AND num_nonnulls(opens_at, closes_at) > 0;
--> statement-breakpoint
ALTER TABLE purchase_type
    ADD CONSTRAINT purchase_type_window_check CHECK (opens_at < closes_at),
    ADD CONSTRAINT purchase_type_time_zone_check
        CHECK ((time_zone IS NOT NULL) = (opens_at IS NOT NULL OR closes_at IS NOT NULL));
--> statement-breakpoint
ALTER TABLE application_form
    ADD CONSTRAINT application_form_time_zone_check
        CHECK ((time_zone IS NOT NULL) = (opens_at IS NOT NULL OR closes_at IS NOT NULL));
--> statement-breakpoint
ALTER TABLE account ADD COLUMN address text CHECK (btrim(address) <> '');
