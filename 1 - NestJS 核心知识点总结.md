# NestJS 面试核心知识点总结

## 一、NestJS 是什么？

NestJS 是一个用于构建高效、可扩展的 **Node.js 服务端应用** 的框架。它基于 TypeScript 构建，结合了 **OOP（面向对象编程）**、**FP（函数式编程）** 和 **FRP（函数响应式编程）** 的元素。

**核心特性：**
- 完全支持 TypeScript
- 基于 Express（默认）或 Fastify 平台
- 模块化架构
- 内置依赖注入（DI）容器
- 开箱即用的中间件、守卫、拦截器、管道等

---

## 二、NestJS 核心架构概念

### 1. Module（模块）

**作用：** 组织应用结构，将相关的功能封装在一起。

```typescript
@Module({
  imports: [],          // 导入其他模块
  controllers: [],      // 控制器
  providers: [],        // 服务/提供者
  exports: []           // 导出给其他模块使用
})
export class AppModule {}
```

**模块类型：**
- **根模块 (Root Module)**：应用入口，通常是 `AppModule`
- **功能模块 (Feature Module)**：按业务划分（UserModule、OrderModule）
- **共享模块 (Shared Module)**：可复用的公共模块
- **全局模块 (Global Module)**：用 `@Global()` 装饰，无需重复导入

### 2. Controller（控制器）

**作用：** 处理 HTTP 请求，路由分发，调用 Service 处理业务逻辑。

```typescript
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  findAll() {
    return this.userService.findAll();
  }

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }
}
```

**常用装饰器：**
| 装饰器 | 作用 |
|--------|------|
| `@Controller()` | 定义控制器，指定路由前缀 |
| `@Get()/@Post()/@Put()/@Delete()` | HTTP 方法路由 |
| `@Param()` | 获取 URL 参数（/:id） |
| `@Query()` | 获取查询参数（?name=xx） |
| `@Body()` | 获取请求体 |
| `@Headers()` | 获取请求头 |
| `@Req()/@Res()` | 获取原生 req/res 对象 |

### 3. Provider / Service（提供者/服务）

**作用：** 处理业务逻辑，通过依赖注入注入到 Controller 或其他 Service。

```typescript
@Injectable()
export class UserService {
  private users: User[] = [];

  findAll(): User[] {
    return this.users;
  }

  create(dto: CreateUserDto): User {
    const user = { id: Date.now(), ...dto };
    this.users.push(user);
    return user;
  }
}
```

**Provider 的几种注册方式：**
```typescript
@Module({
  providers: [
    UserService,                              // 1. 简写：类本身
    { provide: UserService, useClass: UserService },  // 2. 标准写法
    { provide: 'API_KEY', useValue: 'xxx' },          // 3. 值注入
    { provide: 'CONFIG', useFactory: () => ({...}) }, // 4. 工厂函数
  ]
})
```

### 4. DTO（数据传输对象）

**作用：** 定义接口输入/输出的数据结构，配合 class-validator 做参数校验。

```typescript
import { IsString, IsInt, Min, IsNotEmpty } from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: '用户名不能为空' })
  name: string;

  @IsInt()
  @Min(0, { message: '年龄不能小于 0' })
  age: number;
}
```

### 5. Middleware（中间件）

**作用：** 在路由处理器之前执行，可访问 req、res 对象。

**执行时机：** 路由处理之前

```typescript
@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    next();
  }
}

// 在模块中注册
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoggerMiddleware)
      .forRoutes('*'); // 对所有路由生效
  }
}
```

### 6. Guard（守卫）

**作用：** 权限认证、判断请求是否有权访问路由。

**执行时机：** 中间件之后，管道之前

```typescript
@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = request.headers.authorization;
    return !!token; // 简单判断：有 token 就通过
  }
}

// 使用
@UseGuards(AuthGuard)
@Controller('profile')
export class ProfileController {}
```

### 7. Interceptor（拦截器）

**作用：** 在请求的前后插入逻辑，可修改请求/响应。

**执行时机：** 守卫之后，管道之前（进入）；响应返回前（返回）

```typescript
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T>> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<Response<T>> {
    // 请求进入时的逻辑...
    return next.handle().pipe(
      map((data) => ({
        code: 0,
        message: 'success',
        data,
      })),
    );
  }
}
```

**常用场景：**
- 统一响应格式包装
- 日志记录（请求耗时）
- 缓存处理
- 异常映射

### 8. Pipe（管道）

**作用：** 参数转换、数据校验。

**执行时机：** 路由处理器方法执行前，处理方法参数

```typescript
@Injectable()
export class ValidationPipe implements PipeTransform {
  transform(value: any, metadata: ArgumentMetadata) {
    // 使用 class-validator + class-transformer 做校验
    return value;
  }
}

// 内置常用管道
@Param('id', ParseIntPipe) id: number  // 字符串转数字
@Query('page', ParseIntPipe) page: number
```

**内置管道：** `ParseIntPipe`、`ParseBoolPipe`、`ParseUUIDPipe`、`ValidationPipe`

### 9. Exception Filter（异常过滤器）

**作用：** 全局捕获异常，统一错误响应格式。

```typescript
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const status = exception.getStatus();
    const message = exception.message;

    response.status(status).json({
      code: status,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}

// 全局注册
app.useGlobalFilters(new HttpExceptionFilter());
```

---

## 三、请求生命周期（执行顺序）

请求进入 NestJS 的完整执行链路：

```
请求到达
  ↓
1. Middleware（中间件）
  ↓
2. Guard（守卫）→ CanActivate
  ↓
3. Interceptor（拦截器前置）→ intercept 中 next.handle() 之前
  ↓
4. Pipe（管道）→ transform
  ↓
5. Controller 方法执行（路由处理器）
  ↓
6. Service 方法执行
  ↓
7. Interceptor（拦截器后置）→ pipe(map/tap) 中处理响应
  ↓
8. 如有异常 → Exception Filter（异常过滤器）
  ↓
响应返回
```

---

## 四、依赖注入（DI）

### 注册方式对比

| 方式 | 语法 | 场景 |
|------|------|------|
| useClass | `{ provide: X, useClass: Y }` | 接口映射到具体实现，便于替换 |
| useValue | `{ provide: 'KEY', useValue: 'xxx' }` | 注入常量、配置项 |
| useFactory | `{ provide: 'X', useFactory: (a:A) => f(a), inject: [A] }` | 动态创建实例，依赖其他 Provider |
| useExisting | `{ provide: 'X', useExisting: Y }` | 别名，两个 Token 指向同一实例 |

### 注入方式

```typescript
// 1. 构造函数注入（推荐）
constructor(private readonly userService: UserService) {}

// 2. 属性注入
@Inject()
private readonly userService: UserService;

// 3. 基于 Token 的注入
constructor(@Inject('API_KEY') private readonly apiKey: string) {}
```

---

## 五、装饰器总结

| 分类 | 装饰器 |
|------|--------|
| 模块 | `@Module()`、`@Global()` |
| 控制器 | `@Controller()`、`@Get()`、`@Post()`... |
| 提供者 | `@Injectable()`、`@Inject()` |
| 请求参数 | `@Param()`、`@Query()`、`@Body()`、`@Headers()` |
| 增强类 | `@UseGuards()`、`@UseInterceptors()`、`@UsePipes()`、`@UseFilters()` |
| 其他 | `@Catch()`、`@SetMetadata()`、`@Optional()` |

---

## 六、学习路线建议

```
第 1 阶段：基础
  ├── Module / Controller / Service 三层架构
  ├── 路由、参数获取、DTO 校验
  └── 依赖注入基础

第 2 阶段：进阶
  ├── Middleware / Guard / Interceptor / Pipe / Filter
  ├── 生命周期 & 执行顺序
  └── 自定义装饰器（@CurrentUser 等）

第 3 阶段：实战
  ├── 数据库集成（TypeORM / Prisma / Mongoose）
  ├── 认证授权（JWT + Passport）
  ├── 配置管理（ConfigModule）
  ├── 异步任务（Schedule / BullMQ）
  └── 接口文档（Swagger）

第 4 阶段：高级
  ├── 自定义 Provider（useFactory / useValue）
  ├── 动态模块（DynamicModule）
  ├── 微服务（Microservices）
  └── 性能优化 / 测试
```
