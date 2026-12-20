import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DocumentReviewStatus, KycDocumentType, UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MfaGuard } from '../auth/guards/mfa.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtPayload } from '../auth/services/token.service';
import { DocumentsService, type UploadedFilePayload } from './documents.service';

@ApiTags('Documents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Subir soporte KYC (JPG, PNG o PDF, máx 5 MB)' })
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentUser() user: JwtPayload,
    @Body('type') type: KycDocumentType,
    @UploadedFile() file: UploadedFilePayload,
  ) {
    return this.documentsService.uploadDocument(user.sub, type, file);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Obtener URL prefirmada temporal de descarga' })
  getDownloadUrl(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.documentsService.getPresignedUrl(id, user, { ipAddress, correlationId });
  }

  @Patch(':id/review')
  @UseGuards(RolesGuard, MfaGuard)
  @Roles(UserRole.ADMINISTRADOR)
  @ApiOperation({ summary: 'Aprobar o rechazar soporte KYC (solo Administrador con MFA)' })
  review(
    @Param('id') id: string,
    @CurrentUser() admin: JwtPayload,
    @Body('status') status: DocumentReviewStatus,
    @Body('rejectionReason') rejectionReason: string | undefined,
    @Ip() ipAddress: string,
    @Headers('x-correlation-id') correlationId = 'unknown',
  ) {
    return this.documentsService.reviewDocument(id, admin.sub, status, rejectionReason, {
      ipAddress,
      correlationId,
    });
  }
}
