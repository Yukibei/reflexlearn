from __future__ import annotations

import base64
import binascii


def validate_avatar(value: str) -> str:
    if not value:
        return value
    header, separator, encoded = value.partition(",")
    if not separator or header != "data:image/jpeg;base64":
        raise ValueError("头像需为裁切后的 JPEG 图片")
    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("头像内容无效，请重新选择图片") from exc
    if len(content) > 180_000 or not content.startswith(b"\xff\xd8\xff") or not content.endswith(b"\xff\xd9"):
        raise ValueError("头像内容无效或超过大小限制")
    return value
