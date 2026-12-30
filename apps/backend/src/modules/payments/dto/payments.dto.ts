import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaymentSubmissionStatus } from '@prisma/client';

export class SubmitPaymentDto {
  @ApiProperty({ example: 15000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  reportedAmountCop: number;

  @ApiProperty({ example: 'PAG-2026-009876' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  bankReference!: string;

  @ApiProperty({ description: 'clava en s3 del comprobante subido' })
  @IsOptional()
  @IsString()
  receiptStorageKey?: string;
  paidDate!: string;
}
export class ReconcilePaymentDto {
  @ApiPropertyOptional({
    example: 15000,
    description: ' Monto real conciliado en COP',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  confirmedAmountCop?: number;
}

export class RejectPaymentDto {
  @ApiProperty({
    enum: [PaymentSubmissionStatus.RECHAZADO, PaymentSubmissionStatus.ACLARACION_SOLICITADA],
  })
  @IsEnum(PaymentSubmissionStatus)
  status: PaymentSubmissionStatus;

  @ApiPropertyOptional({ example: 'la referencia bancaria no coincide con el extracto' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
export class ListPaymentsQueryDto {
  @ApiPropertyOptional({ enum: PaymentSubmissionStatus })
  @IsOptional()
  @IsEnum(PaymentSubmissionStatus)
  status?: PaymentSubmissionStatus;
}
