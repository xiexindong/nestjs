# NestJS 核心知识点笔记

> 配合 [demo 项目](./demo) 一起学习。本文重点讲解三大核心：**模块 / 依赖注入 / 装饰器**。
> 学完这三个就能看懂 NestJS 90% 的代码。

---

## 一、NestJS 整体架构概览

### 1. NestJS 是什么？

- 基于 **TypeScript** 的 Node.js 后端框架
- 深度借鉴 **Angular** 的设计理念（依赖注入、装饰器、模块化）
- 底层默认使用 **Express**（也可切换 Fastify）
- 核心思想：**面向对象 + 装饰器 + 依赖注入**

### 2. 核心组件关系图

```
                  ┌──────────────┐
                  │   AppModule  │  ← 根模块（组织所有部件）
                  └──────┬───────┘
                         │
        ┌────────────────┼─────────────────┐
        ▼                ▼                 ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Controller   │  │  Provider    │  │   Module     │
│ (控制器)     │  │  (Provider)  │  │  (子模块)    │
│ 接收 HTTP    │  │  业务逻辑    │  │  组织单元    │
└──────────────┘  └──────────────┘  └──────────────┘
        │                ▲
        │  调用           │ 注入
        └────────────────┘
```

### 3. 请求生命周期（重要！）

```
Incoming Request
   │
   ▼
Middleware          ← 中间件（类似 Express 中间件）
   │
   ▼
Guard               ← 守卫（鉴权，决定请求是否继续）
   │
   ▼
Interceptor (前)    ← 拦截器（请求处理前）
   │
   ▼
Pipe                ← 管道（参数校验、转换）
   │
   ▼
Controller (方法)   ← 路由处理
   │
   ▼
Service            ← 业务逻辑
   │
   ▼
Interceptor (后)    ← 拦截器（响应处理前）
   │
   ▼
Exception Filter    ← 异常过滤器（出错时）
   │
   ▼
Response
```

**速记**：中间件 → 守卫 → 拦截器 → 管道 → 控制器 → 拦截器 → 异常过滤器

---

## 二、模块（Module）⭐⭐

### 1. 模块是什么？

模块是 NestJS **组织代码的基本单元**。每个 Nest 应用至少有一个**根模块 `AppModule`**。

打开 [demo/src/app.module.ts](./demo/src/app.module.ts)：

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [],                      // 引入其他模块
  controllers: [AppController],     // 注册控制器
  providers: [AppService],          // 注册服务（可被注入）
})
export class AppModule {}
```

### 2. `@Module()` 装饰器的 4 个属性

| 属性 | 作用 | 例子 |
|---|---|---|
| `imports` | 引入其他模块（用到别的模块的功能时） | `[UserModule, TypeOrmModule]` |
| `controllers` | 注册本模块的控制器（路由） | `[UserController]` |
| `providers` | 注册本模块的 Provider（服务、工厂等） | `[UserService]` |
| `exports` | 导出 Provider 给其他模块用 | `[UserService]` |

### 3. 模块的共享机制（重点！）

**默认情况下，每个模块的 providers 是私有的，其他模块拿不到。**

#### 场景：UserModule 想用 AuthService

**错误写法**（直接 import 拿不到）：

```typescript
@Module({
  imports: [AuthModule],     // ❌ 这样只能用 AuthModule 导出的东西
  providers: [UserService],
})
export class UserModule {}
```

**正确写法**（AuthModule 要先 export）：

```typescript
// auth.module.ts
@Module({
  providers: [AuthService],
  exports: [AuthService],     // ✅ 必须显式导出
})
export class AuthModule {}

// user.module.ts
@Module({
  imports: [AuthModule],      // ✅ 引入模块后才能用导出的 Provider
  providers: [UserService],
})
export class UserModule {}
```

**口诀**：**"providers 是私有的，要给别模块用必须 exports"**。

### 4. 全局模块（Global Module）

普通模块要在每个使用方都 `imports` 一次。全局模块只需注册一次，全应用可用。

```typescript
import { Global, Module } from '@nestjs/common';

@Global()                        // ← 标记为全局模块
@Module({
  providers: [LoggerService],
  exports: [LoggerService],
})
export class LoggerModule {}
```

然后在 `AppModule` 里 `imports` 一次，**所有模块都能直接注入 `LoggerService`**。

**典型应用**：数据库连接、配置服务、日志服务。

### 5. Feature Module（功能模块）

NestJS 推荐按业务领域组织代码，每个业务一个模块：

```
src/
├── app.module.ts            ← 根模块
├── users/
│   ├── users.module.ts      ← 用户模块
│   ├── users.controller.ts
│   ├── users.service.ts
│   └── dto/
│       └── create-user.dto.ts
├── auth/
│   ├── auth.module.ts       ← 认证模块
│   ├── auth.controller.ts
│   └── auth.service.ts
└── common/                  ← 公共模块
    ├── filters/
    ├── interceptors/
    ├── pipes/
    └── decorators/
```

### 6. 模块的最佳实践

| 实践 | 说明 |
|---|---|
| 按业务划分模块 | 每个业务一个 Module，高内聚低耦合 |
| 通过 exports 暴露能力 | 模块对外只暴露必要 Provider |
| 公共能力做成全局模块 | 日志、配置等用 `@Global()` |
| 循环依赖用 `forwardRef()` | `imports: [forwardRef(() => B)]` |

---

## 三、依赖注入（Dependency Injection）⭐⭐⭐

### 1. 什么是依赖注入？

**依赖注入（DI）** 是一种设计模式：**把对象的创建和管理交给框架，使用者只管"要"，不管"怎么造"。**

#### 不用 DI（传统写法，紧耦合）

```typescript
class UserController {
  private userService = new UserService();   // ❌ 自己 new，紧耦合
}
```

问题：换实现、做测试都很难。

#### 用 DI（NestJS 写法，解耦）

打开 [demo/src/app.controller.ts](./demo/src/app.controller.ts)：

```typescript
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}   // ✅ 框架注入

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
```

**NestJS 自动完成**：
1. 看到 `AppController` 需要一个 `AppService` 类型的依赖
2. 去 IoC 容器里找 `AppService` 的实例（在 `providers` 里注册过）
3. 把实例传给 `AppController` 的构造函数

### 2. IoC 容器工作原理

```
1. 启动时扫描所有 @Module()
       │
       ▼
2. 读取 providers 列表，创建实例并缓存
       │
       ▼
3. 读取 controllers，分析构造函数参数
       │
       ▼
4. 按参数类型去容器里找对应实例，注入进去
       │
       ▼
5. 控制器方法被调用时，this.appService 已经就绪
```

**关键**：NestJS 通过 **TypeScript 的类型反射**（`reflect-metadata`）知道构造函数需要什么类型。

### 3. Provider 的 3 种注册方式

#### 方式 1：类 Provider（最常用）

```typescript
@Module({
  providers: [AppService],     // 简写，等价于下面
})
// 等价于：
@Module({
  providers: [
    { provide: AppService, useClass: AppService },
  ],
})
```

#### 方式 2：值 Provider（注入常量/已存在的对象）

```typescript
@Module({
  providers: [
    { provide: 'CONFIG', useValue: { port: 3000, db: 'mysql' } },
  ],
})
export class AppModule {}

// 使用时通过 @Inject 装饰器
@Injectable()
class SomeService {
  constructor(@Inject('CONFIG') private config: any) {}
}
```

#### 方式 3：工厂 Provider（动态创建，可依赖其他 Provider）

```typescript
@Module({
  providers: [
    {
      provide: 'DB_CONNECTION',
      useFactory: (configService: ConfigService) => {
        return createConnection(configService.dbConfig);
      },
      inject: [ConfigService],      // ← 工厂函数自己的依赖
    },
  ],
})
```

### 4. 注入的 2 种方式

#### 方式 1：构造函数注入（推荐）

```typescript
@Injectable()
export class UserService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly logger: LoggerService,
  ) {}
}
```

**优点**：依赖关系一目了然，且依赖不可变（`readonly`）。

#### 方式 2：属性注入（用 @Inject 装饰器）

```typescript
@Injectable()
export class UserService {
  @Inject(LoggerService)
  private logger: LoggerService;
}
```

**缺点**：依赖关系隐藏，测试不友好。**NestJS 不推荐**。

### 5. 自定义 Provider Token（用字符串作为标识）

有时我们想注入的不是类，而是一个配置值。这时用**字符串 token**：

```typescript
@Module({
  providers: [
    { provide: 'API_KEY', useValue: process.env.API_KEY },
  ],
})
export class AppModule {}

// 使用
@Injectable()
export class SomeService {
  constructor(@Inject('API_KEY') private apiKey: string) {}
}
```

**面试金句**：`provide` 是 token（钥匙），`useValue/useClass/useFactory` 是怎么造这个值（工厂），`inject` 是工厂的依赖。

### 6. 依赖注入 vs Java Spring 对比

| 概念 | NestJS | Spring |
|---|---|---|
| 容器 | IoC 容器 | ApplicationContext |
| 注册 | `providers` | `@Component` / `@Bean` |
| 注入 | 构造函数 + 类型反射 | `@Autowired` |
| 作用域 | 默认单例 | 默认单例 |
| 装饰器 | `@Injectable` | `@Component` / `@Service` |

**结论**：NestJS 的 DI 机制几乎是 Spring 的 TypeScript 版。

---

## 四、装饰器（Decorator）⭐⭐⭐

### 1. 装饰器是什么？

**装饰器是一种用 `@` 开头的特殊语法，用来给类、方法、属性"贴标签"，附加元数据或修改行为。**

NestJS 的核心就是装饰器驱动：`@Controller()`、`@Get()`、`@Injectable()` 都是装饰器。

```typescript
@Controller('users')        // ← 类装饰器
export class UserController {

  @Get(':id')               // ← 方法装饰器
  findOne(@Param('id') id: string) {   // ← 参数装饰器
    return this.userService.findOne(id);
  }
}
```

### 2. TypeScript 开启装饰器支持

打开 [demo/tsconfig.json](./demo/tsconfig.json) 看到：

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,    // ← 启用装饰器
    "emitDecoratorMetadata": true      // ← 启用元数据反射（DI 的关键）
  }
}
```

- `experimentalDecorators`：开启装饰器语法
- `emitDecoratorMetadata`：让 TS 在编译时把类型信息写入元数据（NestJS 据此知道要注入什么类型）

### 3. NestJS 装饰器分类（重要！）

#### 类装饰器

| 装饰器 | 作用 |
|---|---|
| `@Controller('path')` | 标记类为控制器，定义路由前缀 |
| `@Module({...})` | 标记类为模块 |
| `@Injectable()` | 标记类可被注入（成为 Provider） |
| `@Global()` | 标记模块为全局模块 |
| `@Catch(Error)` | 标记类为异常过滤器 |

#### 方法装饰器（HTTP 路由）

| 装饰器 | 对应 HTTP 方法 |
|---|---|
| `@Get('path')` | GET |
| `@Post('path')` | POST |
| `@Put('path')` | PUT |
| `@Delete('path')` | DELETE |
| `@Patch('path')` | PATCH |
| `@All('path')` | 所有方法 |

#### 参数装饰器（提取请求数据）

| 装饰器 | 提取内容 | Express 等价 |
|---|---|---|
| `@Param('id')` | 路径参数 | `req.params.id` |
| `@Query('name')` | 查询字符串 | `req.query.name` |
| `@Body()` | 请求体 | `req.body` |
| `@Headers('auth')` | 请求头 | `req.headers.auth` |
| `@Req()` | 整个 request | `req` |
| `@Res()` | 整个 response | `res` |
| `@Session()` | session | `req.session` |
| `@Ip()` | 客户端 IP | `req.ip` |

#### 完整示例

```typescript
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Get()
  findAll(@Query('page') page: number, @Query('size') size: number) {
    return this.userService.findAll(page, size);
  }

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Delete(':id')
  @HttpCode(204)                    // 自定义状态码
  remove(@Param('id') id: string) {
    return this.userService.remove(id);
  }
}
```

### 4. 自定义装饰器（进阶）

#### 4.1 参数装饰器：合并多个装饰器

场景：要同时拿 user 信息，不想每次都写一长串。

```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;       // 假设前面有中间件把 user 挂到 req 上
  },
);

// 使用
@Controller('profile')
export class ProfileController {
  @Get()
  getProfile(@CurrentUser() user: User) {   // ← 一行搞定
    return user;
  }
}
```

#### 4.2 方法/类装饰器：组合现有装饰器

```typescript
import { applyDecorators, UseGuards, SetMetadata } from '@nestjs/common';

export function Auth(...roles: string[]) {
  return applyDecorators(
    UseGuards(JwtGuard, RolesGuard),
    SetMetadata('roles', roles),
  );
}

// 使用
@Controller('admin')
export class AdminController {
  @Get('users')
  @Auth('admin', 'superadmin')        // ← 一个装饰器搞定鉴权 + 角色
  listUsers() {
    return this.adminService.listUsers();
  }
}
```

### 5. 装饰器执行原理（面试可能问）

```typescript
@Injectable()
export class AppService { ... }
```

等价于：

```typescript
export class AppService { ... }
Reflect.defineMetadata('design:paramtypes', [], AppService);
// 把元数据 "我是可注入的、我需要哪些依赖" 贴到类上
```

NestJS 启动时通过 `Reflect.getMetadata` 读这些标签，从而知道：
- 这个类是不是 Controller / Provider
- 它的构造函数需要注入什么类型的依赖
- 路由路径是什么、HTTP 方法是什么

### 6. RESTful 风格与前端传值（前后端对照，面试高频）

RESTful 核心：**URL 定位资源（名词），HTTP 方法表达动作（动词）**。前端"传值位置"由动作语义决定，后端用参数装饰器接住：

| 动作 | 前端请求 | 参数位置 | 后端装饰器 |
|------|----------|----------|------------|
| 查询列表 | `GET /users` | query | `@Get()` + `@Query()` |
| 查询单个 | `GET /users/5` | 路径参数 | `@Get(':id')` + `@Param('id')` |
| 新增 | `POST /users` | body | `@Post()` + `@Body()` |
| 整体更新 | `PUT /users/5` | 路径参数 + body | `@Put(':id')` + `@Param()` + `@Body()` |
| 部分更新 | `PATCH /users/5` | 路径参数 + body | `@Patch(':id')` + `@Param()` + `@Body()` |
| 删除 | `DELETE /users/5` | 路径参数 | `@Delete(':id')` + `@Param('id')` |

**前端写法（fetch）**：

```javascript
fetch('/users/5');                                    // GET 路径参数
fetch('/users?page=1&size=10');                       // GET query
fetch('/users', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: '张三', age: 18 }),    // POST 数据放 body
});
fetch('/users/5', { method: 'PUT',   headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fullData) });
fetch('/users/5', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(partialData) });
fetch('/users/5', { method: 'DELETE' });              // 删除靠 URL 定位
```

**后端怎么接（参数装饰器 ↔ 前端传值一一对应）**：

```typescript
@Controller('users')
export class UserController {
  @Get(':id')                          // GET /users/5
  findOne(@Param('id') id: string) {}  // ← 接住前端拼在 URL 里的 5

  @Get()                               // GET /users?page=1&size=10
  findAll(
    @Query('page') page: number,
    @Query('size') size: number,
  ) {}                                 // ← 接住前端 query 里的参数

  @Post()                              // POST /users  body: {name, age}
  create(@Body() dto: CreateUserDto) {}  // ← 接住前端 JSON.stringify 的数据

  @Delete(':id')                       // DELETE /users/5
  remove(@Param('id') id: string) {}   // ← 接住 URL 里的 5
}
```

**对应关系速记**：

| 前端怎么传 | 后端怎么收 |
|------------|------------|
| URL 路径里的 `/users/5` | `@Param('id')` |
| URL 问号后的 `?page=1` | `@Query('page')` |
| body 里的 JSON | `@Body()` |
| 请求头 | `@Headers('auth')` |

**易错点**：
- 前端 `method` 必须和后端装饰器一一对应，对不上 → **404 或 405**（Method Not Allowed）
- GET 不带 body（参数只能拼 URL）；POST/PUT/PATCH 的数据放 body；DELETE 一般靠 URL 定位

---

## 五、三大核心概念协作流程

以 [demo](./demo) 项目为例，一次请求 `GET /api/health` 的完整流程：

```
1. Nest 启动 → 扫描 @Module() 找到 AppModule
2. 读 AppModule 的 providers → 创建 AppService 实例放进容器
3. 读 AppModule 的 controllers → 创建 AppController
   ↓
   构造函数需要 AppService → 容器找到实例 → 注入
4. 注册路由：@Get('health') → GET /api/health
5. 请求进来 → Nest 调用 AppController.health()
6. Controller 调用 this.appService.health()
7. Service 返回 { status, uptime, timestamp }
8. Nest 序列化成 JSON 返回
```

---

## 六、常见易错点

### 1. Provider 没注册就用

```typescript
@Module({
  providers: [],
  // ❌ 没注册 AppService，但 controller 想注入
})
export class AppModule {}

// 报错：Nest can't resolve dependencies of the AppController (AppService, ...)
```

**解决**：在 `providers` 里加上 `AppService`。

### 2. 跨模块用别人的 Provider 没 exports

```typescript
@Module({
  providers: [AuthService],     // ✅ 注册了
  // ❌ 没 exports，别的模块拿不到
})
export class AuthModule {}
```

**解决**：加上 `exports: [AuthService]`。

### 3. 循环依赖

```typescript
@Module({ imports: [BModule] }) class AModule {}
@Module({ imports: [AModule] }) class BModule {}   // 循环了！
```

**解决**：用 `forwardRef`。

```typescript
@Module({ imports: [forwardRef(() => BModule)] }) class AModule {}
@Module({ imports: [forwardRef(() => AModule)] }) class BModule {}
```

### 4. 用了 `@Inject()` 但 token 写错

```typescript
@Injectable()
export class SomeService {
  constructor(@Inject('API_KEYS') private apiKey: string) {}
  //                              ↑ token 必须和 provide 一致
}
```

注册时是 `'API_KEY'`，注入时却写 `'API_KEYS'`，会报 `Nesting can't resolve dependencies`。

### 5. `@Body()` 接收的数据没 DTO 验证

```typescript
@Post()
create(@Body() body: any) {     // ❌ any 类型，没校验
  return this.userService.create(body);
}
```

**正确做法**：定义 DTO + `class-validator` 做校验（需要 `ValidationPipe`）。

```typescript
// create-user.dto.ts
import { IsString, IsInt, Min } from 'class-validator';

export class CreateUserDto {
  @IsString()
  name: string;

  @IsInt() @Min(0)
  age: number;
}

// controller
@Post()
create(@Body() createUserDto: CreateUserDto) {
  return this.userService.create(createUserDto);
}
```

---

## 七、面试速记口诀

| 知识点 | 口诀 |
|---|---|
| 模块 | "模块是组织单元，providers 私有，exports 才能共享" |
| 依赖注入 | "构造函数声明依赖，框架自动注入，类型反射是关键" |
| Provider 三要素 | "provide 是钥匙，useXxx 是工厂，inject 是工厂的依赖" |
| 装饰器分类 | "类装饰器贴标签，方法装饰器定路由，参数装饰器取数据" |
| 请求生命周期 | "中间件→守卫→拦截器→管道→控制器→拦截器→异常过滤器" |
| 跨模块共享 | "imports 引入模块，exports 暴露能力" |
| 循环依赖 | "forwardRef 双向引用" |

---

## 八、学习路径建议

1. **第一周**：理解三大核心（Module / DI / Decorator）+ 跑通 demo
2. **第二周**：实践 CRUD + DTO 校验 + 异常过滤器
3. **第三周**：守卫（鉴权）+ 拦截器（日志/响应转换）+ 管道（参数校验）
4. **第四周**：集成 TypeORM + MySQL，完成一个完整业务模块
5. **进阶**：自定义装饰器、拦截器原理、微服务、定时任务、队列

---

## 相关文件

- [demo/src/app.module.ts](./demo/src/app.module.ts) — 模块定义
- [demo/src/app.controller.ts](./demo/src/app.controller.ts) — 控制器与装饰器
- [demo/src/app.service.ts](./demo/src/app.service.ts) — 可注入的服务
- [demo/src/main.ts](./demo/src/main.ts) — 应用入口
- [demo/package.json](./demo/src/../package.json) — 依赖与脚本
