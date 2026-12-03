"""Тематические снимки исходников Next.js (Python 3.9+, без зависимостей).

Положите скрипт в корень проекта. Запуск: py md_merge_next_split.py
Дополнительно единый снимок: py md_merge_next_split.py --single
В источники загружайте девять .md из recipe_app_snapshot/, а не --single.
Не включает значения .env, но секреты внутри исходников нужно проверять вручную.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import datetime
import io
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile

PROJECT_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = PROJECT_DIR / "recipe_app_snapshot"
OUTPUT_PATH = PROJECT_DIR / "all_recipe_app_code.md"

# Исходники, Prisma, миграции, скрипты и тесты.
SOURCE_DIRS = (
    "app",
    "src",
    "components",
    "lib",
    "hooks",
    "utils",
    "types",
    "context",
    "contexts",
    "data",
    "prisma",
    "scripts",
    "tests",
    "__tests__",
    "e2e",
    "examples",
)

# Важные файлы конфигурации и документации в корне проекта.
ROOT_FILES = (
    "package.json",
    "tsconfig.json",
    "next.config.ts",
    "next.config.js",
    "next.config.mjs",
    "eslint.config.mjs",
    "eslint.config.js",
    "eslint.config.ts",
    ".eslintrc.json",
    ".eslintrc.js",
    ".eslintrc.cjs",
    "postcss.config.mjs",
    "postcss.config.js",
    "postcss.config.ts",
    "tailwind.config.ts",
    "tailwind.config.js",
    "prisma.config.ts",
    "prisma.config.js",
    "components.json",
    "playwright.config.ts",
    "playwright.config.mts",
    "vitest.config.ts",
    "vitest.config.mts",
    ".gitignore",
    "README.md",
    "md_merge_next_updated.py",
    "md_merge_next.py",
    "md_merge_next_split.py",
    "AGENTS.md",
)

# Расширения исходников, которые можно безопасно прочесть как текст.
LANGUAGES = {
    ".tsx": "tsx",
    ".ts": "typescript",
    ".mts": "typescript",
    ".jsx": "jsx",
    ".js": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".css": "css",
    ".scss": "scss",
    ".prisma": "prisma",
    ".sql": "sql",
    ".json": "json",
    ".md": "markdown",
    ".mdx": "mdx",
    ".py": "python",
    ".toml": "toml",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".graphql": "graphql",
    ".gql": "graphql",
    ".ps1": "powershell",
    ".sh": "bash",
    ".txt": "text",
}

# Не сканируем зависимости, сборки, кэш и сгенерированный код.
SKIP_DIRS = {
    ".git", ".next", "node_modules", ".turbo", ".cache", ".prisma",
    "dist", "build", "coverage", "generated", "__pycache__", ".venv", "venv",
    "storage", "test-results", "playwright-report", "recipe_app_snapshot",
    ".vercel", "out", ".pytest_cache",
}
SKIP_FILES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb",
              "bun.lock", "next-env.d.ts", "tsconfig.tsbuildinfo"}
MAX_FILE_BYTES = 500_000  # Защита от случайного включения огромных файлов.
MAX_ASSET_NAMES = 150     # В public перечисляем только имена, не содержимое.



# Группы не пересекаются: каждый исходник попадает ровно в один файл.
GROUPS = {
    "00_project_structure.md": "Структура, конфигурация и документация",
    "01_database.md": "Prisma, миграции, seed и SQL-проверки",
    "02_backend.md": "HTTP API и серверная логика",
    "03_frontend.md": "Страницы, каталог, галерея и личный кабинет",
    "04_recipe_editor.md": "Редактор, черновики и клиентская работа с фото",
    "05_shared.md": "Общие компоненты, типы, клиентский API и валидация",
    "06_static_data.md": "Статические справочники и исходные рецепты",
    "07_styles.md": "Глобальные стили и CSS Modules",
    "08_tests.md": "Тесты, примеры JSON и вспомогательные скрипты",
}


def group_for(relative: str) -> str:
    parts = relative.split("/")
    if parts[0] == "src":
        parts = parts[1:]
    path = "/".join(parts)
    name = parts[-1]
    suffix = Path(name).suffix.lower()
    if len(parts) == 1 and relative in ROOT_FILES:
        return "08_tests.md" if suffix == ".py" else "00_project_structure.md"
    if parts[0] == "prisma" or path == "app/lib/prisma.ts" or path == "scripts/check-db.sql" or path.startswith("scripts/seed-"):
        return "01_database.md"
    if parts[0] in {"scripts", "tests", "__tests__", "e2e", "examples"} or re.search(r"\.(?:test|spec)\.[cm]?[jt]sx?$", name):
        return "08_tests.md"
    if suffix in {".css", ".scss"}:
        return "07_styles.md"
    if path.startswith(("app/recipes/_editor/", "app/recipes/new/", "app/lib/recipe-editor/")) or path == "app/types/recipe-draft.ts" or re.match(r"app/recipes/[^/]+/edit/", path):
        return "04_recipe_editor.md"
    if path.startswith(("app/data/", "data/")):
        return "06_static_data.md"
    if path.startswith(("app/api/", "app/lib/recipe-images/", "app/lib/recipe-import/")):
        # Эти модули также импортируются клиентом; расположение отражено в индексе.
        return "02_backend.md"
    if path in {"app/lib/auth.ts", "app/lib/current-user.ts", "app/lib/recipes.ts", "app/lib/recipe-dictionaries.ts", "app/lib/recipe-write-http.ts"}:
        return "02_backend.md"
    if path.startswith(("app/lib/", "app/ui/", "app/types/", "app/validation/", "app/providers/", "lib/", "components/", "hooks/", "utils/", "types/", "context/", "contexts/")):
        return "05_shared.md"
    if path.startswith("app/"):
        return "03_frontend.md"
    return "05_shared.md"


def allowed_relative(relative: str) -> bool:
    p = Path(relative)
    name = p.name
    low = name.lower()
    if any(part.lower() in SKIP_DIRS for part in p.parts[:-1]):
        return False
    if name in SKIP_FILES or low == "all_recipe_app_code.md" or low.startswith(".env") or low.endswith((".tsbuildinfo", ".pem", ".key", ".pfx", ".p12")):
        return False
    if low in {"credentials.json", "secrets.json", "service-account.json", "id_rsa", "id_ed25519"}:
        return False
    return p.suffix.lower() in LANGUAGES or relative in ROOT_FILES


def is_link(path: Path) -> bool:
    return path.is_symlink() or bool(getattr(path, "is_junction", lambda: False)())


def walk_files(directory: Path):
    if not directory.is_dir() or is_link(directory):
        return
    for root, dirs, names in os.walk(directory, followlinks=False):
        base = Path(root)
        dirs[:] = sorted(d for d in dirs if d.lower() not in SKIP_DIRS and not is_link(base / d))
        for name in sorted(names):
            p = base / name
            if p.is_file() and not is_link(p):
                yield p


def collect_files() -> list[Path]:
    found = {PROJECT_DIR / name for name in ROOT_FILES if (PROJECT_DIR / name).is_file() and not is_link(PROJECT_DIR / name)}
    for dirname in SOURCE_DIRS:
        found.update(walk_files(PROJECT_DIR / dirname))
    return sorted((p for p in found if allowed_relative(p.relative_to(PROJECT_DIR).as_posix())), key=lambda p: p.relative_to(PROJECT_DIR).as_posix())


def public_asset_names() -> list[str]:
    return sorted(p.relative_to(PROJECT_DIR).as_posix() for p in walk_files(PROJECT_DIR / "public"))


def example_env_names() -> list[str]:
    example = PROJECT_DIR / ".env.example"
    if not example.is_file() or is_link(example):
        return []
    pattern = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=")
    return sorted({m.group(1) for line in example.read_text(encoding="utf-8-sig").splitlines() if (m := pattern.match(line))})


def write_code_block(outfile, content: str, language: str) -> None:
    longest = max((len(m.group()) for m in re.finditer(r"`+", content)), default=0)
    fence = "`" * max(3, longest + 1)
    outfile.write(f"{fence}{language}\n")
    outfile.write(content)
    if content and not content.endswith("\n"):
        outfile.write("\n")
    outfile.write(f"{fence}\n")


def git(*args: str) -> str | None:
    try:
        result = subprocess.run(["git", "-C", str(PROJECT_DIR), *args], capture_output=True, encoding="utf-8", errors="replace", timeout=10, check=False)
        return result.stdout if result.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None


def git_info() -> str:
    commit = git("rev-parse", "HEAD")
    if commit is None:
        return "Git-коммит недоступен (Git не установлен, нет репозитория или нет коммитов).\n"
    branch = git("rev-parse", "--abbrev-ref", "HEAD")
    lines = [f"- HEAD: `{commit.strip()}`", f"- Ветка: `{branch.strip() if branch else 'неизвестна'}`"]
    # Только пути отобранных исходников, без содержимого diff и имён .env.
    def relevant(raw: str | None) -> list[str] | None:
        if raw is None:
            return None
        return sorted({p for p in raw.split("\0") if p and allowed_relative(p) and (p in ROOT_FILES or p.split("/")[0] in SOURCE_DIRS)})
    last = relevant(git("diff", "--no-renames", "--name-only", "-z", "HEAD^", "HEAD", "--"))
    working = relevant(git("diff", "--no-renames", "--name-only", "-z", "HEAD", "--"))
    untracked = relevant(git("ls-files", "--others", "--exclude-standard", "-z"))
    for title, paths in [("Изменения последнего коммита (HEAD^ → HEAD)", last), ("Незакоммиченные изменения относительно HEAD (staged + unstaged)", working), ("Новые неотслеживаемые исходники", untracked)]:
        lines.extend(["", f"### {title}", ""])
        lines.extend([f"- `{p}`" for p in paths] if paths else ["Нет." if paths == [] else "Недоступно (например, первый коммит)."])
    return "\n".join(lines) + "\n"


def stats(text: str) -> tuple[int, int, str]:
    # Эвристика, не токенизатор. Русский текст и разные модели могут отличаться.
    n = len(text)
    return len(text.encode("utf-8")), len(text.splitlines()), f"{math.ceil(n / 4):,}–{math.ceil(n / 3):,}".replace(",", " ")


def atomic_write(path: Path, text: str) -> None:
    if is_link(path):
        raise OSError(f"Отказ записи в ссылку: {path}")
    # Не оставляем частично записанный Markdown при ошибке.
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent, prefix=".snapshot-", suffix=".tmp", delete=False) as f:
            tmp = Path(f.name)
            f.write(text)
        os.replace(tmp, path)
    finally:
        if tmp is not None:
            tmp.unlink(missing_ok=True)


def merge_project_files(single: bool = False) -> None:
    if not (PROJECT_DIR / "package.json").is_file() or not ((PROJECT_DIR / "app").is_dir() or (PROJECT_DIR / "src" / "app").is_dir()):
        raise SystemExit("Поместите скрипт в корень Next.js-проекта (package.json и app/ или src/app/).")
    if is_link(OUTPUT_DIR):
        raise SystemExit("Папка снимков не должна быть ссылкой.")
    stamp = datetime.now().astimezone().isoformat(timespec="seconds")
    records = defaultdict(list)
    skipped = []
    for path in collect_files():
        relative = path.relative_to(PROJECT_DIR).as_posix()
        try:
            if path.stat().st_size > MAX_FILE_BYTES:
                skipped.append(f"{relative}: превышен лимит {MAX_FILE_BYTES} байт")
                continue
            content = path.read_text(encoding="utf-8-sig")
            if "\x00" in content:
                skipped.append(f"{relative}: бинарные данные")
                continue
        except (OSError, UnicodeError) as exc:
            skipped.append(f"{relative}: ошибка чтения ({type(exc).__name__})")
            continue
        records[group_for(relative)].append((relative, content))
    assets = public_asset_names()
    envs = example_env_names()
    git_text = git_info()
    texts = {}
    for group, label in GROUPS.items():
        out = io.StringIO()
        out.write(f"# Recipe App: {label}\n\nСоздан: {stamp}\n\n")
        out.write("Один тематический раздел полного снимка. Индекс: 00_project_structure.md.\n")
        if not records[group]:
            out.write("\nНет отобранных исходников в этой группе.\n")
        for relative, content in records[group]:
            out.write(f"\n### ./{relative}\n\n")
            write_code_block(out, content, LANGUAGES.get(Path(relative).suffix.lower(), "text"))
        texts[group] = out.getvalue()
    # Индекс содержит уникальную конфигурацию и полный список местоположений.
    index = io.StringIO()
    index.write(f"# Recipe App: оглавление снимка\n\nСоздан: {stamp}\n\n")
    index.write("Все девять Markdown-файлов относятся к одному снимку. Каждый исходник включён один раз. Сначала найдите путь в индексе, затем читайте соответствующий раздел. Не считайте отсутствующие в снимке файлы удалёнными из проекта.\n\n")
    index.write("## Git\n\n" + git_text + "\n## Разделы\n\n")
    index.write("Оценка токенов: символы / 4 … символы / 3; не точный счётчик. Размеры включают заголовки и оглавление.\n\n")
    index.write("| Файл | Назначение | Исходников | Байт | Строк | Токены (оценка) |\n|---|---|---:|---:|---:|---:|\n")
    for group, label in GROUPS.items():
        size, lines, tokens = stats(texts[group])
        if group == "00_project_structure.md":
            size, lines, tokens = "@INDEX_BYTES@", "@INDEX_LINES@", "@INDEX_TOKENS@"
        index.write(f"| `{group}` | {label} | {len(records[group])} | {size} | {lines} | {tokens} |\n")
    index.write("\n## Индекс исходников (путь → раздел)\n\n")
    for group in GROUPS:
        index.write(f"### {group}\n\n")
        for relative, _ in records[group]:
            index.write(f"- `{relative}`\n")
    index.write("\n## public/ (только пути)\n\n")
    for path in assets[:MAX_ASSET_NAMES]:
        index.write(f"- `{path}`\n")
    if len(assets) > MAX_ASSET_NAMES:
        index.write(f"\n… ещё {len(assets) - MAX_ASSET_NAMES} файлов.\n")
    index.write("\n## Переменные из .env.example (только названия)\n\n")
    for name in envs:
        index.write(f"- `{name}`\n")
    index.write("\n## Пропущенные исходники\n\n")
    index.write("\n".join(f"- {item}" for item in skipped) if skipped else "Нет.")
    index.write("\n\nИсключены зависимости, сборки, сгенерированный код, lock-файлы, .env, хранилище фото и бинарные данные. Секреты внутри исходников автоматически не обнаруживаются.\n\n")
    index.write("---\n\n" + texts["00_project_structure.md"])
    template = index.getvalue()
    rendered = template
    # Размер индекса зависит от количества цифр в его собственной строке таблицы.
    for _ in range(12):
        size, lines, tokens = stats(rendered)
        next_text = template.replace("@INDEX_BYTES@", str(size)).replace("@INDEX_LINES@", str(lines)).replace("@INDEX_TOKENS@", tokens)
        if next_text == rendered:
            break
        rendered = next_text
    texts["00_project_structure.md"] = rendered
    OUTPUT_DIR.mkdir(exist_ok=True)
    # Сначала разделы, затем индекс. Всегда перезаписываем все 9 файлов, даже пустые.
    for group in [*list(GROUPS)[1:], "00_project_structure.md"]:
        atomic_write(OUTPUT_DIR / group, texts[group])
    if single:
        combined = "\n\n---\n\n".join(texts.values())
        atomic_write(OUTPUT_PATH, combined)
        print(f"Единый снимок: {OUTPUT_PATH.name} (не загружайте вместе с разделами)")
    total = sum(len(items) for items in records.values())
    print(f"Готово: {total} исходников, {len(GROUPS)} Markdown-файлов в {OUTPUT_DIR.name}/")
    for group, text in texts.items():
        size, lines, tokens = stats(text)
        print(f"  {group}: {size:,} байт, {lines:,} строк, ~{tokens} токенов")
    size, lines, tokens = stats("\n".join(texts.values()))
    print(f"Всего: ~{tokens} токенов по эвристике; пропущено файлов: {len(skipped)}.")
    print("Перед загрузкой проверьте, что в исходниках нет секретов. Старые снимки в источниках замените новыми.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--single", action="store_true", help="дополнительно создать единый all_recipe_app_code.md")
    merge_project_files(parser.parse_args().single)
