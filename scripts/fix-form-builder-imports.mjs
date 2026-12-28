import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('apps/client-web/src/components');

function transform(content, filePath) {
  const rel = path.relative(root, filePath).replace(/\\/g, '/');
  const inFormBuilder = rel.startsWith('form-builder/');
  const inLib = rel.startsWith('form-builder/lib/');

  let out = content;

  if (inLib) {
    out = out.replaceAll('@/lib/', './');
  } else if (inFormBuilder) {
    out = out
      .replaceAll('@/components/ui/', './ui/')
      .replaceAll('@/components/form-builder/', './')
      .replaceAll('@/components/ConfirmDialog', '../ConfirmDialog.js')
      .replaceAll('@/components/FieldRenderer', '../FieldRenderer.js')
      .replaceAll('@/components/BannerTextEditor', '../BannerTextEditor.js')
      .replaceAll('@/components/FieldColorPicker', '../FieldColorPicker.js')
      .replaceAll('@/components/FieldHelpIcon', '../FieldHelpIcon.js')
      .replaceAll('@/components/FloatingLabelField', '../FloatingLabelField.js')
      .replaceAll('@/components/LookupField', '../LookupField.js')
      .replaceAll('@/components/PhoneField', '../PhoneField.js')
      .replaceAll('@/components/CurrencyField', '../CurrencyField.js')
      .replaceAll('@/components/TimestampField', '../TimestampField.js')
      .replaceAll('@/components/SignaturePad', '../SignaturePad.js')
      .replaceAll('@/components/RichTextEditor', '../RichTextEditor.js')
      .replaceAll('@/lib/api', './lib/api-stub.js')
      .replaceAll('@/lib/auth-context', './lib/auth-stub.js')
      .replaceAll('@/lib/', './lib/');
  } else {
    out = out
      .replaceAll('@/components/ui/', './form-builder/ui/')
      .replaceAll('@/components/form-builder/', './form-builder/')
      .replaceAll('@/components/', './')
      .replaceAll('@/lib/api', './form-builder/lib/api-stub.js')
      .replaceAll('@/lib/auth-context', './form-builder/lib/auth-stub.js')
      .replaceAll('@/lib/', './form-builder/lib/');
  }

  out = out
    .replaceAll('from "lucide-react"', 'from "./icons.js"')
    .replaceAll("from 'lucide-react'", "from './icons.js'")
    .replaceAll('from "sonner"', 'from "./lib/toast.js"')
    .replaceAll("from 'sonner'", "from './lib/toast.js'");

  if (!inFormBuilder && !inLib) {
    out = out.replaceAll("from './icons.js'", "from './form-builder/icons.js'");
    out = out.replaceAll(
      "from './lib/toast.js'",
      "from './form-builder/lib/toast.js'",
    );
  }

  out = out.replace(/from ['"](\.[^'"]+)['"]/g, (match, p1) => {
    if (p1.endsWith('.js') || p1.endsWith('.tsx') || p1.endsWith('.ts'))
      return match;
    return `from '${p1}.js'`;
  });

  return out;
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'ui') continue;
      walk(full);
      continue;
    }
    if (!/\.(tsx?)$/.test(entry.name)) continue;
    const raw = fs.readFileSync(full, 'utf8');
    const next = transform(raw, full);
    if (next !== raw) fs.writeFileSync(full, next);
  }
}

walk(root);
console.log('Import transform complete');
