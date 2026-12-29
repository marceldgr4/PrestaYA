import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { LoanStatus } from '@prestaya/shared';

export class RegisterDisbursementDto {
  @ApiProperty({ example: 'TRF-2026-000123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  bankReference!: string;

  @ApiPropertyOptional({ example: '2026-12-28T14:30:00.00Z' })
  @IsOptional()
  @IsDateString()
  disbursedAt?: string;

  @ApiPropertyOptional({ description: 'Clave en S3 del Comprobante bancario (si ya fue subido)' })
  @IsOptional()
  @IsString()
  receiptStorageKey?: string;
}
export class ListLoansQueryDto {
  @ApiPropertyOptional({ enum: LoanStatus })
  @IsOptional()
  @IsEnum(LoanStatus)
  status?: LoanStatus;
}
