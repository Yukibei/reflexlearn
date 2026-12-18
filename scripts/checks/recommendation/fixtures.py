from dataclasses import dataclass, field
import secrets
from uuid import uuid4

import asyncpg
from qdrant_client import models

from reflexlearn.accounts.passwords import hash_password
from reflexlearn.common.config import get_settings
from reflexlearn.common.db import get_qdrant
from reflexlearn.learning.recommendation.vector.indexing import point_id


@dataclass(frozen=True)
class Identity:
    username: str
    password: str
    tenant: str
    role: str = "student"


@dataclass
class Fixture:
    pool: asyncpg.Pool
    tenant: str = field(default_factory=lambda: f"verify-{uuid4().hex}")
    identities: list[Identity] = field(default_factory=list)
    goal_id: int = 0
    item_id: int = 0

    async def create(self) -> None:
        for label, role, tenant in (
            ("manager", "admin", self.tenant),
            ("learner", "student", self.tenant),
            ("peer", "student", self.tenant),
            ("outsider", "student", f"{self.tenant}-other"),
        ):
            identity = Identity(f"verify_{label}_{uuid4().hex[:12]}", secrets.token_urlsafe(24), tenant, role)
            self.identities.append(identity)
            await self.pool.execute(
                "INSERT INTO users(id,role,tenant_id,password_hash,password_alg,disabled) "
                "VALUES($1,$2,$3,$4,'pbkdf2_sha256',FALSE)",
                identity.username, role, tenant, hash_password(identity.password),
            )
        learner = self.identities[1]
        self.goal_id = await self.pool.fetchval(
            "INSERT INTO learning_goals(user_id,tenant_id,course,goal_text,status) "
            "VALUES($1,$2,'Python','Python 函数','active') RETURNING id", learner.username, self.tenant,
        )
        await self.pool.execute("UPDATE users SET today_goal_id=$1 WHERE id=$2", self.goal_id, learner.username)
        path_id: int = await self.pool.fetchval(
            "INSERT INTO learning_paths(user_id,tenant_id,goal_id,summary,strategy) "
            "VALUES($1,$2,$3,'独立验收路线','verification') RETURNING id",
            learner.username, self.tenant, self.goal_id,
        )
        self.item_id = await self.pool.fetchval(
            "INSERT INTO path_items(path_id,sequence,concept,resource_type,objective) "
            "VALUES($1,1,'Python 函数','doc','验证资料与学习记录联动') RETURNING id", path_id,
        )

    async def cleanup(self) -> None:
        if not self.identities:
            return
        names = [identity.username for identity in self.identities]
        ids: list[str] = [row["resource_id"] for row in await self.pool.fetch(
            "SELECT resource_id FROM library_catalog WHERE tenant_id=$1", self.tenant,
        )]
        if ids and await get_qdrant().collection_exists(get_settings().resource_collection):
            await get_qdrant().delete(get_settings().resource_collection, models.PointIdsList(
                points=[point_id(self.tenant, resource_id) for resource_id in ids],
            ), wait=True)
        async with self.pool.acquire() as conn, conn.transaction():
            await conn.execute(
                "DELETE FROM path_items WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id=ANY($1::text[]))", names,
            )
            await conn.execute("DELETE FROM learning_paths WHERE user_id=ANY($1::text[])", names)
            await conn.execute("DELETE FROM resources WHERE user_id=ANY($1::text[])", names)
            await conn.execute("DELETE FROM learning_goals WHERE user_id=ANY($1::text[])", names)
            await conn.execute("DELETE FROM library_catalog WHERE tenant_id=$1", self.tenant)
            await conn.execute("DELETE FROM audit_events WHERE user_id=ANY($1::text[])", names)
            await conn.execute("DELETE FROM users WHERE id=ANY($1::text[])", names)
        print("temporary_data_cleanup=ok")
