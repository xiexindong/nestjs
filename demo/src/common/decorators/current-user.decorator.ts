import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { JwtPayload } from '../interfaces/jwt-payload.interface';

/**
 * @CurrentUser() 自定义参数装饰器
 * 在控制器方法参数上使用，自动取出当前登录用户信息
 *
 * 使用示例：
 *   @Get('profile')
 *   @UseGuards(JwtAuthGuard)
 *   getProfile(@CurrentUser() user: JwtPayload) {
 *     return user;
 *   }
 */
export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user: JwtPayload = request.user;
    // 如果传了字段名，只返回该字段；否则返回整个 user
    return data ? user?.[data] : user;
  },
);
