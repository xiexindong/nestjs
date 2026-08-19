import { SetMetadata } from '@nestjs/common';

/**
 * 标记接口为公开（无需登录即可访问）
 * 用于注册、登录、获取验证码等接口
 *
 * 使用示例：
 *   @Public()
 *   @Post('register')
 *   register(@Body() dto: RegisterDto) { ... }
 */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
