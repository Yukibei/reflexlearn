from __future__ import annotations

import hashlib
from uuid import UUID, uuid4

import asyncpg

from reflexlearn.common.auth import CurrentUser

from .models import MemoryReview, ModelReply, SkillName, StoredTurn, TutorMemory

MEMORY_COLUMNS = """memory_id::text, turn_id::text, goal_id, kind, scope,
                    content, evidence, status, version, created_at"""


def session_key(user: CurrentUser, session_id: str, goal_id: str) -> str:
    raw = "\0".join((user.tenant_id, user.user_id, goal_id, session_id))
    return hashlib.sha256(raw.encode()).hexdigest()


async def load_memories(
    pool: asyncpg.Pool, user: CurrentUser, goal_id: int | None,
) -> list[TutorMemory]:
    rows = await pool.fetch(
        f"""SELECT {MEMORY_COLUMNS} FROM tutor_memories
            WHERE user_id=$1 AND tenant_id=$2 AND status IN ('pending','confirmed')
              AND (scope='account' OR goal_id=$3)
            ORDER BY created_at DESC, memory_id DESC LIMIT 40""",
        user.user_id, user.tenant_id, goal_id,
    )
    return [TutorMemory.model_validate(dict(row)) for row in rows]


async def load_history(
    pool: asyncpg.Pool, user: CurrentUser, raw_session_id: str, goal_id: str,
) -> list[StoredTurn]:
    if not raw_session_id:
        return []
    rows = await pool.fetch(
        """SELECT turn_id::text, user_message, assistant_message, skill, created_at
           FROM tutor_turns WHERE user_id=$1 AND tenant_id=$2 AND session_key=$3
           ORDER BY created_at DESC, turn_id DESC LIMIT 12""",
        user.user_id, user.tenant_id, session_key(user, raw_session_id, goal_id),
    )
    return [StoredTurn.model_validate(dict(row)) for row in reversed(rows)]


async def save_turn(
    pool: asyncpg.Pool, user: CurrentUser, raw_session_id: str, goal_id: str,
    message: str, reply: ModelReply, skill: SkillName,
) -> None:
    turn_id = uuid4()
    async with pool.acquire() as conn, conn.transaction():
        await conn.execute(
            """INSERT INTO tutor_turns
               (turn_id,user_id,tenant_id,session_key,goal_id,skill,user_message,assistant_message)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8)""",
            turn_id, user.user_id, user.tenant_id,
            session_key(user, raw_session_id, goal_id), int(goal_id) if goal_id else None,
            skill, message, reply.answer,
        )
        for candidate in reply.memories:
            # 只接受可在本轮用户原话逐字定位的依据，模型推测留给用户核对。
            if candidate.evidence not in message:
                continue
            if candidate.scope == "goal" and not goal_id:
                continue
            bound_goal = int(goal_id) if candidate.scope == "goal" else None
            fingerprint = hashlib.sha256(
                f"{candidate.kind}\0{candidate.scope}\0{bound_goal}\0{candidate.content.casefold()}".encode()
            ).hexdigest()
            memory_id = await conn.fetchval(
                """INSERT INTO tutor_memories
                   (memory_id,user_id,tenant_id,turn_id,goal_id,kind,scope,content,evidence,fingerprint)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                   ON CONFLICT (tenant_id,user_id,fingerprint) DO NOTHING RETURNING memory_id""",
                uuid4(), user.user_id, user.tenant_id, turn_id, bound_goal,
                candidate.kind, candidate.scope, candidate.content, candidate.evidence, fingerprint,
            )
            if memory_id:
                await conn.execute(
                    """INSERT INTO tutor_memory_versions(memory_id,version,content,status)
                       VALUES ($1,1,$2,'pending')""", memory_id, candidate.content,
                )


async def review_memory(
    pool: asyncpg.Pool, user: CurrentUser, memory_id: UUID, review: MemoryReview,
) -> TutorMemory | None:
    async with pool.acquire() as conn, conn.transaction():
        row = await conn.fetchrow(
            f"""UPDATE tutor_memories
                SET status=$4, content=COALESCE($5,content), version=version+1
                WHERE memory_id=$1 AND user_id=$2 AND tenant_id=$3 AND version=$6
                  AND ((status='pending' AND $4 IN ('confirmed','rejected'))
                    OR (status='confirmed' AND $4 IN ('confirmed','forgotten')))
                RETURNING {MEMORY_COLUMNS}""",
            memory_id, user.user_id, user.tenant_id,
            review.status, review.content, review.version,
        )
        if not row:
            return None
        memory = TutorMemory.model_validate(dict(row))
        await conn.execute(
            """INSERT INTO tutor_memory_versions(memory_id,version,content,status)
               VALUES ($1,$2,$3,$4)""",
            memory_id, memory.version, memory.content, memory.status,
        )
        return memory
