"""初始化 PostgreSQL 表结构。"""
import asyncio

import asyncpg

from reflexlearn.common.config import get_settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR PRIMARY KEY,
    role VARCHAR NOT NULL DEFAULT 'student',
    tenant_id VARCHAR NOT NULL DEFAULT 'default',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learner_profiles (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR REFERENCES users(id),
    dimensions JSONB NOT NULL DEFAULT '{}',
    version INT DEFAULT 1,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profile_history (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR REFERENCES users(id),
    dimensions JSONB NOT NULL DEFAULT '{}',
    version INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learning_goals (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR REFERENCES users(id),
    course VARCHAR,
    goal_text TEXT NOT NULL,
    status VARCHAR DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    goal_id INT REFERENCES learning_goals(id),
    type VARCHAR NOT NULL,
    status VARCHAR DEFAULT 'pending',
    plan JSONB,
    iteration_count INT DEFAULT 0,
    token_used INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_runs (
    id SERIAL PRIMARY KEY,
    task_id INT REFERENCES tasks(id),
    agent_name VARCHAR NOT NULL,
    io_summary JSONB,
    latency_ms INT,
    status VARCHAR,
    trace_id VARCHAR,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tool_calls (
    id SERIAL PRIMARY KEY,
    run_id INT REFERENCES agent_runs(id),
    tool VARCHAR NOT NULL,
    params JSONB,
    result JSONB,
    duration_ms INT,
    error_type VARCHAR,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resources (
    id SERIAL PRIMARY KEY,
    task_id INT REFERENCES tasks(id),
    type VARCHAR NOT NULL,
    content TEXT,
    meta JSONB,
    quality_score FLOAT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learning_paths (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS path_items (
    id SERIAL PRIMARY KEY,
    path_id INT REFERENCES learning_paths(id),
    resource_id INT REFERENCES resources(id),
    sequence INT,
    mastery_status VARCHAR DEFAULT 'not_started'
);

CREATE TABLE IF NOT EXISTS reflections (
    id SERIAL PRIMARY KEY,
    run_id INT REFERENCES agent_runs(id),
    failure_type VARCHAR,
    cause TEXT,
    fix_strategy TEXT,
    embedded_id VARCHAR,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS acl_rules (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR REFERENCES users(id),
    tenant_id VARCHAR,
    course_id VARCHAR,
    visibility VARCHAR DEFAULT 'private'
);

CREATE TABLE IF NOT EXISTS documents (
    doc_id VARCHAR PRIMARY KEY,
    title VARCHAR,
    format VARCHAR,
    user_id VARCHAR,
    tenant_id VARCHAR,
    course_id VARCHAR,
    visibility VARCHAR DEFAULT 'course',
    section_count INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS eval_runs (
    id SERIAL PRIMARY KEY,
    strategy VARCHAR,
    total_cases INT,
    completion_rate FLOAT,
    avg_correctness FLOAT,
    avg_profile_match FLOAT,
    avg_overall FLOAT,
    metrics_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS llm_billing (
    id SERIAL PRIMARY KEY,
    provider VARCHAR,
    model VARCHAR,
    task_type VARCHAR,
    input_tokens INT,
    output_tokens INT,
    cost_usd FLOAT,
    latency_ms INT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS today_goal_id INT,
    ADD COLUMN IF NOT EXISTS password_hash VARCHAR NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS password_alg VARCHAR NOT NULL DEFAULT 'pbkdf2_sha256',
    ADD COLUMN IF NOT EXISTS disabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

ALTER TABLE learning_goals
    ADD COLUMN IF NOT EXISTS tenant_id VARCHAR NOT NULL DEFAULT 'default';

ALTER TABLE resources
    ADD COLUMN IF NOT EXISTS user_id VARCHAR NOT NULL DEFAULT 'admin',
    ADD COLUMN IF NOT EXISTS tenant_id VARCHAR NOT NULL DEFAULT 'default',
    ADD COLUMN IF NOT EXISTS visibility VARCHAR NOT NULL DEFAULT 'private',
    ADD COLUMN IF NOT EXISTS study_status VARCHAR NOT NULL DEFAULT 'unread',
    ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS mistakes (
    mistake_id VARCHAR PRIMARY KEY,
    user_id VARCHAR NOT NULL,
    tenant_id VARCHAR NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    expected TEXT NOT NULL,
    concept VARCHAR DEFAULT '',
    source_resource_id VARCHAR DEFAULT '',
    status VARCHAR DEFAULT 'open',
    analysis JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mistakes_owner
    ON mistakes (tenant_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS collaboration_traces (
    trace_id VARCHAR PRIMARY KEY,
    user_id VARCHAR NOT NULL,
    tenant_id VARCHAR NOT NULL,
    session_id VARCHAR NOT NULL,
    node VARCHAR NOT NULL,
    event_type VARCHAR NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collaboration_traces_owner
    ON collaboration_traces (tenant_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_events (
    id VARCHAR PRIMARY KEY,
    event_type VARCHAR NOT NULL,
    user_id VARCHAR DEFAULT '',
    tenant_id VARCHAR DEFAULT '',
    ip VARCHAR DEFAULT '',
    object_type VARCHAR DEFAULT '',
    object_id VARCHAR DEFAULT '',
    status VARCHAR DEFAULT 'ok',
    detail JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_lookup
    ON audit_events (tenant_id, event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS upload_objects (
    object_id VARCHAR PRIMARY KEY,
    user_id VARCHAR NOT NULL,
    tenant_id VARCHAR NOT NULL,
    original_name VARCHAR NOT NULL,
    status VARCHAR DEFAULT 'quarantined',
    sha256 VARCHAR DEFAULT '',
    size INT DEFAULT 0,
    content_type VARCHAR DEFAULT '',
    storage_key VARCHAR DEFAULT '',
    reasons JSONB NOT NULL DEFAULT '[]',
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upload_objects_owner
    ON upload_objects (tenant_id, user_id, created_at DESC);

ALTER TABLE learning_goals
    ADD COLUMN IF NOT EXISTS progress FLOAT NOT NULL DEFAULT 0;

ALTER TABLE resources
    ADD COLUMN IF NOT EXISTS goal_id INT,
    ADD COLUMN IF NOT EXISTS concept VARCHAR NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_resources_goal
    ON resources (goal_id, created_at DESC);

ALTER TABLE learning_paths
    ADD COLUMN IF NOT EXISTS goal_id INT,
    ADD COLUMN IF NOT EXISTS tenant_id VARCHAR NOT NULL DEFAULT 'default',
    ADD COLUMN IF NOT EXISTS summary TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS strategy VARCHAR NOT NULL DEFAULT '';

ALTER TABLE path_items
    ADD COLUMN IF NOT EXISTS task_ref VARCHAR NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS resource_type VARCHAR NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS concept VARCHAR NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS objective TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS rationale TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS difficulty FLOAT NOT NULL DEFAULT 0;
"""


async def main():
    dsn = get_settings().database_url
    conn = await asyncpg.connect(dsn=dsn)
    try:
        await conn.execute(SCHEMA)
        from pathlib import Path

        await conn.execute((Path(__file__).parent / 'learning' / 'nodes.sql').read_text(encoding='utf-8'))
        from reflexlearn.learning.coaching.schema import ensure_schema

        await ensure_schema(conn)
        from reflexlearn.learning.knowledge.schema import ensure_schema as ensure_knowledge_schema

        await ensure_knowledge_schema(conn)
        from reflexlearn.learning.dossier.schema import ensure_schema as ensure_dossier_schema

        await ensure_dossier_schema(conn)
        from reflexlearn.learning.library.publishing.schema import ensure_schema as ensure_catalog_schema

        await ensure_catalog_schema(conn)
        print("[OK] PostgreSQL tables created successfully.")
        tables = await conn.fetch(
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
        )
        for t in tables:
            print(f"  - {t['tablename']}")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
