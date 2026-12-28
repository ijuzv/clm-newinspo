import {
  mapDbFieldToDto,
  mapFieldRow,
  type DbFieldForAssemble,
} from './form-templates.schema.mapper.js';

describe('form template field behavior mapping', () => {
  it('persists and restores all behavior flags', () => {
    const mapped = mapFieldRow(
      {
        id: 'contract_value',
        type: 'currency',
        label: 'Contract value',
        required: true,
        readOnly: true,
        showInList: true,
        businessLogic: true,
      },
      0,
    );

    expect(mapped).toEqual(
      expect.objectContaining({
        required: true,
        readOnly: true,
        showInList: true,
        businessLogic: true,
      }),
    );

    const dto = mapDbFieldToDto({
      ...mapped,
      id: 'field-id',
      inputOptions: [],
      dependenciesAsTarget: [],
      setValueRules: [],
    } as unknown as DbFieldForAssemble);

    expect(dto).toEqual(
      expect.objectContaining({
        required: true,
        readOnly: true,
        showInList: true,
        businessLogic: true,
      }),
    );
  });

  it('maps stored optionLabel and optionValue into optionItems', () => {
    const dto = mapDbFieldToDto({
      id: 'field-id',
      type: 'select',
      label: 'Approver',
      fieldKey: 'approver',
      required: null,
      placeholder: null,
      helpText: null,
      readOnly: null,
      showInList: false,
      businessLogic: false,
      defaultValue: null,
      labelColor: null,
      valueColor: null,
      optionLayout: null,
      colSpan: null,
      fieldAlign: null,
      minLength: null,
      maxLength: null,
      minValue: null,
      maxValue: null,
      stepValue: null,
      dateFormat: null,
      timestampFormat: null,
      defaultCountryIso: null,
      currencyCode: null,
      x: null,
      y: null,
      width: null,
      height: null,
      accept: null,
      maxSizeMb: null,
      multipleFiles: null,
      termsText: null,
      action: null,
      variant: null,
      subtitle: null,
      metaText: null,
      imageUrl: null,
      bannerColor: null,
      bannerVariant: null,
      requireValid: null,
      redirectLink: null,
      inputOptions: [
        {
          optionValue: 'vignesh',
          optionLabel: 'Vignesh',
          displayOrder: 0,
        },
      ],
      dependenciesAsTarget: [],
      setValueRules: [],
    } as unknown as DbFieldForAssemble);

    expect(dto.optionItems).toEqual([
      { label: 'Vignesh', value: 'vignesh' },
    ]);
    expect(dto.options).toEqual(['vignesh']);
  });

  it('persists and restores formheader decorative props', () => {
    const mapped = mapFieldRow(
      {
        id: 'form_header',
        type: 'formheader',
        label: 'Acme Corp',
        subtitle: 'Master services agreement',
        metaText: '1 Main St · +1 555 · acme.com',
        imageUrl: 'https://cdn.example/logo.png',
        bannerColor: '#0f4c81',
      },
      0,
    );

    expect(mapped).toEqual(
      expect.objectContaining({
        subtitle: 'Master services agreement',
        metaText: '1 Main St · +1 555 · acme.com',
        imageUrl: 'https://cdn.example/logo.png',
        bannerColor: '#0f4c81',
      }),
    );

    const dto = mapDbFieldToDto({
      ...mapped,
      id: 'field-id',
      inputOptions: [],
      dependenciesAsTarget: [],
      setValueRules: [],
    } as unknown as DbFieldForAssemble);

    expect(dto).toEqual(
      expect.objectContaining({
        subtitle: 'Master services agreement',
        metaText: '1 Main St · +1 555 · acme.com',
        imageUrl: 'https://cdn.example/logo.png',
        bannerColor: '#0f4c81',
      }),
    );
  });

  it('persists and restores lookupSelection for vendor fields', () => {
    const mapped = mapFieldRow(
      {
        id: 'vendor_field',
        type: 'vendor',
        label: 'Vendor',
        fieldKey: 'vendor',
        lookupSelection: 'multi',
      },
      0,
    );

    expect(mapped.lookupSelection).toBe('multi');

    const dto = mapDbFieldToDto({
      ...mapped,
      id: 'field-id',
      lookupSelection: 'multi',
      inputOptions: [],
      dependenciesAsTarget: [],
      setValueRules: [],
    } as unknown as DbFieldForAssemble);

    expect(dto.lookupSelection).toBe('multi');
  });
});
