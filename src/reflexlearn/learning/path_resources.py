# 同名知识点只能在同一目标内关联；跨目标复用必须显式绑定。
NODE_RESOURCE_LINKS = """
SELECT pi.id AS item_id, pi.path_id, lp.goal_id, r.id AS resource_id
FROM path_items pi
JOIN learning_paths lp ON lp.id=pi.path_id
JOIN learning_goals g ON g.id=lp.goal_id
JOIN resources r ON r.user_id=g.user_id AND r.tenant_id=g.tenant_id
  AND (r.id=pi.resource_id OR EXISTS (
      SELECT 1 FROM path_item_materials m WHERE m.item_id=pi.id AND m.resource_id=r.id
  ) OR (r.concept<>'' AND r.concept=pi.concept AND (
      r.goal_id=g.id OR r.task_id IN (SELECT id FROM tasks WHERE goal_id=g.id)
  )))
"""
