import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class AcceptContractDto {
  @ApiProperty({ example: true, description: 'Confirmación expresa de lectura y aceptación' })
  @IsBoolean()
  accepted!: boolean;

  @ApiProperty({ description: 'Contreseña actual o códiggo para verificar identificación' })
  @IsString()
  @IsNotEmpty()
  verificationSecret!: string;
}
