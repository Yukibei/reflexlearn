from .models import LearningUnit, LibraryTopic


TOPICS: tuple[LibraryTopic, ...] = (
    LibraryTopic(topic_id="computer-science", title="计算机基础", description="用搜索、排序与复杂度理解解决问题的方法。"),
    LibraryTopic(topic_id="python", title="Python编程", description="从函数与集合开始，把问题写成程序。"),
    LibraryTopic(topic_id="data-math", title="数据与数学", description="认识数组、矩阵与表格，为建模准备数据。"),
    LibraryTopic(topic_id="machine-learning", title="机器学习", description="建立模型，理解损失，并用合理的方法评估。"),
    LibraryTopic(topic_id="deep-learning", title="深度学习", description="读懂训练循环、自动微分与验证过程。"),
    LibraryTopic(topic_id="llm", title="大模型与检索", description="理解语言模型，用可追溯的资料支持回答。"),
)


def materials(slug: str, *references: str) -> list[str]:
    return [f"catalog-guide-{slug}", *(f"catalog-{key}" for key in references), f"catalog-practice-{slug}"]


UNITS: tuple[LearningUnit, ...] = (
    LearningUnit(
        unit_id="algorithms", topic_id="computer-science", title="搜索、排序与复杂度直觉", level="入门",
        summary="通过同一个查找任务，比较逐个检查与不断缩小范围的做法。",
        outcomes=["解释算法的输入与输出", "说明二分查找为什么要求有序", "用比较次数描述规模变化"],
        resource_ids=materials("algorithms", "cs50-algorithms"),
        evidence="提交手工查找过程、比较次数，以及目标不存在时的处理方式。",
    ),
    LearningUnit(
        unit_id="python-functions", topic_id="python", title="函数、集合与学习记录统计", level="入门",
        summary="把一组学习记录转换为可复用的统计函数，区分返回值与打印。",
        outcomes=["用列表保存记录", "用函数返回统计结果", "处理空输入并解释自己的约定"],
        resource_ids=materials("python-functions", "cs50-python-functions", "python-collections", "cs50-python-video"),
        evidence="提交正常输入与空输入的结果，说明返回值和副作用的区别。",
    ),
    LearningUnit(
        unit_id="numpy-shapes", topic_id="data-math", title="数组形状与按轴计算", level="基础",
        summary="把样本、特征与二维数组对应起来，在运算前写清输入输出形状。",
        prerequisites=["python-functions"],
        outcomes=["区分行和列的业务含义", "解释axis参数", "判断逐元素乘法与矩阵乘法"],
        resource_ids=materials("numpy-shapes", "numpy-basics", "d2l-linear-algebra"),
        evidence="提交逐列统计与矩阵乘法的形状说明，并记录一个维度错误及修正。",
    ),
    LearningUnit(
        unit_id="pandas-cleaning", topic_id="data-math", title="表格读取、缺失值与清洗记录", level="基础",
        summary="处理一份明确标注为教学合成的小表格，先检查再决定清洗规则。",
        prerequisites=["python-functions"],
        outcomes=["检查字段与缺失值", "区分缺失和零", "记录去重与删除的理由"],
        resource_ids=materials("pandas-cleaning", "pandas-io", "pandas-missing"),
        evidence="提交清洗前后行数、缺失统计和规则说明，不使用编造的真实学习结论。",
    ),
    LearningUnit(
        unit_id="linear-model", topic_id="machine-learning", title="线性回归、误差与损失", level="基础",
        summary="先手算一次预测与均方误差，再理解训练如何寻找参数。",
        prerequisites=["numpy-shapes"],
        outcomes=["区分特征、标签与预测", "计算均方误差", "解释参数、学习率与损失之间的关系"],
        resource_ids=materials("linear-model", "google-linear", "d2l-gradient"),
        evidence="提交两组参数的预测、残差与均方误差，解释有限样本上的比较结论。",
    ),
    LearningUnit(
        unit_id="model-evaluation", topic_id="machine-learning", title="数据划分、基线与评估", level="基础",
        summary="用可复现的实验顺序区分训练、调参与最终测试，识别数据泄漏。",
        prerequisites=["linear-model", "pandas-cleaning"],
        outcomes=["说明训练集与测试集的用途", "建立常数预测基线", "解释预处理为什么只能在训练数据上拟合"],
        resource_ids=materials("model-evaluation", "sklearn-start", "sklearn-validation", "sklearn-pitfalls"),
        evidence="提交数据划分依据、基线与模型指标，并说明测试集是否参与了调参。",
    ),
    LearningUnit(
        unit_id="pytorch-training", topic_id="deep-learning", title="读懂第一轮神经网络训练", level="进阶",
        summary="沿数据、前向计算、损失、反向传播与更新的顺序追踪训练循环。",
        prerequisites=["model-evaluation"],
        outcomes=["区分梯度计算与参数更新", "解释清空梯度的作用", "区分训练模式与梯度记录"],
        resource_ids=materials("pytorch-training", "pytorch-basics", "karpathy-recipe"),
        evidence="提交一轮训练流程的逐步解释，区分实际运行记录与仅阅读代码。",
    ),
    LearningUnit(
        unit_id="rag-evidence", topic_id="llm", title="让检索结果成为回答依据", level="进阶",
        summary="从小型文档集出发，区分找到相关材料、生成回答与核验事实。",
        prerequisites=["python-functions", "model-evaluation"],
        outcomes=["区分检索与生成", "为回答标注来源和证据段", "在证据不足时保留不确定性"],
        resource_ids=materials("rag-evidence", "hf-llm-intro", "hf-semantic-search", "hf-rag", "jay-transformer"),
        evidence="提交可回答与不可回答问题的检索记录、引用片段和回答边界说明。",
    ),
)
