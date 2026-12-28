import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { PasswordService } from './services/password.service';
import { OtpService } from './services/otp.service';
import { AuditService } from '../../core/audit/audit.service';
import { AccountStatus, OtpPurpose, UserRole } from '@prisma/client';
import type {
  ForgotPasswordDto,
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { TokenService } from './services/token.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly otpService: OtpService,
    private readonly auditService: AuditService,
  ) {}
  async register(
    dto: RegisterDto,
    meta: { ipAddress?: string; correlationId: string },
  ): Promise<{ message: string; userId: string }> {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email }, { phone: dto.phone }] },
    });
    if (existing) {
      throw new ConflictException('el correo o telefono ya esta registado');
    }
    const passwordHash = await this.passwordService.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone: dto.phone,
        passwordHash,
        role: UserRole.USUARIO,
        accountStatus: AccountStatus.VERIFICACION_PENDIENTE,
      },
    });
    await this.otpService.generate(user.id, OtpPurpose.ACCOUNT_VERIFICATION);

    await this.auditService.logAction({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: user.id,
      afterState: { email: user.email, accountStatus: user.accountStatus },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    return {
      message: 'Usuario registrado. verificado tu cuenta con el codigo.',
      userId: user.id,
    };
  }
  async verifyOtp(dto: VerifyOtpDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new BadRequestException('Usuario no encontrado');
    }
    await this.otpService.verifyAndConsume(user.id, OtpPurpose.ACCOUNT_VERIFICATION, dto.code);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { accountStatus: AccountStatus.ACTIVO },
    });
    return { message: 'Cuenta verificada correctamente.' };
  }
  async login(
    dto: LoginDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId: string },
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      throw new UnauthorizedException('credenciales invalidas');
    }
    const validPassword = await this.passwordService.verify(user.passwordHash, dto.password);
    if (!validPassword) {
      throw new UnauthorizedException('credenciales invalidas');
    }
    if (user.accountStatus !== AccountStatus.ACTIVO) {
      throw new UnauthorizedException('la cuenta no esta activa');
    }
    const tokens = await this.tokenService.issueTokens({
      userId: user.id,
      role: user.role,
      mfaVerified: !user.mfaEnabled,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    await this.auditService.logAction({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    return tokens;
  }
  async refresh(
    dto: RefreshTokenDto,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const { accessToken, refreshToken } = await this.tokenService.rotateRefreshToken({
      refreshToken: dto.refreshToken,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { accessToken, refreshToken };
  }
  async logout(dto: RefreshTokenDto): Promise<{ message: string }> {
    await this.tokenService.revokeSession(dto.refreshToken);
    return { message: 'Sesión Cerrada' };
  }
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (user) {
      await this.otpService.generate(user.id, OtpPurpose.PASSWORD_RESET);
    }
    return { message: ' si el correo existe, recibiras un codigo de recuperacion' };
  }
  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new BadRequestException('solicitud invalida');
    }
    await this.otpService.verifyAndConsume(user.id, OtpPurpose.PASSWORD_RESET, dto.code);
    const passwordHash = await this.passwordService.hash(dto.newPassword);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });
    return { message: 'Contraseña actualizada correctamente.' };
  }
}
