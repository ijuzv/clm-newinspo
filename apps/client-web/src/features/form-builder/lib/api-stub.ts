export interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
}

export async function listProfiles(): Promise<ProfileRow[]> {
  return [];
}

export async function saveForm(): Promise<{ id: string }> {
  throw new Error('saveForm is disabled in form builder preview mode');
}

export async function uploadFormFile(_input?: unknown): Promise<{
  path: string;
  name: string;
  size: number;
  type: string;
}> {
  return {
    path: 'local/preview',
    name: 'preview.bin',
    size: 0,
    type: 'application/octet-stream',
  };
}

export async function deleteFormFile(_path?: unknown): Promise<void> {
  return;
}
