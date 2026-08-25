const { Injectable, UnauthorizedException } = require('@nestjs/common');

/**
 * 鉴权拦截器:请求头不带 token 直接 401
 *
 * 关键:不调用 next.handle() = 拦截(业务根本不执行)
 */
@Injectable()
class AuthInterceptor {
  intercept(context, next) {
    const req = context.switchToHttp().getRequest();
    if (req.headers['authorization'] !== 'Bearer real-token') {
      throw new UnauthorizedException('未授权: 需要 Bearer real-token');
    }
    return next.handle(); // 放行 → 进下一层(或业务)
  }
}

module.exports = { AuthInterceptor };
