"""首次安装时创建开发配置，保留自定义环境。"""

import secrets
from pathlib import Path


def main() -> None:
    target = Path(".env")
    if target.exists():
        print("保留已有 .env，未重新生成凭据。")
        return
    template = Path(".env.example").read_text(encoding="utf-8")
    keys = {"AUTH_SECRET_KEY", "AUTH_DEMO_PASSWORD", "ADMIN_PASSWORD"}
    with target.open("x", encoding="utf-8") as output:
        for line in template.splitlines():
            if line.endswith("=") and line[:-1] in keys:
                line += secrets.token_urlsafe(36)
            print(line, file=output)


if __name__ == "__main__":
    main()
