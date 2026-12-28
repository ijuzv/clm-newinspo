def is_digital_page(text: str, min_chars: int = 50) -> bool:
    stripped = (text or "").strip()
    if len(stripped) <= min_chars:
        return False
    return not is_garbled_text(stripped)


def is_garbled_text(text: str) -> bool:
    """Heuristic: low readable-character ratio suggests bad digital extraction."""
    stripped = (text or "").strip()
    if len(stripped) < 20:
        return False
    readable = sum(
        1
        for char in stripped
        if char.isalnum() or char.isspace() or char in ".,;:!?-'\"()/%"
    )
    return readable / len(stripped) < 0.55
