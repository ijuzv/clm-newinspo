type ToastOptions = { id?: string; description?: string; durationMs?: number };
type ToastTone = 'default' | 'success' | 'error' | 'loading';

const TONES: Record<
  ToastTone,
  {
    light: { border: string; bg: string; color: string };
    dark: { border: string; bg: string; color: string };
  }
> = {
  default: {
    light: { border: '#e2e8f0', bg: '#ffffff', color: '#0f172a' },
    dark: { border: '#374151', bg: '#1f2937', color: '#f9fafb' },
  },
  success: {
    light: { border: '#bbf7d0', bg: '#f0fdf4', color: '#15803d' },
    dark: { border: '#166534', bg: '#052e16', color: '#86efac' },
  },
  error: {
    light: { border: '#fecaca', bg: '#fef2f2', color: '#b91c1c' },
    dark: { border: '#991b1b', bg: '#450a0a', color: '#fca5a5' },
  },
  loading: {
    light: { border: '#bfdbfe', bg: '#eff6ff', color: '#1d4ed8' },
    dark: { border: '#1e40af', bg: '#172554', color: '#93c5fd' },
  },
};

let container: HTMLDivElement | null = null;

function isDark() {
  return (
    document.documentElement.classList.contains('dark') ||
    document.documentElement.dataset.theme === 'dark'
  );
}

function ensureContainer() {
  if (typeof document === 'undefined') return null;
  if (!container) {
    container = document.createElement('div');
    container.className =
      'pointer-events-none fixed top-4 right-4 z-[9999] flex max-w-sm flex-col gap-2';
    document.body.appendChild(container);
  }
  return container;
}

function show(message: string, tone: ToastTone, options?: ToastOptions) {
  const root = ensureContainer();
  if (!root) {
    console.log(`[toast] ${message}`);
    return;
  }
  const palette = TONES[tone][isDark() ? 'dark' : 'light'];
  const existing = options?.id
    ? root.querySelector(`[data-toast-id="${options.id}"]`)
    : null;
  const el = (existing as HTMLDivElement) ?? document.createElement('div');
  el.dataset.toastId = options?.id ?? `${Date.now()}`;
  el.className =
    'pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-lg';
  el.style.borderColor = palette.border;
  el.style.backgroundColor = palette.bg;
  el.style.color = palette.color;
  el.innerHTML = `<p style="font-weight:500;margin:0">${message}</p>${options?.description
      ? `<p style="margin:4px 0 0;font-size:12px;opacity:0.8">${options.description}</p>`
      : ''
    }`;
  if (!existing) root.appendChild(el);
  window.setTimeout(() => el.remove(), options?.durationMs ?? 3200);
}

export const toast = Object.assign(
  (message: string, options?: ToastOptions) => show(message, 'default', options),
  {
    success: (message: string, options?: ToastOptions) =>
      show(message, 'success', options),
    error: (message: string, options?: ToastOptions) =>
      show(message, 'error', options),
    loading: (message: string, options?: ToastOptions) =>
      show(message, 'loading', options),
  },
);
