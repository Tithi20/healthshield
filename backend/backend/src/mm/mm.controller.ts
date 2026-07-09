import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { MmGuard } from './guards/mm.guard';
import { MmService } from './mm.service';
import { MmDecisionDto } from './dto/mm-decision.dto';

@Controller('api/v1/mm')
@UseGuards(MmGuard) // every route below requires role = main_manager
export class MmController {
  constructor(private readonly mmService: MmService) {}

  // GET /api/v1/mm/dashboard-stats
  @Get('dashboard-stats')
  getDashboardStats(@Request() req: any) {
    return this.mmService.getDashboardStats(req.user.sub);
  }

  // GET /api/v1/mm/queue?status=escalated|pm_approved
  @Get('queue')
  getQueue(@Query('status') status?: string) {
    return this.mmService.getQueue(status);
  }

  // GET /api/v1/mm/review/:id
  @Get('review/:id')
  getReviewData(@Param('id') id: string) {
    return this.mmService.getReviewData(id);
  }

  // GET /api/v1/mm/decisions?decision=approved|rejected
  @Get('decisions')
  getDecisionHistory(
    @Request() req: any,
    @Query('decision') decision?: string,
  ) {
    return this.mmService.getDecisionHistory(req.user.sub, decision);
  }

  // POST /api/v1/mm/decide/:id
  @Post('decide/:id')
  decide(
    @Param('id') id: string,
    @Body() dto: MmDecisionDto,
    @Request() req: any,
  ) {
    return this.mmService.decide(id, req.user.sub, dto);
  }

  @Get('faq')
  getFaq() {
    return this.mmService.getFaq();
  }
}
