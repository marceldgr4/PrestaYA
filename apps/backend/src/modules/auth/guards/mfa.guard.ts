import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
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
