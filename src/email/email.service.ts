// src/email/email.service.ts
import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { SiteMemberRole } from '../organization/entities/site-member.entity';
import { Site } from '../organization/entities/site.entity';

@Injectable()
export class EmailService {
  private transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
    });
  }

  async sendVerificationCode(email: string, code: string) {
    const htmlTemplate = this.getVerificationEmailTemplate(code);

    const mailOptions = {
      from: `"Assetilo" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Your Verification Code',
      html: htmlTemplate,
    };

    try {
      await this.transporter.sendMail(mailOptions);
      return { success: true };
    } catch (error) {
      console.error('Error sending email:', error);
      throw new Error('Failed to send verification email');
    }
  }

  async sendSiteInvitation(
    email: string,
    site: Site,
    role: SiteMemberRole,
    invitationToken: string,
    inviterName?: string,
  ) {
    const htmlTemplate = this.getSiteInvitationTemplate(
      email,
      site,
      role,
      invitationToken,
      inviterName,
    );

    const mailOptions = {
      from: `"Assetilo" <${process.env.SMTP_USER}>`,
      to: email,
      subject: `Invitation to join ${site.name}`,
      html: htmlTemplate,
    };

    try {
      await this.transporter.sendMail(mailOptions);
      return { success: true };
    } catch (error) {
      console.error('Error sending invitation email:', error);
      throw new Error('Failed to send invitation email');
    }
  }

  private getVerificationEmailTemplate(code: string): string {
    // Create login URL with verification code and email as query parameters
    const loginUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/login`;

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login for Assetilo</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
          <!-- Assetilo header with circle logo -->
          <tr>
            <td style="padding: 40px 40px 30px 40px;">
              <div style="display: inline-block; width: 28px; height: 28px; background-color: #000; border-radius: 50%; vertical-align: middle; margin-right: 12px;"></div>
              <span style="font-weight: 600; font-size: 18px; color: #000; vertical-align: middle;">Assetilo</span>
            </td>
          </tr>
          
          <!-- Main content -->
          <tr>
            <td style="padding: 0 40px 40px 40px;">
              <!-- Assetilo heading -->
              <h1 style="margin: 0 0 30px 0; color: #000; font-size: 28px; font-weight: 700; line-height: 1.3;">Your login code for Assetilo</h1>
              
              <!-- Login button with proper URL -->
              <a href="${loginUrl}" style="display: inline-block; background-color: #5b6ef5; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 6px; font-size: 15px; font-weight: 500; margin-bottom: 30px;">Login to Assetilo</a>
              
              <p style="margin: 30px 0 20px 0; color: #666; font-size: 14px; line-height: 1.6;">
                This link and code will only be valid for the next 5 minutes. If the link does not work, you can use the login verification code directly:
              </p>
              
              <!-- Code display - Assetilo style -->
              <div style="background-color: #f5f5f5; border-radius: 6px; padding: 16px 20px; margin: 20px 0 30px 0; display: inline-block;">
                <p style="margin: 0; color: #000; font-size: 18px; font-weight: 600; letter-spacing: 3px; font-family: 'Courier New', monospace;">${code}</p>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;
  }

  private getSiteInvitationTemplate(
    email: string,
    site: Site,
    role: SiteMemberRole,
    invitationToken: string,
    inviterName?: string,
  ): string {
    const inviterText = inviterName
      ? `${inviterName} invited you`
      : 'You have been invited';

    const invitationUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/invite/${invitationToken}/accept`;

    return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Site Invitation - Assetilo</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
          <!-- Assetilo header -->
          <tr>
            <td style="padding: 40px 40px 30px 40px;">
              <div style="display: inline-block; width: 28px; height: 28px; background-color: #000; border-radius: 50%; vertical-align: middle; margin-right: 12px;"></div>
              <span style="font-weight: 600; font-size: 18px; color: #000; vertical-align: middle;">Assetilo</span>
            </td>
          </tr>
          
          <!-- Main content -->
          <tr>
            <td style="padding: 0 40px 40px 40px;">
              <!-- Heading -->
              <h1 style="margin: 0 0 24px 0; color: #000; font-size: 20px; font-weight: 600; line-height: 1.4; font-family: 'Courier New', monospace;">
                ${inviterText} to join ${site.name} on Assetilo
              </h1>
              
              <!-- Description -->
              <p style="margin: 0 0 30px 0; color: #666; font-size: 15px; line-height: 1.6;">
                Use Assetilo to manage assets, track maintenance, and streamline operations across your team.
              </p>
              
              <!-- Join button -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <a href="${invitationUrl}" style="display: inline-block; background-color: #5b6ef5; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 15px; font-weight: 500;">Join your team</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; text-align: left;">
              <p style="margin: 0; color: #999; font-size: 13px;">Assetilo</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;
  }
}
