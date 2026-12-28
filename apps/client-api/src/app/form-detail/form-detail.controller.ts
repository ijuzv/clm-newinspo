import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import {
  CONTRACT_DETAIL_TAB_TYPES,
  CONTRACT_DETAIL_TAB_TYPE_VALUES,
} from './constants/tab-types.js';
import {
  ConfirmSignedDocumentRequestDto,
  ConfirmSignedDocumentResponseDto,
  FormDetailResponseDto,
} from './dto/index.js';
import { FormDetailService } from './form-detail.service.js';

const TAB_TYPE_QUERY = {
  name: 'tabType',
  required: true,
  enum: CONTRACT_DETAIL_TAB_TYPE_VALUES,
  example: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  description: 'Contract tab component code that scopes list/detail access.',
} as const;

/**
 * Post-submit form request lists and detail (read-only).
 * Routes under `/api/form-detail`.
 */
@ApiTags('form-detail')
@ApiBearerAuth('bearer')
@Controller('form-detail')
export class FormDetailController {
  constructor(private readonly formDetailService: FormDetailService) {}

  /**
   * Detail for one submission in a tab context.
   *
   * @route GET `/api/form-detail/:id?tabType=view_contract_my_request_tab`
   */
  @Get(':id')
  @ApiOperation({
    operationId: 'getFormDetailById',
    summary: 'Get form submission detail for a contract tab',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: '019f7135-2e57-7630-8cd7-af4f355204c2',
  })
  @ApiQuery(TAB_TYPE_QUERY)
  @ApiOkResponse({ type: FormDetailResponseDto })
  getById(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('tabType') tabType: string | undefined,
    @Session() session: UserSession,
  ): Promise<FormDetailResponseDto> {
    return this.formDetailService.getById(id, tabType, session);
  }

  /**
   * My Request — register FE-uploaded signed PDF and set form status to executed.
   *
   * @route POST `/api/form-detail/:id/confirm-signed-document`
   */
  @Post(':id/confirm-signed-document')
  @ApiOperation({
    operationId: 'confirmSignedDocument',
    summary: 'Confirm uploaded signed document',
    description:
      'Registers the FE-uploaded signed PDF and moves the form to executed (manual/offline counterparty path).',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    example: '019f7135-2e57-7630-8cd7-af4f355204c2',
  })
  @ApiBody({ type: ConfirmSignedDocumentRequestDto })
  @ApiOkResponse({ type: ConfirmSignedDocumentResponseDto })
  confirmSignedDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmSignedDocumentRequestDto,
    @Session() session: UserSession,
  ): Promise<ConfirmSignedDocumentResponseDto> {
    return this.formDetailService.confirmSignedDocument(id, body, session);
  }
}
