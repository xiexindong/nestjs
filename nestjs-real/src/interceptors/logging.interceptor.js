const { Injectable } = require('@nestjs/common');
const { tap } = require('rxjs');

/**
 * 日志拦截器:业务前后各打一条日志
 *
 * 真实源码(node_modules/@nestjs/core/interceptors/interceptors-consumer.js):
 *   拦截器返回的是 rxjs 的 Observable 流,next.handle() 之前的代码 = 前逻辑(进"洋葱"),
 *   tap() 里的代码 = 后逻辑(出"洋葱"时执行)。
 */
@Injectable()
class LoggingInterceptor {
  intercept(context, next) {
    const req = context.switchToHttp().getRequest();
    console.log(`[日志-前] ${req.method} ${req.url}`);

    const now = Date.now();
    return next.handle().pipe(
      tap((data) => {
        console.log(
          `[日志-后] 耗时 ${Date.now() - now}ms, 返回 ${JSON.stringify(data)}`,
        );
      }),
    );
  }
}

module.exports = { LoggingInterceptor };
