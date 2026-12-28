def to_markdown(text: str) -> str:
    lines = (text or "").split("\n")
    out: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            out.append("")
            continue
        if stripped.startswith(("-", "•", "–")):
            out.append(f"- {stripped.lstrip('-•– ')}")
        else:
            out.append(stripped)
    md = "\n".join(out).strip()
    return md
