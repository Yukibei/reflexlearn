import argparse
import asyncio
from pathlib import Path

from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.library.acquisition.collection import collect_sources
from reflexlearn.learning.library.acquisition.models import CollectionReport, SourceList


async def main() -> None:
    configure_logging()
    parser = argparse.ArgumentParser(description="核对指定公开来源，只收集元信息和链接")
    parser.add_argument("sources", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--resume", action="store_true", help="保留已核对条目，只重新处理未成功的来源")
    args = parser.parse_args()
    sources = SourceList.model_validate_json(args.sources.read_text(encoding="utf-8"))
    previous = CollectionReport()
    if args.resume and args.output.exists():
        previous = CollectionReport.model_validate_json(args.output.read_text(encoding="utf-8"))
    source_keys = {source.key for source in sources.items}
    retained = [item for item in previous.items if item.key in source_keys]
    verified = {item.key for item in retained}
    report = await collect_sources([source for source in sources.items if source.key not in verified])
    report = CollectionReport(items=[*retained, *report.items], failures=report.failures)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(report.model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"核对成功 {len(report.items)}，未收录 {len(report.failures)}；清单：{args.output}")
    if report.failures:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
