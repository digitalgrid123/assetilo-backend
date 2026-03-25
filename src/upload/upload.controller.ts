import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UseGuards,
  UploadedFiles,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { v4 as uuidv4 } from 'uuid';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
]);

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);

const IMAGE_SIZE_LIMIT = 5 * 1024 * 1024; // 5 MB
const MAX_ISSUE_IMAGES = 5;

const imageFileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: (err: Error | null, accept: boolean) => void,
): void => {
  const ext = extname(file.originalname).toLowerCase();

  if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    cb(
      new BadRequestException(
        `MIME type not allowed: ${file.mimetype}. Allowed: jpeg, png, gif, webp`,
      ),
      false,
    );
    return;
  }

  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    cb(
      new BadRequestException(
        `File extension not allowed: ${ext}. Allowed: .jpg, .jpeg, .png, .gif, .webp`,
      ),
      false,
    );
    return;
  }

  cb(null, true);
};

const makeStorage = (destination: string) =>
  diskStorage({
    destination,
    filename: (
      _req: Express.Request,
      file: Express.Multer.File,
      cb: (err: Error | null, filename: string) => void,
    ): void => {
      const ext = extname(file.originalname).toLowerCase();
      cb(null, `${uuidv4()}${ext}`);
    },
  });

@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  @Post('image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: makeStorage('./uploads'),
      fileFilter: imageFileFilter,
      limits: { fileSize: IMAGE_SIZE_LIMIT },
    }),
  )
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');

    return {
      message: 'File uploaded successfully',
      filename: file.filename,
      path: `/uploads/${file.filename}`,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  @Post('organization-logo')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: makeStorage('./uploads/organization-logos'),
      fileFilter: imageFileFilter,
      limits: { fileSize: IMAGE_SIZE_LIMIT },
    }),
  )
  uploadOrganizationLogo(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');

    return {
      message: 'Organization logo uploaded successfully',
      filename: file.filename,
      path: `/uploads/organization-logos/${file.filename}`,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  @Post('asset')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: makeStorage('./uploads/assets'),
      fileFilter: imageFileFilter,
      limits: { fileSize: IMAGE_SIZE_LIMIT },
    }),
  )
  uploadAssetImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');

    return {
      message: 'Asset image uploaded successfully',
      filename: file.filename,
      path: `/uploads/assets/${file.filename}`,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  @Post('issue')
  @UseInterceptors(
    FilesInterceptor('files', MAX_ISSUE_IMAGES, {
      storage: makeStorage('./uploads/issues'),
      fileFilter: imageFileFilter,
      limits: { fileSize: IMAGE_SIZE_LIMIT },
    }),
  )
  uploadIssueImages(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0)
      throw new BadRequestException('No files uploaded');

    return {
      message: 'Issue images uploaded successfully',
      files: files.map((file) => ({
        filename: file.filename,
        path: `/uploads/issues/${file.filename}`,
        size: file.size,
        mimetype: file.mimetype,
      })),
      count: files.length,
    };
  }
}
