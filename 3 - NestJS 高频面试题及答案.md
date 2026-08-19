# NestJS 高频面试题及答案

> 按照面试出现频率从高到低排序，每题都有「⭐ 考察点」「✅ 标准答案」「💡 加分项/延伸」。

---

## 🔴 高频必考题

### Q1. 请说一下 NestJS 的请求生命周期 / 执行顺序 ⭐⭐⭐⭐⭐

**考察点：** 对 NestJS 核心增强器的执行时机是否理解

**✅ 标准答案：**

```
请求到达 Node.js（Express/Fastify）
  ↓
① Middleware（中间件）          —— 路由匹配前执行，可访问 req/res
  ↓
② Guard（守卫）                —— CanActivate 判断权限，决定是否放行
  ↓
③ Interceptor 前置             —— intercept() 中 next.handle() 之前的逻辑
  ↓
④ Pipe（管道）                 —— transform() 参数转换 & 数据校验
  ↓
⑤ Controller 方法执行          —— 路由处理器（写业务代码的地方）
  ↓
⑥ Service 方法执行（如有）
  ↓
⑦ Interceptor 后置             —— pipe(map/tap/catchError) 中处理响应
  ↓
⑧ 如有异常 → Exception Filter  —— 捕获异常统一返回错误格式
  ↓
响应返回给客户端
```

**💡 加分项：**
- Guard 返回 false 时会直接抛 403，不会走到后面的 Pipe/Controller
- 多个 Interceptor 是「洋葱模型」：前置按注册顺序，后置按逆序
- `@UseGuards()` 等装饰器注册的局部增强器，在全局增强器**之后**执行
- Exception Filter 是最外层兜底，能捕获所有环节（Guard/Interceptor/Controller）抛出的异常

---

### Q2. Middleware、Guard、Interceptor、Pipe、Filter 的区别是什么？⭐⭐⭐⭐⭐

**考察点：** 五大增强器的职责边界

**✅ 标准答案（表格对比）：**

| 组件 | 接口 | 作用 | 执行时机 | 返回值影响 |
|------|------|------|----------|-----------|
| **Middleware** | NestMiddleware | 日志、CORS、body 解析等通用处理 | 路由匹配之前 | next() 继续，不调就中断 |
| **Guard** | CanActivate | **认证授权**，判断是否有权访问 | 中间件之后，管道之前 | return true/false，false 抛 403 |
| **Interceptor** | NestInterceptor | **前后逻辑注入**，可修改响应 | 守卫之后、管道之前（进入）；方法返回后（返回） | 通过 RxJS 操作符修改响应流 |
| **Pipe** | PipeTransform | **参数转换 + 数据校验** | Controller 方法执行前 | 直接 return 转换后的参数 |
| **Filter** | ExceptionFilter | **异常捕获**，统一错误格式 | 任意环节抛出异常时 | 直接调用 res.json 发响应 |

**💡 加分项：**
- **Middleware** 是 Express/Fastify 原生概念，Nest 只是做了适配；其他四个是 Nest 专属
- **Guard** 是唯一能「拒绝请求」的组件；Pipe 是唯一处理「方法参数」的组件
- 选择参考：权限用 Guard、格式包装用 Interceptor、校验用 Pipe、错误用 Filter、通用逻辑用 Middleware

---

### Q3. NestJS 的依赖注入（DI）原理是什么？Provider 的注册方式有哪些？⭐⭐⭐⭐⭐

**考察点：** 对 IoC 容器的理解，Provider 四种注册方式

**✅ 标准答案：**

**DI 原理：** NestJS 使用 **控制反转（IoC）容器**，基于 TypeScript 的**装饰器 + 反射元数据（reflect-metadata）** 实现。

流程：
1. `@Injectable()` 装饰器标记类为可注入
2. TypeScript 编译时通过 `emitDecoratorMetadata` 把构造函数的**参数类型信息**写入元数据
3. 容器初始化时，读取元数据 → 递归解析依赖 → 按顺序实例化 → 注入

**四种 Provider 注册方式：**

| 方式 | 语法 | 用途 |
|------|------|------|
| **useClass** | `{ provide: A, useClass: B }` | 接口→实现映射，方便替换 Mock |
| **useValue** | `{ provide: 'KEY', useValue: xxx }` | 注入常量、配置、第三方实例 |
| **useFactory** | `{ provide: 'X', useFactory: (a) => f(a), inject: [A] }` | 动态创建，依赖其他 Provider |
| **useExisting** | `{ provide: 'New', useExisting: Old }` | 别名，两个 Token 指向同一个实例 |

**💡 加分项：**
- 注入范围：默认「单例」（Singleton），可选 `REQUEST`  scope（每次请求新建一个实例）
- 基于 Token 注入：`@Inject('API_KEY')` 可以注入非类的字符串 Token
- `@Optional()` 标记可选依赖，找不到不报错

---

### Q4. NestJS 中 Module 是什么？@Module 装饰器的四个属性分别是？⭐⭐⭐⭐⭐

**考察点：** 模块化架构

**✅ 标准答案：**

Module 是 NestJS 组织代码的**基本单元**，用 `@Module()` 装饰器定义，把相关的 Controller、Service 聚合成功能块。

`@Module()` 的四个核心属性：
```typescript
@Module({
  imports: [],      // ① 导入本模块需要的其他模块（用了其他模块 exports 的 Service）
  controllers: [],  // ② 本模块的控制器（实例化并挂载路由）
  providers: [],    // ③ 本模块的提供者（Service 等，由 DI 容器实例化）
  exports: []       // ④ 本模块对外暴露的 Provider，imports 本模块的模块才能用
})
```

**💡 加分项：**
- **@Global()** 装饰的模块只需要在根模块注册一次，全局都能用，无需每个模块重复 import
- **动态模块（DynamicModule）**：`forRoot()` / `forFeature()` 方式接受配置，动态注册 Provider（典型：TypeORM、ConfigModule）
- 模块之间的依赖是**单向的**，不要循环依赖（否则报错）

---

### Q5. 全局 Guard / Interceptor / Filter / Pipe 有哪几种注册方式？⭐⭐⭐⭐

**考察点：** 实际项目中的常见坑

**✅ 标准答案：**

**方式一：在 main.ts 中直接注册（app 实例方法）**
```typescript
app.useGlobalPipes(new ValidationPipe());
app.useGlobalFilters(new HttpExceptionFilter());
app.useGlobalGuards(new AuthGuard());
app.useGlobalInterceptors(new TransformInterceptor());
```
⚠️ **缺点：** 这种方式实例化的对象**不在 DI 容器内**，无法注入其他 Provider（构造函数依赖拿不到）。

**方式二：在任意 Module 中用 APP_X Token 注册（✅ 推荐）**
```typescript
import { APP_PIPE, APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

@Module({
  providers: [
    { provide: APP_PIPE, useClass: ValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule {}
```
✅ **优点：** 这些类会被 DI 容器管理，构造函数中可以正常注入其他依赖。

**💡 加分项：**
- 面试能主动提到「方式一无法注入依赖」= 你有真实项目经验
- APP_GUARD 全局注册后，即使是公开接口也会经过；如果需要放行，通常用 `@SetMetadata('isPublic', true)` + `Reflector` 判断跳过

---

## 🟠 常考题

### Q6. DTO 是什么？为什么要用 DTO？和 Entity 有什么区别？⭐⭐⭐⭐

**✅ 标准答案：**

**DTO（Data Transfer Object，数据传输对象）** 是定义**接口输入/输出数据结构**的类，配合 `class-validator` 做校验、`class-transformer` 做转换。

**为什么要用：**
1. **校验**：集中声明参数规则，避免 Controller 里堆 if/else
2. **文档**：明确接口需要什么字段，和 Swagger 配合自动生成文档
3. **解耦**：入参结构和数据库实体解耦，保护敏感字段（如 password 不会通过 Entity 暴露）
4. **类型安全**：TypeScript 类型检查

**DTO vs Entity：**
| 维度 | DTO | Entity |
|------|-----|--------|
| 作用 | 接口层：入参/出参结构 + 校验 | 持久层：对应数据库表 |
| 关注点 | 字段格式、必填、长度 | 字段类型、主键、关联关系 |
| 出现位置 | Controller 参数、Service 入参 | Repository / ORM 操作 |

---

### Q7. 如何实现一个自定义装饰器？比如 @CurrentUser()⭐⭐⭐⭐

**✅ 标准答案：**

使用 `createParamDecorator` 创建参数级装饰器：

```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: string, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest();
    // data 就是使用时传入的参数 @CurrentUser('id') → data='id'
    return data ? req.user?.[data] : req.user;
  },
);

// 使用
@Get('me')
getProfile(@CurrentUser('id') userId: string) { ... }
```

高级版：如果需要结合 Guard 的元数据（如判断是否跳过认证），用 `SetMetadata + Reflector`：

```typescript
// 定义装饰器
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// Guard 中判断
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true; // 被 @Public() 标记就跳过
    // ... 其余逻辑
  }
}
```

---

### Q8. NestJS 和 Express / Koa / Spring 有什么区别和联系？⭐⭐⭐⭐

**✅ 标准答案：**

**和 Express/Fastify 的关系：**
- NestJS **不是**重新发明轮子，底层默认使用 **Express**，可切换为 **Fastify**
- Express 是「框架 + 库」，只提供路由和中间件能力；Nest 在此之上提供了**架构约束**

**和 Koa 的对比：**
| 维度 | Koa | NestJS |
|------|-----|--------|
| 定位 | 极简 HTTP 框架，自由度极高 | 企业级框架，自带架构约定 |
| 架构 | 自己搭（MVC、分层看心情） | 强制 Module/Controller/Service 三层 |
| TypeScript | 需要自己配置 | 一等公民，原生支持 |
| DI | 无 | 内置 IoC 容器 |
| 中间件模型 | 洋葱模型（async/await） | Middleware/Guard/Interceptor 分层洋葱 |
| 生态 | 中间件非常多 | 可兼容 Express 中间件 + 自己的生态 |

**和 Java Spring 的关系：**
- NestJS 的设计理念**大量参考了 Spring**：@Controller、@Service、@Injectable、DI、AOP（Interceptor）、@ComponentScan 等
- 所以有 Java 背景上手非常快；Nest 也被称为「Node.js 版 Spring Boot」

---

### Q9. Pipe 有什么用？内置的 ValidationPipe 的 whitelist、transform、forbidNonWhitelisted 三个属性作用？⭐⭐⭐⭐

**✅ 标准答案：**

Pipe 的两大作用：
1. **转换**：把输入数据从 string 转成 number/Date 等（如 ParseIntPipe）
2. **校验**：验证数据格式是否正确，不合法抛异常

ValidationPipe 三个关键参数：
```typescript
new ValidationPipe({
  whitelist: true,           // ✅ 自动剥离 DTO 中未声明的字段（防止注入）
  transform: true,           // ✅ 自动把 plain object 转成 DTO 类实例（instanceof 才会 true）
  forbidNonWhitelisted: true,// ✅ 出现未声明字段直接抛 400（比 whitelist 更严格）
})
```

**为什么要开 whitelist：**
防止用户在接口中传入多余字段（如 `{role: 'admin'}`）绕过业务逻辑，是安全加固必须开的。

---

### Q10. Interceptor 可以做什么？你项目里用它做过什么？⭐⭐⭐⭐

**✅ 标准答案（结合实际场景）：**

Interceptor 可以在**请求进入时**和**响应返回时**插入逻辑，项目中常见用途：

| 场景 | 说明 |
|------|------|
| **统一响应包装** | 把 `return data` 包成 `{code:0, message:'success', data}` |
| **接口日志** | 记录 method、url、耗时、状态码，排查问题 |
| **接口缓存** | 对 GET 请求查询 Redis，命中直接返回不进 Service |
| **限流** | 结合 Redis 对用户/IP 做 QPS 限制 |
| **异常映射** | `catchError` 把 ORM 错误转成业务友好的 HttpException |
| **数据脱敏** | map 中把返回结果的手机号/邮箱打码 |

日志拦截器示例（响应后）：
```typescript
return next.handle().pipe(
  tap(() => {
    const duration = Date.now() - start;
    this.logger.log(`${method} ${url} +${duration}ms`);
  }),
);
```

---

## 🟡 进阶题

### Q11. 什么是动态模块？forRoot / forFeature 的区别？⭐⭐⭐

**✅ 标准答案：**

普通的 `@Module()` 是静态的（imports/providers 写死）；**动态模块**可以在注册时接收参数，动态决定 imports 和 providers。

**典型场景：** 数据库模块需要根据环境变量配置不同的连接信息。

手写一个动态模块：
```typescript
@Module({})
export class DatabaseModule {
  static forRoot(config: DBConfig): DynamicModule {
    return {
      module: DatabaseModule,
      imports: [],
      providers: [
        { provide: 'DB_CONFIG', useValue: config },
        DBConnection,
      ],
      exports: [DBConnection],
      global: true, // 可选：设为全局模块
    };
  }
}

// 使用
@Module({
  imports: [DatabaseModule.forRoot({ host: 'localhost', port: 3306 })],
})
export class AppModule {}
```

**forRoot vs forFeature：**
- `forRoot()`：配置模块的**根级、全局配置**（一次），比如 TypeORM.forRoot({...}) 配置连接
- `forFeature()`：在**子模块中加载特定实体**（多次），比如 TypeORM.forFeature([UserEntity]) 注册当前模块用的 Repository

---

### Q12. 如何处理循环依赖？⭐⭐⭐

**✅ 标准答案：**

循环依赖是指 A 依赖 B，B 又依赖 A（直接或间接）。NestJS 启动时会报错。

**两种场景 + 解决方案：**

**① Module 之间循环依赖（AModule ↔ BModule）**
→ 用 `forwardRef(() => XxxModule)`：
```typescript
@Module({
  imports: [forwardRef(() => BModule)],
  exports: [AService],
})
export class AModule {}
```

**② Provider 之间循环依赖（AService ↔ BService）**
→ 两处都用 `forwardRef` + `@Inject()`：
```typescript
@Injectable()
export class AService {
  constructor(
    @Inject(forwardRef(() => BService))
    private readonly bService: BService,
  ) {}
}
```

**💡 面试建议：**
主动说「更好的方式是**重构**，把公共依赖抽到第三模块 CService，避免循环依赖；forwardRef 是兜底方案」。

---

### Q13. NestJS 中怎么实现 JWT 认证？说一下流程⭐⭐⭐

**✅ 标准答案：**

使用 `@nestjs/jwt` + `@nestjs/passport` 组合：

1. **登录接口（AuthService.login）**：校验账号密码 → 用 `JwtService.sign(payload)` 生成 token 返回
2. **JwtStrategy（Passport 策略）**：继承 `PassportStrategy(Strategy)`，配置 secret → 验证 token 合法性 → 返回用户信息
3. **JwtAuthGuard**：继承 `AuthGuard('jwt')`，在接口上 `@UseGuards(JwtAuthGuard)` 使用
4. **获取当前用户**：通过自定义装饰器 `@CurrentUser()` 从 `req.user` 取

关键代码片段：
```typescript
// Strategy
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET,
    });
  }
  async validate(payload: any) {
    return { id: payload.sub, username: payload.username };
  }
}
```

---

### Q14. Provider 的 scope（注入范围）有几种？默认是哪个？⭐⭐⭐

**✅ 标准答案：**

三种 Scope：

| Scope | 含义 | 何时实例化 |
|-------|------|-----------|
| **SINGLETON（默认）** | 全应用单例 | 应用启动时创建一次，直到关闭 |
| **REQUEST** | 每次请求新建一个 | 请求进入时创建，响应后销毁 |
| **TRANSIENT** | 每个注入者独立实例 | 谁注入、谁拿到自己的一份独立副本 |

设置方式：
```typescript
@Injectable({ scope: Scope.REQUEST })
export class RequestScopedService {}
```

**⚠️ 面试坑点：**
REQUEST scope 的 Provider 会**向上冒泡**——注入它的 Service 也会变成 REQUEST scope，影响单例性能。一般用 `REQUEST` 结合 `@Inject(REQUEST)` 取 req 对象。

---

### Q15. 说一下你项目里的 NestJS 项目结构是怎么分层的？⭐⭐⭐

**✅ 标准答案（参考企业级规范）：**

```
src/
├── main.ts                    # 入口
├── app.module.ts              # 根模块
├── common/                    # 公共可复用
│   ├── decorators/            # 自定义装饰器（CurrentUser、Public 等）
│   ├── filters/               # 全局异常过滤器
│   ├── guards/                # 全局守卫（Auth、Roles）
│   ├── interceptors/          # 全局拦截器（Transform、Logging、Cache）
│   ├── pipes/                 # 自定义管道
│   ├── dto/                   # 通用 DTO（PaginationDto 等）
│   └── utils/                 # 工具函数（加密、日期等）
├── config/                    # 配置模块
│   ├── config.module.ts       # ConfigModule.forRoot()
│   └── configuration.ts       # 导出配置对象
├── modules/                   # 业务模块（按领域划分）
│   ├── user/
│   │   ├── dto/
│   │   ├── entities/          # 实体（TypeORM Entity）
│   │   ├── user.service.ts
│   │   ├── user.controller.ts
│   │   └── user.module.ts
│   └── order/
│       └── ...
└── database/                  # 数据库相关
    └── migrations/
```

**💡 加分点：**
- 强调「按**业务领域**分模块」而不是按 Controller/Service 分文件夹（DDD 思想）
- 提到 `ConfigModule` 管理环境变量、`TypeORM/Prisma` 数据持久化

---

## 🟢 区分度题（冲击高薪）

### Q16. 你觉得 NestJS 的优势和劣势分别是什么？⭐⭐⭐

**✅ 参考答案：**

**优势：**
1. **架构规范**：不会出现「10 个前端 9 种写法」，新人上手快，项目可维护性高
2. **TypeScript 一等公民**：类型安全 + 装饰器语法糖，开发体验好
3. **DI + 模块化**：方便单元测试（Mock 依赖），模块复用性高
4. **AOP 能力强**：Middleware/Guard/Interceptor/Pipe/Filter 五层增强，业务解耦
5. **生态全**：数据库、认证、微服务、WebSocket、定时任务官方都有方案
6. **兼容 Express**：可以无缝使用 Express 中间件生态

**劣势：**
1. **学习曲线陡**：装饰器、DI、反射元数据对纯 JS 背景的新人不友好
2. **运行时开销**：比纯 Express/Koa 多了一层 IoC 容器 + 装饰器解析，极端 QPS 场景略低
3. **自由度受限**：框架给了太多约定，想「花式操作」反而费劲
4. **部署包体积**：reflect-metadata + rxjs 等依赖让启动包比 koa 大

---

### Q17. 如何对 NestJS 应用做单元测试？⭐⭐⭐

**✅ 标准答案：**

使用 Jest + Nest 提供的 `Test.createTestingModule`：

```typescript
describe('UserService', () => {
  let service: UserService;
  let repo: Repository<User>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            save: jest.fn(),
          }, // Mock 掉 Repository
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    repo = module.get(getRepositoryToken(User));
  });

  it('findAll 应该返回用户列表', async () => {
    const result = await service.findAll();
    expect(result).toEqual([]);
    expect(repo.find).toHaveBeenCalled();
  });
});
```

**测试分层：**
- **Unit Test（单元测试）**：Service 层，把 Repository/外部依赖全部 Mock
- **Integration Test（集成测试）**：用 `supertest` 请求真实 Controller，测接口链路
- **e2e Test（端到端）**：`/test/app.e2e-spec.ts`，测完整 HTTP 请求响应

---

### Q18. 什么是 Reflector？怎么用？⭐⭐⭐

**✅ 标准答案：**

`Reflector` 是 Nest 封装的**元数据读写工具类**，基于 reflect-metadata，用来读 `@SetMetadata()` 设置的自定义标记。

典型场景：Guard 中读取路由是否是公开接口
```typescript
// 1. 定义装饰器
export const Public = () => SetMetadata('is-public', true);

// 2. Guard 中读取
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext) {
    // 先看方法上有没有，再看类上有没有
    const isPublic = this.reflector.getAllAndOverride('is-public', [
      ctx.getHandler(),   // 方法级
      ctx.getClass(),     // 类级
    ]);
    if (isPublic) return true;
    // ... 认证逻辑
  }
}
```

常用 API：
- `get(metadataKey, target)`：读单个 target 的元数据
- `getAll(metadataKey, targets)`：读多个 target（返回数组）
- `getAllAndOverride(metadataKey, targets)`：读多个 target，第一个非 undefined 就返回（优先级：方法 > 类）

---

## 📋 面试回答小技巧

1. **先总后分**：每个问题先说 1-2 句总结，再展开细节
2. **结合代码**：回答 Guard/Interceptor 区别时，随口提「Guard 实现 CanActivate 接口，Interceptor 实现 NestInterceptor」= 你真写过
3. **主动避坑**：比如讲 DI Provider 注册方式，主动补一句「方式一注册的全局守卫无法注入依赖」，面试官直接加分
4. **对比说明**：讲 Nest 就拿 Express/Koa 对比，讲 Interceptor 就拿 Guard 对比，说明你有体系化理解
