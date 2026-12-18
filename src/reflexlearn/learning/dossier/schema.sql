CREATE TABLE IF NOT EXISTS learner_dossier_versions (
    tenant_id VARCHAR NOT NULL,
    user_id VARCHAR NOT NULL REFERENCES users(id),
    goal_id INT NOT NULL REFERENCES learning_goals(id) ON DELETE CASCADE,
    version INT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, user_id, goal_id, version)
);
CREATE TABLE IF NOT EXISTS account_details (
    user_id VARCHAR PRIMARY KEY REFERENCES users(id),
    tenant_id VARCHAR NOT NULL,
    payload JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS system_announcements (
    id BIGSERIAL PRIMARY KEY,
    tenant_id VARCHAR NOT NULL,
    title VARCHAR(120) NOT NULL,
    content TEXT NOT NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    withdrawn_at TIMESTAMPTZ
);
ALTER TABLE system_announcements ADD COLUMN IF NOT EXISTS state VARCHAR NOT NULL DEFAULT 'published';
ALTER TABLE system_announcements ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE system_announcements ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS announcement_reads (
    announcement_id BIGINT REFERENCES system_announcements(id) ON DELETE CASCADE,
    user_id VARCHAR NOT NULL REFERENCES users(id),
    tenant_id VARCHAR NOT NULL,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (announcement_id, user_id, tenant_id)
);
