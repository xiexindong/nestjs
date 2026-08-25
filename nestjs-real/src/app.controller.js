const { Controller, Get, UseInterceptors, Inject } = require('@nestjs/common');
const { AppService } = require('./app.service');
const { LoggingInterceptor } = require('./interceptors/logging.interceptor');

/**
 * 控制器 —— 只管"接住请求、转发出去"
 *
 * ★ JS 模式与 TS 模式唯一的写法差异 ★
 *   TS 版: constructor(private readonly appService: AppService)
 *     → 编译器把参数类型写进 design:paramtypes,框架自动反射注入
 *   JS 版: constructor(@Inject(AppService) appService)
 *     → JS 没有类型元数据,必须用 @Inject(token) 显式告诉框架"注入什么"
 *     框架读取的就是 @Inject 写入的 PARAMTYPES 元数据 → 查容器 → 注入
 */
@Controller() // 路由前缀为空 → GET /
@UseInterceptors(LoggingInterceptor) // 类级拦截器:该控制器所有路由先过日志
class AppController {
  constructor(@Inject(AppService) appService) {
    this.appService = appService;
  }

  @Get()
  getHello() {
    return this.appService.getHello();
  }
}

module.exports = { AppController };
