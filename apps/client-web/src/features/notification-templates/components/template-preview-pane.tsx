import { useTranslation } from '@clm/language';
import { Card } from '@heroui/react';
import { interpolateVariables } from '../utils/interpolate-variables.js';

type Props = {
  subject: string;
  messageHtml: string;
};

export function TemplatePreviewPane({ subject, messageHtml }: Props) {
  const { t } = useTranslation();
  const previewSubject = interpolateVariables(subject);
  const previewBody = interpolateVariables(messageHtml);
  const hasBody = Boolean(previewBody.replace(/<[^>]+>/g, '').trim());

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">
        {t('notificationTemplates:preview.title')}
      </h2>
      <Card className="min-h-72 border rounded-lg">
        <Card.Content className="space-y-3 p-4 text-sm">
          <div>
            <span className="font-semibold">
              {t('notificationTemplates:preview.from')}:{' '}
            </span>
            <span className="text-brand-ink/70">
              {t('notificationTemplates:preview.fromValue')}
            </span>
          </div>
          <div>
            <span className="font-semibold">
              {t('notificationTemplates:preview.to')}:{' '}
            </span>
            <span className="text-brand-ink/70">
              {t('notificationTemplates:preview.toValue')}
            </span>
          </div>
          <div>
            <span className="font-semibold">
              {t('notificationTemplates:preview.subject')}:{' '}
            </span>
            <span className="text-brand-ink/70">{previewSubject || '—'}</span>
          </div>
          <hr className="border-brand-border border-dashed" />
          {hasBody ? (
            <div
              className="text-sm leading-relaxed text-brand-ink/80 [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_h1]:my-2 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:leading-snug [&_h3]:my-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:leading-snug [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_li_p]:my-0 [&_a]:cursor-pointer [&_a]:text-primary [&_a]:underline [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_mark]:rounded-sm [&_mark]:px-0.5"
              dangerouslySetInnerHTML={{ __html: previewBody }}
            />
          ) : (
            <p className="text-brand-ink/45 italic">
              {t('notificationTemplates:preview.emptyBody')}
            </p>
          )}
        </Card.Content>
      </Card>
    </div>
  );
}
