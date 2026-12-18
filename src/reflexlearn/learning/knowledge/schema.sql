CREATE TABLE IF NOT EXISTS document_workspaces (
    doc_id VARCHAR PRIMARY KEY REFERENCES documents(doc_id) ON DELETE CASCADE,
    body JSONB NOT NULL DEFAULT '{"sections":[]}',
    status VARCHAR NOT NULL DEFAULT 'unavailable',
    indexed_chunks INT NOT NULL DEFAULT 0,
    collection VARCHAR NOT NULL DEFAULT '',
    tags JSONB NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
