# 什么是 NestJS 的 @Injectable() 装饰器

## 1. 一句话回答"注册到哪里去了"

> **`@Injectable()` 本身不注册任何东西，它只是给类贴一个"我是可被注入的"标签。真正的"注册"是你在 `@Module()` 的 `providers` 数组里写上这个类时完成的。**

这是最容易搞混的点！很多人以为 `@Injectable()` 就完成了注册，其实它只是**第一步**——声明"我愿意被注入"。

## 2. 通俗理解：两步走流程

想象公司招人，分两步：

```
第一步：员工签合同（@Injectable）
  ↓ 员工表示："我愿意来上班"
  ↓ 但此时公司还不认识他，他没工位

第二步：HR 把员工加到部门名册（providers: [...]）
  ↓ 部门名册里写上"张三"
  ↓ 这时张三才真正"入职"，可以被派活
```

对应到代码：

```typescript
// ✅ 第一步：贴标签
@Injectable()                       // "我愿意被注入"
export class UserService { ... }


// ✅ 第二步：注册到 Module
@Module({
  providers: [UserService],         // "我部门要使用 UserService"
})
export class UserModule {}
```

**两个步骤缺一不可**：
- 只写 `@Injectable()` 不写到 `providers` 里 → 类存在但没人认识它，注入时报错
- 只写到 `providers` 里不加 `@Injectable()` → NestJS 仍能注入（但规范上要求加）

## 3. 注册到底"注册到哪里去了"？

### 📍 答案：注册到 **IoC 容器（依赖注入容器）** 里

NestJS 内部维护了一个大字典（IoC 容器），结构大致如下：

```
IoC 容器（大字典）
├── "UserService"   -> UserService 实例（单例）
├── "UserController" -> UserController 实例
├── "JwtAuthGuard"  -> JwtAuthGuard 实例
├── "Reflector"     -> Reflector 实例
└── ... 其他所有 providers
```

当你在 `providers: [UserService]` 里写一个类时，NestJS 会做这几件事：

1.  **看类的构造函数参数**：发现 `UserService` 需要注入 `Repository<User>`
2.  **去 IoC 容器找**：能不能找到 `Repository<User>` 对应的实例？
3.  **找到后实例化**：`new UserService(repository)`，把依赖传进去
4.  **存进容器**：以 `UserService` 这个名字（token）存进大字典
5.  **后续谁要 UserService，都从容器里拿同一个实例**

### 🔍 实际验证：以 `JwtAuthGuard` 为例

看 [jwt-auth.guard.ts](file:///e:/workspace/面试总结/nestjs/demo/src/common/guards/jwt-auth.guard.ts#L23)：

```typescript
@Injectable()                       // 第一步：贴标签
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {  // 需要 Reflector
    super();
  }
}
```

它的构造函数需要 `Reflector`。这个 `Reflector` 从哪来？**从 IoC 容器里来**。NestJS 内部已经把 `Reflector` 注册进容器了，所以你不用手动 `new Reflector()`，直接声明就能拿到。

完整流程：

```
1. NestJS 启动
2. 扫描所有 @Module() 中的 providers
3. 发现 JwtAuthGuard（带 @Injectable 标签）
4. 看构造函数：需要 Reflector
5. 去 IoC 容器查 Reflector → 找到了
6. new JwtAuthGuard(reflector 实例)
7. 把 JwtAuthGuard 实例存进容器
8. 谁需要 JwtAuthGuard，都能从容器拿到这个实例
```

## 4. 为什么要这么设计？（IoC / DI 的本质）

### ❌ 不用 IoC 的写法（手动 new）

```typescript
// Controller 里手动 new
@Controller('users')
export class UserController {
  private userService: UserService;
  
  constructor() {
    // 强耦合：Controller 必须知道 UserService 的依赖关系
    const repository = new UserRepository(...);
    this.userService = new UserService(repository);
  }
}
```

**问题**：
- `UserController` 要知道 `UserService` 需要什么，又要知道 `UserRepository` 需要什么……依赖链一旦变长，维护噩梦
- 测试时无法替换实现（比如想用假的 UserService 测试 Controller）

### ✅ 用 IoC 的写法（@Injectable + 注入）

```typescript
@Injectable()
export class UserController {
  constructor(private userService: UserService) {}  // 只声明，不 new
}
```

**好处**：
- Controller 只管"我要 UserService"，不管它怎么构造
- NestJS 自动解决依赖链：UserService 需要 Repository？OK，我也给你搞定
- 测试时可以替换：传入一个假的 UserService 即可

## 5. 注册的两种"范围"

### (1) 模块级注册（默认）

```typescript
@Module({
  providers: [UserService],     // 只在 UserModule 内可见
})
export class UserModule {}
```

**特点**：`UserService` 只能在 `UserModule` 内部被注入。别的模块想用？得通过 `exports` 导出。

### (2) 全局注册

某些工具类（如 `Reflector`、`JwtAuthGuard`）希望**全项目都能用**，不用每个模块都写一遍。有两种方式：

**方式 1：用 `@Global()` 装饰的 Module**

```typescript
@Global()
@Module({
  providers: [SomeService],
  exports: [SomeService],
})
export class SomeModule {}
```

注册一次，全局可用。

**方式 2：用 `useValue` / `useClass` 在 AppModule 注册**

```typescript
@Module({
  providers: [
    {
      provide: 'CONFIG',
      useValue: { apikey: 'xxx' },   // 全局可注入的常量
    },
  ],
})
export class AppModule {}
```

## 6. `@Injectable()` 的高级用法

### (1) 控制作用域 scope

```typescript
@Injectable({ scope: Scope.REQUEST })
export class UserService { ... }
```

| scope 值 | 含义 | 实例数量 |
|----------|------|----------|
| `Scope.DEFAULT`（默认） | 单例，整个应用共享一个实例 | 1 个 |
| `Scope.REQUEST` | 每个请求创建一个新实例 | 每请求 1 个 |
| `Scope.TRANSIENT` | 每次注入都创建新实例 | 每次注入 1 个 |

**注意**：`Scope.REQUEST` 会影响性能，因为每个请求都要重新构造实例链。

### (2) 动态值注入（配合 token）

```typescript
// 注册
providers: [
  {
    provide: 'JWT_SECRET',           // 自定义 token（字符串）
    useValue: 'my-secret-key',       // 注入的值
  },
]

// 使用
constructor(
  @Inject('JWT_SECRET') private secret: string,  // 用 @Inject 指定 token
) {}
```

## 7. 常见疑问

### Q1: 为什么 `Reflector` 我没在 providers 里写，也能注入？

因为它是 NestJS 内置的全局 provider，NestJS 启动时已经自动注册到 IoC 容器里了。类似的还有 `ConfigService`（在 ConfigModule 全局导入后）。

### Q2: 不加 `@Injectable()` 行不行？

技术上，写到 `providers` 里 NestJS 也能实例化它。但**强烈建议加**，因为：
- 语义清晰，一看就知道这玩意会被注入
- 配合 TypeScript 类型检查更友好
- 某些场景下（如使用 `forwardRef`）不加会出问题

### Q3: Controller 也需要 `@Injectable()` 吗？

通常**不需要**——`@Controller()` 装饰器已经隐含了 `@Injectable()` 的效果。但加了也不报错，只是冗余。

### Q4: `@Injectable()` 和 `@Inject()` 区别？

| 装饰器 | 作用 | 用在哪 |
|--------|------|--------|
| `@Injectable()` | 标记类"可被注入" | **类定义**上 |
| `@Inject()` | 指定注入哪个 token 的实例 | **构造函数参数**上 |

## 8. 一图总结

```
                     ┌─────────────────────────────┐
                     │  IoC 容器（依赖注入大字典）  │
                     │  ┌──────────────────────┐  │
                     │  │ "UserService" → 实例 │  │
                     │  │ "Reflector"  → 实例 │  │
                     │  │ "JwtAuthGuard" → ...│  │
                     │  └──────────────────────┘  │
                     └─────────────────────────────┘
                              ▲       ▲
                              │       │
              ┌───────────────┴───────┴────────────────┐
              │                                        │
     第一步：贴标签                          第二步：注册到容器
     ─────────────────                       ─────────────────
     @Injectable()                           @Module({
     export class UserService {                  providers: [UserService],
       constructor(private repo) {}             })
     }
```

## 9. 通俗总结

| 概念 | 通俗理解 |
|------|----------|
| **`@Injectable()` 做了什么** | 给类贴一个"我愿意被注入"的标签 |
| **`@Injectable()` 没做什么** | 没有注册到任何地方 |
| **真正的注册在哪做** | 在 `@Module()` 的 `providers` 里 |
| **注册到了哪里** | 注册到 NestJS 的 **IoC 容器**（依赖注入大字典） |
| **如何被注入** | NestJS 看构造函数参数，去 IoC 容器找对应实例传入 |
| **为什么这么设计** | 解耦：使用方不需要知道依赖怎么构造 |

> 一句话记住：**`@Injectable()` 是"贴标签"，`providers` 是"上户口"，IoC 容器是"户口本"——三者配合完成依赖注入。**
