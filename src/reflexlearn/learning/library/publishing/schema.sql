CREATE TABLE IF NOT EXISTS library_catalog (
    tenant_id TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    type TEXT NOT NULL,
    metadata JSONB NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    unit_ids TEXT[] NOT NULL DEFAULT '{}',
    state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','withdrawn')),
    version INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ,
    PRIMARY KEY (tenant_id, resource_id)
);
CREATE INDEX IF NOT EXISTS library_catalog_state ON library_catalog (tenant_id, state, updated_at DESC);
