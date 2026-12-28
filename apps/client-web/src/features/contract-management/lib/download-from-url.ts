/** Force a file download (works for cross-origin presigned URLs; `a[download]` does not). */
export async function downloadFromUrl(
  url: string,
  fileName = 'contract.pdf',
): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = fileName;
    a.rel = 'noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function fileNameFromDownloadUrl(url: string): string {
  try {
    const path = new URL(url).pathname;
    const segment = path.split('/').pop()?.split('?')[0];
    if (segment?.trim()) return decodeURIComponent(segment);
  } catch {
    /* not a URL */
  }
  return 'contract.pdf';
}
