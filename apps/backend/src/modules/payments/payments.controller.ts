import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Payment, PaymentSubmission } from '@prisma/client';
import { ReqMeta, type RequestMeta } from '../../common/decorators/request-meta.decorator';
import { AdminMfa } from '../auth/decorators/admin-mfa.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/services/token.service';
import {
  ListPaymentsQueryDto,
  ReconcilePaymentDto,
  RejectPaymentDto,
  SubmitPaymentDto,
} from './dto/payments.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('loans/:loanId/submit')
  @ApiOperation({ summary: 'Reportar pago con comprobante (queda EN_REVISION)' })
  submit(
    @Param('loanId') loanId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: SubmitPaymentDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<PaymentSubmission> {
    return this.paymentsService.submitPayment(loanId, user.sub, dto, meta);
  }

  @Get('me')
  @ApiOperation({ summary: 'Listar mis reportes de pago' })
  listMine(@CurrentUser() user: JwtPayload): Promise<PaymentSubmission[]> {
    return this.paymentsService.listMySubmissions(user.sub);
  }

  @Get('admin/pending')
  @AdminMfa()
  @ApiOperation({ summary: 'Bandeja administrativa de conciliación de pagos' })
  listPending(@Query() query: ListPaymentsQueryDto): Promise<unknown[]> {
    return this.paymentsService.listAdminPending(query.status);
  }

  @Post('admin/:submissionId/reconcile')
  @AdminMfa()
  @ApiOperation({ summary: 'Conciliar pago atómicamente (Admin + MFA + Idempotency-Key)' })
  reconcile(
    @Param('submissionId') submissionId: string,
    @CurrentUser() admin: JwtPayload,
    @Body() dto: ReconcilePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @ReqMeta() meta: RequestMeta,
  ): Promise<Payment> {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('El encabezado Idempotency-Key es obligatorio');
    }
    return this.paymentsService.reconcilePayment(
      submissionId,
      admin.sub,
      dto,
      idempotencyKey.trim(),
      meta,
    );
  }

  @Patch('admin/:submissionId/reject')
  @AdminMfa()
  @ApiOperation({ summary: 'Rechazar o pedir aclaración de comprobante (Admin + MFA)' })
  reject(
    @Param('submissionId') submissionId: string,
    @CurrentUser() admin: JwtPayload,
    @Body() dto: RejectPaymentDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<PaymentSubmission> {
    return this.paymentsService.rejectOrRequestClarification(submissionId, admin.sub, dto, meta);
  }
}
