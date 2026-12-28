import { Controller, Get, Query } from '@nestjs/common';
import { DropdownOptionDto } from './dto/index.js';
import { DropDownService } from './drop-down.service.js';

/**
 * Dropdown option REST endpoints.
 *
 * Global API prefix is `api`, so routes are under `/api/drop-down`.
 * Authentication is required (Better Auth global guard).
 */
@Controller('drop-down')
export class DropDownController {
  constructor(private readonly dropDownService: DropDownService) {}

  /**
   * User dropdown options.
   *
   * @route GET `/api/drop-down/users`
   * @returns `{ id, label, value }[]` where label is the full name and value is employeeId.
   */
  @Get('users')
  listUsers(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listUsers();
  }

  /**
   * Active internal users only (excludes vendor/external accounts).
   *
   * @route GET `/api/drop-down/internal-users`
   */
  @Get('internal-users')
  listInternalUsers(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listInternalUsers();
  }

  /**
   * Users who can access the contract approve list tab (delegation candidates).
   *
   * @route GET `/api/drop-down/users-with-approve-permission`
   * @returns `{ id, label, value }[]` — same shape as `/users`.
   */
  @Get('users-with-approve-permission')
  userListWithApprovedPermission(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.userListWithApprovedPermission();
  }

  /**
   * Department dropdown options.
   *
   * @route GET `/api/drop-down/departments`
   * @returns `{ id, label, value }[]` where label is name and value is code.
   */
  @Get('departments')
  listDepartments(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listDepartments();
  }

  /**
   * Vendor dropdown options (from organisations).
   *
   * @route GET `/api/drop-down/vendors`
   * @returns `{ id, label, value }[]` where label is organisationName and value is organisationCode.
   */
  @Get('vendors')
  listVendors(
    @Query('rfpCategoryId') rfpCategoryId?: string,
  ): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listVendors(rfpCategoryId);
  }

  @Get('rfp-categories')
  listRfpCategories(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listRfpCategories();
  }

  /**
   * Role dropdown options.
   *
   * @route GET `/api/drop-down/roles`
   * @query scope — `workflow` includes reporting_manager; omitted elsewhere.
   * @returns `{ id, label, value }[]` where label is name and value is code.
   */
  @Get('roles')
  listRoles(@Query('scope') scope?: string): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listRoles(scope);
  }

  /**
   * Form type dropdown options.
   *
   * @route GET `/api/drop-down/form-types`
   * @returns `{ id, label, value }[]` where label is name and value is code.
   */
  @Get('form-types')
  listFormTypes(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listFormTypes();
  }

  /**
   * Questionnaire / form template dropdown options for a form type code.
   *
   * @route GET `/api/drop-down/templates?form_type=contract`
   * @param form_type - Form type `code` from `forms.formTypes`.
   * @returns `{ id, label, value }[]` where label is title and value is formCode.
   */
  @Get('templates')
  listTemplates(
    @Query('form_type') formType: string,
    @Query('status') status?: string,
  ): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listTemplates(formType, status);
  }

  /**
   * Country dropdown options.
   *
   * @route GET `/api/drop-down/countries`
   * @returns `{ id, label, value }[]` where label is name and value is id.
   */
  @Get('countries')
  listCountries(): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listCountries();
  }

  /**
   * State dropdown options for a country.
   *
   * @route GET `/api/drop-down/states?country_id=<uuid>`
   */
  @Get('states')
  listStates(
    @Query('country_id') countryId: string,
  ): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listStates(countryId);
  }

  /**
   * City dropdown options for a state.
   *
   * @route GET `/api/drop-down/cities?state_id=<uuid>&country_id=<uuid>`
   */
  @Get('cities')
  listCities(
    @Query('state_id') stateId: string,
    @Query('country_id') countryId?: string,
  ): Promise<DropdownOptionDto[]> {
    return this.dropDownService.listCities(stateId, countryId);
  }
}
