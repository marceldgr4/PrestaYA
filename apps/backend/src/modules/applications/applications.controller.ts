import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MfaGuard } from '../auth/guards/mfa.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtPayload } from '../auth/services/token.service';

import { ApplicationsService } from './applications.services';
import {
  CreateApplicationDto,
  DecideApplicationDto,
  ListApplicationQueryDto,
} from './dto/applications.dto';

@ApiTags('Applications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @ApiOperation({ summary: 'Radicar solicitud de crédito (Requiere Idempotency-Key)' })
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateApplicationDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('El encabezado Idempotency-Key es obligatorio');
    }
    return this.applicationsService.createApplication(user.sub, dto, idempotencyKey.trim(), {
      ipAddress,
      correlationId,
    });
  }

  @Get('me')
  @ApiOperation({ summary: 'Listar mis solicitudes de crédito' })
  listMine(@CurrentUser() user: JwtPayload) {
    return this.applicationsService.listMyApplications(user.sub);
  }

  @Get('admin/inbox')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMINISTRADOR)
  @ApiOperation({ summary: 'Bandeja administrativa de solicitudes' })
  listInbox(@Query() query: ListApplicationQueryDto) {
    return this.applicationsService.listAdminInbox(query.status);
  }

  @Patch('admin/:id/decision')
  @UseGuards(RolesGuard, MfaGuard)
  @Roles(UserRole.ADMINISTRADOR)
  @ApiOperation({ summary: 'Aprobar, rechazar o pedir info de solicitud (Admin + MFA)' })
  decide(
    @Param('id') id: string,
    @CurrentUser() admin: JwtPayload,
    @Body() dto: DecideApplicationDto,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.applicationsService.decideApplication(id, admin.sub, dto, {
      ipAddress,
      correlationId,
    });
  }
}
