CREATE TABLE IF NOT EXISTS library_source_runs (
    tenant_id TEXT NOT NULL,
    run_id TEXT NOT NULL,
    source TEXT NOT NULL,
    report JSONB NOT NULL,
    started_by TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id,run_id)
);
CREATE INDEX IF NOT EXISTS library_source_runs_latest
    ON library_source_runs (tenant_id,source,updated_at DESC);
CREATE TABLE IF NOT EXISTS library_source_items (
    tenant_id TEXT NOT NULL,
    source TEXT NOT NULL,
    href TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    snapshot JSONB,
    course_id TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL CHECK (state IN ('ready','changed','missing','error')),
    resource_id TEXT NOT NULL DEFAULT '',
    applied_fingerprint TEXT NOT NULL DEFAULT '',
    applied_version INTEGER NOT NULL DEFAULT 0,
    etag TEXT NOT NULL DEFAULT '',
    last_modified TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    last_seen_run TEXT,
    checked_at TIMESTAMPTZ,
    PRIMARY KEY (tenant_id,source,href)
);
CREATE INDEX IF NOT EXISTS library_source_items_course
    ON library_source_items (tenant_id,course_id,position);
CREATE INDEX IF NOT EXISTS library_source_items_resource
    ON library_source_items (tenant_id,resource_id);
CREATE OR REPLACE VIEW available_library_catalog AS
SELECT c.* FROM library_catalog c
WHERE NOT EXISTS (
    SELECT 1 FROM library_source_items s
    WHERE s.tenant_id=c.tenant_id AND s.resource_id=c.resource_id AND s.state='missing'
);
