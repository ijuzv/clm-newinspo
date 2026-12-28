import type { Prisma } from '@clm/client-database';
import type { QuestionnaireAnswerDto } from '../../dto/perform-form-action.dto.js';

type Tx = Prisma.TransactionClient;

/** Persist questionnaire answers against the main submissionApprovals row. */
export async function saveApprovalQuestionnaires(
  tx: Tx,
  input: {
    submissionApprovalId: string;
    actorId: string;
    answers: QuestionnaireAnswerDto[] | undefined;
  },
): Promise<void> {
  if (!input.answers?.length) return;

  const now = new Date();
  for (const a of input.answers) {
    const valueCols = mapAnswerValue(a.value);
    await tx.submissionQuestionnaires.create({
      data: {
        submissionApprovalId: input.submissionApprovalId,
        formTemplateId: a.formTemplateId,
        fieldId: a.fieldId,
        optionValueRef: a.optionValueRef ?? undefined,
        ...valueCols,
        createdBy: input.actorId,
        updatedBy: input.actorId,
        createdAt: now,
        updatedAt: now,
      },
    });
  }
}

function mapAnswerValue(value: unknown): {
  valueText?: string;
  valueNum?: number;
  valueBool?: boolean;
} {
  if (typeof value === 'boolean') return { valueBool: value };
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { valueNum: value };
  }
  if (value == null) return { valueText: undefined };
  return { valueText: String(value) };
}
