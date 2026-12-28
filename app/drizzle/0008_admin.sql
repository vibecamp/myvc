-- roles are checked in code, so a new role needs no migration
CREATE TABLE account_role (
    account_id uuid NOT NULL REFERENCES account ON DELETE CASCADE,
    role text NOT NULL CHECK (role ~ '^[a-z_]+$'),
    granted_by uuid REFERENCES account ON DELETE SET NULL,
    granted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, role)
);
--> statement-breakpoint
-- named apart from the older application table, which still holds past festivals' applications
CREATE TABLE application_form (
    application_form_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    festival_id uuid NOT NULL REFERENCES festival,
    title text NOT NULL CHECK (btrim(title) <> ''),
    description text,
    questions text[] NOT NULL,
    published boolean NOT NULL DEFAULT false,
    opens_at timestamptz,
    closes_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (opens_at IS NULL OR closes_at IS NULL OR opens_at < closes_at)
);
--> statement-breakpoint
-- answers follow the order of the form's questions, which can't change once anyone has responded
CREATE TABLE application_response (
    application_form_id uuid NOT NULL REFERENCES application_form,
    account_id uuid NOT NULL REFERENCES account ON DELETE CASCADE,
    answers text[] NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
    reviewed_by uuid REFERENCES account ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (application_form_id, account_id)
);
--> statement-breakpoint
ALTER TABLE purchase_type
    ADD COLUMN required_application_form_id uuid REFERENCES application_form,
    ADD COLUMN max_per_account integer CHECK (max_per_account IS NULL OR max_per_account > 0);
