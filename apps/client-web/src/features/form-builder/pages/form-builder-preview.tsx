import { useParams } from '@tanstack/react-router';
import { LoadFormBuilderPage } from './load-form-builder-page.js';

export function FormBuilderPreviewRoutePage() {
  const { formId } = useParams({
    from: '/protected/form-builder/$formId/preview',
  });

  return <LoadFormBuilderPage formId={formId} startInPreview />;
}
