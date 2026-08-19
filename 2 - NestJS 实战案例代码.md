# NestJS 实战案例 - 用户管理模块

完整演示 NestJS 核心概念的代码案例，可直接复制学习。

## 目录结构

```
src/
├── main.ts                          # 入口文件
├── app.module.ts                    # 根模块
├── common/                          # 公共模块
│   ├── decorators/
│   │   └── current-user.decorator.ts
│   ├── filters/
│   │   └── http-exception.filter.ts
│   ├── guards/
│   │   └── auth.guard.ts
│   ├── interceptors/
│   │   ├── transform.interceptor.ts
│   │   └── logging.interceptor.ts
│   └── pipes/
│       └── parse-int.pipe.ts
└── modules/
    └── user/                        # 用户功能模块
        ├── dto/
        │   ├── create-user.dto.ts
        │   └── update-user.dto.ts
        ├── entities/
        │   └── user.entity.ts
        ├── user.service.ts
        ├── user.controller.ts
        └── user.module.ts
```

---

## 1. 入口文件 & 根模块

### main.ts - 应用入口

```typescript
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 全局前缀
  app.setGlobalPrefix('api');

  // 全局管道：自动 DTO 校验
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,           // 自动剥离未声明的字段
      transform: true,           // 自动将 payload 转为 DTO 实例
      forbidNonWhitelisted: true, // 出现未声明字段直接报错
    }),
  );

  // 全局异常过滤器：统一错误格式
  app.useGlobalFilters(new HttpExceptionFilter());

  // 全局拦截器：统一响应格式 & 日志
  app.useGlobalInterceptors(
    new TransformInterceptor(),
    new LoggingInterceptor(),
  );

  // CORS
  app.enableCors({
    origin: '*',
    credentials: true,
  });

  await app.listen(3000);
  console.log('🚀 Server running at http://localhost:3000/api');
}
bootstrap();
```

### app.module.ts - 根模块

```typescript
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { UserModule } from './modules/user/user.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

@Module({
  imports: [UserModule],
  providers: [
    // 方式二：通过 DI 注册全局增强器（推荐，可注入依赖）
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
```

---

## 2. 公共增强器（Guard/Interceptor/Filter/Pipe/Decorator）

### guards/auth.guard.ts - 认证守卫

```typescript
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = request.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      throw new UnauthorizedException('未登录，请先获取 token');
    }

    // 实际项目中这里应该用 JWT 解析 token，验证合法性
    // 这里简化：直接把 token 当作 userId 存到 request 上
    if (token.length < 5) {
      throw new UnauthorizedException('token 无效');
    }

    request.user = { id: token, name: '当前用户' };
    return true;
  }
}
```

### interceptors/transform.interceptor.ts - 统一响应包装

```typescript
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface Response<T> {
  code: number;
  message: string;
  data: T;
}

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, Response<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<Response<T>> {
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

### interceptors/logging.interceptor.ts - 日志拦截器

```typescript
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(
    context: ExecutionContext,
    next: CallHandler<any>,
  ): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, ip } = request;
    const className = context.getClass().name;
    const handlerName = context.getHandler().name;
    const startTime = Date.now();

    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - startTime;
        this.logger.log(
          `${method} ${url} [${className}.${handlerName}] +${duration}ms IP:${ip}`,
        );
      }),
    );
  }
}
```

### filters/http-exception.filter.ts - 全局异常过滤器

```typescript
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    // 获取错误消息
    let message: string | string[] = '服务器内部错误';
    if (exception instanceof HttpException) {
      const errRes: any = exception.getResponse();
      message = typeof errRes === 'string' ? errRes : errRes.message;
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    // 打印日志
    this.logger.error(
      `[${request.method}] ${request.url} | status:${status} | message:${JSON.stringify(message)}`,
    );

    response.status(status).json({
      code: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
```

### pipes/parse-int.pipe.ts - 自定义管道（参数转换）

```typescript
import { PipeTransform, Injectable, BadRequestException } from '@nestjs/common';

@Injectable()
export class ParseIntPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const val = parseInt(value, 10);
    if (isNaN(val)) {
      throw new BadRequestException(`参数必须是数字，收到: ${value}`);
    }
    return val;
  }
}
```

### decorators/current-user.decorator.ts - 自定义参数装饰器

```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * 使用方式：
 * @Get('me')
 * getMe(@CurrentUser() user: UserPayload) { ... }
 */
export const CurrentUser = createParamDecorator(
  (data: string, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    // 如果传了字段名（如 @CurrentUser('id')），则只返回该字段
    return data ? user?.[data] : user;
  },
);
```

---

## 3. 用户模块（Module/DTO/Entity/Service/Controller）

### entities/user.entity.ts - 用户实体

```typescript
export interface User {
  id: number;
  name: string;
  age: number;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}
```

### dto/create-user.dto.ts - 创建用户 DTO（带校验）

```typescript
import {
  IsString,
  IsInt,
  IsEmail,
  Min,
  Max,
  IsNotEmpty,
  Length,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger'; // 如果用了 Swagger

export class CreateUserDto {
  @ApiProperty({ description: '用户名', example: '张三' })
  @IsString({ message: '用户名必须是字符串' })
  @IsNotEmpty({ message: '用户名不能为空' })
  @Length(2, 20, { message: '用户名长度必须在 2-20 之间' })
  name: string;

  @ApiProperty({ description: '年龄', example: 20 })
  @IsInt({ message: '年龄必须是整数' })
  @Min(0, { message: '年龄不能小于 0' })
  @Max(150, { message: '年龄不能大于 150' })
  age: number;

  @ApiProperty({ description: '邮箱', example: 'test@example.com' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  @IsNotEmpty({ message: '邮箱不能为空' })
  email: string;
}
```

### dto/update-user.dto.ts - 更新用户 DTO

```typescript
import { PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto';
import { IsOptional, IsInt, Min } from 'class-validator';

// PartialType 把所有字段变成可选
export class UpdateUserDto extends PartialType(CreateUserDto) {
  @IsOptional()
  @IsInt()
  @Min(1)
  id?: number;
}
```

### user.service.ts - 业务逻辑层

```typescript
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';

@Injectable()
export class UserService {
  private users: User[] = []; // 用内存数组模拟数据库

  create(createUserDto: CreateUserDto): User {
    // 检查邮箱唯一性
    const exists = this.users.find((u) => u.email === createUserDto.email);
    if (exists) {
      throw new ConflictException('该邮箱已被注册');
    }

    const now = new Date();
    const user: User = {
      id: Date.now(),
      ...createUserDto,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(user);
    return user;
  }

  findAll(): User[] {
    return this.users;
  }

  findOne(id: number): User {
    const user = this.users.find((u) => u.id === id);
    if (!user) {
      throw new NotFoundException(`用户 id=${id} 不存在`);
    }
    return user;
  }

  update(id: number, updateUserDto: UpdateUserDto): User {
    const index = this.users.findIndex((u) => u.id === id);
    if (index === -1) {
      throw new NotFoundException(`用户 id=${id} 不存在`);
    }

    this.users[index] = {
      ...this.users[index],
      ...updateUserDto,
      updatedAt: new Date(),
    };
    return this.users[index];
  }

  remove(id: number): { deleted: boolean } {
    const index = this.users.findIndex((u) => u.id === id);
    if (index === -1) {
      throw new NotFoundException(`用户 id=${id} 不存在`);
    }
    this.users.splice(index, 1);
    return { deleted: true };
  }
}
```

### user.controller.ts - 控制层

```typescript
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
  DefaultValuePipe,
  ParseIntPipe as NestParseIntPipe,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AuthGuard } from '../../common/guards/auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseIntPipe } from '../../common/pipes/parse-int.pipe';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // POST /api/users  - 创建用户（公开接口）
  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  // GET /api/users?page=1&pageSize=10  - 用户列表（公开接口）
  @Get()
  findAll(
    @Query('page', new DefaultValuePipe(1), NestParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(10), NestParseIntPipe) pageSize: number,
  ) {
    const all = this.userService.findAll();
    const start = (page - 1) * pageSize;
    return {
      list: all.slice(start, start + pageSize),
      total: all.length,
      page,
      pageSize,
    };
  }

  // GET /api/users/me  - 获取当前登录用户信息（需登录）
  @Get('me')
  @UseGuards(AuthGuard)
  getMe(@CurrentUser() currentUser: { id: string; name: string }) {
    return {
      currentUser,
      message: '这是需要登录才能访问的接口',
    };
  }

  // GET /api/users/:id  - 根据 id 查询用户（公开接口，使用自定义 ParseIntPipe）
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.userService.findOne(id);
  }

  // PATCH /api/users/:id  - 更新用户（需登录）
  @Patch(':id')
  @UseGuards(AuthGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser('id') operatorId: string,
  ) {
    console.log(`操作人ID: ${operatorId}`);
    return this.userService.update(id, updateUserDto);
  }

  // DELETE /api/users/:id  - 删除用户（需登录）
  @Delete(':id')
  @UseGuards(AuthGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.userService.remove(id);
  }
}
```

### user.module.ts - 用户模块

```typescript
import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';

@Module({
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService], // 允许其他模块导入 UserModule 后使用 UserService
})
export class UserModule {}
```

---

## 4. 接口测试清单

启动服务后，可以用以下 curl / Postman 测试：

### 4.1 创建用户（无需登录）
```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"张三","age":25,"email":"zhangsan@test.com"}'
```
预期响应：
```json
{ "code": 0, "message": "success", "data": { "id": 1234..., "name": "张三", ... } }
```

### 4.2 用户列表（无需登录）
```bash
curl http://localhost:3000/api/users?page=1&pageSize=10
```

### 4.3 查询单个用户（无需登录）
```bash
curl http://localhost:3000/api/users/1234...
```

### 4.4 获取当前登录用户（需登录）
```bash
# 不带 token → 401
curl http://localhost:3000/api/users/me

# 带 token (任意长度>=5的字符串)
curl http://localhost:3000/api/users/me \
  -H "Authorization: Bearer abcdefgh"
```

### 4.5 DTO 校验演示（故意传错参数）
```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"A","age":-1,"email":"不是邮箱"}'
```
预期返回 400，message 包含字段校验错误列表。

### 4.6 更新用户（需登录）
```bash
curl -X PATCH http://localhost:3000/api/users/1234... \
  -H "Authorization: Bearer abcdefgh" \
  -H "Content-Type: application/json" \
  -d '{"age":30}'
```

### 4.7 删除用户（需登录）
```bash
curl -X DELETE http://localhost:3000/api/users/1234... \
  -H "Authorization: Bearer abcdefgh"
```

---

## 5. 依赖安装

```bash
# 创建 NestJS 项目
npm i -g @nestjs/cli
nest new nestjs-demo

# 安装核心依赖（默认已带）
npm i @nestjs/common @nestjs/core reflect-metadata rxjs

# DTO 校验需要的包
npm i class-validator class-transformer

# DTO 类型转换工具（PartialType 等）
npm i @nestjs/mapped-types

# Swagger（可选，接口文档）
npm i @nestjs/swagger swagger-ui-express
```

---

## 6. 面试常考知识点对照

| 考点 | 案例位置 |
|------|----------|
| Controller 路由 & 参数装饰器 | user.controller.ts |
| Service @Injectable 注入 | user.service.ts |
| Module 组织 & exports | user.module.ts |
| DTO + class-validator 校验 | dto/*.ts + main.ts 中 ValidationPipe |
| Guard 权限认证 | auth.guard.ts |
| Interceptor 响应包装 & 日志 | transform / logging interceptor |
| Pipe 参数转换 & 校验 | parse-int.pipe.ts + 内置 ValidationPipe |
| Exception Filter 统一错误 | http-exception.filter.ts |
| 自定义参数装饰器 | current-user.decorator.ts |
| 请求执行顺序 | 对照知识点总结中的生命周期 |
| 全局增强器的两种注册方式 | main.ts 中 useGlobalXxx vs app.module.ts 中 APP_X Token |

