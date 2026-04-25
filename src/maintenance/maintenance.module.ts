import { Module } from '@nestjs/common';
import { MaintenanceController } from './maintenance.controller';
import { AuthModule } from '../auth/auth.module';
import { ChatModule } from '../chat/chat.module';

@Module({
  imports: [AuthModule, ChatModule],
  controllers: [MaintenanceController],
})
export class MaintenanceModule {}
