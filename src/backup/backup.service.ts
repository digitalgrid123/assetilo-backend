import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as AWS from 'aws-sdk';

const execAsync = promisify(exec);

@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);

  private readonly s3 = new AWS.S3({
    accessKeyId: process.env.B2_ACCESS_KEY,
    secretAccessKey: process.env.B2_SECRET_KEY,
    endpoint: process.env.B2_ENDPOINT,
    signatureVersion: 'v4',
  });

  @Cron('* * * * *') // every minute for testing
  async handleWeeklyBackup() {
    this.logger.log('⏳ Starting weekly backup...');

    const date = new Date().toISOString().split('T')[0];
    const filename = `backup-${date}.sql`;
    const filepath = path.join(
      process.env.TEMP || 'C:\\Windows\\Temp',
      filename,
    );

    try {
      const { stdout } = await execAsync(
        `docker exec assetilo_mysql mysqldump --no-tablespaces -u ${process.env.DB_USERNAME} -p${process.env.DB_PASSWORD} ${process.env.DB_DATABASE}`,
        { maxBuffer: 1024 * 1024 * 100 }, // 100MB buffer
      );

      fs.writeFileSync(filepath, stdout); // 👈 this uses stdout

      const fileContent = fs.readFileSync(filepath);
      await this.s3
        .upload({
          Bucket: process.env.B2_BUCKET_NAME!,
          Key: `backups/${filename}`,
          Body: fileContent,
        })
        .promise();

      fs.unlinkSync(filepath);
      this.logger.log(`✅ Backup done: ${filename}`);
    } catch (error) {
      this.logger.error('❌ Backup failed', error);
    }
  }
}
