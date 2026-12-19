import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Headers, Ip, Post, Put, UseGuards } from '@nestjs/common';
import UsersService from './users.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/services/token.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AcceptConsentDto, CreatePayoutDestinationDto, UpsertProfileDto } from './dto/users.dto';

@ApiTags('Users & Consents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users/me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}
  @Get('profile')
  @ApiOperation({ summary: 'obtener perfiles KYC del Usuario aunteticado' })
  getProfile(@CurrentUser() user: JwtPayload) {
    return this.usersService.getProfile(user.sub);
  }
  @Put('profile')
  @ApiOperation({ summary: 'crear o actualizar perfil' })
  upsertProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertProfileDto,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.usersService.upsertProfile(user.sub, dto, { ipAddress, correlationId });
  }
  @Get('payout-destinations')
  @ApiOperation({ summary: 'lista destino de desembolso del usuario' })
  listPayoutDestinations(@CurrentUser() user: JwtPayload) {
    return this.usersService.listPayoutDestinations(user.sub);
  }
  @Post('payout-destinations')
  @ApiOperation({ summary: 'Registrar destino de desembolso' })
  createPayoutDestination(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreatePayoutDestinationDto,
  ) {
    return this.usersService.createPayoutDestination(user.sub, dto);
  }
  @Post('consents')
  @ApiOperation({ summary: 'Registrar aceptacion de consentimentos legal' })
  acceptConsent(
    @CurrentUser() user: JwtPayload,
    @Body() dto: AcceptConsentDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.usersService.acceptConsent(user.sub, dto, { ipAddress, userAgent });
  }
}
