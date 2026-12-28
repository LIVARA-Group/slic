import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { renderVerificationTemplate } from './templates/verification.template.js';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly from: string;

  constructor(
    private readonly resend: Resend,
    private readonly config: ConfigService,
  ) {
    this.from = this.config.getOrThrow<string>('MAIL_FROM');
  }

  async sendVerificationEmail(email: string, verificationUrl: string): Promise<void> {
    if (this.config.get('NODE_ENV') === 'test') return;

    const { error } = await this.resend.emails.send({
      from: this.from,
      to: [email],
      subject: 'Verify your SLIC email address',
      html: renderVerificationTemplate(verificationUrl),
    });

    if (error) {
      this.logger.error(`Failed to send verification email: ${error.message}`);
      throw new InternalServerErrorException('Failed to send email');
    }
  }
}
