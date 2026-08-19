# AppModule 执行顺序与模块装配详解

> 配合 [demo/src/app.module.ts](./demo/src/app.module.ts) 的实际代码，通俗易懂地讲解 NestJS 应用启动时的**执行顺序**和**装配逻辑**。

---

## 一、整体启动流程（11 步）

```
1. main.ts 执行 bootstrap()
   │
   ▼
2. NestFactory.create(AppModule)   ← 传入 AppModule 类
   │
   ▼
3. Nest 加载 AppModule，按 @Module() 里的配置按顺序处理
   │
   ▼
4. 初始化 ConfigModule（读取 .env 环境变量）
   │
   ▼
5. 初始化 TypeOrmModule（连接 MySQL 数据库）
   │
   ▼
6. 初始化 3 个业务模块（UserModule / CaptchaModule / AuthModule）
   │
   ▼
7. 实例化 providers 里的服务（AppService）
   │
   ▼
8. 注册全局守卫 JwtAuthGuard
   │
   ▼
9. 注册全局异常过滤器 AllExceptionsFilter
   │
   ▼
10. 实例化 controllers，注入依赖，注册所有路由
   │
   ▼
11. app.listen(3000)  ← 开始监听端口
```

---

## 二、app.module.ts 源码逐行解析

打开 [demo/src/app.module.ts](./demo/src/app.module.ts)：

```typescript
@Module({
  imports: [
    // 1. 环境变量配置
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),

    // 2. TypeORM 数据库连接
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get('database.host'),
        port: config.get('database.port'),
        // ...
      }),
    }),

    // 3. 业务模块
    UserModule,
    CaptchaModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // 4. 全局 JWT 守卫
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // 5. 全局异常过滤器
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
```

### 2.1 `imports` 数组 — "启动时要加载的模块"

按**数组顺序**逐一初始化。

---

#### 📌 第一步：`ConfigModule.forRoot()` — 读取配置

```typescript
ConfigModule.forRoot({
  isGlobal: true,
  load: [configuration],
}),
```

**比喻**：**开机先读配置文件**。就像你打开手机，系统先读取壁纸、铃声、WiFi 密码。

| 配置项 | 作用 |
|---|---|
| `isGlobal: true` | 读完后**全局可用**，所有模块直接 inject `ConfigService` 即可，不用每个模块都 import 一次 ConfigModule |
| `load: [configuration]` | 执行 [demo/src/config/configuration.ts](./demo/src/config/configuration.ts)，把 `.env` 文件转成结构化配置对象 |

**执行结果**：内存里有了 `ConfigService`，之后可以这样用：
```typescript
const host = configService.get('database.host'); // 'localhost'
```

---

#### 📌 第二步：`TypeOrmModule.forRootAsync()` — 连接数据库

```typescript
TypeOrmModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    type: 'mysql',
    host: config.get('database.host'),
    port: config.get('database.port'),
    // ...
    autoLoadEntities: true,
    synchronize: config.get<boolean>('database.synchronize'),
    timezone: '+08:00',
  }),
}),
```

**比喻**：**连接数据库的"装配线"**。

| 配置项 | 作用 |
|---|---|
| `forRootAsync` | **异步初始化**（等 ConfigModule 准备好再连） |
| `inject: [ConfigService]` | 告诉 NestJS："连接之前，先把 ConfigService 给我" |
| `useFactory` | 工厂函数，从 ConfigService 取参数，组装成 TypeORM 配置对象 |
| `autoLoadEntities: true` | 自动扫描所有 `@Entity()` 装饰的类（User 实体），不用手动注册 |
| `synchronize: true` | **自动建表**（开发期方便，生产环境必须改成 `false`） |

**执行流程**：
```
1. NestJS 发现需要 ConfigService → 确保 ConfigModule 已完成
2. 拿到 ConfigService → 调用 useFactory
3. useFactory 从 .env 取出 host/port/user/password/database
4. TypeORM 用参数连接 MySQL
5. autoLoadEntities 扫描到 User 实体
6. synchronize=true → 自动执行 CREATE TABLE users
```

---

#### 📌 第三步：加载 3 个业务模块

```typescript
UserModule,
CaptchaModule,
AuthModule,
```

**比喻**：**把手机的 3 个功能模块装载进来**。

| 模块 | 作用 | 类比 |
|---|---|---|
| `UserModule` | 用户增删改查 | 手机通讯录 |
| `CaptchaModule` | 验证码生成与校验 | 手机开机 PIN 码 |
| `AuthModule` | 登录/注册/JWT 签发 | 手机解锁 + 身份认证 |

**每个模块加载时做的事**（以 AuthModule 为例）：
```
1. 实例化 AuthService（内部注入 UserService + CaptchaService + JwtService）
2. 实例化 JwtStrategy（内部注入 AuthService + ConfigService）
3. 注册 AuthController 的所有路由
```

---

### 2.2 `controllers` — 注册根控制器

```typescript
controllers: [AppController],
```

根路由控制器，注册 `GET /api` 和 `GET /api/health` 两个路由，标记为 `@Public()` 公开访问。

---

### 2.3 `providers` — 注册服务和全局工具

```typescript
providers: [
  AppService,
  { provide: APP_GUARD, useClass: JwtAuthGuard },
  { provide: APP_FILTER, useClass: AllExceptionsFilter },
],
```

按顺序做 3 件事：

---

#### 📌 第四步：实例化 `AppService`

根模块的服务，被 `AppController` 使用。只有 `getHello()` 和 `health()` 两个方法。

---

#### 📌 第五步：`APP_GUARD` — 注册全局 JWT 守卫

```typescript
{ provide: APP_GUARD, useClass: JwtAuthGuard },
```

**比喻**：**大楼的门卫**，每个请求进门都要检查。

| 项 | 作用 |
|---|---|
| `APP_GUARD` | NestJS 内置的**特殊 token**，表示"这是全局守卫" |
| `useClass: JwtAuthGuard` | 把 [jwt-auth.guard.ts](./demo/src/common/guards/jwt-auth.guard.ts) 注册 |

**守卫工作流程**（每个请求都走一遍）：
```
① 请求进来 → JwtAuthGuard 拦截
   │
   ├─ 路由有 @Public() 装饰器 → 放行
   │
   └─ 没有 @Public() → 从 Authorization: Bearer <token> 解析 JWT
         ├─ JWT 有效 → 放行，用户信息挂到 request.user
         └─ JWT 无效/缺失 → 返回 401 未授权
```

---

#### 📌 第六步：`APP_FILTER` — 注册全局异常过滤器

```typescript
{ provide: APP_FILTER, useClass: AllExceptionsFilter },
```

**比喻**：**大楼的应急通道**，只要有异常就从这里出去。

| 项 | 作用 |
|---|---|
| `APP_FILTER` | NestJS 内置的特殊 token，表示"这是全局异常过滤器" |
| `useClass: AllExceptionsFilter` | 把 [all-exceptions.filter.ts](./demo/src/common/filters/all-exceptions.filter.ts) 注册 |

**过滤器工作流程**：
```
① 任何地方抛出异常 → 被全局过滤器捕获
   │
   ├─ 是 HttpException → 取状态码和消息
   └─ 不是 HttpException → 状态码 500，消息"服务器内部错误"
   │
   ② 格式化为统一响应格式：
      {
        "code": 400,
        "message": "错误信息",
        "timestamp": "2026-08-14T...",
        "path": "/api/auth/login"
      }
   │
   ③ 返回给客户端
```

---

## 三、完整请求流程串联（以登录为例）

请求 `POST /api/auth/login`：

```
  POST /api/auth/login
         │
         ▼
  ① JwtAuthGuard 拦截
     │  ├─ 路由有 @Public() → 放行
     │  └─ 不需要 JWT
         │
         ▼
  ② AuthController.login() 被调用
     │     └─ 依赖注入了 AuthService
         │
         ▼
  ③ AuthService.login() 执行业务逻辑
     │     ├─ CaptchaService.verify()     校验验证码（内存 Map 存储）
     │     ├─ UserService.findByUsername() 查 MySQL 数据库
     │     ├─ bcrypt.compare()            比对密码
     │     └─ JwtService.sign()          签发 JWT token
         │
         ▼
  ④ 返回 JSON 响应
     { token: "...", user: {...} }
         │
         ▼
  ⑤ 如果中间报错
         │
         ▼
  ⑥ AllExceptionsFilter 捕获
     └─ 格式化为统一错误响应返回
```

---

## 四、模块依赖关系图

```
                 ┌─────────────────────┐
                 │     AppModule       │
                 └──────────┬──────────┘
         ┌───────────────────┼──────────────────┐
         ▼                   ▼                   ▼
  ┌───────────┐     ┌──────────────┐    ┌──────────────┐
  │ UserModule │     │CaptchaModule│    │ AuthModule   │
  └─────┬──────┘     └──────┬───────┘    └──────┬───────┘
        │                   │                   │
        │ exports UserService   exports CaptchaService
        │                   │                   │
        └───────────────────┼───────────────────┘
                            ▼
                     ┌──────────────┐
                     │ AuthService  │ ← 注入了 UserService + CaptchaService + JwtService
                     └──────────────┘
                            │
                            ▼
                     AuthController
                            │
                            ▼
                     处理 HTTP 请求
```

**依赖传递规则**：
- `UserModule` exports `UserService` → `AuthModule` imports 后能用
- `CaptchaModule` exports `CaptchaService` → `AuthModule` imports 后能用
- `AuthModule` 内部通过 `forRootAsync` 动态配置 `JwtModule`

---

## 五、`@Module()` 四大属性速查表

| 属性 | 作用 | 写的是什么 |
|---|---|---|
| `imports` | 我需要用到哪些其他模块 | 引入依赖（ConfigModule、TypeOrmModule、业务模块） |
| `controllers` | 我提供哪些控制器（路由） | `AppController` |
| `providers` | 我创建哪些服务（业务逻辑） | `AppService` + 全局守卫 + 全局过滤器 |
| `exports` | 我对外暴露哪些服务 | 根模块不需要（留空即可） |

---

## 六、核心概念小结

### 6.1 执行顺序口诀

> **"配环境 → 连数据库 → 装功能 → 注册工具 → 监听端口"**

1. **配环境**：`ConfigModule` 读 `.env`
2. **连数据库**：`TypeOrmModule` 连 MySQL 自动建表
3. **装功能**：加载业务模块（User / Captcha / Auth）
4. **注册工具**：全局守卫 + 全局异常过滤器
5. **监听端口**：`app.listen(3000)`

### 6.2 关键概念

| 概念 | 通俗理解 | 代码位置 |
|---|---|---|
| **根模块 AppModule** | 应用的"总装配图" | [app.module.ts](./demo/src/app.module.ts) |
| **ConfigModule** | 开机读配置 | 第 21-24 行 |
| **TypeOrmModule** | 连接数据库 | 第 27-40 行 |
| **业务模块** | 功能模块（用户/验证码/认证） | 第 43-45 行 |
| **全局守卫 APP_GUARD** | 大楼门卫（鉴权） | 第 51 行 |
| **全局过滤器 APP_FILTER** | 应急通道（异常处理） | 第 53 行 |
| **providers** | 服务提供者（业务逻辑实例） | 第 49-53 行 |
| **IoC 容器** | 负责创建实例、注入依赖的"大脑" | NestJS 内部机制 |

### 6.3 面试高频问法

**Q：NestJS 模块的启动顺序是什么？**

A：`imports` 数组里按顺序加载 → 每个模块的 providers 实例化 → controllers 实例化并注入依赖 → 全局守卫/过滤器注册完成 → 路由注册完成 → 开始监听端口。

**Q：什么是 APP_GUARD / APP_FILTER？**

A：NestJS 提供的特殊 token，用于注册**全局守卫**和**全局异常过滤器**。它们的作用范围是所有路由，不需要在每个 Controller 上单独加装饰器。

**Q：`forRoot()` 和 `forRootAsync()` 的区别？**

A：`forRoot()` 用固定配置；`forRootAsync()` 用工厂函数动态获取配置（可以依赖其他 Provider 或环境变量）。数据库连接通常用 `forRootAsync()`，因为需要先读配置。

---

## 七、相关文件索引

| 文件 | 作用 |
|---|---|
| [demo/src/main.ts](./demo/src/main.ts) | 应用入口，调用 `NestFactory.create(AppModule)` |
| [demo/src/app.module.ts](./demo/src/app.module.ts) | 根模块（本文件解析的对象） |
| [demo/src/config/configuration.ts](./demo/src/config/configuration.ts) | 环境变量加载函数 |
| [demo/.env](./demo/.env) | 环境变量配置 |
| [demo/src/common/guards/jwt-auth.guard.ts](./demo/src/common/guards/jwt-auth.guard.ts) | JWT 全局守卫 |
| [demo/src/common/filters/all-exceptions.filter.ts](./demo/src/common/filters/all-exceptions.filter.ts) | 全局异常过滤器 |
| [demo/src/modules/auth/auth.module.ts](./demo/src/modules/auth/auth.module.ts) | 认证模块（嵌套依赖示例） |
| [demo/src/modules/user/user.module.ts](./demo/src/modules/user/user.module.ts) | 用户模块 |
| [demo/src/modules/captcha/captcha.module.ts](./demo/src/modules/captcha/captcha.module.ts) | 验证码模块 |
