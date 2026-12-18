CREATE TABLE IF NOT EXISTS tutor_turns (
    turn_id UUID PRIMARY KEY,
    user_id VARCHAR NOT NULL REFERENCES users(id),
    tenant_id VARCHAR NOT NULL,
    session_key VARCHAR NOT NULL,
    goal_id INT REFERENCES learning_goals(id) ON DELETE CASCADE,
    skill VARCHAR NOT NULL,
    user_message TEXT NOT NULL,
    assistant_message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tutor_turns_session
    ON tutor_turns(tenant_id, user_id, session_key, created_at DESC);

CREATE TABLE IF NOT EXISTS tutor_memories (
    memory_id UUID PRIMARY KEY,
    user_id VARCHAR NOT NULL REFERENCES users(id),
    tenant_id VARCHAR NOT NULL,
    turn_id UUID NOT NULL,
    goal_id INT REFERENCES learning_goals(id) ON DELETE CASCADE,
    kind VARCHAR NOT NULL CHECK (kind IN ('preference', 'difficulty', 'commitment')),
    scope VARCHAR NOT NULL CHECK (scope IN ('account', 'goal')),
    content TEXT NOT NULL,
    evidence TEXT NOT NULL,
    fingerprint VARCHAR NOT NULL,
    status VARCHAR NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'rejected', 'forgotten')),
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((scope = 'account' AND goal_id IS NULL) OR (scope = 'goal' AND goal_id IS NOT NULL)),
    UNIQUE (tenant_id, user_id, fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_tutor_memories_owner
    ON tutor_memories(tenant_id, user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS tutor_memory_versions (
    memory_id UUID NOT NULL REFERENCES tutor_memories(memory_id) ON DELETE CASCADE,
    version INT NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (memory_id, version)
);
