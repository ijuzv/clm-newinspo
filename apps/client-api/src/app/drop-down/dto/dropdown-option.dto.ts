/**
 * Shared option shape for dropdown APIs.
 */
export class DropdownOptionDto {
  id!: string;
  label!: string;
  value!: string;
  preferred?: boolean;
  /** True when the vendor NDA is Approved. Vendor options only. */
  verified?: boolean;
}
