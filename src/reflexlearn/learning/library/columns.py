RESOURCE_SELECT_COLUMNS = """
id::text AS resource_id, user_id, tenant_id, type,
COALESCE(meta->>'title', type) AS title,
LEFT(COALESCE(content, ''), 180) AS content_preview,
visibility,
COALESCE(meta->>'provider', '') AS provider,
COALESCE(meta->>'source_label', '') AS source_label,
COALESCE(meta->>'href', '') AS href,
COALESCE(meta->>'embed_url', '') AS embed_url,
COALESCE(meta->>'usage_mode', 'personal') AS usage_mode,
COALESCE(meta->>'source_policy', 'owned_or_generated') AS source_policy,
CASE WHEN COALESCE(meta->>'estimated_minutes', '') ~ '^[0-9]+$'
     THEN (meta->>'estimated_minutes')::int ELSE NULL END AS estimated_minutes,
COALESCE(meta->>'reason', '') AS reason,
COALESCE(meta->>'source_kind', CASE WHEN COALESCE(meta->>'href','')<>'' THEN 'external' ELSE 'internal' END) AS source_kind,
COALESCE(meta->>'author', '') AS author,
COALESCE(meta->>'summary', '') AS summary,
COALESCE(meta->>'language', '') AS language,
ARRAY(SELECT jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(meta->'tags')='array' THEN meta->'tags' ELSE '[]'::jsonb END
)) AS tags,
COALESCE(meta->>'published_at', '') AS published_at,
COALESCE(meta->>'checked_at', '') AS checked_at,
COALESCE(meta->>'learning_note', '') AS learning_note
"""
