from reflexlearn.learning.path_resources import NODE_RESOURCE_LINKS

GOALS = """
    SELECT id::text AS space_id, goal_text AS title
    FROM learning_goals
    WHERE user_id=$1 AND tenant_id=$2 AND COALESCE(status, 'active')='active'
    ORDER BY created_at DESC, id DESC
"""

NODES = """
    WITH node_links AS (__NODE_RESOURCE_LINKS__)
    SELECT id AS item_id, COALESCE(concept, '') AS concept,
           COALESCE(objective, '') AS objective, COALESCE(rationale, '') AS rationale,
           COALESCE(mastery_status, 'not_started') AS mastery_status,
           COALESCE(resource_id::text, '') AS pinned_resource_id,
           ARRAY(SELECT links.resource_id::text FROM node_links links
                 WHERE links.item_id=path_items.id ORDER BY links.resource_id) AS material_ids
    FROM path_items WHERE path_id=$1 ORDER BY sequence, id
""".replace("__NODE_RESOURCE_LINKS__", NODE_RESOURCE_LINKS)

# 只统计目标拥有或路线显式绑定的资源；同名知识点不能证明属于同一目标。
RESOURCES = """
    SELECT r.id::text AS resource_id, r.type,
           COALESCE(r.meta->>'title', r.type) AS title,
           COALESCE(r.concept, '') AS concept,
           COALESCE(r.meta->>'provider', '') AS provider,
           COALESCE(r.meta->>'source_label', '') AS source_label,
           CASE WHEN r.meta->>'estimated_minutes' ~ '^[0-9]{1,6}$'
                THEN NULLIF((r.meta->>'estimated_minutes')::int, 0) END AS estimated_minutes,
           COALESCE(r.meta->>'reason', '') AS reason,
           '/resources/' || r.id::text AS href
    FROM resources r
    WHERE r.user_id=$1 AND r.tenant_id=$2
      AND (r.goal_id=$3 OR r.id IN (
          SELECT resource_id FROM path_items WHERE path_id=$4
          UNION SELECT m.resource_id FROM path_item_materials m
          JOIN path_items pi ON pi.id=m.item_id WHERE pi.path_id=$4
      ) OR r.task_id IN (SELECT id FROM tasks WHERE goal_id=$3))
    ORDER BY r.created_at DESC, r.id DESC
"""
