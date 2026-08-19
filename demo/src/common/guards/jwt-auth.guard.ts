// Injectable：标记此类可被 NestJS 依赖注入系统管理（可注入到其他地方使用）
// ExecutionContext：执行上下文，能拿到当前请求的 Request/Response 对象
import { Injectable, ExecutionContext } from '@nestjs/common';
// AuthGuard：Passport 提供的鉴权守卫基类，封装了 Passport 的鉴权流程
import { AuthGuard } from '@nestjs/passport';
// Reflector：NestJS 的元数据读取工具，用于读取装饰器设置的元数据
import { Reflector } from '@nestjs/core';
// IS_PUBLIC_KEY：@Public() 装饰器写入元数据时使用的 key（一个字符串常量）
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * JWT 鉴权守卫
 * 拦截请求，校验 Authorization 头中的 JWT token
 *
 * 配合 @Public() 装饰器可标记公开接口（无需登录即可访问）
 *
 * 工作流程：
 * 1. 请求到达 -> canActivate 被调用
 * 2. 检查是否标记了 @Public()，是则放行
 * 3. 否则交给父类 AuthGuard 执行 JWT 校验
 * 4. 校验通过 -> 放行；校验失败 -> 返回 401 Unauthorized
 */
@Injectable() // 让 JwtAuthGuard 可以被注入到任何需要它的地方（如 APP_GUARD 全局注册）
export class JwtAuthGuard extends AuthGuard('jwt') {
  // 'jwt' 表示使用名为 'jwt' 的 Passport 策略（对应 jwt.strategy.ts 文件）

  /**
   * 构造函数注入 Reflector
   * - Reflector 是 NestJS 内置工具，用来读取装饰器设置的元数据
   * - 通过构造函数注入，NestJS 会自动实例化并传入
   */
  constructor(private reflector: Reflector) {
    super(); // 调用父类 AuthGuard 的构造函数，必须调用
  }

  /**
   * 核心方法：决定请求是否放行
   * - 返回 true：放行
   * - 返回 false：拒绝访问，返回 403 Forbidden
   * - 抛出异常：拒绝访问，异常会被异常过滤器处理（通常返回 401）
   *
   * @param context 执行上下文，包含请求和响应对象
   */
  canActivate(context: ExecutionContext) {
    // ✅ 第一步：检查这个路由是否标记为 public（无需登录）

    // reflector.getAllAndOverride 的作用：
    // - 从多个层级（方法级、类级）读取元数据
    // - 方法级优先级高于类级（方法级会覆盖类级的设置）
    // - 参数 1：要读取的元数据 key（IS_PUBLIC_KEY）
    // - 参数 2：要从哪些层级读取 [方法处理器, 控制器类]
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(), // 当前方法（如 findAll、create）上的装饰器
      context.getClass(),   // 当前 Controller 类上的装饰器
    ]);

    // 如果是公开接口（被 @Public() 标记过），直接放行，不做 JWT 校验
    if (isPublic) {
      return true;
    }

    // ✅ 第二步：不是公开接口，交给父类 AuthGuard 执行 JWT 校验
    // super.canActivate 会：
    // 1. 从请求头 Authorization: Bearer <token> 中取出 token
    // 2. 调用 jwt.strategy.ts 中的 validate 方法验证 token
    // 3. 验证通过 -> 放行；验证失败 -> 抛出 UnauthorizedException（401）
    return super.canActivate(context);
  }
}
