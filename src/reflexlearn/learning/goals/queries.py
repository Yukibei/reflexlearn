from reflexlearn.learning.path_resources import NODE_RESOURCE_LINKS

GOAL_LIST = """
    WITH owned AS (
        SELECT id, goal_text, COALESCE(status, 'active') AS status, created_at FROM learning_goals
        WHERE user_id=$1 AND tenant_id=$2
    ), selected AS (
        SELECT COALESCE(
            (SELECT id FROM owned WHERE status='active' AND id=(
                SELECT today_goal_id FROM users WHERE id=$1 AND tenant_id=$2
            )),
            (SELECT id FROM owned WHERE status='active'
             ORDER BY created_at DESC, id DESC LIMIT 1)
        ) AS id
    )
    SELECT g.id::text AS space_id, g.goal_text AS title, g.status,
           COALESCE(g.id=selected.id, FALSE) AS is_current,
           COALESCE(n.node_count, 0) AS node_count,
           COALESCE(n.done_count, 0) AS done_count,
           COALESCE(n.current_node, '') AS current_node,
           COALESCE(n.concepts, ARRAY[]::text[]) AS concepts,
           (SELECT count(*) FROM resources r
            WHERE r.user_id=$1 AND r.tenant_id=$2 AND (
                r.goal_id=g.id OR r.id IN (
                    SELECT resource_id FROM path_items WHERE path_id=p.id
                    UNION SELECT m.resource_id FROM path_item_materials m
                    JOIN path_items pi ON pi.id=m.item_id WHERE pi.path_id=p.id
                ) OR r.task_id IN (SELECT id FROM tasks WHERE goal_id=g.id)
            )) AS resource_count
    FROM owned g CROSS JOIN selected
    LEFT JOIN LATERAL (
        SELECT id FROM learning_paths
        WHERE goal_id=g.id AND user_id=$1 AND tenant_id=$2
        ORDER BY created_at DESC, id DESC LIMIT 1
    ) p ON TRUE
    LEFT JOIN LATERAL (
        SELECT count(*) AS node_count,
               count(*) FILTER (WHERE mastery_status='done') AS done_count,
               (array_agg(COALESCE(NULLIF(concept, ''), objective, '')
                   ORDER BY (mastery_status='in_progress') DESC NULLS LAST,
                            sequence, id)
                   FILTER (WHERE COALESCE(mastery_status, 'not_started')<>'done'))[1]
                   AS current_node,
               (array_agg(concept ORDER BY sequence, id)
                   FILTER (WHERE COALESCE(concept, '')<>''))[1:3] AS concepts
        FROM path_items WHERE path_id=p.id
    ) n ON TRUE
    ORDER BY g.created_at DESC, g.id DESC LIMIT 100
"""

GOAL_DETAIL = """
    SELECT id::text AS space_id, user_id, tenant_id,
           COALESCE(course, '') AS course, goal_text AS title, COALESCE(status, 'active') AS status
    FROM learning_goals WHERE id::text=$1
"""

LATEST_PATH = """
    SELECT id, COALESCE(summary, '') AS summary,
           COALESCE(strategy, '') AS strategy
    FROM learning_paths WHERE goal_id=$1 AND user_id=$2 AND tenant_id=$3
    ORDER BY created_at DESC, id DESC LIMIT 1
"""

PATH_ITEMS = """
    SELECT id AS item_id, sequence, COALESCE(task_ref, '') AS task_ref,
           COALESCE(resource_type, '') AS resource_type,
           COALESCE(concept, '') AS concept, COALESCE(objective, '') AS objective,
           COALESCE(rationale, '') AS rationale, COALESCE(difficulty, 0) AS difficulty,
           COALESCE(mastery_status, 'not_started') AS mastery_status,
           learning_feedback::text AS learning_feedback, knowledge_points
    FROM path_items WHERE path_id=$1 ORDER BY sequence, id
"""

PATH_ITEM_RESOURCES = """
    WITH node_links AS (__NODE_RESOURCE_LINKS__)
    SELECT DISTINCT ON (pi.id, r.id)
           pi.id AS item_id, r.id::text AS resource_id, r.type,
           COALESCE(r.meta->>'title', r.type) AS title,
           COALESCE(r.concept, '') AS concept,
           COALESCE(r.content, '') <> '' AS has_content,
           COALESCE(r.meta->>'provider', '') AS provider,
           COALESCE(r.meta->>'source_label', '') AS source_label,
           COALESCE(r.meta->>'href', '') AS href,
           COALESCE(r.meta->>'embed_url', '') AS embed_url,
           CASE WHEN COALESCE(r.meta->>'estimated_minutes', '') ~ '^[0-9]{1,6}$'
                THEN NULLIF((r.meta->>'estimated_minutes')::int, 0) END AS estimated_minutes,
           COALESCE(r.study_status, 'unread') AS study_status
    FROM path_items pi JOIN node_links links ON links.item_id=pi.id
    JOIN resources r ON r.id=links.resource_id
    WHERE pi.path_id=$4 AND r.user_id=$2 AND r.tenant_id=$3 AND links.goal_id=$1
    ORDER BY pi.id, r.id, (r.id=pi.resource_id) DESC, r.created_at DESC
""".replace("__NODE_RESOURCE_LINKS__", NODE_RESOURCE_LINKS)

GOAL_RESOURCES = """
    SELECT r.id::text AS resource_id, r.type,
           COALESCE(r.meta->>'title', r.type) AS title,
           COALESCE(r.concept, '') AS concept,
           COALESCE(r.content, '')<>'' AS has_content,
           COALESCE(r.meta->>'provider', '') AS provider,
           COALESCE(r.meta->>'source_label', '') AS source_label,
           COALESCE(r.meta->>'href', '') AS href,
           COALESCE(r.meta->>'embed_url', '') AS embed_url,
           CASE WHEN COALESCE(r.meta->>'estimated_minutes', '') ~ '^[0-9]{1,6}$'
                THEN NULLIF((r.meta->>'estimated_minutes')::int, 0) END AS estimated_minutes,
           COALESCE(r.study_status, 'unread') AS study_status,
           count(*) OVER () AS total
    FROM resources r WHERE r.user_id=$2 AND r.tenant_id=$3 AND (
        r.goal_id=$1 OR r.id IN (
            SELECT resource_id FROM path_items WHERE path_id=$4
            UNION SELECT m.resource_id FROM path_item_materials m
            JOIN path_items pi ON pi.id=m.item_id WHERE pi.path_id=$4
        ) OR r.task_id IN (SELECT id FROM tasks WHERE goal_id=$1)
    ) ORDER BY r.created_at, r.id LIMIT 200
"""
