import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { IdPipe } from '../../common/id.pipe';
import { ROLE_CODES, Roles } from '../../common/roles';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedRequest } from '../auth/principal';
import { RolesGuard } from '../auth/roles.guard';
import {
  AcceptanceDto,
  AssignmentDto,
  AvailabilityDto,
  CompleteWorkDto,
  CreateOperatingPeriodDto,
  DecisionDto,
  MaterialDto,
  OptionDto,
  ReportQueryDto,
  RequestDto,
  RequestVersionDto,
  RiskAcceptanceDto,
  SkillDto,
  StockMovementDto,
  UserSkillDto,
  WindowDto,
} from './maintenance.dto';
import { MaintenanceService } from './maintenance.service';

@Controller('maintenance')
@UseGuards(AuthGuard, RolesGuard)
export class MaintenanceController {
  constructor(private readonly service: MaintenanceService) {}

  @Get('materials') materials() {
    return this.service.materials();
  }
  @Get('technicians') technicians() {
    return this.service.technicians();
  }
  @Get('skills') skills() {
    return this.service.skills();
  }
  @Post('skills')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  addSkill(@Body() input: SkillDto, @Req() req: AuthenticatedRequest) {
    return this.service.addSkill(input, req.principal.id);
  }
  @Post('user-skills')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  addUserSkill(@Body() input: UserSkillDto, @Req() req: AuthenticatedRequest) {
    return this.service.addUserSkill(input, req.principal.id);
  }
  @Post('availability')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  addAvailability(
    @Body() input: AvailabilityDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.addAvailability(input, req.principal.id);
  }
  @Get('windows') windows() {
    return this.service.windows();
  }
  @Post('windows')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  addWindow(@Body() input: WindowDto, @Req() req: AuthenticatedRequest) {
    return this.service.addWindow(input, req.principal.id);
  }
  @Post('windows/:id/approve')
  @Roles(ROLE_CODES.PLANT_MANAGER)
  approveWindow(
    @Param('id', IdPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.approveWindow(id, req.principal.id);
  }
  @Post('materials')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  addMaterial(@Body() input: MaterialDto, @Req() req: AuthenticatedRequest) {
    return this.service.addMaterial(input, req.principal.id);
  }
  @Post('stock-movements')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  stock(@Body() input: StockMovementDto, @Req() req: AuthenticatedRequest) {
    return this.service.stock(input, req.principal.id);
  }
  @Get('options') options(@Query('assessmentId') assessmentId?: string) {
    return this.service.options(assessmentId);
  }
  @Post('options')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT)
  addOption(@Body() input: OptionDto, @Req() req: AuthenticatedRequest) {
    return this.service.addOption(input, req.principal.id);
  }
  @Get('requests') requests() {
    return this.service.requests();
  }
  @Get('requests/:id') request(@Param('id', IdPipe) id: string) {
    return this.service.request(id);
  }
  @Post('requests')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  addRequest(@Body() input: RequestDto, @Req() req: AuthenticatedRequest) {
    return this.service.addRequest(input, req.principal.id);
  }
  @Post('requests/:id/submit')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  submit(
    @Param('id', IdPipe) id: string,
    @Body() input: RequestVersionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.submit(id, input, req.principal.id);
  }
  @Post('requests/:id/decide')
  @Roles(ROLE_CODES.PLANT_MANAGER)
  decide(
    @Param('id', IdPipe) id: string,
    @Body() input: DecisionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.decide(id, input, req.principal.id);
  }
  @Post('requests/:id/accept-risk')
  @Roles(ROLE_CODES.PLANT_MANAGER)
  acceptRisk(
    @Param('id', IdPipe) id: string,
    @Body() input: RiskAcceptanceDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.acceptRisk(id, input, req.principal.id);
  }
  @Get('work-orders') workOrders() {
    return this.service.workOrders();
  }
  @Get('work-orders/:id') workOrder(@Param('id', IdPipe) id: string) {
    return this.service.workOrderDetail(id);
  }
  @Post('work-orders/:id/assign')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  assign(
    @Param('id', IdPipe) id: string,
    @Body() input: AssignmentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.assign(id, input, req.principal.id);
  }
  @Post('work-orders/:id/start')
  @Roles(ROLE_CODES.TECHNICIAN, ROLE_CODES.MAINTENANCE_MANAGER)
  start(@Param('id', IdPipe) id: string, @Req() req: AuthenticatedRequest) {
    return this.service.start(id, req.principal.id, req.principal.roles);
  }
  @Post('work-orders/:id/complete')
  @Roles(ROLE_CODES.TECHNICIAN, ROLE_CODES.MAINTENANCE_MANAGER)
  complete(
    @Param('id', IdPipe) id: string,
    @Body() input: CompleteWorkDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.complete(
      id,
      input,
      req.principal.id,
      req.principal.roles,
    );
  }
  @Post('work-orders/:id/accept')
  @Roles(ROLE_CODES.MAINTENANCE_MANAGER)
  accept(
    @Param('id', IdPipe) id: string,
    @Body() input: AcceptanceDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.accept(id, input, req.principal.id);
  }
  @Get('reports/summary') report(@Query() query: ReportQueryDto) {
    return this.service.report(query);
  }
  @Get('operating-periods')
  listOperatingPeriods(@Query('assetId') assetId?: string) {
    return this.service.listOperatingPeriods(assetId);
  }
  @Post('operating-periods')
  @Roles(
    ROLE_CODES.RELIABILITY_EXPERT,
    ROLE_CODES.MAINTENANCE_MANAGER,
    ROLE_CODES.OPERATOR,
  )
  createOperatingPeriod(
    @Body() input: CreateOperatingPeriodDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.createOperatingPeriod(input, req.principal.id);
  }
  @Delete('operating-periods/:id')
  @Roles(ROLE_CODES.RELIABILITY_EXPERT, ROLE_CODES.MAINTENANCE_MANAGER)
  deleteOperatingPeriod(@Param('id', IdPipe) id: string) {
    return this.service.deleteOperatingPeriod(id);
  }
  @Get('reports/export.xlsx')
  async exportExcel(@Query() query: ReportQueryDto, @Res() response: Response) {
    const data = await this.service.excelReport(query);
    response.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="bao-cao-bao-tri.xlsx"',
    );
    response.send(data);
  }
}
