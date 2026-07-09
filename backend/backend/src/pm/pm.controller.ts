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
import { PmGuard } from './guards/pm.guards';
import { PmService } from './pm.service';
import { PmDecisionDto } from './dto/pm-decision.dto';

@Controller('api/v1/pm')
@UseGuards(PmGuard) // every route below requires role = policy_manager
export class PmController {
  constructor(private readonly pmService: PmService) {}

  // GET /api/v1/pm/dashboard-stats
  @Get('dashboard-stats')
  getDashboardStats(@Request() req: any) {
    return this.pmService.getDashboardStats(req.user.sub);
  }

  // GET /api/v1/pm/queue?status=pending|high_risk
  @Get('queue')
  getQueue(@Query('status') status?: string) {
    return this.pmService.getQueue(status);
  }

  // GET /api/v1/pm/review/:id
  @Get('review/:id')
  getReviewData(@Param('id') id: string) {
    return this.pmService.getReviewData(id);
  }

  // GET /api/v1/pm/decisions?decision=approved|rejected|escalated
  @Get('decisions')
  getDecisionHistory(
    @Request() req: any,
    @Query('decision') decision?: string,
  ) {
    return this.pmService.getDecisionHistory(req.user.sub, decision);
  }

  // POST /api/v1/pm/decide/:id
  @Post('decide/:id')
  decide(
    @Param('id') id: string,
    @Body() dto: PmDecisionDto,
    @Request() req: any,
  ) {
    return this.pmService.decide(id, req.user.sub, dto);
  }

  @Get('faq')
  getFaq() {
    return this.pmService.getFaq();
  }
}
