def split_chunks(text: str, size: int = 1000, overlap: int = 150) -> list[str]:
    text = (text or "").strip()
    if not text:
        return []
    if len(text) <= size:
        return [text]
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = start + size
        if end < len(text):
            for sep in ("\n\n", "\n", ". ", " "):
                brk = text.rfind(sep, start + size // 2, end)
                if brk > start:
                    end = brk + len(sep)
                    break
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        nxt = end - overlap
        if nxt <= start:
            nxt = end
        start = nxt
    return chunks
