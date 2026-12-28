import { useParams } from '@tanstack/react-router';
import { LoadFormBuilderPage } from './load-form-builder-page.js';

export function FormBuilderEditRoutePage() {
  const { formId } = useParams({
    from: '/protected/form-builder/$formId/edit',
  });

  return <LoadFormBuilderPage formId={formId} />;
}
