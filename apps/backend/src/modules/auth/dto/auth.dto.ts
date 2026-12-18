import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Length, Matches, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: '@usuario@presteYA.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '+57 3001234567' })
  @IsString()
  @Matches(/^\+57\d{10}$/, {
    message: 'el telefono de tener formato +57 segundo',
  })
  phone: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  password!: string;
}
export class VerifyOtpDto {
  @ApiProperty({ example: 'usuario@prestaYa.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  code!: string;
}
export class LoginDto {
  @ApiProperty({ example: 'usuario@prestaYA.com' })
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  password!: string;
}
export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'usuario@prestaya.co' })
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'usuario@prestaya.co' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  code!: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class VerifyMfaDto {
  @ApiProperty({ example: '654321' })
  @IsString()
  @Length(6, 6)
  totpCode!: string;
}
