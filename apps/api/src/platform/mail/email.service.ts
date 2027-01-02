import { Injectable } from '@nestjs/common';
import { Resend } from 'resend';
import { AppConfig } from '../config/app-config.js';
import { renderVerificationTemplate } from './templates/verification.template.js';

@Injectable()
export class EmailService {
  constructor(
    private readonly resend: Resend,
    private readonly config: AppConfig,
  ) {}

  sendVerificationEmail(to: string, verificationUrl: string) {
    return this.send(
      to,
      'Verify your SLIC email address',
      renderVerificationTemplate(verificationUrl),
    );
  }

  /** Short security notice. The text is fixed by the caller and never contains user input. */
  sendSecurityNotice(to: string, message: string) {
    return this.send(
      to,
      'Security change on your SLIC account',
      `<p>${message}</p><p>If this was not you, sign in and review your passkeys and sessions.</p>`,
    );
  }

  /** Throws on failure so that the outbox retries. */
  private async send(to: string, subject: string, html: string): Promise<void> {
    if (this.config.env === 'test') return;
    const { error } = await this.resend.emails.send({
      from: this.config.mail.from,
      to: [to],
      subject,
      html,
    });
    if (error) throw new Error(`Email delivery failed: ${error.message}`);
  }
}
