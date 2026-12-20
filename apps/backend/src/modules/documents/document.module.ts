import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { S3StorageAdapter } from './s3-storage.adapter';

@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService, S3StorageAdapter],
  exports: [DocumentsService, S3StorageAdapter],
})
export class DocumentModule {}
