require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./app.module');
const { TimingInterceptor } = require('./interceptors/timing.interceptor');

/**
 * 入口:真实 NestJS(纯 JS 版)的启动函数
 *
 * NestFactory.create(AppModule) 内部干了什么?(答案在 node_modules/@nestjs/core/nest-factory.js)
 *   1. new Container()                     —— 建一个"零件总仓库"
 *   2. container.addModule(AppModule)      —— 读 @Module 元数据,递归收集所有模块
 *   3. new NestApplication(container...)   —— 创建应用实例
 *   4. app.init()                          —— 实例化所有 provider、注册所有路由
 *   5. app.listen(3000)                    —— 把 express 服务器跑起来
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 全局拦截器:对"所有路由"生效(区别于类级 @UseInterceptors、方法级 @UseInterceptors)
  app.useGlobalInterceptors(new TimingInterceptor());

  app.setGlobalPrefix('api'); // 所有路由统一加 /api 前缀
  await app.listen(3000);
  console.log('🚀 真实 NestJS(纯 JS 版)已启动: http://localhost:3000/api');
}

bootstrap();
