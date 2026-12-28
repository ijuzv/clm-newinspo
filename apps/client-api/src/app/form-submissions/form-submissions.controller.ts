import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import {
  DeleteFormSubmissionResponseDto,
  GetFormSubmissionResponseDto,
  ListFormSubmissionsRequestDto,
  ListFormSubmissionsResponseDto,
  PresignUploadRequestDto,
  PresignUploadResponseDto,
  SaveFormSubmissionRequestDto,
  SaveFormSubmissionResponseDto,
  RfpContractContextResponseDto,
} from './dto/index.js';
import type { ImportContractsDto } from './dto/form-submission-import.dto.js';
import { FormSubmissionsImportService } from './form-submissions-import.service.js';
import { FormSubmissionsService } from './form-submissions.service.js';

/**
 * Form submission REST endpoints (list, draft, submit, update, get, delete).
 *
 * Global API prefix is `api`, so routes are under `/api/form-submissions`.
 * Authentication is required (Better Auth global guard).
 */
@Controller('form-submissions')
export class FormSubmissionsController {
  constructor(
    private readonly formSubmissionsService: FormSubmissionsService,
    private readonly formSubmissionsImport: FormSubmissionsImportService,
  ) {}

  /**
   * Lists submissions via reports view functions selected by `tabType`.
   * Tab permission is enforced in the service from `tabType`.
   *
   * @route GET `/api/form-submissions?tabType=view_contract_my_request_tab`
   */
  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_CONTRACT_PAGE)
  list(
    @Query() query: ListFormSubmissionsRequestDto,
    @Session() session: UserSession,
  ): Promise<ListFormSubmissionsResponseDto> {
    return this.formSubmissionsService.list(query, session);
  }

  /**
   * Creates a draft form submission.
   *
   * @route POST `/api/form-submissions/draft`
   */
  @Post('draft')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  createDraft(
    @Body() dto: SaveFormSubmissionRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.formSubmissionsService.createDraft(dto, session);
  }

  /**
   * Presign a PUT URL for uploading a file into Submissions/{folder}/.
   *
   * @route POST `/api/form-submissions/presign-upload`
   */
  @Post('presign-upload')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.ADD_CONTRACT_PAGE,
      PERMISSIONS.ADD_RFP_PAGE,
      PERMISSIONS.CREATE_PROPOSAL_SUBMISSION,
    ],
    'any',
  )
  presignUpload(
    @Body() dto: PresignUploadRequestDto,
  ): Promise<PresignUploadResponseDto> {
    return this.formSubmissionsService.presignUpload(dto);
  }

  /**
   * Validate Excel import rows (no writes).
   *
   * @route POST `/api/form-submissions/import/validate`
   */
  @Post('import/validate')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  importValidate(@Body() body: ImportContractsDto) {
    return this.formSubmissionsImport.validate(body);
  }

  /**
   * Bulk import historical contracts. Does not start workflow.
   *
   * @route POST `/api/form-submissions/import`
   */
  @Post('import')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  importContracts(
    @Body() body: ImportContractsDto,
    @Session() session: UserSession,
  ) {
    return this.formSubmissionsImport.import(body, session);
  }

  /**
   * Creates a submitted form submission.
   *
   * @route POST `/api/form-submissions`
   */
  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  submit(
    @Body() dto: SaveFormSubmissionRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.formSubmissionsService.submit(dto, session);
  }

  /**
   * Submits an existing draft (updates same row, starts workflow).
   *
   * @route POST `/api/form-submissions/:id/submit`
   */
  @Post(':id/submit')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  submitDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormSubmissionRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.formSubmissionsService.submitDraft(id, dto, session);
  }

  /**
   * Amend resubmit: reuse executed submission, reset workflow to submitted,
   * set root repository status to amended (linked unchanged until execute).
   *
   * @route POST `/api/form-submissions/:id/amend-submit`
   */
  @Post(':id/amend-submit')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE)
  submitAmend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormSubmissionRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.formSubmissionsService.submitAmend(id, dto, session);
  }

  /**
   * Updates an existing draft submission payload.
   *
   * @route PUT `/api/form-submissions/:id/draft`
   */
  @Put(':id/draft')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  updateDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormSubmissionRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.formSubmissionsService.updateDraft(id, dto, session);
  }

  /**
   * Updates submission payload when status is `referback`.
   *
   * @route PUT `/api/form-submissions/:id`
   */
  @Put(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.DETAILED_CONTRACT_PAGE)
  updateInReferback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveFormSubmissionRequestDto,
    @Session() session: UserSession,
  ): Promise<SaveFormSubmissionResponseDto> {
    return this.formSubmissionsService.updateInReferback(id, dto, session);
  }

  /**
   * Prefill context for creating a contract from an awarded RFP.
   *
   * @route GET `/api/form-submissions/rfp/:id/context`
   */
  @Get('rfp/:id/context')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  getRfpContractContext(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RfpContractContextResponseDto> {
    return this.formSubmissionsService.getRfpContractContext(id);
  }

  /**
   * Loads a single form submission with responses and payload.
   *
   * @route GET `/api/form-submissions/:id`
   */
  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.DETAILED_CONTRACT_PAGE)
  getById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GetFormSubmissionResponseDto> {
    return this.formSubmissionsService.getById(id);
  }

  /**
   * Soft-deletes a draft or rejected submission.
   *
   * @route DELETE `/api/form-submissions/:id`
   */
  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ADD_CONTRACT_PAGE)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Session() session: UserSession,
  ): Promise<DeleteFormSubmissionResponseDto> {
    return this.formSubmissionsService.deleteDraftOrRejected(id, session);
  }
}
