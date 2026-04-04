import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import * as AWS from 'aws-sdk';

@Injectable()
export class BackupService implements OnModuleInit {
  private readonly logger = new Logger(BackupService.name);
  private s3: AWS.S3;
  private readonly backupDir = path.join(process.cwd(), 'backups');
  private isEnabled =
    (process.env.BACKUP_ENABLED ?? 'true').toLowerCase() === 'true';
  private readonly dockerContainerName =
    process.env.BACKUP_DOCKER_CONTAINER || 'assetilo_mysql';

  onModuleInit(): void {
    if (!this.isEnabled) {
      this.logger.log(
        '🔁 BackupService disabled via BACKUP_ENABLED=false. No backups will be scheduled.',
      );
      return;
    }
    const required = [
      'B2_ACCESS_KEY',
      'B2_SECRET_KEY',
      'B2_ENDPOINT',
      'B2_BUCKET_NAME',
      'DB_USERNAME',
      'DB_PASSWORD',
      'DB_DATABASE',
    ];
    const missing = required.filter((k) => !process.env[k]);

    if (missing.length > 0) {
      const errorMsg = `Backup service misconfigured. Missing env vars: ${missing.join(', ')}`;

      if (process.env.NODE_ENV === 'production') {
        this.logger.error(
          `❌ CRITICAL: ${errorMsg}. Backups will be disabled until fixed.`,
        );
        // Instead of throwing, we just disable the service to prevent app crash
        this.isEnabled = false;
        return;
      }

      this.logger.warn(`⚠️ ${errorMsg} — backups will fail`);
      return;
    }

    this.s3 = new AWS.S3({
      accessKeyId: process.env.B2_ACCESS_KEY,
      secretAccessKey: process.env.B2_SECRET_KEY,
      endpoint: process.env.B2_ENDPOINT,
      signatureVersion: 'v4',
    });

    // Ensure backup directory exists
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  @Cron('0 2 * * 0') // Every Sunday at 2am
  async handleWeeklyBackup(): Promise<void> {
    if (!this.isEnabled) {
      return;
    }

    this.logger.log('⏳ Starting weekly backup...');

    const date = new Date().toISOString().split('T')[0];
    const filename = `backup-${date}.sql`;
    const filepath = path.join(this.backupDir, filename);

    try {
      await this.dumpToFile(filepath);
      await this.uploadToS3(filepath, filename);
      this.logger.log(`Backup complete: ${filename}`);

      // Cleanup old local backups, keeping only the most recent one
      await this.cleanupLocalBackups(filename);
    } catch (error) {
      this.logger.error('❌ Backup failed', error);
    }
  }

  private async cleanupLocalBackups(currentFilename: string): Promise<void> {
    try {
      const files = await fsp.readdir(this.backupDir);
      const backupFiles = files.filter(
        (f) => f.startsWith('backup-') && f.endsWith('.sql'),
      );

      // Sort by name (which includes the ISO date) in descending order
      backupFiles.sort((a, b) => b.localeCompare(a));

      // Keep only the current one (the most recent)
      for (let i = 0; i < backupFiles.length; i++) {
        const file = backupFiles[i];
        if (file !== currentFilename) {
          await fsp.unlink(path.join(this.backupDir, file)).catch(() => {});
          this.logger.log(`Removed old local backup: ${file}`);
        }
      }
    } catch (error) {
      this.logger.warn('Failed to cleanup local backups', error);
    }
  }

  private dumpToFile(filepath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(filepath);

      const child = spawn(
        'docker',
        [
          'exec',
          '-i',
          this.dockerContainerName,
          'mysqldump',
          '--no-tablespaces',
          '-u',
          process.env.DB_USERNAME!,
          process.env.DB_DATABASE!,
        ],
        {
          env: {
            ...process.env,
            MYSQL_PWD: process.env.DB_PASSWORD,
          },
        },
      );

      child.stdout.pipe(writeStream);

      const stderrChunks: Buffer[] = [];
      child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk));

      child.on('close', (code) => {
        if (code !== 0) {
          const errMsg = Buffer.concat(stderrChunks).toString();
          writeStream.destroy();
          reject(new Error(`mysqldump exited with code ${code}: ${errMsg}`));
        } else {
          writeStream.end();
          resolve();
        }
      });

      child.on('error', (err) => {
        writeStream.destroy();
        reject(new Error(`Failed to spawn mysqldump: ${err.message}`));
      });

      writeStream.on('error', (err) => {
        child.kill();
        reject(new Error(`Failed to write backup file: ${err.message}`));
      });
    });
  }

  private uploadToS3(filepath: string, filename: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const readStream = fs.createReadStream(filepath);
      readStream.on('error', (err) => {
        reject(
          new Error(`Failed to read backup file for upload: ${err.message}`),
        );
      });

      this.s3.upload(
        {
          Bucket: process.env.B2_BUCKET_NAME!,
          Key: `backups/${filename}`,
          Body: readStream,
          ContentType: 'application/sql',
        },
        (err) => {
          if (err) {
            readStream.destroy();
            reject(new Error(`S3 upload failed: ${err.message}`));
          } else {
            resolve();
          }
        },
      );
    });
  }
}
