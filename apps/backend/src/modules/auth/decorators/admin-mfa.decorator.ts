import { applyDecorators, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { MfaGuard } from '../guards/mfa.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from './roles.decorator';

/**
 * Protege un endpoint para que solo pueda ser ejecutado por un
 * ADMINISTRADOR con MFA TOTP verificado.
 */
export const AdminMfa = (): ReturnType<typeof applyDecorators> =>
  applyDecorators(UseGuards(RolesGuard, MfaGuard), Roles(UserRole.ADMINISTRADOR));
