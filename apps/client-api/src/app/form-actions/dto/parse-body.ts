import { BadRequestException } from '@nestjs/common';
import {
  FORM_ACTIONS,
  isFormActionType,
  type FormActionType,
} from '../constants/actions.js';
import type {
  PerformFormActionRequestDto,
  QuestionnaireAnswerDto,
} from '../dto/perform-form-action.dto.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw new BadRequestException(`${field} must be a valid UUID`);
  }
  return value;
}

/** Parse / light-validate raw body into typed request. */
export function parsePerformFormActionBody(
  body: Record<string, unknown>,
): PerformFormActionRequestDto {
  if (!isFormActionType(body['action'])) {
    throw new BadRequestException(
      `action must be one of: ${Object.values(FORM_ACTIONS).join(', ')}`,
    );
  }

  const questionnaire = normalizeQuestionnaire(body['questionnaire']);

  return {
    action: body['action'] as FormActionType,
    formId: requireUuid(body['formId'], 'formId'),
    comments: body['comments'] == null ? null : String(body['comments']),
    witnessName:
      body['witnessName'] == null ? null : String(body['witnessName']),
    witnessEmail:
      body['witnessEmail'] == null ? null : String(body['witnessEmail']),
    questionnaire,
  };
}

function normalizeQuestionnaire(
  raw: unknown,
): QuestionnaireAnswerDto[] | undefined {
  if (raw == null) return undefined;
  if (!Array.isArray(raw)) {
    throw new BadRequestException('questionnaire must be an array');
  }
  return raw.map((row, i) => {
    if (!row || typeof row !== 'object') {
      throw new BadRequestException(`questionnaire[${i}] is invalid`);
    }
    const r = row as Record<string, unknown>;
    return {
      formTemplateId: requireUuid(
        r['formTemplateId'],
        `questionnaire[${i}].formTemplateId`,
      ),
      fieldId: requireUuid(r['fieldId'], `questionnaire[${i}].fieldId`),
      value: r['value'],
      optionValueRef:
        r['optionValueRef'] == null
          ? null
          : requireUuid(
              r['optionValueRef'],
              `questionnaire[${i}].optionValueRef`,
            ),
    };
  });
}
