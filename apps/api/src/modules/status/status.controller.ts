import { Public } from '../../platform/http/public.decorator.js';
import { Controller, Get } from '@nestjs/common';
import type { StatusResponse } from '@repo/shared';
import { StatusService } from './status.service.js';

@Public()
@Controller('v1/status')
export class StatusController {
  constructor(private readonly status: StatusService) {}

  @Get()
  get(): StatusResponse {
    return this.status.getStatus();
  }
}
