## 任务

为一组学习时长编写函数 `average_minutes(records: list[float]) -> float | None`。

- 输入 `[20, 30, 10]` 时，返回平均值。
- 输入 `[]` 时返回 `None`，表示没有可用于统计的记录。
- 输入 `[0, 0]` 时返回 `0.0`。零时长不是缺失记录。
- 函数返回结果，展示结果由调用方负责。

本练习假定输入是非负的有限数字。说明遇到负数、文字或缺失值时应在何处检查，不要求本题实现完整输入系统。

## 提交记录

提交函数、三组输入的实际输出，以及你对 `print` 与 `return` 的解释。如果仅阅读和推演，写明“尚未运行”，将手算与实际输出区分记录。

## 参考思路

```python
def average_minutes(records: list[float]) -> float | None:
    if not records:
        return None
    return sum(records) / len(records)
```

三组输入按数学推导分别得到 `20.0`、`None` 和 `0.0`。不要使用 `if not result` 区分“没有记录”和“平均值为零”，应判断 `result is None`。

`return` 把值交给调用方，调用方可以继续计算或展示；`print` 只负责输出，不会替代函数返回值。类型标注本身不会自动完成运行时输入验证。
