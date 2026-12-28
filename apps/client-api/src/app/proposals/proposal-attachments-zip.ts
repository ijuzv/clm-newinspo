import { ZipArchive } from 'archiver';
import { PassThrough } from 'node:stream';

export type ProposalAttachmentZipEntry = {
  sourceFolder: string;
  categoryName: string | null;
  fileName: string | null;
  body: Buffer;
};

const RESERVED_WINDOWS_NAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

export function sanitizeZipSegment(value: string | null | undefined): string {
  const cleaned = (value?.trim() || 'Untitled')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .slice(0, 120)
    .trim();
  const segment = cleaned || 'Untitled';
  return RESERVED_WINDOWS_NAMES.has(segment.toLowerCase())
    ? `${segment}_`
    : segment;
}

function splitExtension(fileName: string): { stem: string; extension: string } {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) {
    return { stem: fileName, extension: '' };
  }
  return {
    stem: fileName.slice(0, dot),
    extension: fileName.slice(dot),
  };
}

export function buildUniqueZipPaths(
  entries: Array<Omit<ProposalAttachmentZipEntry, 'body'>>,
): string[] {
  const counts = new Map<string, number>();
  return entries.map((entry) => {
    const folder = [
      sanitizeZipSegment(entry.sourceFolder),
      sanitizeZipSegment(entry.categoryName || 'Uncategorized'),
    ].join('/');
    const fileName = sanitizeZipSegment(entry.fileName || 'document');
    const basePath = `${folder}/${fileName}`;
    const seen = counts.get(basePath.toLowerCase()) ?? 0;
    counts.set(basePath.toLowerCase(), seen + 1);
    if (seen === 0) return basePath;

    const { stem, extension } = splitExtension(fileName);
    return `${folder}/${stem} (${seen})${extension}`;
  });
}

export function proposalAttachmentsZipFileName(input: {
  proposalCode?: string | null;
  proposalId: string;
}): string {
  const base = sanitizeZipSegment(input.proposalCode || input.proposalId);
  return `${base}-attachments.zip`;
}

export function createProposalAttachmentsArchive(
  entries: ProposalAttachmentZipEntry[],
): PassThrough {
  const stream = new PassThrough();
  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err) => stream.destroy(err));
  archive.pipe(stream);

  const paths = buildUniqueZipPaths(entries);
  entries.forEach((entry, index) => {
    archive.append(entry.body, { name: paths[index] ?? `file-${index + 1}` });
  });
  void archive.finalize();
  return stream;
}
