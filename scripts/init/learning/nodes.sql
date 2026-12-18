CREATE TABLE IF NOT EXISTS path_item_materials (
    item_id INT NOT NULL REFERENCES path_items(id) ON DELETE CASCADE,
    resource_id INT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (item_id, resource_id)
);

ALTER TABLE path_items ADD COLUMN IF NOT EXISTS learning_feedback JSONB;
ALTER TABLE path_items ADD COLUMN IF NOT EXISTS knowledge_points TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS idx_path_item_materials_resource ON path_item_materials(resource_id);
