import { Global, Module } from '@nestjs/common';
import { Resend } from 'resend';
import { AppConfig } from '../config/app-config.js';
import { EmailService } from './email.service.js';

@Global()
@Module({
  providers: [
    {
      provide: Resend,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => new Resend(config.mail.apiKey),
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
