import hashlib
from uuid import NAMESPACE_URL, uuid5


def document_id(tenant_id: str, user_id: str, course_id: str, filename: str, raw: bytes, visibility: str) -> str:
    digest = hashlib.sha256(raw).hexdigest()
    return str(uuid5(NAMESPACE_URL, f"{tenant_id}::{user_id}::{course_id}::{filename}::{digest}::{visibility}"))
