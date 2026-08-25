const { Injectable } = require('@nestjs/common');
const { tap } = require('rxjs');

/**
 * 计时拦截器:统计一次请求耗时
 * 这个被 main.js 注册为"全局拦截器",所有路由都会过它
 */
@Injectable()
class TimingInterceptor {
  intercept(context, next) {
    const now = Date.now();
    return next.handle().pipe(
      tap(() =>
        console.log(
          `[计时] ${context.getHandler().name} 耗时 ${Date.now() - now}ms`,
        ),
      ),
    );
  }
}

module.exports = { TimingInterceptor };
