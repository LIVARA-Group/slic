import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { EmailService } from './email.service.js';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: Resend,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Resend(config.getOrThrow<string>('RESEND_API_KEY')),
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule { }
