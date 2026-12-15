import {
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { basename } from 'path';
import { GoogleDriveService } from './google-drive.service';

@UseGuards(AuthGuard('jwt'))
@Controller('upload')
export class UploadController {
  constructor(private readonly googleDriveService: GoogleDriveService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: process.env.UPLOADS_DIR || './uploads',

        filename: (req, file, cb) => {
          const safe = basename(file.originalname)
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(0, 80);
          cb(null, `${Date.now()}-${safe || 'file'}`);
        },
      }),
    }),
  )
  async upload(@UploadedFile() file: Express.Multer.File) {
    return this.googleDriveService.uploadFile(file);
  }
}
