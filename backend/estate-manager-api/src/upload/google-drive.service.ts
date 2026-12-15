import { Injectable, Logger } from '@nestjs/common';
import { google } from 'googleapis';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class GoogleDriveService {
  private drive: any = null;
  private readonly logger = new Logger(GoogleDriveService.name);

  constructor() {
    if (process.env.DESKTOP === '1') return;

    const keyFile =
      process.env.GOOGLE_APPLICATION_CREDENTIALS || 'service-account.json';
    if (!fs.existsSync(keyFile)) return;

    try {
      const auth = new google.auth.GoogleAuth({
        keyFile,
        scopes: ['https://www.googleapis.com/auth/drive'],
      });
      this.drive = google.drive({ version: 'v3', auth });
    } catch (err) {
      this.logger.error(
        `Google Drive disabled: ${(err as Error).message}`,
      );
    }
  }

  async uploadFile(file: Express.Multer.File) {
    if (!this.drive) {
      const base = (process.env.PUBLIC_APP_URL || '').replace(/\/$/, '');
      const name = path.basename(file.path);
      return {
        fileId: null,
        fileName: file.originalname,
        url: `${base}/uploads/${name}`,
      };
    }

    const response = await this.drive.files.create({
      requestBody: {
        name: file.originalname,
        parents: [process.env.GOOGLE_DRIVE_FOLDER_ID],
      },

      media: {
        mimeType: file.mimetype,
        body: fs.createReadStream(file.path),
      },
    });

    const fileId = response.data.id;

    await this.drive.permissions.create({
      fileId,
      requestBody: {
        role: 'reader',
        type: 'anyone',
      },
    });

    fs.unlinkSync(file.path);

    return {
      fileId,
      fileName: file.originalname,
      url: `https://drive.google.com/uc?id=${fileId}`,
    };
  }
}
