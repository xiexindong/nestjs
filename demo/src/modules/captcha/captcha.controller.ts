import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { CaptchaService } from './captcha.service';

/**
 * 验证码控制器
 * 提供图形验证码生成接口（无需登录）
 */
@Controller('captcha')
export class CaptchaController {
  constructor(private readonly captchaService: CaptchaService) {}

  /**
   * 获取图形验证码
   * GET /api/captcha
   *
   * 返回：
   * {
   *   captchaId: "uuid-xxx",       ← 校验时带上
   *   svg: "<svg>...</svg>"        ← 前端直接 innerHTML 渲染
   * }
   */
  @Public()
  @Get()
  generate() {
    return this.captchaService.generate();
  }
}
