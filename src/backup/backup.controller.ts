import { Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BackupService } from './backup.service';

@Controller('backup')
@UseGuards(JwtAuthGuard)
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  @Post('trigger')
  triggerBackup() {
    // Start backup in background to avoid timeout
    this.backupService.handleWeeklyBackup().catch(() => {});

    return {
      message:
        'Backup triggered successfully in the background. Check logs for progress.',
    };
  }
}
