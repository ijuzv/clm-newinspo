import { FormPagedRenderer } from '../../form-builder/components/FormPagedRenderer.js';
import type { FormField } from '../../form-builder/lib/form-types.js';
import type { FormSchema } from '../../form-builder/lib/form-types.js';

interface ProposalEditStepProps {
  fields: FormField[];
  values: Record<string, unknown>;
  errors: Record<string, string>;
  schema?: FormSchema;
  onValuesChange: (values: Record<string, unknown>) => void;
  onErrorsChange?: (errors: Record<string, string>) => void;
}

export function ProposalEditStep({
  fields,
  values,
  errors,
  schema,
  onValuesChange,
  onErrorsChange: _onErrorsChange,
}: ProposalEditStepProps) {
  const settings = schema?.settings ?? {};

  return (
    <div className="rounded-lg border border-brand-border p-6">
      <FormPagedRenderer
        fields={fields}
        values={values}
        fieldErrors={errors}
        settings={settings}
        onChange={(fieldId: string, value: unknown) => {
          const updatedValues = { ...values, [fieldId]: value };
          console.log('[DEBUG ProposalEditStep] Field changed:', JSON.stringify({
            fieldId,
            newValue: value,
            allValues: updatedValues,
          }, null, 2));
          onValuesChange(updatedValues);
        }}
      />
    </div>
  );
}
