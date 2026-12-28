import { useState } from 'react';
import { FormBuilder } from '../components/FormBuilder.js';
import type { FormBuilderInitial } from '../lib/form-builder-initial.js';

export function FormBuilderPage({
  initial,
  startInPreview = false,
}: {
  initial?: FormBuilderInitial;
  startInPreview?: boolean;
}) {
  // Bumping this remounts FormBuilder to a true empty initial state (Clear form).
  const [builderKey, setBuilderKey] = useState(0);

  return (
    <FormBuilder
      key={builderKey}
      initial={initial}
      startInPreview={startInPreview}
      onResetToEmpty={() => setBuilderKey((k) => k + 1)}
    />
  );
}

export { FormBuilder } from '../components/FormBuilder.js';
export type { FormBuilderInitial } from '../lib/form-builder-initial.js';
