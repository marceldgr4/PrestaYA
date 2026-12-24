import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApplicationStatus } from '@prisma/client';

export class CreateApplicationDto {
  @ApiProperty()
  @IsUUID()
  quoteId: string;

  @ApiProperty()
  @IsUUID()
  payoutDestinationId: string;
}
export class DecideApplicationDto {
  @ApiProperty({
    enum: [
      ApplicationStatus.APROBADA,
      ApplicationStatus.RECHAZADA,
      ApplicationStatus.REQUIERE_INFORMACION,
    ],
  })
  @IsEnum(ApplicationStatus)
  decision!: ApplicationStatus;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  reason!: string;
}
export class ListApplicationQueryDto {
  @ApiPropertyOptional({ enum: ApplicationStatus })
  @IsOptional()
  @IsEnum(ApplicationStatus)
  status: ApplicationStatus;
}
