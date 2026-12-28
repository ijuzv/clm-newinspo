export const FILE_UPLOAD_MAX_SIZE_MB = 30;

export function clampFileUploadMaxSizeMb(value: number): number {
  return Math.min(
    FILE_UPLOAD_MAX_SIZE_MB,
    Math.max(1, Math.trunc(value)),
  );
}
