# Guía de Implementación: Módulo 2 (`auth` — Autenticación, Sesiones, OTP y MFA)

> **Código:** `DOC-PRESTAYA-MOD2-01`  
> **Prioridad:** `P0` (`RF-001`, `RNF-05`)  
> **Pre-requisito:** Módulo 1 (`core` & `audit`) completado.  
> **Objetivo:** Implementar registro seguro (`Argon2id`), verificación OTP, sesiones con *Refresh Tokens* rotativos (`user_sessions`), MFA obligatorio (TOTP) para `ADMINISTRADOR`, *guards* (`JwtAuthGuard`, `RolesGuard`, `MfaGuard`, `OwnershipGuard`), *rate limiting* en endpoints sensibles y pruebas de seguridad negativas.

---

## 1. Instalación de Dependencias

Ejecutar desde la raíz del monorepo:

```bash
pnpm --filter @prestaya/backend add @nestjs/jwt @nestjs/passport passport passport-jwt argon2 otplib
pnpm --filter @prestaya/backend add -D @types/passport-jwt
```

---

## 2. Actualización de Prisma (`apps/backend/prisma/schema.prisma`)

Agregar los modelos `UserSession` (`user_sessions`) y `OtpCode` (`otp_codes`), y sus relaciones en `User`:

```prisma
enum OtpPurpose {
  ACCOUNT_VERIFICATION
  PASSWORD_RESET
}

model UserSession {
  id               String    @id @default(uuid()) @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  refreshTokenHash String    @unique @map("refresh_token_hash") @db.VarChar(64)
  userAgent        String?   @map("user_agent") @db.Text
  ipAddress        String?   @map("ip_address") @db.VarChar(45)
  expiresAt        DateTime  @map("expires_at") @db.Timestamptz
  revokedAt        DateTime? @map("revoked_at") @db.Timestamptz
  createdAt        DateTime  @default(now()) @map("created_at") @db.Timestamptz

  user             User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId], map: "idx_user_sessions_user_id")
  @@map("user_sessions")
}

model OtpCode {
  id         String     @id @default(uuid()) @db.Uuid
  userId     String     @map("user_id") @db.Uuid
  purpose    OtpPurpose
  codeHash   String     @map("code_hash") @db.VarChar(64)
  attempts   Int        @default(0)
  expiresAt  DateTime   @map("expires_at") @db.Timestamptz
  consumedAt DateTime?  @map("consumed_at") @db.Timestamptz
  createdAt  DateTime   @default(now()) @map("created_at") @db.Timestamptz

  user       User       @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, purpose], map: "idx_otp_codes_user_purpose")
  @@map("otp_codes")
}
```

Y dentro del modelo `User` existente, agregar:

```prisma
  sessions             UserSession[]
  otpCodes             OtpCode[]
```

Generar la migración:

```bash
pnpm --filter @prestaya/backend prisma migrate dev --name add_auth_sessions_and_otps
```

---

## 3. DTOs de Autenticación (`apps/backend/src/modules/auth/dto/auth.dto.ts`)

**¿Qué se está haciendo y para qué sirve?**  
Los **DTOs (Data Transfer Objects)** definen y validan la forma exacta de los datos que entran a la API (formato de correo, teléfono colombiano `+57`, longitud mínima de contraseña y códigos de 6 dígitos). Usar `class-validator` evita que datos malformados lleguen a la lógica de negocio y genera automáticamente la documentación en Swagger (`@ApiProperty`).  
> Nota: Nunca aceptar `role` desde el cliente en el registro (`USUARIO` se asigna siempre en servidor) para evitar escalamiento de privilegios.

```typescript
import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'usuario@prestaya.co' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '+573001234567' })
  @IsString()
  @Matches(/^\+57\d{10}$/, {
    message: 'El teléfono debe tener formato +57 seguido de 10 dígitos',
  })
  phone!: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  password!: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: 'usuario@prestaya.co' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  code!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'usuario@prestaya.co' })
  @IsEmail()
  email!: string;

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
```

---

## 4. Servicios Internos de Seguridad (`apps/backend/src/modules/auth/services/`)

### 4.1 `password.service.ts` (`Argon2id`)

**¿Para qué sirve?**  
Encapsula el hashing y verificación de contraseñas usando **Argon2id** (recomendado por OWASP frente a ataques de GPU/ASIC). Nunca se guarda la contraseña en texto plano; solo su hash irreversible.

```typescript
import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordService {
  async hash(plain: string): Promise<string> {
    return argon2.hash(plain, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain);
  }
}
```

### 4.2 `token.service.ts` (Access JWT + Refresh Token rotativo)

**¿Para qué sirve?**  
Gestiona el ciclo de vida de las sesiones:
- **Access Token (JWT, 15 min):** Viaja en cada petición (`Authorization: Bearer ...`) para autenticar sin consultar la base de datos en cada request.
- **Refresh Token (7 días, rotativo):** Se guarda su hash `SHA-256` en `user_sessions`. Cada vez que se usa en `/refresh`, la sesión anterior se revoca y se emite un par nuevo, permitiendo detectar robo de tokens y cerrar sesiones individuales.

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import type { UserRole } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  mfaVerified: boolean;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  async issueTokens(params: {
    userId: string;
    role: UserRole;
    mfaVerified: boolean;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: JwtPayload = {
      sub: params.userId,
      role: params.role,
      mfaVerified: params.mfaVerified,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>('JWT_SECRET'),
      expiresIn: '15m',
    });

    const refreshToken = randomBytes(48).toString('hex');
    const refreshTokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.userSession.create({
      data: {
        userId: params.userId,
        refreshTokenHash,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  async rotateRefreshToken(params: {
    refreshToken: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
    const hash = this.hashToken(params.refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Sesión inválida o expirada');
    }

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokens({
      userId: session.userId,
      role: session.user.role,
      mfaVerified: session.user.mfaEnabled,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    return { ...tokens, userId: session.userId };
  }

  async revokeSession(refreshToken: string): Promise<void> {
    const hash = this.hashToken(refreshToken);
    await this.prisma.userSession.updateMany({
      where: { refreshTokenHash: hash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
```

### 4.3 `otp.service.ts`

**¿Para qué sirve?**  
Genera códigos numéricos de un solo uso (6 dígitos) para verificar cuentas nuevas (`ACCOUNT_VERIFICATION`) y recuperar contraseñas (`PASSWORD_RESET`). Guarda únicamente el hash `SHA-256` del código, con expiración de 10 minutos y bloqueo tras 5 intentos fallidos.

```typescript
import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import { OtpPurpose } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service';

@Injectable()
export class OtpService {
  private readonly MAX_ATTEMPTS = 5;
  private readonly TTL_MS = 10 * 60 * 1000;

  constructor(private readonly prisma: PrismaService) {}

  private hashCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  async generate(userId: string, purpose: OtpPurpose): Promise<string> {
    const code = randomInt(100000, 999999).toString();
    const codeHash = this.hashCode(code);

    await this.prisma.otpCode.create({
      data: {
        userId,
        purpose,
        codeHash,
        expiresAt: new Date(Date.now() + this.TTL_MS),
      },
    });

    return code;
  }

  async verifyAndConsume(
    userId: string,
    purpose: OtpPurpose,
    code: string,
  ): Promise<void> {
    const latest = await this.prisma.otpCode.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!latest || latest.expiresAt < new Date()) {
      throw new BadRequestException('Código OTP inválido o expirado');
    }

    if (latest.attempts >= this.MAX_ATTEMPTS) {
      throw new BadRequestException('Máximo de intentos OTP alcanzado');
    }

    if (latest.codeHash !== this.hashCode(code)) {
      await this.prisma.otpCode.update({
        where: { id: latest.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Código OTP incorrecto');
    }

    await this.prisma.otpCode.update({
      where: { id: latest.id },
      data: { consumedAt: new Date() },
    });
  }
}
```

---

## 5. Decoradores y Guards (`apps/backend/src/modules/auth/guards/` y `decorators/`)

**¿Para qué sirven?**  
En NestJS, los **Guards** interceptan cada petición antes de llegar al controlador:
- `JwtAuthGuard`: Verifica que el JWT sea válido, salvo que la ruta tenga `@Public()`.
- `RolesGuard`: Comprueba que el usuario tenga alguno de los roles indicados en `@Roles(...)`.
- `MfaGuard`: Exige que los `ADMINISTRADOR` hayan completado su verificación TOTP (`mfaVerified: true`).
- `@CurrentUser()`: Decorador de parámetro para extraer el usuario autenticado (`JwtPayload`) directamente en los controladores.

### 5.1 `decorators/public.decorator.ts` y `decorators/roles.decorator.ts`

```typescript
// decorators/public.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
```

```typescript
// decorators/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
```

```typescript
// decorators/current-user.decorator.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { JwtPayload } from '../services/token.service';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload => {
    const request = ctx.switchToHttp().getRequest<{ user: JwtPayload }>();
    return request.user;
  },
);
```

### 5.2 `guards/jwt-auth.guard.ts`, `roles.guard.ts`, `mfa.guard.ts`

```typescript
// guards/jwt-auth.guard.ts
import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }
}
```

```typescript
// guards/roles.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { JwtPayload } from '../services/token.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles?.length) return true;

    const { user } = context.switchToHttp().getRequest<{ user: JwtPayload }>();
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('No tienes permisos para este recurso');
    }
    return true;
  }
}
```

```typescript
// guards/mfa.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { JwtPayload } from '../services/token.service';

@Injectable()
export class MfaGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<{ user: JwtPayload }>();
    if (user?.role === UserRole.ADMINISTRADOR && !user.mfaVerified) {
      throw new ForbiddenException('MFA TOTP requerido para administradores');
    }
    return true;
  }
}
```

---

## 6. Siguientes Pasos al Implementar

1. Crear `JwtStrategy` (`passport-jwt`) leyendo `JWT_SECRET` desde `ConfigService`.
2. Implementar `MfaService` con `otplib` (`authenticator.generateSecret()`, `authenticator.verify()`) cifrando el secreto en `users.mfa_secret_encrypted`.
3. Implementar `AuthService` y `AuthController` con `@Throttle({ default: { limit: 5, ttl: 60000 } })` en `/login`, `/verify-otp` y `/forgot-password`.
4. Registrar `AuthModule` en `AppModule`.
5. Escribir pruebas negativas en `apps/backend/src/modules/auth/auth.service.spec.ts` (escalamiento de privilegios, OTP expirado, refresh token revocado, admin sin MFA).

---

## 7. `JwtStrategy` (`apps/backend/src/modules/auth/strategies/jwt.strategy.ts`)

**¿Para qué sirve?**  
Es la estrategia de `passport-jwt` que conecta `JwtAuthGuard` con la configuración del servidor: extrae el token del header `Authorization: Bearer <token>`, valida su firma con `JWT_SECRET` y devuelve el `JwtPayload` que NestJS inyecta en `request.user`.

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { JwtPayload } from '../services/token.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  validate(payload: JwtPayload): JwtPayload {
    if (!payload?.sub || !payload?.role) {
      throw new UnauthorizedException('Token inválido');
    }
    return payload;
  }
}
```

---

## 8. `MfaService` (`apps/backend/src/modules/auth/services/mfa.service.ts`)

**¿Para qué sirve?**  
Implementa la autenticación de dos factores basada en tiempo (**TOTP**, compatible con Google Authenticator / Authy) usando `otplib`. Genera el secreto y la URI `otpauth://` (`setup`), y verifica el código de 6 dígitos antes de activar `mfaEnabled = true` (`verifyAndEnable`).

> Nota: `otplib` v12+ expone `authenticator`. Para `ADMINISTRADOR`, el secreto TOTP se guarda en `users.mfa_secret_encrypted`.

```typescript
import { BadRequestException, Injectable } from '@nestjs/common';
import { authenticator } from 'otplib';
import { PrismaService } from '../../../core/prisma/prisma.service';

@Injectable()
export class MfaService {
  constructor(private readonly prisma: PrismaService) {}

  async setup(userId: string, email: string): Promise<{ secret: string; otpauthUrl: string }> {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(email, 'PrestaYA', secret);

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: secret },
    });

    return { secret, otpauthUrl };
  }

  async verifyAndEnable(userId: string, totpCode: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.mfaSecretEncrypted) {
      throw new BadRequestException('MFA no inicializado');
    }

    const isValid = authenticator.verify({
      token: totpCode,
      secret: user.mfaSecretEncrypted,
    });

    if (!isValid) {
      throw new BadRequestException('Código TOTP inválido');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
  }

  verifyCode(secret: string, totpCode: string): boolean {
    return authenticator.verify({ token: totpCode, secret });
  }
}
```

---

## 9. `AuthService` (`apps/backend/src/modules/auth/auth.service.ts`)

**¿Para qué sirve?**  
Orquesta toda la lógica de negocio de autenticación: registro (asignando `USUARIO` y `VERIFICACION_PENDIENTE`), activación por OTP, login con verificación de contraseña y estado de cuenta, rotación de refresh tokens, cierre de sesión y recuperación de contraseña, registrando cada evento crítico en `AuditService`.

```typescript
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatus, OtpPurpose, UserRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import type {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { OtpService } from './services/otp.service';
import { PasswordService } from './services/password.service';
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
      throw new ConflictException('El correo o teléfono ya está registrado');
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
      message: 'Usuario registrado. Verifica tu cuenta con el código OTP.',
      userId: user.id,
    };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new BadRequestException('Usuario no encontrado');
    }

    await this.otpService.verifyAndConsume(
      user.id,
      OtpPurpose.ACCOUNT_VERIFICATION,
      dto.code,
    );

    await this.prisma.user.update({
      where: { id: user.id },
      data: { accountStatus: AccountStatus.ACTIVO },
    });

    return { message: 'Cuenta verificada correctamente' };
  }

  async login(
    dto: LoginDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId: string },
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const validPassword = await this.passwordService.verify(user.passwordHash, dto.password);
    if (!validPassword) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (user.accountStatus !== AccountStatus.ACTIVO) {
      throw new UnauthorizedException('La cuenta no está activa');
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
    return { message: 'Sesión cerrada' };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (user) {
      await this.otpService.generate(user.id, OtpPurpose.PASSWORD_RESET);
    }
    return { message: 'Si el correo existe, recibirás un código de recuperación' };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      throw new BadRequestException('Solicitud inválida');
    }

    await this.otpService.verifyAndConsume(user.id, OtpPurpose.PASSWORD_RESET, dto.code);
    const passwordHash = await this.passwordService.hash(dto.newPassword);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { message: 'Contraseña actualizada correctamente' };
  }
}
```

---

## 10. `AuthController` (`apps/backend/src/modules/auth/auth.controller.ts`)

**¿Para qué sirve?**  
Expone los endpoints HTTP bajo `/api/v1/auth/*`, aplica `@Public()` en rutas abiertas, `@Throttle(...)` para frenar ataques de fuerza bruta en `/login`, `/verify-otp` y `/forgot-password`, y `@UseGuards(JwtAuthGuard)` en rutas protegidas como `/mfa/verify`.

```typescript
import { Body, Controller, Headers, HttpCode, HttpStatus, Ip, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyMfaDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { MfaService } from './services/mfa.service';
import type { JwtPayload } from './services/token.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly mfaService: MfaService,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Registrar nueva cuenta de usuario' })
  register(
    @Body() dto: RegisterDto,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.authService.register(dto, { ipAddress, correlationId });
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verificar cuenta mediante código OTP' })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Iniciar sesión' })
  login(
    @Body() dto: LoginDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.authService.login(dto, { ipAddress, userAgent, correlationId });
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar access token con refresh token rotativo' })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.refresh(dto, { ipAddress, userAgent });
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cerrar sesión y revocar refresh token' })
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Solicitar código OTP de recuperación' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restablecer contraseña con OTP' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('mfa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verificar y activar TOTP MFA' })
  async verifyMfa(@CurrentUser() user: JwtPayload, @Body() dto: VerifyMfaDto) {
    await this.mfaService.verifyAndEnable(user.sub, dto.totpCode);
    return { message: 'MFA activado correctamente' };
  }
}
```

---

## 11. `AuthModule` (`apps/backend/src/modules/auth/auth.module.ts`)

**¿Para qué sirve?**  
Empaqueta el controlador, los servicios y la estrategia JWT dentro del módulo de NestJS, y exporta `TokenService` y `PasswordService` para que otros módulos (como `users`) puedan reutilizarlos al registrarse en `AppModule`.

```typescript
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MfaService } from './services/mfa.service';
import { OtpService } from './services/otp.service';
import { PasswordService } from './services/password.service';
import { TokenService } from './services/token.service';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [PassportModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    TokenService,
    OtpService,
    MfaService,
    JwtStrategy,
  ],
  exports: [TokenService, PasswordService],
})
export class AuthModule {}
```

Y luego importar `AuthModule` en `apps/backend/src/app.module.ts`.
