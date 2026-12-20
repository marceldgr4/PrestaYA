import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, Max, Min } from 'class-validator';
import { PaymentFrequency } from '@prisma/client';

export class SimulatorDto {
  @ApiProperty({ example: '50000 ' })
  @IsInt()
  @Min(50000)
  @Max(500000)
  requestedAmountCop!: number;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  @Max(6)
  termCount!: number;

  @ApiProperty({ enum: PaymentFrequency, example: 'PaymentFrequency.MENSUAL' })
  @IsEnum(PaymentFrequency)
  frequency!: PaymentFrequency;
}
