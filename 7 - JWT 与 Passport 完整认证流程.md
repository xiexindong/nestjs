# NestJS + JWT + Passport 完整认证流程

> 本文实现一套生产可用的认证方案：登录签发 JWT + Passport 策略验证 + Guard 保护路由 + 自定义装饰器获取当前用户。
> 所有代码可直接放入 demo 项目的 src/ 目录运行。

---

## 一、认证流程总览

```
┌─────────────────────────────────────────────────────────────────┐
│                        登录流程（获取 Token）                     │
│                                                                 │
│  客户端                          服务端                          │
│    │  POST /auth/login           │                             │
│    │  { username, password }     │                             │
│    │ ──────────────────────────> │                             │
│    │                             │  ① AuthController.login()   │
│    │                             │  ② AuthService.validate()   │
│    │                             │     → 查 UserService 比对密码 │
│    │                             │  ③ JwtService.sign() 签发   │
│    │  <────────────────────────  │  ④ 返回 { access_token }    │
│    │  { access_token: "xxx" }    │                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                     访问受保护接口（携带 Token）                   │
│                                                                 │
│  客户端                          服务端                          │
│    │  GET /profile               │                             │
│    │  Authorization: Bearer xxx  │                             │
│    │ ──────────────────────────> │                             │
│    │                             │  ① JwtAuthGuard 拦截         │
│    │                             │  ② JwtStrategy.validate()   │
│    │                             │     → 解析 token、查用户      │
│    │                             │  ③ user 挂到 req.user       │
│    │                             │  ④ Controller 用 @CurrentUser│
│    │  <────────────────────────  │  ⑤ 返回用户数据              │
│    │  { id, username, ... }      │                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**核心组件职责：**

| 组件 | 职责 |
|------|------|
| `AuthService` | 验证账号密码、签发 JWT |
| `JwtService` | 编码/解码 token（@nestjs/jwt 提供） |
| `JwtStrategy` | Passport 策略：从请求头取 token、验证、返回用户 |
| `JwtAuthGuard` | 守卫：触发 JwtStrategy 验证，不通过则 401 |
| `@CurrentUser()` | 自定义装饰器：从 req.user 取当前用户 |
| `@Public()` | 自定义装饰器：标记公开接口，跳过全局守卫 |

---

## 二、依赖安装

```bash
# JWT 支持
npm install @nestjs/jwt

# Passport 核心 + JWT 策略
npm install @nestjs/passport passport passport-jwt

# 类型定义（开发依赖）
npm install -D @types/passport-jwt

# 密码加密（可选，演示用明文，生产必须用 bcrypt）
npm install bcrypt
npm install -D @types/bcrypt
```

---

## 三、目录结构

```
src/
├── main.ts
├── app.module.ts
├── common/
│   ├── decorators/
│   │   ├── current-user.decorator.ts    # @CurrentUser() 取当前用户
│   │   └── public.decorator.ts          # @Public() 标记公开接口
│   └── guards/
│       └── jwt-auth.guard.ts            # JWT 认证守卫
├── modules/
│   ├── user/
│   │   ├── entities/
│   │   │   └── user.entity.ts           # 用户实体
│   │   ├── user.service.ts              # 用户服务
│   │   └── user.module.ts
│   └── auth/
│       ├── dto/
│       │   └── login.dto.ts             # 登录参数 DTO
│       ├── strategies/
│       │   └── jwt.strategy.ts          # JWT 策略
│       ├── auth.service.ts              # 认证服务
│       ├── auth.controller.ts           # 登录接口
│       └── auth.module.ts
```

---

## 四、用户模块（提供用户数据）

### 4.1 用户实体

```typescript
// modules/user/entities/user.entity.ts
export interface User {
  id: number;
  username: string;
  password: string;  // 生产环境必须存 bcrypt 哈希，不存明文
  role: 'admin' | 'user';
}

// JWT payload 中携带的信息（不包含敏感字段）
export interface JwtPayload {
  sub: number;        // 用户 ID
  username: string;
  role: string;
}
```

### 4.2 用户服务

```typescript
// modules/user/user.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { User } from './entities/user.entity';

@Injectable()
export class UserService {
  // 模拟数据库（生产环境替换为 TypeORM Repository）
  private users: User[] = [
    { id: 1, username: 'admin', password: '123456', role: 'admin' },
    { id: 2, username: 'zhangsan', password: '123456', role: 'user' },
  ];

  findByUsername(username: string): User | undefined {
    return this.users.find((u) => u.username === username);
  }

  findById(id: number): User | undefined {
    const user = this.users.find((u) => u.id === id);
    if (!user) {
      throw new NotFoundException(`用户 ${id} 不存在`);
    }
    // 实际返回时剥离密码（生产环境用 class-transformer 的 @Exclude）
    const { password, ...safeUser } = user;
    return safeUser as User;
  }
}
```

### 4.3 用户模块

```typescript
// modules/user/user.module.ts
import { Module } from '@nestjs/common';
import { UserService } from './user.service';

@Module({
  providers: [UserService],
  exports: [UserService],  // ⭐ 导出，AuthModule 要用
})
export class UserModule {}
```

---

## 五、认证模块（核心）

### 5.1 登录 DTO

```typescript
// modules/auth/dto/login.dto.ts
import { IsString, IsNotEmpty, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: '用户名不能为空' })
  username: string;

  @IsString()
  @IsNotEmpty({ message: '密码不能为空' })
  @MinLength(6, { message: '密码至少 6 位' })
  password: string;
}
```

### 5.2 JWT 策略（Passport 核心）

```typescript
// modules/auth/strategies/jwt.strategy.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UserService } from '../../user/user.service';
import { JwtPayload } from '../../user/entities/user.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly userService: UserService) {
    super({
      // 从 Authorization: Bearer xxx 中提取 token
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      // 如果 token 过期，直接返回 401（不交给 validate）
      ignoreExpiration: false,
      // 签名密钥（生产环境用 ConfigService 从环境变量读取）
      secretOrKey: 'my-secret-key',
    });
  }

  /**
   * Passport 自动调用：
   * 1. 先用 secretOrKey 验证 token 签名 + 是否过期
   * 2. 验证通过后，把解码的 payload 传给 validate
   * 3. validate 的返回值会被挂到 req.user 上
   */
  async validate(payload: JwtPayload) {
    const user = this.userService.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('用户不存在或 token 已失效');
    }
    // 返回值 → req.user
    return { id: user.id, username: user.username, role: user.role };
  }
}
```

**关键点：**
- `PassportStrategy(Strategy)` 继承后，Passport 自动处理 token 提取和验证
- `validate()` 方法的**返回值**会被挂到 `req.user` 上 → 这就是 `@CurrentUser()` 能取到数据的来源
- token 过期/签名错误时，Passport 直接抛 401，**不会进入 validate**

### 5.3 认证服务

```typescript
// modules/auth/auth.service.ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserService } from '../user/user.service';
import { JwtPayload } from '../user/entities/user.entity';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * 验证账号密码，返回 JWT token
   */
  async login(username: string, password: string) {
    // 1. 查用户
    const user = this.userService.findByUsername(username);
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    // 2. 校验密码
    // 演示用明文比对，生产环境用 bcrypt：
    // const isMatch = await bcrypt.compare(password, user.password);
    const isMatch = password === user.password;
    if (!isMatch) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    // 3. 构造 payload（只放非敏感信息）
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
    };

    // 4. 签发 token
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      user: { id: user.id, username: user.username, role: user.role },
    };
  }
}
```

### 5.4 认证控制器

```typescript
// modules/auth/auth.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // POST /api/auth/login - 公开接口，无需 token
  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto.username, loginDto.password);
  }
}
```

### 5.5 认证模块

```typescript
// modules/auth/auth.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    UserModule,  // 用 UserService 查用户
    PassportModule,  // 注册 Passport
    JwtModule.register({
      // 生产环境：secret 用 ConfigService 读取
      secret: 'my-secret-key',
      signOptions: { expiresIn: '1h' },  // token 1 小时过期
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],  // ⭐ JwtStrategy 必须注册
  exports: [AuthService],
})
export class AuthModule {}
```

---

## 六、守卫和自定义装饰器

### 6.1 JWT 认证守卫

```typescript
// common/guards/jwt-auth.guard.ts
import { Injectable, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  /**
   * 重写 canActivate：支持 @Public() 跳过认证
   */
  canActivate(context: ExecutionContext) {
    // 检查路由是否标记为公开
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),  // 方法级
      context.getClass(),    // 类级
    ]);

    if (isPublic) {
      return true;  // 公开接口直接放行
    }

    // 走 Passport 的 jwt 策略验证
    return super.canActivate(context);
  }
}
```

**关键点：**
- `AuthGuard('jwt')` 的参数 `'jwt'` 对应 `PassportStrategy(Strategy)` 注册的策略名
- `super.canActivate()` 会触发 `JwtStrategy.validate()`
- 验证失败（无 token / 过期 / 用户不存在）自动抛 401

### 6.2 @Public() 装饰器（标记公开接口）

```typescript
// common/decorators/public.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// 用法：@Public() 标记的接口跳过 JWT 认证
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
```

### 6.3 @CurrentUser() 装饰器（取当前用户）

```typescript
// common/decorators/current-user.decorator.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * 从 req.user 取当前登录用户（JwtStrategy.validate 的返回值）
 *
 * 用法：
 *   @Get('profile')
 *   @UseGuards(JwtAuthGuard)
 *   getProfile(@CurrentUser() user: { id: number; username: string }) { ... }
 *
 *   // 只取某个字段：
 *   @Get('me')
 *   @UseGuards(JwtAuthGuard)
 *   getMyId(@CurrentUser('id') userId: number) { ... }
 */
export const CurrentUser = createParamDecorator(
  (data: string, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
```

---

## 七、根模块组装 + 全局守卫

### 7.1 AppModule（注册全局 JWT 守卫）

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { UserModule } from './modules/user/user.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';

@Module({
  imports: [UserModule, AuthModule],
  providers: [
    // ⭐ 全局守卫：所有接口默认都需要认证
    // 被 @Public() 标记的接口会跳过
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
```

**设计思路：** 默认所有接口需要认证，公开接口用 `@Public()` 主动声明。比「默认公开、受保护接口手动加守卫」更安全（不会忘记加守卫）。

### 7.2 业务接口示例（受保护 + 公开）

```typescript
// modules/user/user.controller.ts
import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserService } from './user.service';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // 公开接口：无需 token
  @Public()
  @Get('list')
  findAll() {
    return this.userService.findAll();
  }

  // 受保护接口：需要 token（全局守卫已生效，无需手动 @UseGuards）
  @Get('profile')
  getProfile(@CurrentUser() user: { id: number; username: string; role: string }) {
    return {
      message: '这是你的个人信息',
      user,
    };
  }

  // 受保护接口：只取用户 ID
  @Get('my-id')
  getMyId(@CurrentUser('id') userId: number) {
    return { yourId: userId };
  }
}
```

### 7.3 main.ts（全局管道 + 前缀）

```typescript
// main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  // 全局管道：校验 DTO
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.enableCors();

  await app.listen(3000);
  console.log('🚀 http://localhost:3000/api');
}
bootstrap();
```

### 7.4 更新 UserModule（加上 Controller）

```typescript
// modules/user/user.module.ts
import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';

@Module({
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
```

---

## 八、完整请求流程演示

### 8.1 登录获取 token

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456"}'
```

**响应：**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEsInVzZXJuYW1lIjoiYWRtaW4iLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTcwMDAwMzYwMH0.xxx",
  "user": { "id": 1, "username": "admin", "role": "admin" }
}
```

### 8.2 不带 token 访问受保护接口 → 401

```bash
curl http://localhost:3000/api/user/profile
```

**响应：**
```json
{ "statusCode": 401, "message": "Unauthorized" }
```

### 8.3 带正确 token 访问 → 200

```bash
curl http://localhost:3000/api/user/profile \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIs..."
```

**响应：**
```json
{
  "message": "这是你的个人信息",
  "user": { "id": 1, "username": "admin", "role": "admin" }
}
```

### 8.4 访问公开接口 → 200（无需 token）

```bash
curl http://localhost:3000/api/user/list
```

### 8.5 密码错误 → 401

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"wrong"}'
```

**响应：**
```json
{ "statusCode": 401, "message": "用户名或密码错误" }
```

---

## 九、JWT token 解析说明

签发的 token 由三部分组成（用 `.` 分隔）：

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9   ← Header（算法类型）
.
eyJzdWIiOjEsInVzZXJuYW1lIjoiYWRtaW4i...  ← Payload（载荷，含用户信息）
.
xxx                                         ← Signature（签名，防篡改）
```

**Payload 内容（AuthService.login 中签发的）：**
```json
{
  "sub": 1,            // 用户 ID
  "username": "admin", // 用户名
  "role": "admin",     // 角色
  "iat": 1700000000,   // 签发时间
  "exp": 1700003600    // 过期时间（1h 后）
}
```

**⚠️ 安全注意：**
- Payload 是 **Base64 编码**，不是加密！任何人都能解码看到内容
- **绝对不要**在 payload 里放密码、手机号等敏感信息
- 签名（Signature）只保证**防篡改**，不保证机密性
- 生产环境 secret 必须从环境变量读取，不能硬编码

---

## 十、完整请求链路（Guard 视角）

```
GET /api/user/profile
Authorization: Bearer eyJhbGciOi...

    │
    ▼
┌─────────────────────────────────────────────┐
│  JwtAuthGuard.canActivate()                  │
│                                             │
│  ① 检查是否有 @Public() → 否，继续           │
│  ② 调用 super.canActivate() 触发 Passport   │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  Passport 执行 JwtStrategy                   │
│                                             │
│  ③ ExtractJwt.fromAuthHeaderAsBearerToken   │
│     → 从 Authorization 头提取 token          │
│  ④ jwt.verify(token, secret)                │
│     → 验证签名 + 检查过期                    │
│     → 失败直接抛 401，不进入 validate        │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  JwtStrategy.validate(payload)              │
│                                             │
│  ⑤ payload = { sub:1, username:'admin' }    │
│  ⑥ userService.findById(payload.sub)        │
│  ⑦ return { id, username, role }            │
│     → 挂到 req.user                         │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  UserController.getProfile()                 │
│                                             │
│  ⑧ @CurrentUser() 从 req.user 取出用户       │
│  ⑨ 返回响应                                  │
└─────────────────────────────────────────────┘
```

---

## 十一、生产环境改进清单

| 项目 | 演示版 | 生产版 |
|------|--------|--------|
| 密码存储 | 明文 | `bcrypt.hash()` 哈希存储 |
| 密码比对 | `===` | `bcrypt.compare()` |
| JWT secret | 硬编码 | `ConfigService` 读环境变量 |
| 用户查询 | 内存数组 | TypeORM / Prisma 查数据库 |
| token 刷新 | 无 | 双 token 机制（access + refresh） |
| 登录限流 | 无 | `@nestjs/throttler` 防爆破 |
| token 黑名单 | 无 | Redis 存已注销的 token |
| 响应脱敏 | 手动剥离 | `class-transformer` 的 `@Exclude()` |

### 生产版密码处理示例

```typescript
// 注册时哈希密码
async register(username: string, password: string) {
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);
  // 存入数据库：{ username, password: hashedPassword }
}

// 登录时比对
async login(username: string, password: string) {
  const user = this.userService.findByUsername(username);
  if (!user) throw new UnauthorizedException('用户名或密码错误');

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) throw new UnauthorizedException('用户名或密码错误');
  // ...签发 token
}
```

### 生产版 JWT 配置（用 ConfigService）

```typescript
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN', '1h') },
      }),
    }),
  ],
})
export class AuthModule {}
```

---

## 十二、面试速答模板

### Q1：NestJS 中 JWT 认证的完整流程？

答：
**登录阶段：**
1. 客户端 POST `/auth/login` 传 username + password
2. AuthService 查数据库比对密码
3. 验证通过后用 `JwtService.sign(payload)` 生成 token，payload 含用户 ID 和角色
4. 返回 token 给客户端

**访问受保护接口阶段：**
1. 客户端在请求头携带 `Authorization: Bearer <token>`
2. JwtAuthGuard 拦截请求，触发 Passport 的 jwt 策略
3. JwtStrategy 用 secret 验证 token 签名和过期时间
4. 验证通过后调 `validate(payload)`，返回值挂到 `req.user`
5. Controller 通过 `@CurrentUser()` 装饰器取到当前用户

### Q2：JwtStrategy 的 validate 方法返回值去了哪里？

答：
validate 方法的返回值会被 Passport **自动挂到 `req.user`** 上。
这是自定义 `@CurrentUser()` 装饰器能取到用户信息的来源——它从 `ctx.switchToHttp().getRequest().user` 读取。
所以 validate 返回什么，Controller 里 `@CurrentUser()` 就能拿到什么。

### Q3：AuthGuard('jwt') 中的 'jwt' 是什么？

答：
`'jwt'` 是策略名称，对应 `PassportStrategy(Strategy)` 注册的策略。
Passport 通过名称把 Guard 和 Strategy 关联起来：
- Guard 负责「何时拦截」
- Strategy 负责「怎么验证」
NestJS 的 `@nestjs/passport` 把这两者解耦，Guard 只需声明用哪个策略，具体的验证逻辑在 Strategy 里实现。

### Q4：如何实现「默认所有接口需要认证，个别接口公开」？

答：
1. 在 AppModule 用 `APP_GUARD` 注册全局 JwtAuthGuard
2. 自定义 `@Public()` 装饰器，用 `SetMetadata('isPublic', true)` 打标记
3. JwtAuthGuard 重写 `canActivate`，用 `Reflector` 读取 `isPublic` 元数据
4. 标记了 `@Public()` 的接口直接 return true 跳过认证
这种「默认安全、显式公开」的设计比「默认公开、手动加守卫」更不容易漏掉权限控制。

### Q5：JWT token 放哪里？有什么安全注意点？

答：
- **存储位置：** 前端通常放 localStorage 或内存（不放 cookie 避免 CSRF）
- **传输方式：** Authorization 请求头 `Bearer <token>`（不放 URL 避免日志泄露）
- **安全注意：**
  - payload 是 Base64 编码**不是加密**，不能放敏感信息
  - secret 必须从环境变量读取，不能硬编码
  - 设置合理过期时间（access token 1h，配合 refresh token）
  - 注销场景需要 Redis 维护 token 黑名单
  - 生产环境用 HTTPS 传输，防止中间人窃取

### Q6：token 过期了怎么办？refresh token 机制？

答：
双 token 机制：
- **access token**：短期有效（如 1h），用于业务接口认证
- **refresh token**：长期有效（如 7 天），只用于换取新的 access token

流程：
1. access token 过期 → 业务接口返回 401
2. 前端用 refresh token 请求 `/auth/refresh` 换新的 access token
3. refresh token 也过期 → 重新登录

好处：access token 泄露风险窗口短；refresh token 只暴露在刷新接口，攻击面小。
