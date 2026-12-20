import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { SimulatorService } from './simulator.service';
import { Public } from '../auth/decorators/public.decorator';
import { SimulatorDto } from './dto/simulator.dto';

@ApiTags('Rates & Simulator')
@Controller('simulator')
export class SimulatorController {
  constructor(private readonly simulatorService: SimulatorService) {}
  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Simulator credito y generar cotizacion temporal' })
  simulate(@Body() dto: SimulatorDto) {
    return this.simulatorService.simulate(dto);
  }
}
