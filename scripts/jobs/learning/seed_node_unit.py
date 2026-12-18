"""给本机回归课程补充梯度下降讲义与练习。"""
from __future__ import annotations

import asyncio
from urllib.parse import urlsplit

import asyncpg

from reflexlearn.common.config import get_settings
from reflexlearn.learning.nodes.materials import save_material
from reflexlearn.learning.nodes.models import MaterialInput


LESSON = r"""# 梯度下降：完成一次参数更新

## 核心概念

用 $\hat y=wx$ 预测一个样本，损失为 $L(w)=(wx-y)^2$。梯度说明损失随参数变化的局部方向；更新时沿梯度反方向移动：

$$w_{new}=w-\eta\frac{dL}{dw}$$

这里 $\eta$ 是学习率。增大学习率会放大单次更新，但并不保证下降得更好。

## 手算示例

取 $x=1$、$y=2$、$w=0$。当前损失为4，梯度 $2(wx-y)x=-4$。

| 学习率 | 更新后的参数 | 新损失 |
| --- | --- | --- |
| 0.1 | 0.4 | 2.56 |
| 1.5 | 6 | 16 |

第二种更新跨得太远，损失反而增大。这是单样本、一维模型的例子，不代表所有任务都适合同一个学习率。

## 自查

- 能否说明为什么更新式里有减号？
- 能否独立计算学习率为0.25时的参数与新损失？
- 训练损失下降，是否就说明模型对新样本也有效？为什么？

## 下一步

先完成手算练习，再对照本节点的Google课程或scikit-learn文档阅读。外部资料保留原始来源，通过原平台打开。
"""

QUIZ = """# 梯度下降手算练习

1. 沿用知识卡的样本，学习率取0.25，求更新后的参数和损失。
2. 若某次梯度为零，能否直接断言在任何模型中都找到了全局最小值？
3. 模型在训练集损失下降，但验证集损失上升，你会直接增大学习率吗？说明理由。

## 对照要点

1. 参数变为1，损失为1。
2. 不能；还需要考虑函数形状、驻点性质等条件。
3. 不能只凭这一现象调整学习率，需要检查泛化、数据划分与过拟合等因素。
"""


async def main() -> None:
    settings = get_settings()
    if settings.app_env != "development" or urlsplit(settings.database_url).hostname not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("配套资料只允许写入本地开发数据库")
    pool = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=2)
    try:
        async with pool.acquire() as conn:
            item_id = await conn.fetchval(
                "SELECT pi.id FROM path_items pi JOIN learning_paths lp ON lp.id=pi.path_id "
                "JOIN learning_goals g ON g.id=lp.goal_id "
                "WHERE g.user_id=$1 AND g.tenant_id=$2 AND g.course='机器学习' "
                "AND g.goal_text='机器学习入门：从回归模型到训练评估' "
                "AND pi.concept='梯度下降' ORDER BY lp.created_at DESC,lp.id DESC LIMIT 1",
                settings.auth_demo_username, settings.auth_demo_tenant_id,
            )
        if item_id is None:
            raise RuntimeError("未找到既有梯度下降节点；不新建目标或改动其他记录")
        materials = [
            MaterialInput(type="doc", title="梯度下降知识卡：一次参数更新", content=LESSON),
            MaterialInput(type="quiz", title="梯度下降手算与边界自查", content=QUIZ),
            MaterialInput(type="reading", title="Google机器学习速成课程：梯度下降", href="https://developers.google.com/machine-learning/crash-course/linear-regression/gradient-descent"),
            MaterialInput(type="reading", title="scikit-learn：随机梯度下降与特征缩放", href="https://scikit-learn.org/stable/modules/sgd.html"),
            MaterialInput(type="external_video", title="3Blue1Brown：梯度下降如何帮助神经网络学习（原作者图文与视频页）", href="https://www.3blue1brown.com/lessons/gradient-descent/"),
        ]
        for material in materials:
            await save_material(pool, item_id, material, user_id=settings.auth_demo_username, tenant_id=settings.auth_demo_tenant_id)
        async with pool.acquire() as conn:
            await conn.execute(
                "UPDATE path_items SET knowledge_points=$2 WHERE id=$1 AND cardinality(knowledge_points)=0",
                item_id, ["梯度与参数更新方向", "学习率与步长", "损失变化与收敛边界"],
            )
        print(f"node_unit_sample=ok materials={len(materials)} progress_unchanged=true")
    finally:
        await pool.close()


if __name__ == "__main__":
    asyncio.run(main())
