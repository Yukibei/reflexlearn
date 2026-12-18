import re


def clean_learning_topic(text: str) -> str:
    text = re.sub(r"【[^】]*】|\[(?:演示|测试)[^]]*\]", " ", text)
    text = re.sub(r"[（(](?:尚未|未规划|演示|测试|已完成|进行中)[^）)]*[）)]", " ", text)
    text = re.sub(r"第[一二三四五六七八九十百\d]+(?:阶段|步骤|部分|章|节)[：:\s]*", " ", text)
    return " ".join(text.split()).strip(" ：:")


def learning_queries(goal: str, concept: str = "", knowledge_points: list[str] | None = None) -> list[str]:
    goal = clean_learning_topic(goal)
    domain = re.findall(r"[A-Za-z][A-Za-z0-9+#.-]*", goal)
    domain = [word for word in domain if word.casefold() not in {"learn", "learning", "the", "and", "for", "with", "to"}][:2]
    focus = [clean_learning_topic(point) for point in knowledge_points or [] if point.strip()]
    if not focus:
        focus = [clean_learning_topic(concept) or goal]
    queries: list[str] = []
    for topic in focus:
        prefix = [word for word in domain if word.casefold() not in topic.casefold()]
        query = " ".join([*prefix, topic])[:100].strip()
        if query and query not in queries:
            queries.append(query)
        if len(queries) == 2:
            break
    return queries
