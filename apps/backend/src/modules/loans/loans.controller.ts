import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LoansService } from './loans.service';
import { AdminMfa } from '../auth/decorators/admin-mfa.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/services/token.service';
import { ListLoansQueryDto, RegisterDisbursementDto } from './dto/loans.dto';
import { ReqMeta, RequestMeta } from '../../common/decorators/request-meta.decorator';
import { Loan } from '@prisma/client';

@ApiTags('Loans & Disbursements')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('loans')
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Post('admin/applications/:applicationId/disburse')
  @AdminMfa()
  @ApiOperation({ summary: 'Registrar desembolso efectivo y activar préstamo (Admin + MFA)' })
  disburse(
    @Param('applicationId') applicationId: string,
    @CurrentUser() admin: JwtPayload,
    @Body() dto: RegisterDisbursementDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @ReqMeta() meta: RequestMeta,
  ): Promise<Loan> {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('El encabezado Idempotency-Key es obligatorio');
    }
    return this.loansService.registerDisbursement(
      applicationId,
      admin.sub,
      dto,
      idempotencyKey.trim(),
      meta,
    );
  }

  @Get('me')
  @ApiOperation({ summary: 'Listar mis préstamos y calendario de cuotas' })
  listMine(@CurrentUser() user: JwtPayload): Promise<Loan[]> {
    return this.loansService.listMyLoans(user.sub);
  }

  @Get('admin/all')
  @AdminMfa()
  @ApiOperation({ summary: 'Listar préstamos (solo Administrador con MFA)' })
  listAdmin(@Query() query: ListLoansQueryDto): Promise<unknown[]> {
    return this.loansService.listAdminLoans(query.status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de préstamo y cuotas' })
  getDetail(@Param('id') id: string, @CurrentUser() user: JwtPayload): Promise<Loan> {
    return this.loansService.getLoanDetail(id, user);
  }
}
