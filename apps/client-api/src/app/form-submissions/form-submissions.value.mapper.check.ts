import {
  assemblePayloadFromResponses,
  mapPayloadToResponseRows,
  mergeReferbackPayload,
} from './form-submissions.value.mapper.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

function main(): void {
  const field = {
    id: 'f1',
    type: 'file',
    fieldKey: 'docs',
    currencyCode: null,
    inputOptions: [] as Array<{ id: string; optionValue: string }>,
  };
  const payload = assemblePayloadFromResponses(
    [field],
    [
      {
        fieldId: 'f1',
        optionValueRef: null,
        valueText: JSON.stringify(['att-1', 'att-2']),
        valueNum: null,
        valueBool: null,
        valueDate: null,
        valueTs: null,
        dateFrom: null,
        dateTo: null,
        dialCode: null,
        phoneNumber: null,
        currencyCode: null,
        valueAttachmentId: 'att-1',
      },
    ],
    [
      {
        id: 'att-1',
        kind: 'field',
        fieldKey: 'docs',
        fileKey: 'local/field/a.pdf',
        originalFileName: 'a.pdf',
        fileType: 'application/pdf',
        sizeInBytes: 10,
        downloadUrl: 'https://example/a',
      },
      {
        id: 'att-2',
        kind: 'field',
        fieldKey: 'docs',
        fileKey: 'local/field/b.pdf',
        originalFileName: 'b.pdf',
        fileType: 'application/pdf',
        sizeInBytes: 20,
        downloadUrl: null,
      },
    ],
  );

  const docs = payload.docs as Array<{ attachmentId: string; path: string }>;
  if (!Array.isArray(docs) || docs.length !== 2) {
    throw new Error(`expected 2 file refs, got ${JSON.stringify(docs)}`);
  }
  if (
    docs[0]?.attachmentId !== 'att-1' ||
    docs[0]?.path !== 'local/field/a.pdf'
  ) {
    throw new Error(`primary attachment mismatch: ${JSON.stringify(docs[0])}`);
  }

  const deptField = {
    id: 'd1',
    type: 'department',
    fieldKey: 'department',
    currencyCode: null,
    inputOptions: [] as Array<{ id: string; optionValue: string }>,
  };
  const actor = '00000000-0000-0000-0000-000000000001';
  const [lookupRow] = mapPayloadToResponseRows(
    [deptField],
    {
      department: {
        id: '019f0000-0000-7000-8000-0000000000aa',
        code: 'finance_investments',
      },
    },
    actor,
  );
  assert(!!lookupRow, 'lookup row missing');
  assert(
    lookupRow!.lookupOptionRef === '019f0000-0000-7000-8000-0000000000aa',
    'lookupOptionRef',
  );
  assert(lookupRow!.valueText === 'finance_investments', 'valueText code');

  const [legacyRow] = mapPayloadToResponseRows(
    [deptField],
    { department: 'finance_investments' },
    actor,
  );
  assert(legacyRow!.lookupOptionRef == null, 'legacy string → no ref');
  assert(legacyRow!.valueText === 'finance_investments', 'legacy valueText');

  const reassembled = assemblePayloadFromResponses(
    [deptField],
    [
      {
        fieldId: 'd1',
        optionValueRef: null,
        lookupOptionRef: '019f0000-0000-7000-8000-0000000000aa',
        valueText: 'finance_investments',
        valueNum: null,
        valueBool: null,
        valueDate: null,
        valueTs: null,
        dateFrom: null,
        dateTo: null,
        dialCode: null,
        phoneNumber: null,
        currencyCode: null,
      },
    ],
  );
  assert(
    JSON.stringify(reassembled.department) ===
      JSON.stringify({
        id: '019f0000-0000-7000-8000-0000000000aa',
        code: 'finance_investments',
      }),
    'assemble {id,code}',
  );

  const locked = {
    id: 'bl1',
    type: 'text',
    fieldKey: 'rfp_name',
    businessLogic: true,
    currencyCode: null,
    inputOptions: [] as Array<{ id: string; optionValue: string }>,
  };
  const editable = {
    id: 'e1',
    type: 'text',
    fieldKey: 'description',
    businessLogic: false,
    currencyCode: null,
    inputOptions: [] as Array<{ id: string; optionValue: string }>,
  };
  const merged = mergeReferbackPayload(
    [locked, editable],
    { rfp_name: 'Hacked via Postman', description: 'Updated note' },
    { rfp_name: 'Original RFP', description: 'Old note' },
  );
  assert(merged.rfp_name === 'Original RFP', 'businessLogic field kept');
  assert(merged.description === 'Updated note', 'non-businessLogic field updated');

  console.log('form-submissions.value.mapper.check: ok');
}

main();
