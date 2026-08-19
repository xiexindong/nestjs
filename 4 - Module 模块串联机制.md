# NestJS Module 模块串联机制

> 一句话理解：`@Module` 的四个属性本质上是回答两个问题——「我拥有什么」和「我需要什么」。

---

## 一、四个属性的核心作用

| 属性 | 回答的问题 | 不写会怎样 |
|------|----------|-----------|
| `providers` | 我模块**拥有**哪些 Service？ | Service 没注册 → 注入时报错 `Nest can't resolve dependencies` |
| `controllers` | 我模块**有哪些路由**？ | 路由不会被挂载，接口 404 |
| `exports` | 我**愿意分享**哪些 Service？ | 别的模块 imports 了也注入不了，报错找不到依赖 |
| `imports` | 我**需要用**哪些别的模块的 Service？ | 当前模块注入别人的 Service 会失败 |

**记忆口诀：**
- `providers` = **我创造**（创建实例，归我所有）
- `controllers` = **我处理**（挂载路由）
- `exports` = **我分享**（暴露给外部使用）
- `imports` = **我借用**（使用别人分享的）

---

## 二、核心规则：exports + imports 配对才能跨模块

```
模块 A 想用模块 B 的 Service：
   ① B 必须在 exports 里声明该 Service
   ② A 必须在 imports 里导入 B 模块
   两条缺一不可
```

**关键认知：**
- `providers` 里的 Service 默认是**模块私有**的，不写 `exports` 就像 Java 的 `private`
- `exports` 把 Service 从「私有」变成「公开」，类似 `public`
- `imports` 不是导入文件，是**导入对方模块的公开能力**

---

## 三、串联关系图（博客系统示例）

```
┌─────────────────────────────────────────────────────────────┐
│                      AppModule (根模块)                      │
│  imports: [UserModule, PostModule]                          │
└─────────────────────────────────────────────────────────────┘
            │                              │
            ▼                              ▼
┌───────────────────────────┐   ┌─────────────────────────────────┐
│      UserModule           │   │           PostModule             │
│                           │   │                                 │
│  providers: [UserService] │   │  imports: [UserModule] ◀── 关键！│
│  controllers: [UserCtrl]  │   │  providers: [PostService]        │
│  exports: [UserService] ◀─┼───┼── 暴露出去，PostModule 才能     │
│        (暴露出去)         │   │  controllers: [PostCtrl]         │
└───────────────────────────┘   └─────────────────────────────────┘
                                           │
                                           ▼
                              PostService 构造函数注入 UserService
                              constructor(userService: UserService)
```

---

## 四、完整代码示例

### 1. UserModule（提供者，会被依赖）

```typescript
// user.service.ts
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserService {
  private users = [
    { id: 1, name: '张三' },
    { id: 2, name: '李四' },
  ];

  getUserById(id: number) {
    return this.users.find((u) => u.id === id);
  }
}
```

```typescript
// user.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { UserService } from './user.service';

@Controller('users')
export class UserController {
  // 构造函数注入：Nest 自动从本模块 providers 里找 UserService
  constructor(private readonly userService: UserService) {}

  @Get(':id')
  getUser(@Param('id') id: string) {
    return this.userService.getUserById(Number(id));
  }
}
```

```typescript
// user.module.ts
import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';

@Module({
  controllers: [UserController],   // 注册本模块的控制器
  providers: [UserService],        // 注册本模块的 Service（Nest 会创建实例）
  exports: [UserService],          // ⭐ 把 UserService 暴露出去
})
export class UserModule {}
```

### 2. PostModule（使用者，依赖 UserModule）

```typescript
// post.service.ts
import { Injectable } from '@nestjs/common';
import { UserService } from '../user/user.service';  // 跨模块引入

@Injectable()
export class PostService {
  private posts = [
    { id: 101, title: 'NestJS 入门', authorId: 1 },
    { id: 102, title: '理解 Module', authorId: 2 },
  ];

  // 能注入成功的前提：
  //   ① PostModule.imports 里加了 UserModule
  //   ② UserModule.exports 里加了 UserService
  constructor(private readonly userService: UserService) {}

  getPostWithAuthor(id: number) {
    const post = this.posts.find((p) => p.id === id);
    if (!post) return null;
    const author = this.userService.getUserById(post.authorId);  // 跨模块调用
    return { ...post, author };
  }
}
```

```typescript
// post.controller.ts
import { Controller, Get, Param } from '@nestjs/common';
import { PostService } from './post.service';

@Controller('posts')
export class PostController {
  constructor(private readonly postService: PostService) {}

  @Get(':id')
  getPost(@Param('id') id: string) {
    return this.postService.getPostWithAuthor(Number(id));
  }
}
```

```typescript
// post.module.ts
import { Module } from '@nestjs/common';
import { PostService } from './post.service';
import { PostController } from './post.controller';
import { UserModule } from '../user/user.module';

@Module({
  imports: [UserModule],           // ⭐ 导入 UserModule，才能用它的 UserService
  controllers: [PostController],
  providers: [PostService],
})
export class PostModule {}
```

### 3. AppModule（根模块组装）

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { PostModule } from './post/post.module';

@Module({
  imports: [UserModule, PostModule],  // 把所有功能模块注册到根模块
})
export class AppModule {}
```

---

## 五、数据流走向（请求 `GET /posts/101`）

```
1. 请求 GET /posts/101
      ↓
2. Nest 路由匹配 → PostController.getPost(101)
      ↓
3. PostController 调用 postService.getPostWithAuthor(101)
      ↓
4. PostService 内部：
   - 查到 post = { id:101, title:'NestJS 入门', authorId:1 }
   - 调用 this.userService.getUserById(1)   ← 跨模块调用！
      ↓
5. UserService.getUserById(1) 返回 { id:1, name:'张三' }
      ↓
6. PostService 合并返回 { id:101, title:'NestJS 入门', author:{ id:1, name:'张三' } }
      ↓
7. 响应返回客户端
```

---

## 六、三个常见坑

### 坑 1：只 import 文件，没在 @Module.imports 里注册

```typescript
// ❌ 错误：只在代码里 import 了 UserService 类，但没在 @Module.imports 里加 UserModule
import { UserService } from '../user/user.service';

@Injectable()
export class PostService {
  constructor(private userService: UserService) {}  // 报错：找不到依赖
}
```

**正确做法：** PostModule 的 `imports: [UserModule]`

### 坑 2：没 export，别人拿不到

```typescript
// user.module.ts
@Module({
  providers: [UserService],
  // ❌ 没写 exports: [UserService]
})
// PostModule 即使 imports 了 UserModule，也注入不到 UserService
```

**正确做法：** 加上 `exports: [UserService]`

### 坑 3：重复注册导致两个实例

```typescript
// ❌ 错误：PostModule 又注册了一次 UserService
@Module({
  imports: [UserModule],
  providers: [UserService],  // 多余！会创建第二个实例，破坏单例
})
```

**正确做法：** 只在 UserModule 的 providers 里注册一次，通过 exports + imports 共享同一个实例

---

## 七、Provider 的四种注册形式（延伸）

`providers` 数组支持四种写法，对应不同场景：

```typescript
@Module({
  providers: [
    // ① 简写：类本身（最常用）
    UserService,

    // ② 标准写法：useClass（接口→实现映射，便于替换）
    { provide: 'IUserService', useClass: UserService },

    // ③ 值注入：useValue（注入常量、配置）
    { provide: 'API_KEY', useValue: 'sk-xxx' },

    // ④ 工厂函数：useFactory（动态创建，可依赖其他 Provider）
    {
      provide: 'DB_CONNECTION',
      useFactory: (config: ConfigService) => createConnection(config),
      inject: [ConfigService],  // 工厂函数的依赖
    },

    // ⑤ 别名：useExisting（两个 Token 指向同一实例）
    { provide: 'UserServiceAlias', useExisting: UserService },
  ],
})
```

---

## 八、模块类型速查

| 类型 | 特点 | 示例 |
|------|------|------|
| **根模块** | 应用入口，组装所有模块 | `AppModule` |
| **功能模块** | 按业务领域划分 | `UserModule`、`PostModule` |
| **共享模块** | 可复用的公共能力 | `CommonModule`（工具、DTO） |
| **全局模块** | `@Global()` 装饰，注册一次全局可用 | `ConfigModule`、`DatabaseModule` |
| **动态模块** | `forRoot()`/`forFeature()` 接收配置 | `TypeOrmModule.forRoot({...})` |

**全局模块示例：**
```typescript
@Global()  // ⭐ 只需在根模块 imports 一次，全局都能用
@Module({
  providers: [ConfigService],
  exports: [ConfigService],
})
export class ConfigModule {}
```

---

## 九、面试速答模板

**问：NestJS 中 `@Module` 的四个属性分别是什么作用？模块之间如何通信？**

答：
- `providers`：注册本模块拥有的 Service，由 DI 容器创建实例
- `controllers`：注册本模块的路由控制器
- `exports`：把本模块的 Service 暴露出去，供其他模块使用
- `imports`：导入其他模块，从而使用它们 exports 出来的 Service

模块通信的核心是 **exports + imports 配对**：
- 被依赖方在 `exports` 里声明要分享的 Service
- 依赖方在 `imports` 里导入对方模块
- 然后就可以在 Service 构造函数里注入对方的 Service

这样设计的好处是模块边界清晰，依赖关系明确，便于测试和复用。
