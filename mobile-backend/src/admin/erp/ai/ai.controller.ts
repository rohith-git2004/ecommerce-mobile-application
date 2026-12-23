import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../../../common/jwt.guard';
import { AiService } from './ai.service';

@UseGuards(JwtGuard)
@Controller('api/ai')
export class AiController {
  constructor(private ai: AiService) {}

  @Get('suggestions')
  suggestions() {
    return this.ai.suggestions();
  }

  @Post('ask')
  ask(@Body() body: { question: string }) {
    return this.ai.ask(body?.question || '');
  }
}
