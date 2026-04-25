import {
  Controller,
  Post,
  Headers,
  UnauthorizedException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { ChatService } from '../chat/chat.service';
import { ConfigService } from '@nestjs/config';

@Controller('maintenance')
export class MaintenanceController {
  constructor(
    private readonly authService: AuthService,
    private readonly chatService: ChatService,
    private readonly configService: ConfigService,
  ) {}

  private validateMaintenanceKey(key: string) {
    const maintenanceKey = this.configService.get<string>('MAINTENANCE_KEY');
    if (!maintenanceKey || key !== maintenanceKey) {
      throw new UnauthorizedException('Invalid maintenance key');
    }
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(@Headers('x-maintenance-key') key: string) {
    this.validateMaintenanceKey(key);
    return this.authService.logoutAllUsers();
  }

  @Post('clear-chat-data')
  @HttpCode(HttpStatus.OK)
  async clearChatData(@Headers('x-maintenance-key') key: string) {
    this.validateMaintenanceKey(key);
    return this.chatService.clearAllChatData();
  }
}
