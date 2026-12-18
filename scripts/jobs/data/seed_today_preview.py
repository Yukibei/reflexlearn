"""替换本机今日页的占位资料，保留已有学习记录。"""

import asyncio
from urllib.parse import urlsplit

import asyncpg

from reflexlearn.common.config import get_settings
from reflexlearn.learning.nodes.materials import material_metadata
from reflexlearn.learning.nodes.models import MaterialInput
from reflexlearn.learning.path_ops import _recalc_goal_progress
from reflexlearn.learning.path_resources import NODE_RESOURCE_LINKS
from today_lessons import PYTHON_UNITS, REGRESSION_UNITS

MARKER = "today-ui-preview"
ML_TITLE = "机器学习入门：从回归模型到训练评估"
OLD_ML = "【演示】" + ML_TITLE
OLD_PYTHON = "【演示】Python基础巩固（尚未规划路线）"
PROFILE_NOTE = "界面演示样本，用于检查长文本与滚动；不代表你的真实学习画像或测评结果。"


def lesson_metadata(unit: MaterialInput) -> str:
    meta = material_metadata(unit)
    meta.source_label = "配套练习" if unit.type == "quiz" else "站内讲义"
    return meta.model_dump_json()


async def add_python_units(conn: asyncpg.Connection, owner: str, tenant: str, goal: int) -> None:
    stages = await conn.fetch(
        """SELECT id, concept, sequence FROM path_items WHERE path_id=(
             SELECT id FROM learning_paths WHERE goal_id=$1 AND user_id=$2 AND tenant_id=$3
             ORDER BY created_at DESC, id DESC LIMIT 1
           ) ORDER BY sequence FOR UPDATE""",
        goal, owner, tenant,
    )
    topics = ("分支、循环", "列表、字典", "文件读写", "文件统计工具")
    if len(stages) != len(topics) or any(
        row["sequence"] != n or topics[n - 1] not in row["concept"]
        for n, row in enumerate(stages, 1)
    ):
        raise RuntimeError("Python 路线已变更，未写入课程")
    for number, unit in reversed(PYTHON_UNITS):
        stage = stages[number - 1]
        resource = await conn.fetchval(
            """INSERT INTO resources(goal_id,user_id,tenant_id,visibility,type,concept,content,meta)
               VALUES($1,$2,$3,'private',$4,$5,$6,$7::jsonb) RETURNING id""",
            goal, owner, tenant, unit.type, stage["concept"], unit.content, lesson_metadata(unit),
        )
        await conn.execute(
            "INSERT INTO path_item_materials(item_id,resource_id) VALUES($1,$2)", stage["id"], resource,
        )


async def replace_regression_units(conn: asyncpg.Connection, owner: str, tenant: str, goal: int) -> None:
    # 仅替换内容仍与原始模板一致的资料。
    signatures = (
        "c1d12356d72a25a2bb809df00b928d94", "b074bb2ea7f64bfbb28a9d705d0edf8e",
        "059be0cba180b589fe7a83d0c1fcf5f1", "49d1dcd0699d2da3d0adb959808cc05b",
        "5e1ca65a1ae92726a46b5b49f5cbb151", "62fc9c9bc7a995b8f85a1f470a9dab48",
        "85bee7faa960fb751af9823f1539c44e", "be4b3a919fc9f643db873586ed5743da",
    )
    for (key, title, minutes, body), signature in zip(REGRESSION_UNITS, signatures, strict=True):
        unit = MaterialInput(
            type="quiz" if key == "参数更新手算" else "doc",
            title=title, content=f"# {title}\n\n{body}", estimated_minutes=minutes,
        )
        changed = await conn.execute(
            """UPDATE resources SET type=$4,content=$5,meta=$6::jsonb
               WHERE user_id=$1 AND tenant_id=$2 AND goal_id=$3 AND meta->>'seed_kind'=$7
               AND md5(content)=$8 AND strpos(meta->>'title',$9)>0""",
            owner, tenant, goal, unit.type, unit.content, lesson_metadata(unit), MARKER, signature, key,
        )
        if changed != "UPDATE 1":
            raise RuntimeError(f"原始占位资料已变更，停止替换 {key}")
    for title, notice in (
        ("梯度下降知识卡：一次参数更新", "> 本站编写的学习单元样例；用于体验内容、练习与完成反馈，不代表测评结果。"),
        ("梯度下降手算与边界自查", "> 练习样例；在节点完成反馈中记录作答。本页不进行自动评分。"),
    ):
        await conn.execute(
            """UPDATE resources SET meta=jsonb_set(meta,'{title}',to_jsonb($4::text)),
                   content=replace(content,$5::text || chr(10) || chr(10),'')
               WHERE user_id=$1 AND tenant_id=$2 AND goal_id=$3
               AND meta->>'origin'='node_material' AND meta->>'title'=$6""",
            owner, tenant, goal, title, notice, "【样例】" + title,
        )
    path = await conn.fetchval(
        """UPDATE learning_paths SET summary='从线性回归到模型验证',strategy='pedagogy_rule'
           WHERE user_id=$1 AND tenant_id=$2 AND goal_id=$3 AND strategy='ui_preview'
           AND summary='演示路线；节点状态为界面样本，不是真实学习历史。' RETURNING id""",
        owner, tenant, goal,
    )
    if path is None:
        raise RuntimeError("回归路线已变更，停止写入")
    await conn.execute(
        f"""WITH links AS ({NODE_RESOURCE_LINKS})
            UPDATE path_items pi SET mastery_status='not_started'
            WHERE pi.path_id=$1 AND pi.learning_feedback IS NULL
              AND pi.rationale='演示节点状态，仅供界面观察。'
              AND ((pi.sequence=1 AND pi.concept='回归任务与数据' AND pi.mastery_status='done')
                OR (pi.sequence=3 AND pi.concept='梯度下降' AND pi.mastery_status='in_progress'))
              AND NOT EXISTS (
                SELECT 1 FROM links JOIN resources r ON r.id=links.resource_id
                WHERE links.item_id=pi.id AND (r.study_status<>'unread' OR r.status_updated_at IS NOT NULL)
              )""",
        path,
    )
    await _recalc_goal_progress(conn, path)
    await conn.execute(
        """UPDATE path_items SET rationale='' WHERE path_id=$1 AND rationale='演示节点状态，仅供界面观察。'""",
        path,
    )


async def remove_placeholders(conn: asyncpg.Connection, owner: str, tenant: str, goal: int) -> None:
    mistakes = await conn.execute(
        """DELETE FROM mistakes WHERE user_id=$1 AND tenant_id=$2 AND mistake_id=ANY($3::text[])
           AND status='open' AND question LIKE '【演示题】%'
           AND answer='这是一份待完善的演示作答，尚未提供完整解释。'
           AND (analysis::jsonb='{}'::jsonb OR md5(analysis::text)='96fb82b84f00d987bb65180d76e0007c')""",
        owner, tenant, [f"{MARKER}:{goal}:{i}" for i in range(6)],
    )
    profiles = await conn.execute(
        """DELETE FROM learner_profiles WHERE user_id=$1 AND dimensions->>'source_note'=$2
           AND dimensions->>'goal'=$3 AND md5(dimensions::text)='93ea9529386b3a19ca7173dfd1571217'""",
        owner, PROFILE_NOTE, OLD_ML,
    )
    history = await conn.execute(
        """DELETE FROM profile_history WHERE user_id=$1 AND dimensions->>'source_note'=$2
           AND dimensions->>'goal'=$3 AND md5(dimensions::text) IN
           ('ee2a3bee814c8d94822defcb0adaad71','872ac0b490b8527c97c921de33788b20')""",
        owner, PROFILE_NOTE, OLD_ML,
    )
    print(f"mistakes={mistakes} profiles={profiles} history={history}")


async def refresh(conn: asyncpg.Connection, owner: str, tenant: str) -> None:
    rows = await conn.fetch(
        """SELECT id,goal_text FROM learning_goals WHERE user_id=$1 AND tenant_id=$2
           AND course=$3 AND goal_text IN ($4,$5) ORDER BY id FOR UPDATE""",
        owner, tenant, MARKER, OLD_ML, OLD_PYTHON,
    )
    if not rows:
        print("没有待替换的占位课程")
        return
    goals: dict[str, int] = {row["goal_text"]: row["id"] for row in rows}
    if len(rows) != 2 or len(goals) != 2:
        raise RuntimeError("目标不匹配，停止写入")
    await add_python_units(conn, owner, tenant, goals[OLD_PYTHON])
    await replace_regression_units(conn, owner, tenant, goals[OLD_ML])
    await remove_placeholders(conn, owner, tenant, goals[OLD_ML])
    for old, title, course in ((OLD_PYTHON, "Python 基础巩固", "Python"), (OLD_ML, ML_TITLE, "机器学习")):
        await conn.execute(
            """UPDATE learner_dossier_versions SET payload=jsonb_set(payload,'{goal}',to_jsonb($4::text))
               WHERE user_id=$1 AND tenant_id=$2 AND goal_id=$3 AND payload->>'goal'=$5""",
            owner, tenant, goals[old], title, old,
        )
        await conn.execute(
            "UPDATE learning_goals SET goal_text=$4,course=$5 WHERE user_id=$1 AND tenant_id=$2 AND id=$3",
            owner, tenant, goals[old], title, course,
        )


async def main() -> None:
    settings = get_settings()
    if settings.app_env != "development" or urlsplit(settings.database_url).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise RuntimeError("仅允许操作本地开发数据库")
    conn = await asyncpg.connect(settings.database_url)
    try:
        async with conn.transaction():
            await refresh(conn, settings.auth_demo_username, settings.auth_demo_tenant_id)
        print("课程整理完成")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
