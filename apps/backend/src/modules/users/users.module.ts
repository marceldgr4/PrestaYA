import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import UsersService from './users.service';
import { PiiCryptoService } from '../../core/crypto/pii-crypto.service';

@Module({
  controllers: [UsersController],
  providers: [UsersService, PiiCryptoService],
  exports: [UsersService, PiiCryptoService],
})
export class UsersModule {}
