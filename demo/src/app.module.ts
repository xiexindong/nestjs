import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD, APP_FILTER } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UserModule } from './modules/user/user.module';
import { CaptchaModule } from './modules/captcha/captcha.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import configuration from './config/configuration';

/**
 * 根模块
 * 整合所有子模块、配置数据库、注册全局守卫和过滤器
 *
 * 源码层面执行顺序（main.ts 里 NestFactory.create 扫描本类时做的事）：
 *  读取 @Module 装饰器元数据 → 按顺序解析 imports/controllers/providers
 *  1) ConfigModule.forRoot → 2) TypeOrmModule.forRootAsync → 3) 业务模块
 *     ↓ 完成 imports
 *  4) controllers → 5) providers（全局守卫/过滤器）
 *     ↓
 *  组装成依赖图，交给 InstanceLoader 按拓扑序实例化
 */
@Module({
  imports: [
    // 1. 环境变量配置（全局可注入 ConfigService）
    //    源码层面做了 3 件事：
    //    a) 读 .env 文件（dotenv），塞到 process.env 里
    //       例：本项目 .env 的 DB_HOST=127.0.0.1 → process.env.DB_HOST 有值
    //    b) 执行 configuration 工厂函数，返回的对象注册成一个"命名空间配置"
    //       例：configuration() 返回 { database: { host, port, ... } }
    //    c) isGlobal: true 把 ConfigModule 标成全局模块
    //       效果：任何模块（UserModule/AuthModule）不用手动 import ConfigModule，
    //            构造函数直接写 constructor(private config: ConfigService) 就能注入
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),

    // 2. TypeORM 数据库连接（异步工厂模式 forRootAsync）
    //    源码层面：forRootAsync 表示"配置依赖其他 provider，要等依赖就绪再创建"
    //    执行流程：
    //    a) 解析 inject: [ConfigService] → 声明本配置依赖 ConfigService
    //    b) 等 ConfigService 实例化完成（因为第 1 步 ConfigModule 先被加载）
    //    c) 调用 useFactory(config)，拿到完整的 TypeORM 配置对象
    //       例：config.get('database.host') 读取 configuration 里的值
    //    d) 用配置对象创建 mysql2 连接池，autoLoadEntities=true 会自动扫描所有用
    //       @Entity() 装饰的类（本项目是 User 实体）注册成 TypeORM Repository
    //    e) synchronize: true 时，启动时自动 CREATE TABLE / ALTER TABLE 对齐实体定义
    //       ⚠️ 生产必须设为 false，否则可能删数据
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get('database.host'),
        port: config.get('database.port'),
        username: config.get('database.username'),
        password: config.get('database.password'),
        database: config.get('database.database'),
        autoLoadEntities: true,
        synchronize: config.get<boolean>('database.synchronize'),
        timezone: '+08:00',
      }),
    }),

    // 3. 业务模块（嵌套导入，每个子模块内部有自己的 controllers/providers/imports）
    //    源码层面：IoC 容器"递归"进入每个模块，做与 AppModule 同样的扫描+注册
    //    - UserModule    → 注册 UserController / UserService / User Repository
    //                     例：User 实体的 CRUD 路由（GET /api/users / GET /api/users/profile 等）
    //    - CaptchaModule → 注册 CaptchaController / CaptchaService
    //                     例：生成验证码图片、在 Redis 存验证码文本供登录校验
    //    - AuthModule    → 注册 AuthController / AuthService / JwtStrategy
    //                     例：注册/登录接口，签发 JWT token
    //    三个模块互相独立，通过 exports 暴露服务给其他模块调用（如 AuthModule imports UserModule
    //    才能调用 UserService 查询用户是否存在）
    UserModule,
    CaptchaModule,
    AuthModule,
  ],
  controllers: [
    // 本模块的 controller：AppController
    //   路由：@Controller('/') → 结合全局 prefix /api → /api
    //   方法：GET /api（getHello）、GET /api/health（健康检查）
    AppController,
  ],
  providers: [
    // AppService：业务逻辑放在这里，被 AppController 注入调用
    //   例：AppController.getHello() 调用 this.appService.getHello()
    AppService,

    // 4. 全局 JWT 守卫（所有接口默认需要登录，用 @Public() 标记公开接口）
    //    源码层面：APP_GUARD 是 NestJS 的"特殊 token"
    //    效果：不需要在每个 controller 上写 @UseGuards(JwtAuthGuard)，
    //          注册完后自动挂到【所有路由】的执行链上
    //    执行时机：请求进来 → 匹配路由 → 先进入 JwtAuthGuard.canActivate()
    //    JwtAuthGuard 内部逻辑：
    //      a) 先读路由上是否贴了 @Public() 装饰器，有就直接放行（例如 /api/auth/register）
    //      b) 没有 @Public() 就从 Authorization: Bearer xxx 里拿 token
    //      c) 用 JwtStrategy 解析 token，解析失败抛 401，成功就把 user 放进 request.user
    //    例：GET /api/users → 未带 token → 401「未授权」
    //        GET /api/auth/login → 有 @Public → 直接放行
    { provide: APP_GUARD, useClass: JwtAuthGuard },

    // 5. 全局异常过滤器（统一错误响应格式）
    //    源码层面：APP_FILTER 同样是特殊 token，注册后 NestJS 会把它挂到
    //    Express 的全局错误处理中间件上（相当于 app.use(err, req, res, next)）
    //    执行时机：请求链路中任何地方 throw new Error() / throw new HttpException()
    //              被冒泡到顶层，最后由 AllExceptionsFilter.catch() 兜底
    //    AllExceptionsFilter 内部逻辑：
    //      a) 区分 HttpException 和普通 Error
    //      b) HttpException 按 getStatus() 取 HTTP 状态码
    //      c) 普通 Error 统一返回 500「服务器内部错误」，控制台打 stack trace
    //      d) 统一响应格式：{ code: xxx, message: 'xxx', data: null }
    //    例：userService.findById 抛 Error「用户不存在」 → 被本过滤器包住，
    //        返回 { code: 500, message: '用户不存在', data: null } 而不是崩溃
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
