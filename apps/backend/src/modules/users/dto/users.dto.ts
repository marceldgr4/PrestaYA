import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ConsentType, DocumentType, PayoutDestinationType } from '@prisma/client';

export class UpsertProfileDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @ApiProperty({ enum: DocumentType })
  @IsEnum(DocumentType)
  documentType!: DocumentType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  documentNumber!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  address!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  city!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  department!: string;
}

export class CreatePayoutDestinationDto {
  @ApiProperty({ enum: PayoutDestinationType })
  @IsEnum(PayoutDestinationType)
  type!: PayoutDestinationType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  accountIdentifier!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  holderName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class AcceptConsentDto {
  @ApiProperty({ enum: ConsentType })
  @IsEnum(ConsentType)
  type!: ConsentType;

  @ApiProperty({ example: 'v1.0.0' })
  @IsString()
  @IsNotEmpty()
  version!: string;
}
