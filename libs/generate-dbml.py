"""Generate one combined DBML from client-database + admin-database Flyway SQL.

Usage (from contract-lifecycle-management):
  python libs/generate-dbml.py

Writes:
  libs/clm-schema.dbml

Re-run after adding/editing V*.sql under:
  libs/client-database/flyway/sql
  libs/admin-database/flyway/sql
"""
from __future__ import annotations

import re
import sys
from collections import OrderedDict, defaultdict
from pathlib import Path

LIBS = Path(__file__).resolve().parent
OUT = LIBS / "clm-schema.dbml"

SOURCES = [
    {
        "db": "client",
        "sql_dir": LIBS / "client-database" / "flyway" / "sql",
        "label": "client-database",
    },
    {
        "db": "admin",
        "sql_dir": LIBS / "admin-database" / "flyway" / "sql",
        "label": "admin-database",
    },
]

# Skip commented-out CREATE blocks roughly by stripping /* */ and -- lines inside creates is hard;
# we strip block comments first.


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    # keep strings roughly; remove -- comments
    out = []
    for line in text.splitlines():
        # naive: if -- outside quotes, cut
        in_s = False
        buf = []
        i = 0
        while i < len(line):
            c = line[i]
            if c == "'" and not in_s:
                in_s = True
                buf.append(c)
            elif c == "'" and in_s:
                in_s = False
                buf.append(c)
            elif c == "-" and not in_s and i + 1 < len(line) and line[i + 1] == "-":
                break
            else:
                buf.append(c)
            i += 1
        out.append("".join(buf))
    return "\n".join(out)


def unquote(name: str) -> str:
    return name.replace('"', "")


def normalize_table(name: str) -> str:
    name = unquote(name.strip())
    if "." not in name:
        return f"public.{name}"
    schema, table = name.split(".", 1)
    return f"{unquote(schema)}.{unquote(table)}"


def find_matching(s: str, start: int, open_c="(", close_c=")") -> int:
    depth = 0
    i = start
    while i < len(s):
        if s[i] == open_c:
            depth += 1
        elif s[i] == close_c:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def split_top_level(body: str) -> list[str]:
    parts = []
    buf = []
    depth = 0
    i = 0
    while i < len(body):
        c = body[i]
        if c == "(":
            depth += 1
            buf.append(c)
        elif c == ")":
            depth -= 1
            buf.append(c)
        elif c == "," and depth == 0:
            parts.append("".join(buf).strip())
            buf = []
        else:
            buf.append(c)
        i += 1
    if "".join(buf).strip():
        parts.append("".join(buf).strip())
    return parts


def parse_column_line(line: str):
    line = line.strip().rstrip(",")
    if not line:
        return None
    upper = line.upper()
    if upper.startswith(
        (
            "CONSTRAINT",
            "PRIMARY KEY",
            "UNIQUE",
            "CHECK",
            "FOREIGN KEY",
            "EXCLUDE",
        )
    ):
        return ("constraint", line)
    # column: "name" type ...
    m = re.match(r'^"?([A-Za-z0-9_]+)"?\s+(.+)$', line, re.S)
    if not m:
        return None
    col = m.group(1)
    rest = m.group(2).strip()
    # strip inline constraints after type for type capture
    type_m = re.match(
        r"^([A-Za-z0-9_]+(?:\s*\([^)]*\))?(?:\s*\[\])?(?:\s+WITH\s+TIME\s+ZONE)?(?:\s+PRECISION)?)",
        rest,
        re.I,
    )
    col_type = type_m.group(1).strip() if type_m else rest.split()[0]
    col_type = re.sub(r"\s+", " ", col_type)
    # normalize types for dbml
    t = col_type.lower()
    t = t.replace("timestamp with time zone", "timestamptz")
    t = t.replace("timestamp without time zone", "timestamp")
    t = t.replace("character varying", "varchar")
    t = t.replace("double precision", "double")
    t = t.replace("time with time zone", "timetz")
    attrs = []
    ru = rest.upper()
    if "PRIMARY KEY" in ru:
        attrs.append("pk")
    if "NOT NULL" in ru:
        attrs.append("not null")
    if re.search(r"\bUNIQUE\b", ru) and "PRIMARY KEY" not in ru:
        # only if unique is on column itself not unique(...)
        if "UNIQUE (" not in ru and "UNIQUE(" not in ru:
            attrs.append("unique")
    dm = re.search(r"DEFAULT\s+((?:'[^']*')|(?:[^\s,]+(?:\([^)]*\))?))", rest, re.I)
    if dm:
        dval = dm.group(1).strip()
        if dval.upper() in ("TRUE", "FALSE") or re.match(r"^-?\d+(\.\d+)?$", dval):
            attrs.append(f"default: {dval.lower() if dval.upper() in ('TRUE','FALSE') else dval}")
        elif dval.startswith("'"):
            attrs.append(f"default: `{dval}`")
        # skip complex defaults like NOW(), uuidv7()
    if "SERIAL" in col_type.upper() or "BIGSERIAL" in col_type.upper():
        if "pk" not in attrs:
            attrs.append("pk")
        attrs.append("increment")
        t = "int" if "BIG" not in col_type.upper() else "bigint"
    # map serial types already handled
    if t.startswith("serial"):
        t = "int"
        if "increment" not in attrs:
            attrs.append("increment")
        if "pk" not in attrs and "PRIMARY KEY" in ru:
            attrs.append("pk")
    if t.startswith("bigserial"):
        t = "bigint"
        if "increment" not in attrs:
            attrs.append("increment")
    return ("column", col, t, attrs, rest)


def extract_inline_fks_from_rest(table: str, col: str, rest: str, fks: list):
    m = re.search(
        r"REFERENCES\s+([^\s(]+)\s*\(\s*\"?([^\s\")]+)\"?\s*\)",
        rest,
        re.I,
    )
    if m:
        ref_table = normalize_table(m.group(1))
        ref_col = unquote(m.group(2))
        fks.append((table, col, ref_table, ref_col))


def extract_table_fks(table: str, body: str, fks: list):
    # FOREIGN KEY ("col") REFERENCES schema.table(col)
    for m in re.finditer(
        r'FOREIGN\s+KEY\s*\(\s*"?([^")\s]+)"?\s*\)\s*REFERENCES\s+([^\s(]+)\s*\(\s*"?([^")\s]+)"?\s*\)',
        body,
        re.I,
    ):
        fks.append((table, unquote(m.group(1)), normalize_table(m.group(2)), unquote(m.group(3))))
    # also CONSTRAINT ... FOREIGN KEY
    # covered by same pattern


def version_key(p: Path) -> int:
    m = re.match(r"V(\d+)", p.name)
    return int(m.group(1)) if m else 0

def parse_sql_dir(sql_dir: Path) -> tuple[dict, list, int]:
    """Parse one flyway/sql folder → (tables, fks, migration_count)."""
    tables: dict[str, OrderedDict] = {}
    fks: list[tuple[str, str, str, str]] = []
    pk_cols: dict[str, set[str]] = defaultdict(set)

    if not sql_dir.is_dir():
        return tables, fks, 0

    files = sorted(sql_dir.glob("V*.sql"), key=version_key)

    for f in files:
        text = strip_comments(f.read_text(encoding="utf-8", errors="replace"))

        for m in re.finditer(r"CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+", text, re.I):
            start = m.end()
            nm = re.match(
                r'((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s*\(',
                text[start:],
            )
            if not nm:
                continue
            table = normalize_table(nm.group(1))
            paren = start + nm.end() - 1
            end = find_matching(text, paren)
            if end < 0:
                continue
            body = text[paren + 1 : end]
            if table not in tables:
                tables[table] = OrderedDict()
            for part in split_top_level(body):
                parsed = parse_column_line(part)
                if not parsed:
                    continue
                if parsed[0] == "constraint":
                    extract_table_fks(table, part, fks)
                    pkm = re.search(r"PRIMARY\s+KEY\s*\(([^)]+)\)", part, re.I)
                    if pkm:
                        for c in pkm.group(1).split(","):
                            pk_cols[table].add(unquote(c.strip()))
                    continue
                _, col, typ, attrs, rest = parsed
                tables[table][col] = (typ, attrs)
                extract_inline_fks_from_rest(table, col, rest, fks)
                if "pk" in attrs:
                    pk_cols[table].add(col)

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+IF\s+EXISTS)?\s+((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r"ADD\s+COLUMN(?:\s+IF\s+NOT\s+EXISTS)?\s+"
            r'"?([A-Za-z0-9_]+)"?\s+([^;]+)',
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            col = unquote(m.group(2))
            rest = re.split(
                r",\s*(?:ADD\s+COLUMN|CONSTRAINT|FOREIGN\s+KEY|PRIMARY\s+KEY|UNIQUE)",
                m.group(3).strip(),
                maxsplit=1,
                flags=re.I,
            )[0]
            if table not in tables:
                tables[table] = OrderedDict()
            parsed = parse_column_line(f"{col} {rest}")
            if parsed and parsed[0] == "column":
                _, c, typ, attrs, r = parsed
                tables[table][c] = (typ, attrs)
                extract_inline_fks_from_rest(table, c, r, fks)

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+IF\s+EXISTS)?\s+((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r"((?:ADD\s+COLUMN(?:\s+IF\s+NOT\s+EXISTS)?\s+[^;]+)+)",
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            for cm in re.finditer(
                r'ADD\s+COLUMN(?:\s+IF\s+NOT\s+EXISTS)?\s+"?([A-Za-z0-9_]+)"?\s+'
                r"([^,;]+(?:,(?!\s*ADD\s+COLUMN)[^,;]+)*)",
                m.group(2),
                re.I,
            ):
                col = unquote(cm.group(1))
                rest = cm.group(2).strip().rstrip(",")
                if table not in tables:
                    tables[table] = OrderedDict()
                parsed = parse_column_line(f"{col} {rest}")
                if parsed and parsed[0] == "column":
                    _, c, typ, attrs, r = parsed
                    tables[table][c] = (typ, attrs)
                    extract_inline_fks_from_rest(table, c, r, fks)

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+ONLY)?(?:\s+IF\s+EXISTS)?\s+'
            r'((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r'ADD\s+CONSTRAINT\s+[^\s]+\s+FOREIGN\s+KEY\s*\(\s*"?([^\")\s]+)"?\s*\)\s*'
            r'REFERENCES\s+([^\s(]+)\s*\(\s*"?([^")\s]+)"?\s*\)',
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            fks.append(
                (table, unquote(m.group(2)), normalize_table(m.group(3)), unquote(m.group(4)))
            )

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+IF\s+EXISTS)?\s+((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r"((?:DROP\s+COLUMN(?:\s+IF\s+EXISTS)?\s+\"?[A-Za-z0-9_]+\"?\s*,?\s*)+)",
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            for cm in re.finditer(
                r'DROP\s+COLUMN(?:\s+IF\s+EXISTS)?\s+"?([A-Za-z0-9_]+)"?',
                m.group(2),
                re.I,
            ):
                col = unquote(cm.group(1))
                if table in tables and col in tables[table]:
                    del tables[table][col]
                fks[:] = [fk for fk in fks if not (fk[0] == table and fk[1] == col)]

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+IF\s+EXISTS)?\s+((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r'RENAME\s+COLUMN\s+"?([A-Za-z0-9_]+)"?\s+TO\s+"?([A-Za-z0-9_]+)"?',
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            old, new = unquote(m.group(2)), unquote(m.group(3))
            if table in tables and old in tables[table]:
                tables[table][new] = tables[table].pop(old)
                fks[:] = [
                    (t, new if (t == table and c == old) else c, rt, rc)
                    for (t, c, rt, rc) in fks
                ]

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+IF\s+EXISTS)?\s+((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r'ALTER\s+COLUMN\s+"?([A-Za-z0-9_]+)"?\s+'
            r"(?:SET\s+DATA\s+)?TYPE\s+([A-Za-z0-9_]+(?:\s*\([^)]*\))?)",
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            col = unquote(m.group(2))
            new_type = re.sub(r"\s+", " ", m.group(3).strip().lower())
            new_type = new_type.replace("double precision", "double")
            new_type = new_type.replace("character varying", "varchar")
            if table in tables and col in tables[table]:
                _, attrs = tables[table][col]
                if new_type == "boolean":
                    attrs = [a for a in attrs if not a.startswith("default:")]
                    attrs.append("default: false")
                tables[table][col] = (new_type, attrs)

        for m in re.finditer(
            r'ALTER\s+TABLE(?:\s+IF\s+EXISTS)?\s+((?:"[^"]+"|[A-Za-z0-9_]+)(?:\.(?:"[^"]+"|[A-Za-z0-9_]+))?)\s+'
            r'ALTER\s+COLUMN\s+"?([A-Za-z0-9_]+)"?\s+(DROP|SET)\s+NOT\s+NULL',
            text,
            re.I,
        ):
            table = normalize_table(m.group(1))
            col = unquote(m.group(2))
            action = m.group(3).upper()
            if table in tables and col in tables[table]:
                typ, attrs = tables[table][col]
                attrs = [a for a in attrs if a != "not null"]
                if action == "SET":
                    attrs.append("not null")
                tables[table][col] = (typ, attrs)

    for table, cols in pk_cols.items():
        if table not in tables:
            continue
        for c in cols:
            if c in tables[table]:
                typ, attrs = tables[table][c]
                if "pk" not in attrs:
                    tables[table][c] = (typ, ["pk"] + attrs)

    if "auth.user" in tables:
        tables["auth.users"] = tables.pop("auth.user")
        fks = [
            (
                "auth.users" if t == "auth.user" else t,
                c,
                "auth.users" if rt == "auth.user" else rt,
                rc,
            )
            for t, c, rt, rc in fks
        ]

    seen = set()
    uniq_fks = []
    for item in fks:
        if item in seen:
            continue
        t, c, rt, _rc = item
        if t not in tables or c not in tables[t] or rt not in tables:
            continue
        seen.add(item)
        uniq_fks.append(item)

    return tables, uniq_fks, len(files)


def prefix_name(db: str, table: str) -> str:
    """client.forms.formSubmissions → client_forms.formSubmissions (unique across DBs)."""
    schema, name = table.split(".", 1)
    return f"{db}_{schema}.{name}"


def emit_dbml_type(typ: str) -> str:
    dbml_type = typ
    if re.match(r"numeric\s*\(", dbml_type, re.I):
        dbml_type = "decimal"
    if dbml_type.lower().startswith("character varying"):
        dbml_type = re.sub(r"character varying", "varchar", dbml_type, flags=re.I)
    if "[]" in dbml_type:
        dbml_type = dbml_type.replace("[]", "")
    if dbml_type.lower() == "inet":
        dbml_type = "text"
    if "." in dbml_type or dbml_type.lower().endswith(("_type", "_status")):
        if dbml_type.lower() != "timestamptz":
            dbml_type = "varchar"
    return dbml_type


def main() -> int:
    # db -> list of original table names (prefixed)
    groups: dict[str, list[str]] = {"client": [], "admin": []}
    all_tables: dict[str, tuple[OrderedDict, str, str]] = {}
    # prefixed_name -> (columns, original_pg_name, label)
    all_fks: list[tuple[str, str, str, str]] = []
    mig_counts: dict[str, int] = {}

    for src in SOURCES:
        db = src["db"]
        tables, fks, n = parse_sql_dir(src["sql_dir"])
        mig_counts[db] = n
        for table, cols in tables.items():
            pref = prefix_name(db, table)
            all_tables[pref] = (cols, table, src["label"])
            groups[db].append(pref)
        for t, c, rt, rc in fks:
            all_fks.append(
                (prefix_name(db, t), c, prefix_name(db, rt), rc)
            )
        groups[db].sort()

    lines = [
        "// CLM combined schema - client-database + admin-database",
        "// Auto-generated from Flyway SQL. Do not edit by hand.",
        "// Regenerate: python libs/generate-dbml.py",
        "// Table names: {db}_{schema}.{table}  e.g. client_forms.formSubmissions",
        "// Note on each table shows the real Postgres name.",
        f"// Client migrations: {mig_counts.get('client', 0)}  |  Admin migrations: {mig_counts.get('admin', 0)}",
        "",
        "////////////////////////////////////////",
        "// Tables",
        "////////////////////////////////////////",
        "",
    ]

    # Emit client first, then admin
    for db in ("client", "admin"):
        lines.append(f"// ----- {db}-database -----")
        lines.append("")
        for pref in groups[db]:
            cols, original, label = all_tables[pref]
            lines.append(f"Table {pref} {{")
            for col, (typ, attrs) in cols.items():
                dbml_type = emit_dbml_type(typ)
                reserved = {
                    "order",
                    "user",
                    "group",
                    "check",
                    "table",
                    "index",
                    "constraint",
                    "key",
                }
                col_out = f'"{col}"' if col.lower() in reserved else col
                clean = []
                for a in attrs:
                    if a.startswith("default:"):
                        val = a.split(":", 1)[1].strip()
                        if val in ("true", "false") or re.match(r"^-?\d+(\.\d+)?$", val):
                            clean.append(f"default: {val}")
                        continue
                    clean.append(a)
                attr_s = f" [{', '.join(clean)}]" if clean else ""
                lines.append(f"  {col_out} {dbml_type}{attr_s}")
            note_name = original.replace("auth.users", "auth.user")
            lines.append(f"  Note: '{label}: {note_name}'")
            lines.append("}")
            lines.append("")

    lines += [
        "////////////////////////////////////////",
        "// Table groups",
        "////////////////////////////////////////",
        "",
        "TableGroup client_database {",
    ]
    for pref in groups["client"]:
        lines.append(f"  {pref}")
    lines.append("}")
    lines.append("")
    lines.append("TableGroup admin_database {")
    for pref in groups["admin"]:
        lines.append(f"  {pref}")
    lines.append("}")
    lines.append("")

    lines += [
        "////////////////////////////////////////",
        "// Refs (foreign keys)",
        "////////////////////////////////////////",
        "",
    ]
    seen = set()
    for t, c, rt, rc in sorted(all_fks, key=lambda x: (x[0], x[1], x[2], x[3])):
        key = (t, c, rt, rc)
        if key in seen:
            continue
        if t not in all_tables or rt not in all_tables:
            continue
        cols_t = all_tables[t][0]
        if c not in cols_t:
            continue
        seen.add(key)
        lines.append(f"Ref: {t}.{c} > {rt}.{rc}")
    lines.append("")

    OUT.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    print(
        f"Wrote {OUT}\n"
        f"  client tables={len(groups['client'])} migrations={mig_counts.get('client', 0)}\n"
        f"  admin  tables={len(groups['admin'])} migrations={mig_counts.get('admin', 0)}\n"
        f"  refs={len(seen)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
