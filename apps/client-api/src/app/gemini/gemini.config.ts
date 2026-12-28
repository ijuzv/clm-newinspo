import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

export type GeminiAuthMode = 'api_key' | 'vertex' | 'none';

export type GeminiConfig = {
  enabled: boolean;
  model: string;
  mode: GeminiAuthMode;
  apiKey?: string;
  vertex?: {
    project: string;
    location: string;
  };
};

function findRepoRoot(start = process.cwd()): string {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    if (
      existsSync(resolve(dir, 'nx.json')) ||
      existsSync(resolve(dir, 'pnpm-workspace.yaml'))
    ) {
      return dir;
    }
    const parent = resolve(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  return start;
}

const CREDENTIAL_CANDIDATES = (raw: string) => {
  const repoRoot = findRepoRoot();
  return [
    isAbsolute(raw) ? raw : resolve(process.cwd(), raw),
    resolve(repoRoot, raw),
    resolve(process.cwd(), '..', raw),
    resolve(process.cwd(), '../..', raw),
    resolve(repoRoot, '..', raw),
  ];
};

let configuredCredentialsEnvPath: string | undefined;

/** Original path from .env before resolution (for error messages). */
export function getConfiguredCredentialsEnvPath(): string | undefined {
  return configuredCredentialsEnvPath;
}

/** Absolute path when the credentials file exists; otherwise undefined. */
export function resolveCredentialsPath(): string | undefined {
  const raw =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ??
    process.env.GOOGLE_OAUTH_CLIENT_SECRET_PATH;
  if (!raw) return undefined;

  for (const candidate of CREDENTIAL_CANDIDATES(raw)) {
    if (existsSync(candidate)) return candidate;
  }

  return undefined;
}

/**
 * Point GOOGLE_APPLICATION_CREDENTIALS at a resolved file for nx cwd quirks.
 * Clears the env var when the file is missing so the Google SDK does not ENOENT.
 */
export function bootstrapGoogleCredentialsEnv(): string | undefined {
  configuredCredentialsEnvPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ??
    process.env.GOOGLE_OAUTH_CLIENT_SECRET_PATH;

  const resolved = resolveCredentialsPath();
  if (resolved) {
    process.env.GOOGLE_APPLICATION_CREDENTIALS = resolved;
    return resolved;
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  }
  return undefined;
}

function readProjectIdFromCredentialsFile(): string | undefined {
  const credentialsPath = resolveCredentialsPath();
  if (!credentialsPath) return undefined;

  try {
    const raw = readFileSync(credentialsPath, 'utf8');
    const json = JSON.parse(raw) as {
      project_id?: string;
      web?: { project_id?: string };
    };
    return json.project_id ?? json.web?.project_id;
  } catch {
    return undefined;
  }
}

export function loadGeminiConfig(): GeminiConfig {
  bootstrapGoogleCredentialsEnv();

  const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash-lite';

  if (process.env.GEMINI_ENABLED === 'false') {
    return { enabled: false, model, mode: 'none' };
  }

  const vertexDisabled = process.env.GEMINI_VERTEXAI === 'false';
  const project =
    process.env.GOOGLE_CLOUD_PROJECT ?? readProjectIdFromCredentialsFile();
  const location = process.env.GOOGLE_CLOUD_LOCATION ?? 'us-central1';
  const vertexRequested =
    process.env.GEMINI_VERTEXAI === 'true' || Boolean(project);

  // ponytail: invalid GOOGLE_APPLICATION_CREDENTIALS path is cleared in bootstrap — do not block Vertex/ADC
  if (!vertexDisabled && vertexRequested && project) {
    return {
      enabled: true,
      model,
      mode: 'vertex',
      vertex: { project, location },
    };
  }

  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (apiKey) {
    return { enabled: true, model, mode: 'api_key', apiKey };
  }

  return { enabled: false, model, mode: 'none' };
}
