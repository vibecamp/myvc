-- profile pages play the photo's animated version, stored beside it; everywhere else shows the still
ALTER TABLE profile ADD COLUMN photo_animated boolean NOT NULL DEFAULT false;
