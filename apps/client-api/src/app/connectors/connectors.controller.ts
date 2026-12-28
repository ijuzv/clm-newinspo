import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { ConnectorsService } from './connectors.service.js';

@Controller('connectors')
@UseGuards(PermissionsGuard)
export class ConnectorsController {
  constructor(private readonly connectors: ConnectorsService) {}

  @Get('categories')
  @RequirePermission(PERMISSIONS.VIEW_CONNECTORS_PAGE)
  categories() {
    return this.connectors.categories();
  }

  @Get('types')
  @RequirePermission(PERMISSIONS.VIEW_CONNECTORS_PAGE)
  types() {
    return this.connectors.types();
  }

  @Post('esign/test')
  @RequirePermission(PERMISSIONS.ADD_CONNECTORS_PAGE)
  testEsign(
    @Body()
    body: {
      connectorType: string;
      useHostedCredentials?: boolean;
      config?: Record<string, unknown>;
      connectorId?: string;
    },
  ) {
    return this.connectors.testEsign(body);
  }

  @Get('esign/in-flight-count')
  @RequirePermission(PERMISSIONS.VIEW_CONNECTORS_PAGE)
  inFlightCount(@Query('fromConnectorId') fromConnectorId?: string) {
    return this.connectors.inFlightCount(fromConnectorId);
  }

  @Get('esign/migrations/:id')
  @RequirePermission(PERMISSIONS.VIEW_CONNECTORS_PAGE)
  getMigration(@Param('id') id: string) {
    return this.connectors.getMigration(id);
  }

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_CONNECTORS_PAGE)
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('connectorType') connectorType?: string,
    @Query('active') active?: string,
  ) {
    return this.connectors.list({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      category,
      connectorType,
      active:
        active === 'true' ? true : active === 'false' ? false : undefined,
    });
  }

  @Get(':id')
  @RequirePermission(PERMISSIONS.DETAILED_CONNECTORS_PAGE)
  getById(@Param('id') id: string) {
    return this.connectors.getById(id);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_CONNECTORS_PAGE)
  create(@Body() body: Record<string, unknown>, @Session() session: UserSession) {
    return this.connectors.create(
      body as {
        name: string;
        category: string;
        connectorType: string;
        description?: string;
        config: Record<string, unknown>;
        isDefault?: boolean;
        active?: boolean;
        useHostedCredentials?: boolean;
      },
      session.user.id,
    );
  }

  @Put(':id')
  @RequirePermission(PERMISSIONS.DETAILED_CONNECTORS_PAGE)
  update(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Session() session: UserSession,
  ) {
    return this.connectors.update(
      id,
      body as {
        name?: string;
        category?: string;
        connectorType?: string;
        description?: string;
        config?: Record<string, unknown>;
        isDefault?: boolean;
        active?: boolean;
        useHostedCredentials?: boolean;
      },
      session.user.id,
    );
  }

  @Delete(':id')
  @RequirePermission(PERMISSIONS.DETAILED_CONNECTORS_PAGE)
  remove(@Param('id') id: string) {
    return this.connectors.remove(id);
  }
}
