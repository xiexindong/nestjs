// 引入 NestFactory 工厂方法，用于创建 NestJS 应用实例
import { NestFactory } from '@nestjs/core';
// 引入 ValidationPipe，用于全局参数校验（配合 class-validator）
import { ValidationPipe } from '@nestjs/common';
// 引入根模块 AppModule，它是整个应用的入口模块
import { AppModule } from './app.module';

/**
 * 应用启动函数
 */
async function bootstrap() {
  // 1. 创建 NestJS 应用实例
  //    源码层面干了 5 件事：
  //    a) new 一个 NestApplication 实例（内部包了 Express）
  //       例：相当于 const express = require('express'); const app = express();
  //           NestJS 在这层 Express 之上包了一层 IoC 容器
  //    b) 初始化 IoC 容器，扫描 AppModule 的 imports/controllers/providers
  //       例：扫描到本项目的 imports: [UserModule, CaptchaModule, AuthModule, ...]
  //           controllers: [AppController]
  //           providers: [AppService, { provide: APP_GUARD, useClass: JwtAuthGuard }, ...]
  //    c) InstanceLoader 按依赖顺序实例化所有 provider，构造函数注入自动完成
  //       例：实例化 UserService 时，看到构造函数 constructor(userRepo: UserRepo)
  //           会先创建 UserRepo，再传给 UserService —— 你不用自己 new
  //    d) RoutesResolver 遍历所有 controller，把 @Get/@Post 等装饰器注册成 Express 路由
  //       例：AppController 上的 @Get('health') → app.get('/api/health', handler)
  //           UserController 上的 @Get() → app.get('/api/users', handler)
  //    e) 注册全局守卫/拦截器/管道/过滤器（APP_GUARD/APP_FILTER 等 token）
  //       例：APP_GUARD=JwtAuthGuard 会挂到每个路由上，任何请求进来先过守卫校验 JWT
  //           APP_FILTER=AllExceptionsFilter 会兜底所有抛出的异常，统一返回 {code, message}
  //
  //    串联流程（数据怎么从一步流到下一步）：
  //    a 创建实例 → 拿到空容器 + Express
  //       ↓ NestFactory 调用 app.init() 触发初始化
  //    b 扫描模块 → 读 @Module 装饰器元数据，构建"依赖图"（谁依赖谁）
  //       例：发现 UserController 依赖 UserService，UserService 依赖 UserRepo
  //       ↓ 把依赖图交给 InstanceLoader
  //    c 实例化   → 按拓扑序（被依赖的先建）逐个 new，注入到构造函数
  //       例：先 new UserRepo → 再 new UserService(repo) → 再 new UserController(service)
  //       ↓ 此时所有 controller 实例已就绪，方法可被调用
  //    d 注册路由 → 拿到 controller 实例后，把它的 @Get/@Post 方法绑定为 Express 路由 handler
  //       例：app.get('/api/users', (req,res) => userController.getList(req))
  //       ↓ 路由有了，但还裸着，没有任何防护
  //    e 挂切面   → 把全局守卫/管道/拦截器/过滤器包到每个路由的执行链上
  //       例：每个 handler 外面套上 [JwtAuthGuard → ValidationPipe → handler → AllExceptionsFilter]
  //       ↓ 至此"零件组装"全部完成
  //    返回的 app 就是一个可以 listen 的应用实例
  const app = await NestFactory.create(AppModule);

  // 2. 设置全局路由前缀（所有路由自动加 /api）
  //    源码层面：把 'api' 存到 applicationConfig.globalPrefix
  //    真正生效是在路由注册阶段——RoutesResolver 拼接路径时会把它前缀到每个 controller 路径上
  //    所以 @Get('health') 最终映射成 GET /api/health
  app.setGlobalPrefix('api');

  // 3. 启用 CORS（跨域）
  //    源码层面：内部调用 Express 的 app.use(cors())，给每个响应自动加跨域头
  //    不传参数 = 允许所有来源（Access-Control-Allow-Origin: *）
  //    例：前端 http://localhost:5173 调本接口不会被浏览器同源策略拦截
  //    生产环境建议传参指定 origin: app.enableCors({ origin: 'https://xxx.com' })
  app.enableCors();

  // 4. 启用全局参数校验管道
  //    源码层面：把 ValidationPipe 实例 push 到全局 globalPipes 数组
  //    真正生效：每个请求处理时，在【守卫之后、控制器方法之前】按顺序执行管道
  //    ValidationPipe 内部用 class-validator 读 DTO 上的装饰器（@IsString/@IsInt 等）做校验
  //    - whitelist: 遍历 DTO 属性，删除没有装饰器的多余字段（防注入无关数据）
  //      例：POST /api/auth/register 请求体多带了 { role: 'admin' }（RegisterDto 没声明 role）
  //          由于 role 字段没有任何装饰器，whitelist 会自动把它删掉，控制器里 dto.role = undefined
  //    - forbidNonWhitelisted: 发现多余字段直接抛 400 BadRequest（比 whitelist 更严格）
  //      例：同上场景，请求体多带 { role: 'admin' } 时，不会默默删除，而是直接返回：
  //          { code: 400, message: "property role should not exist" }，让调用方感知到传错了
  //    - transform: 用 class-transformer 把普通对象转成 DTO 类实例（让 instanceof 生效）
  //      例1：GET /api/users?page=2&pageSize=10
  //           query 里的 page/pageSize 本来都是字符串 "2"/"10"，
  //           transform 会按 ListUserDto 的声明自动转成数字 2/10，
  //           控制器里 dto.page === 2（Number），不是 "2"（String）
  //      例2：GET /api/users?pageSize=999
  //           转成数字 999 后，被 ListUserDto 上的 @Max(100) 拦下，抛 400：pageSize 最大为 100
  //      例3：POST /api/auth/login { password: '12' }
  //           被 LoginDto 的 @Length(6,20) 拦下，抛 400：密码长度 6-20 个字符
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // 5. 监听端口（从环境变量读取，默认 3000）
  //    源码层面：最终调用 Node 的 http.createServer(expressApp).listen(port)
  //    这一步才真正"启动引擎"——前面 create 只是装好零件，listen 才开始接收请求
  //    await 会等到 server 触发 'listening' 事件才 resolve，保证后续 console.log 时服务已就绪
  //    例：listen(3000) 后，浏览器访问 http://localhost:3000/api/health 就能拿到响应
  const port = process.env.APP_PORT ?? 3000;
  await app.listen(port);

  console.log(`🚀 Application is running on: http://localhost:${port}/api`);
}

// 启动整个应用
// 直接调用异步 bootstrap()，不 await 也不 catch
// 注意：如果 bootstrap 内部抛错会变成 unhandledRejection（进程可能崩溃）
// 生产环境建议改为 bootstrap().catch(err => console.error(err)) 或包 try/catch
bootstrap();
