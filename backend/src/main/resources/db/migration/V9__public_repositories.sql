-- FR-EV-2, D58: a student may add a public repository without the GitHub App.
-- access_mode APP: read with the student's GitHub App token. PUBLIC: cloned anonymously;
-- public_login is the GitHub username whose commits count as the student's (FR-EV-4).
ALTER TABLE repositories
    ADD COLUMN access_mode VARCHAR(8) NOT NULL DEFAULT 'APP',
    ADD COLUMN public_login VARCHAR(39) NULL;
