import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './common/decorators/public.decorator';

/**
 * 根控制器
 * 提供根路由和健康检查接口（公开访问）
 */
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /** GET /api —— 欢迎页 */
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /** GET /api/health —— 健康检查 */
  @Public()
  @Get('health')
  health() {
    return this.appService.health();
  }
}
