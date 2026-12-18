from __future__ import annotations

import asyncio
import sys
from uuid import uuid4

import httpx

from reflexlearn.api.routes.auth import LoginResponse, RegisterRequest
from reflexlearn.learning.review.models import (
    AttemptCreate, CauseConfirmation, MistakeCreate, MistakeItem, ReviewPatch,
)


async def check_mistake_workflow(client: httpx.AsyncClient, api: str) -> str:
    print("[说明] 将创建两个隔离验收账户和一条带标记的错题，不使用个人学习数据。")
    tokens: list[str] = []
    for _ in range(2):
        value = RegisterRequest(account=f"review-check-{uuid4().hex}@example.invalid", password=uuid4().hex)
        response = await client.post(f"{api}/auth/register", json=value.model_dump())
        response.raise_for_status()
        session = LoginResponse.model_validate_json(response.text)
        client.cookies.clear()
        if not session.access_token:
            raise RuntimeError("此脚本仅用于返回验收令牌的本地开发环境")
        tokens.append(session.access_token)
    owner = {"Authorization": f"Bearer {tokens[0]}"}
    other = {"Authorization": f"Bearer {tokens[1]}"}
    value = MistakeCreate(
        question="【验收】梯度下降中，参数为什么要沿负梯度方向更新？",
        answer="沿正梯度增加参数。", expected="负梯度是当前位置一阶近似下函数下降最快的方向。", concept="梯度下降",
    )
    created = await client.post(f"{api}/mistakes", headers=owner, json=value.model_dump())
    created.raise_for_status()
    item = MistakeItem.model_validate_json(created.text)
    path = f"{api}/mistakes/{item.mistake_id}"
    reflected = await client.post(path + "/reflect", headers=owner)
    reflected.raise_for_status()
    reflection = MistakeItem.model_validate_json(reflected.text)
    assert reflection.status == "open" and reflection.analysis.reflection and not reflection.analysis.reflection.confirmed
    blocked = await client.patch(path + "/review", headers=owner, json=ReviewPatch(review_status="reviewed").model_dump())
    assert blocked.status_code == 422
    cause = CauseConfirmation(category="概念不清", cause="混淆了梯度增加方向与损失下降方向。")
    confirmed = await client.patch(path + "/reflection", headers=owner, json=cause.model_dump())
    confirmed.raise_for_status()
    planned = await client.post(path + "/plan", headers=owner)
    planned.raise_for_status()
    plan = MistakeItem.model_validate_json(planned.text).analysis.remedial_plan
    assert plan and len(plan.steps) == 4
    resources = await client.post(path + "/resources", headers=owner)
    resources.raise_for_status()
    pack = MistakeItem.model_validate_json(resources.text).analysis.targeted_resources
    assert pack is not None and pack.message
    assert all(resource.href and resource.source_label for resource in pack.resources)
    attempt = AttemptCreate(answer="先按导数核对方向，沿负梯度更新参数。", reflection="修正符号，并用一元二次函数核对下降方向。", outcome="improved")
    retried = await client.post(path + "/attempts", headers=owner, json=attempt.model_dump())
    retried.raise_for_status()
    completed = await client.patch(path + "/review", headers=owner, json=ReviewPatch(review_status="reviewed").model_dump())
    completed.raise_for_status()
    reviewed = MistakeItem.model_validate_json(completed.text)
    assert reviewed.status == "reviewed" and reviewed.analysis.reviewed_at
    assert reviewed.answer == value.answer and len(reviewed.analysis.attempts) == 1
    reread = await client.get(path, headers=owner)
    reread.raise_for_status()
    assert MistakeItem.model_validate_json(reread.text) == reviewed
    denied = await client.post(path + "/resources", headers=other)
    assert denied.status_code == 403
    print(f"[OK] 错题录入、错因确认、补救建议、重新作答、自评复盘与权限；id={item.mistake_id}")
    return item.mistake_id


async def main(port: str) -> None:
    api = f"http://127.0.0.1:{int(port)}/api"
    async with httpx.AsyncClient(timeout=30, trust_env=False) as client:
        response = await client.get(f"{api}/health")
        response.raise_for_status()
        await check_mistake_workflow(client, api)


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
