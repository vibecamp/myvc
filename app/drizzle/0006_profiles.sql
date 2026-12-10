CREATE TABLE achievement (
    achievement_id text PRIMARY KEY CHECK (achievement_id ~ '^[a-z0-9_]+$'),
    description text NOT NULL CHECK (btrim(description) <> ''),
    image_id uuid NOT NULL REFERENCES image,
    -- the avatar mask for this achievement: its silhouette, widened, cut out of the circle
    cutout_image_id uuid NOT NULL REFERENCES image,
    sort_order integer NOT NULL,
    -- earned by holding an attendance ticket for this festival
    festival_id uuid UNIQUE REFERENCES festival,
    everyone boolean NOT NULL DEFAULT false,
    CONSTRAINT achievement_sort_order_key UNIQUE (sort_order) DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE account_achievement (
    account_id uuid NOT NULL REFERENCES account ON DELETE CASCADE,
    achievement_id text NOT NULL REFERENCES achievement,
    granted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, achievement_id)
);
--> statement-breakpoint
CREATE TABLE profile (
    account_id uuid PRIMARY KEY REFERENCES account ON DELETE CASCADE,
    visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('private', 'ticket_holders', 'public')),
    bio text CHECK (bio IS NULL OR btrim(bio) <> ''),
    highlighted_achievement_id text REFERENCES achievement,
    photo_image_id uuid REFERENCES image,
    updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- people who signed up before profiles existed never chose to be listed
INSERT INTO profile (account_id, visibility) SELECT account_id, 'private' FROM account;
