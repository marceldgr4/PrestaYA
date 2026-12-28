import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ContractsService } from './contracts.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MfaGuard } from '../auth/guards/mfa.guard';
import { UserRole } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/services/token.service';
import { AcceptContractDto } from './dto/contracts.dto';

@ApiTags('Contracts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('contracts')
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  @Post('admin/applications/:applicationId/generate')
  @UseGuards(RolesGuard, MfaGuard)
  @Roles(UserRole.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Genera Contrato PDF congelado para una solicitud aprobada (Admin + MFA)',
  })
  generate(
    @Param('applicationId') applicationId: string,
    @CurrentUser() admin: JwtPayload,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.contractsService.generateForApplication(applicationId, admin.sub, {
      ipAddress,
      correlationId,
    });
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Obtener Url prefirmado temporal y sha256 del contrato' })
  download(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId: string,
  ) {
    return this.contractsService.getContractDownloadUrl(id, user, {
      ipAddress,
      correlationId,
    });
  }
  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'aceptar electrónicamente el contrato y pasa a LISTA_PARA_DESMBOLSO' })
  accept(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: AcceptContractDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.contractsService.acceptContract(id, user.sub, dto, {
      ipAddress,
      userAgent,
      correlationId,
    });
  }
}
