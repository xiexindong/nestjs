# NestJS 依赖注入（DI）原理深度解析

> 核心三连问：① 什么是依赖注入？② NestJS 靠什么实现 DI？③ IoC 容器内部怎么工作？
> 本文从原理到代码，逐层拆解，最后手写一个简易 IoC 容器。

---

## 一、先搞懂三个概念：IoC、DI、IoC 容器

### 1.1 一个例子看懂「为什么需要 DI」

**传统写法（手动 new，高耦合）：**
```typescript
class UserController {
  // 控制器内部自己 new 依赖 → 强耦合，无法替换实现
  private userService = new UserService();
  private logger = new Logger();

  getUser(id: number) {
    this.logger.log(`查询用户 ${id}`);
    return this.userService.getUserById(id);
  }
}
```

**问题：**
- UserController 直接依赖 UserService 的具体实现，想换成 MockUserService 做测试？改源码。
- UserService 构造函数需要参数（如数据库连接）？UserController 也得知道怎么传。
- 依赖链一长，层层 new，根本维护不动。

### 1.2 DI 写法（容器帮你 new，解耦）

```typescript
class UserController {
  // 不自己 new，只声明「我需要 UserService」
  constructor(private userService: UserService) {}

  getUser(id: number) {
    return this.userService.getUserById(id);
  }
}
```

**谁负责 new？** → **IoC 容器**。容器在启动时扫描所有类，分析它们的依赖关系，按顺序自动实例化并注入。

### 1.3 三个术语的关系

| 术语 | 全称 | 含义 |
|------|------|------|
| **IoC** | Inversion of Control（控制反转） | 「创建对象的控制权」从代码内部**反转**给容器 |
| **DI** | Dependency Injection（依赖注入） | IoC 的**具体实现方式**：容器把依赖**注入**到需要的地方 |
| **IoC 容器** | — | 负责**注册、管理、实例化**所有对象的「大管家」 |

**关系：** IoC 是思想，DI 是手段，IoC 容器是实现这个思想的载体。

```
传统：  对象 A 自己 new 依赖 B      → A 控制 B 的创建
IoC：   容器创建 B，然后塞给 A      → 创建权「反转」给容器 = DI
```

---

## 二、NestJS DI 的实现基石：装饰器 + reflect-metadata

NestJS 的 DI 不是魔法，它依赖两个东西：
1. **TypeScript 装饰器**（`@Injectable()` 等）
2. **reflect-metadata 库**（往类上「贴标签」，记录元数据）

### 2.1 reflect-metadata 是什么？

`reflect-metadata` 是一个 polyfill 库，它允许你**在对象/属性上存储隐藏的元数据**（key-value 形式），运行时再读出来。

**核心 API：**
```typescript
import 'reflect-metadata';

// 写入元数据（在 target 对象上，用 key 存 value）
Reflect.defineMetadata('myKey', 'myValue', target);

// 读取元数据
Reflect.getMetadata('myKey', target);  // 'myValue'
```

**类比理解：** reflect-metadata 就像在类的「暗格」里塞小纸条，运行时再掏出来看。这个「暗格」不影响类的正常使用，但容器可以偷偷读取里面的信息。

### 2.2 `@Injectable()` 装饰器做了什么？

```typescript
// NestJS 源码简化版
function Injectable(): ClassDecorator {
  return (target) => {
    // 往类上「贴标签」：标记这个类可以被容器管理
    Reflect.defineMetadata('nest:injectable', true, target);
  };
}
```

**作用：** 纯粹打标记。容器启动时扫描所有类，看到带 `nest:injectable` 标记的就纳入管理。

### 2.3 关键：TypeScript 的 `emitDecoratorMetadata`

这是整个 DI 能工作的**最核心配置**。在 `tsconfig.json` 里：

```json
{
  "compilerOptions": {
    "emitDecoratorMetadata": true,   // ⭐ 关键！
    "experimentalDecorators": true
  }
}
```

**开启后会发生什么？** TypeScript 编译器在遇到**带装饰器的类**时，会自动往类和构造函数上写入三组元数据：

| 元数据 Key | 记录的内容 |
|-----------|-----------|
| `design:type` | 属性的类型 |
| `design:paramtypes` | 构造函数/方法的**参数类型数组** ← **DI 靠这个！** |
| `design:returntype` | 方法的返回值类型 |

**看编译前后的对比：**

```typescript
// 源码
@Injectable()
class UserController {
  constructor(private userService: UserService, private logger: Logger) {}
}
```

```javascript
// 编译后的 JS（开启 emitDecoratorMetadata）
var __metadata = (this && this.__metadata) || function (k, v) {
  if (typeof Reflect === "object" && typeof Reflect.metadata === "function")
    return Reflect.metadata(k, v);
};

// ⭐ 关键：TypeScript 自动把参数类型 [UserService, Logger] 写进元数据！
__decorate([
  __metadata("design:paramtypes", [UserService, Logger])
], UserController);
```

**这就是 DI 能工作的根：** 容器只要读取 `design:paramtypes`，就知道 UserController 需要 `[UserService, Logger]` 两个依赖。

### 2.4 手动验证元数据存在

```typescript
import 'reflect-metadata';

@Injectable()
class UserController {
  constructor(private userService: UserService, private logger: Logger) {}
}

// 读取构造函数参数类型
const paramTypes = Reflect.getMetadata('design:paramtypes', UserController);
console.log(paramTypes);
// 输出：[UserService, Logger]  ← 容器就是靠这个知道要注入什么
```

---

## 三、IoC 容器的工作流程（核心！）

### 3.1 容器做了哪几件事？

```
① 注册阶段：扫描所有 @Module，把 providers 注册到容器
       ↓
② 分析阶段：读取每个类的 design:paramtypes，构建依赖关系图
       ↓
③ 实例化阶段：按拓扑排序，从无依赖的开始 new，逐层向上注入
       ↓
④ 缓存阶段：实例化后缓存（单例），下次请求同一个实例
       ↓
⑤ 注入阶段：把实例塞给需要它的类的构造函数
```

### 3.2 用伪代码演示完整流程

假设有这个模块：
```typescript
@Module({
  controllers: [UserController],
  providers: [UserService, Logger],
})
class UserModule {}
```

**① 注册阶段** → 容器拿到三个类：`UserController`、`UserService`、`Logger`

**② 分析阶段** → 读取每个类的依赖：
```typescript
Reflect.getMetadata('design:paramtypes', UserController);  // [UserService, Logger]
Reflect.getMetadata('design:paramtypes', UserService);     // [] 无依赖
Reflect.getMetadata('design:paramtypes', Logger);          // [] 无依赖
```

得到依赖图：
```
UserController 依赖 [UserService, Logger]
UserService     依赖 []
Logger          依赖 []
```

**③ 实例化阶段** → 按拓扑排序（先 new 没有依赖的）：
```
第 1 步：new Logger()            → loggerInstance
第 2 步：new UserService()       → userServiceInstance
第 3 步：new UserController(userServiceInstance, loggerInstance)
```

**④ 缓存 + ⑤ 注入** → 三个实例都缓存起来，后续谁要都给同一个。

### 3.3 循环依赖为什么报错？

假设 A 依赖 B，B 又依赖 A：
```
A 依赖 [B]
B 依赖 [A]
```

容器想 new A，发现需要 B；想 new B，发现需要 A……死循环。
→ NestJS 报错：`Nest can't resolve dependencies of A`。

**解决：** `forwardRef(() => B)` 延迟解析，先 new 出来再回头注入。

---

## 四、手写一个简易 IoC 容器（理解原理的最佳方式）

60 行代码实现 NestJS DI 的核心逻辑：

```typescript
import 'reflect-metadata';

// ============ 1. 装饰器：打标记 ============
function Injectable(): ClassDecorator {
  return (target) => {
    Reflect.defineMetadata('injectable', true, target);
  };
}

// ============ 2. IoC 容器 ============
class IoCContainer {
  // 实例缓存池（实现单例）
  private instances = new Map<any, any>();
  // 类注册表
  private registry = new Set<any>();

  // 注册一个类
  register(target: any) {
    this.registry.add(target);
  }

  // 解析并返回实例（核心方法）
  resolve<T>(target: any): T {
    // ① 如果已经实例化过，直接返回缓存（单例）
    if (this.instances.has(target)) {
      return this.instances.get(target);
    }

    // ② 读取构造函数的参数类型（靠 design:paramtypes 元数据）
    const paramTypes: any[] =
      Reflect.getMetadata('design:paramtypes', target) || [];

    // ③ 递归解析每个参数依赖
    const args = paramTypes.map((paramType) => {
      if (!this.registry.has(paramType)) {
        throw new Error(`${paramType.name} 未注册到容器`);
      }
      return this.resolve(paramType);  // 递归！
    });

    // ④ 实例化目标类，把依赖作为参数传入
    const instance = new target(...args);

    // ⑤ 缓存实例
    this.instances.set(target, instance);

    return instance;
  }
}

// ============ 3. 使用示例 ============
@Injectable()
class Logger {
  log(msg: string) {
    console.log(`[LOG] ${msg}`);
  }
}

@Injectable()
class UserService {
  // 构造函数声明依赖 → 容器会自动注入 Logger 实例
  constructor(private logger: Logger) {}

  getUser(id: number) {
    this.logger.log(`查询用户 ${id}`);
    return { id, name: '张三' };
  }
}

@Injectable()
class UserController {
  // 构造函数声明依赖 → 容器递归解析：UserController 需要 UserService，UserService 又需要 Logger
  constructor(private userService: UserService) {}

  handleGetUser(id: number) {
    return this.userService.getUser(id);
  }
}

// ============ 4. 启动容器 ============
const container = new IoCContainer();
container.register(Logger);
container.register(UserService);
container.register(UserController);

// 容器自动完成所有依赖的实例化和注入
const controller = container.resolve(UserController);
console.log(controller.handleGetUser(1));
// 输出：
// [LOG] 查询用户 1
// { id: 1, name: '张三' }
```

**运行这段代码的前提：** `tsconfig.json` 开启 `emitDecoratorMetadata: true`。

**这段代码揭示了 NestJS DI 的本质：**
1. `@Injectable()` 只是打标记
2. `Reflect.getMetadata('design:paramtypes', target)` 读取依赖类型
3. 递归 resolve 实现依赖链的自动解析
4. `Map` 缓存实现单例

NestJS 的容器比这复杂得多（支持 useValue/useFactory/useExisting、Scope、forwardRef、模块隔离等），但**核心原理就是这 60 行**。

---

## 五、Provider 的四种注册方式详解

NestJS 容器支持四种 Provider，对应不同实例化策略：

### 5.1 useClass（默认，最常用）

```typescript
@Module({
  providers: [
    { provide: UserService, useClass: UserService },
    // 简写等价于：providers: [UserService]
  ],
})
```

**原理：** 容器调用 `new UserService(...deps)` 创建实例。

**进阶用法 - 接口绑定（便于替换实现）：**
```typescript
// 生产环境
{ provide: 'IUserService', useClass: UserService }
// 测试环境换成 Mock
{ provide: 'IUserService', useClass: MockUserService }
```

### 5.2 useValue（注入常量）

```typescript
@Module({
  providers: [
    { provide: 'API_KEY', useValue: 'sk-123456' },
    { provide: 'CONFIG', useValue: { port: 3000, debug: true } },
  ],
})
// 使用
@Injectable()
class SomeService {
  constructor(@Inject('API_KEY') private apiKey: string) {}
}
```

**原理：** 容器直接返回 `useValue` 的值，不 new。

### 5.3 useFactory（动态创建）

```typescript
@Module({
  providers: [
    {
      provide: 'DB_CONNECTION',
      useFactory: async (configService: ConfigService) => {
        // 工厂函数可以异步
        const conn = await createConnection(configService.dbConfig);
        return conn;
      },
      inject: [ConfigService],  // ⭐ 声明工厂函数的依赖
    },
  ],
})
```

**原理：** 容器先解析 `inject` 数组里的依赖，把它们作为参数传给工厂函数，函数返回值就是实例。

### 5.4 useExisting（别名）

```typescript
@Module({
  providers: [
    UserService,
    { provide: 'UserServiceAlias', useExisting: UserService },
  ],
})
```

**原理：** `UserServiceAlias` 和 `UserService` 指向**同一个实例**，只是两个 Token。

### 5.2 四种方式对比

| 方式 | 实例化方式 | 典型场景 |
|------|----------|----------|
| `useClass` | `new Class(...deps)` | 常规 Service |
| `useValue` | 直接返回值 | 配置、常量、第三方实例 |
| `useFactory` | 调用工厂函数 | 异步初始化、依赖其他 Provider |
| `useExisting` | 返回已有实例 | 别名、Token 映射 |

---

## 六、三种注入方式

### 6.1 构造函数注入（推荐）

```typescript
@Injectable()
class UserController {
  constructor(
    private userService: UserService,
    @Inject('API_KEY') private apiKey: string,  // 字符串 Token 用 @Inject
  ) {}
}
```

**优点：** 依赖不可变（readonly）、启动时就能发现缺失依赖、便于测试。

### 6.2 属性注入

```typescript
@Injectable()
class UserController {
  @Inject()
  private userService: UserService;
}
```

**缺点：** 依赖可变、可能 undefined、不推荐。

### 6.3 Token 注入

```typescript
// 当 Provider 是 useValue/useFactory 注册的，Token 是字符串/Symbol
@Injectable()
class SomeService {
  constructor(@Inject('CONFIG') private config: any) {}
}
```

---

## 七、Scope（注入范围）

| Scope | 实例化时机 | 实例数量 | 典型场景 |
|-------|----------|---------|---------|
| `SINGLETON`（默认） | 应用启动 | 全局 1 个 | 大多数 Service |
| `REQUEST` | 每次请求 | 每请求 1 个 | 需要隔离请求上下文（如租户） |
| `TRANSIENT` | 每次注入 | 每注入点 1 个 | 完全独立的状态 |

```typescript
@Injectable({ scope: Scope.REQUEST })
export class RequestContextService {}
```

**⚠️ 坑点：** REQUEST scope 的 Service 会**向上冒泡**——注入它的 Service 也会变成 REQUEST scope，影响性能。慎用。

---

## 八、完整原理链路总结

```
开发阶段
  ├── 写 @Injectable() 装饰器                    → 标记可注入
  ├── 构造函数声明依赖：constructor(a: A, b: B)
  └── tsconfig 开启 emitDecoratorMetadata: true  → 编译时写入类型元数据

编译阶段（TypeScript 编译器）
  └── 自动在构造函数上写入 Reflect.metadata('design:paramtypes', [A, B])

启动阶段（NestJS）
  ├── 扫描所有 @Module
  ├── 把 providers/exports 注册到 IoC 容器
  ├── 读取每个类的 design:paramtypes 元数据      → 构建依赖图
  ├── 拓扑排序，从无依赖的开始实例化
  ├── 递归 resolve：new A() → new B(a) → new C(b)
  └── 缓存实例到 Map（单例）

运行阶段
  └── 请求到来时，Controller 已经由容器实例化好，依赖已注入，直接处理请求
```

---

## 九、面试速答模板

### Q1：NestJS 的依赖注入是怎么实现的？

答：
NestJS 的 DI 基于 **TypeScript 装饰器 + reflect-metadata 库**实现。
1. `@Injectable()` 装饰器给类打上「可注入」标记
2. `tsconfig` 开启 `emitDecoratorMetadata` 后，编译器会自动把构造函数的参数类型写入元数据 `design:paramtypes`
3. IoC 容器启动时扫描所有 `@Module`，读取每个类的 `design:paramtypes` 元数据，构建依赖关系图
4. 按拓扑排序递归实例化：先 new 没有依赖的，再 new 依赖它们的，把实例作为参数传入构造函数
5. 实例缓存到 Map 实现单例

### Q2：reflect-metadata 在 DI 中起什么作用？

答：
reflect-metadata 提供了在对象上**存储和读取隐藏元数据**的能力。
TypeScript 编译器开启 `emitDecoratorMetadata` 后，会自动用 `Reflect.metadata` 把三组类型信息写入元数据：
- `design:type`：属性类型
- `design:paramtypes`：构造函数/方法参数类型 ← **DI 核心靠这个**
- `design:returntype`：返回值类型

IoC 容器通过 `Reflect.getMetadata('design:paramtypes', TargetClass)` 读取类需要哪些依赖，从而知道该注入什么。

### Q3：IoC 容器内部的工作流程？

答：
1. **注册**：扫描 `@Module` 的 providers，把类注册到容器
2. **分析**：读取每个类的 `design:paramtypes`，构建依赖图
3. **实例化**：拓扑排序，从无依赖的类开始 `new`，递归向上注入
4. **缓存**：实例化后存入 Map，实现单例
5. **注入**：把缓存实例作为构造函数参数传给需要它的类

核心就是：**注册 → 读元数据 → 递归实例化 → 缓存**。

### Q4：为什么循环依赖会报错？

答：
容器实例化 A 时发现需要 B，去实例化 B 又发现需要 A，形成无限递归。
解决方式是用 `forwardRef(() => B)` 延迟解析：先创建实例，再回头注入依赖。
但更好的做法是**重构**，把公共依赖抽到第三个 Service，从根本上消除循环。
