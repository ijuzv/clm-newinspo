import { useMemo } from 'react';
import { Label } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { MultiSelect } from '../../user-management/components/shared/multi-select.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';
import {
  FEEDBACK_AREA_VALUES,
  FEEDBACK_RESPONSIVENESS_VALUES,
  feedbackAreasToString,
  numberToResponsivenessValue,
  parseFeedbackAreas,
  responsivenessToNumber,
  type FeedbackResponsivenessValue,
} from '../lib/feedback-form-options.js';
import type { FeedbackFormValues } from '../lib/analyze-feedback.js';
import { StarScoreButtons } from './star-score-buttons.js';

export type FeedbackFormFieldsState = FeedbackFormValues;

type Props = {
  values: FeedbackFormFieldsState;
  onChange: (patch: Partial<FeedbackFormFieldsState>) => void;
  /** Higher z-index for dropdowns inside modals */
  dropdownLayer?: 'modal';
};

export function FeedbackFormFields({ values, onChange, dropdownLayer }: Props) {
  const { t } = useTranslation();

  const responsivenessOptions = useMemo(
    () =>
      FEEDBACK_RESPONSIVENESS_VALUES.map((value) => ({
        id: value,
        label: t(`vendorFeedback:options.responsiveness.${value}`),
      })),
    [t],
  );

  const areaOptions = useMemo(
    () =>
      FEEDBACK_AREA_VALUES.map((value) => ({
        value,
        label: t(`vendorFeedback:options.areas.${value}`),
      })),
    [t],
  );

  const areaSelection = useMemo(
    () => parseFeedbackAreas(values.areasOfConcern),
    [values.areasOfConcern],
  );

  const responsivenessKey = numberToResponsivenessValue(
    values.vendorResponsiveness,
  );

  return (
    <div className="space-y-4">
      <div>
        <Label>{t('vendorFeedback:fields.overallSatisfaction')}</Label>
        <StarScoreButtons
          value={values.overallSatisfaction}
          onChange={(n) => onChange({ overallSatisfaction: n })}
        />
      </div>

      <div className="space-y-1.5">
        <Label>{t('vendorFeedback:fields.vendorResponsiveness')}</Label>
        <UmSelect
          value={responsivenessKey}
          onChange={(key) =>
            onChange({
              vendorResponsiveness: responsivenessToNumber(
                key as FeedbackResponsivenessValue,
              ),
            })
          }
          options={responsivenessOptions}
          placeholder={t('vendorFeedback:fields.responsivenessPlaceholder')}
          popoverLayer={dropdownLayer}
        />
      </div>

      <div className="space-y-1.5">
        <Label>{t('vendorFeedback:fields.areasOfConcern')}</Label>
        <MultiSelect
          options={areaOptions}
          value={areaSelection}
          onChange={(next) =>
            onChange({ areasOfConcern: feedbackAreasToString(next) })
          }
          placeholder={t('vendorFeedback:fields.areasPlaceholder')}
          menuLayer={dropdownLayer}
        />
      </div>

      <div>
        <Label>{t('vendorFeedback:fields.comment')}</Label>
        <textarea
          className={`mt-1 min-h-28 ${umTextareaClass}`}
          value={values.comment}
          onChange={(e) => onChange({ comment: e.target.value })}
          placeholder={t('vendorFeedback:prompt.commentPlaceholder')}
        />
      </div>
    </div>
  );
}
