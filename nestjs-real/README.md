# nestjs-real —— 原生 NestJS 组织逻辑(纯 JS 版)

**纯阅读学习项目,不需要 `npm install`,不用跑起来。**
`src/` 里的每个文件就是一份"源码逻辑教材",配合 `node_modules/@nestjs/core` 的真实源码(安装后可见)一起看,就能彻底明白 NestJS 是怎么组织起来的。

> `node_modules/`、`dist/` 是历史残留,可忽略或自行删除。

## 一、项目结构(9 个文件 = 全部教材)

```
src/
├── main.js                    入口:NestFactory.create → 全局拦截器 → listen
├── app.module.js              根模块:imports/controllers/providers 清单
├── app.controller.js          根控制器:接请求 → 转发给 service
├── app.service.js             根业务类:@Injectable 标签
├── users/
│   ├── users.module.js        子模块:独立的小盒子
│   ├── users.controller.js    子控制器:@Controller('users') 完整 REST
│   └── users.service.js       子业务类:模拟数据库
└── interceptors/
    ├── logging.interceptor.js 日志拦截器(前/后打印)
    ├── auth.interceptor.js    鉴权拦截器(不带 token 直接 401)
    └── timing.interceptor.js  计时拦截器(全局)
```

## 二、先看整体:一次启动,五个环节

```
bootstrap()
  │ NestFactory.create(AppModule)
  ▼
① 读元数据    @Module/@Injectable/@Controller/@Get
              都只是"给类贴标签"→ 写进 reflect-metadata
② 收集模块    DependenciesScanner.scan(AppModule)
              Container.addModule() 递归把 imports 全部捡进来
③ 实例化      InstanceLoader.createInstancesOfDependencies()
              Injector 反射构造函数参数 → 递归 new 出来
④ 注册路由    RouterExplorer 读 @Get(':id') 等元数据 → 挂到 express
⑤ 监听端口    app.listen(3000)
```

## 三、① 装饰器 = 贴标签,不干活

`@Module()` 源码(`@nestjs/common/decorators/modules/module.decorator.js`)做的事:

```javascript
export function Module(metadata) {
  return (target) => {
    Reflect.defineMetadata(MODULE_METADATA, metadata, target);
    // 就这一行：把 { imports, controllers, providers, exports } 存起来
  };
}
```

`@Injectable()`、`@Controller('users')`、`@Get(':id')` 同理——全是 `Reflect.defineMetadata`。
**装饰器执行完,框架什么都还没干**。真正组装是后面的容器扫描。看 `app.module.js`:

```javascript
@Module({
  imports: [UsersModule],      // 子树:挂子模块
  controllers: [AppController],// 谁接 HTTP 请求
  providers: [AppService],     // 谁能被注入
})
class AppModule {}
```

## 四、② 模块树怎么被"捡"起来

`Container.addModule()`(`@nestjs/core/injector/container.js`)真实逻辑:

```javascript
async addModule(metatype, scope) {
  const { type, token } = await this.moduleCompiler.compile(metatype); // 读 @Module 标签
  if (this.modules.has(token)) return;   // 已收集过就跳过(防重复/环)
  return this.setModule({ token, type }, scope);
}

async setModule({ token, type }, scope) {
  const moduleRef = new Module(type, this);   // 每个模块 → 一个 Module 实例
  this.modules.set(token, moduleRef);         // 注册到容器(全局唯一 Map)
  await this.addDynamicMetadata(...);          // 递归 imports
  return moduleRef;
}
```

`AppModule` 的 `imports: [UsersModule]` 被读到 → 递归 `addModule(UsersModule)` → ... 直到叶子。容器里最终长出一棵:

```
NestContainer
 └── ModulesContainer (Map)
      ├── AppModule    → Module 实例
      │    ├── _imports    Set { UsersModule }
      │    ├── _providers  Map { AppService → InstanceWrapper }
      │    └── _controllers Map { AppController → InstanceWrapper }
      └── UsersModule  → Module 实例
           ├── _providers  Map { UsersService → InstanceWrapper }
           └── _controllers Map { UsersController → InstanceWrapper }
```

每个 `Module` 就是 4 张表(`@nestjs/core/injector/module.js`):

```javascript
class Module {
  constructor(_metatype, container) {
    this._imports = new Set();      // 引用了哪些子模块
    this._providers = new Map();    // 谁能被注入(service 等)
    this._injectables = new Map();  // 增强器(拦截器/守卫/管道)
    this._controllers = new Map();  // 谁接 HTTP 请求
    this._exports = new Set();      // 对外开放哪些 provider
  }
}
```

## 五、③ 依赖注入:JS 版必须显式 `@Inject`(最值得看的差异)

### TS 版怎么注入?

```typescript
constructor(private readonly usersService: UsersService) {}
// 编译器 emitDecoratorMetadata 把参数类型写进 design:paramtypes
// 框架反射出来 → 查容器 → 注入
```

### JS 版怎么注入?(本项目)

```javascript
// users.controller.js
class UsersController {
  constructor(@Inject(UsersService) usersService) {
    this.usersService = usersService;
  }
}
```

**JS 没有类型元数据,必须用 `@Inject(token)` 显式声明**。这反而把 DI 的本质暴露得更清楚:

```
@Inject(UsersService)
   ↓ 装饰器把 token 写进 PARAMTYPES 元数据
框架反射出 [UsersService]
   ↓ 从 UsersModule._providers 找到对应 wrapper
没 new 过 → 递归 new UsersService(它若有依赖继续递归)
   ↓
实例缓存进 wrapper → 注入进 UsersController
```

核心源码 `resolveConstructorParams`(`@nestjs/core/injector/injector.js`):

```javascript
async resolveConstructorParams(wrapper, moduleRef, ...) {
  const [dependencies] = this.getClassDependencies(wrapper); // 反射构造参数
  const resolveParam = async (param, index) => {
    const paramWrapper = await this.resolveSingleParam(wrapper, param, ...);
    return paramWrapper.getInstanceByContextId(...)?.instance; // 拿到已 new 好的实例
  };
  const instances = await Promise.all(dependencies.map(resolveParam));
  isResolved && (await callback(instances)); // callback = 真正 new wrapper
}
```

默认 `Scope.DEFAULT` 下同个 provider 是**单例**,所有注入方拿同一份。

## 六、④ 路由:`@Get(':id')` 怎么变成 express 路由

`RouterExplorer`(`@nestjs/core/router/router-explorer.js`)在启动时扫描每个控制器:

```javascript
// 控制器的 @Controller('users') → 前缀 /users
extractRouterPath(metatype) {
  const path = Reflect.getMetadata(PATH_METADATA, metatype); // 读出 'users'
  return [addLeadingSlash(path)];                            // → '/users'
}

applyCallbackToRouter(router, routeDefinition, ...) {
  const { path, requestMethod, targetCallback, methodName } = routeDefinition;

  const routerMethodRef = this.routerMethodFactory
    .get(router, requestMethod)     // requestMethod=GET → express 的 router.get
    .bind(router);

  const proxy = this.createCallbackProxy(instance, targetCallback,
                                        methodName, moduleKey, requestMethod);
  // proxy 里把 controller 方法 + 守卫 + 管道 + 拦截器 串成洋葱

  paths.forEach(path => {
    routerMethodRef(path, proxy);   // 真正挂到 express：router.get('/users/:id', proxy)
  });
}
```

一次 `GET /api/users/2` 的完整旅程:

```
express 收到请求
  → router.get('/users/:id', proxy)
  → proxy 内部按顺序执行:
      guards?（守卫,不通过直接拒绝）
      pipes?（管道,参数转换/校验）
      InterceptorsConsumer.intercept()  ← ⑦ 拦截器洋葱
      → controller.findOne('2')
      → service.findOne(2)
      → 返回值经过拦截器 tap → 发回响应
```

## 七、⑦ 拦截器洋葱:真实源码只有 26 行

`interceptors-consumer.js`(`@nestjs/core/interceptors/interceptors-consumer.js`)完整逻辑:

```javascript
async intercept(interceptors, args, instance, callback, next, type) {
  if (isEmpty(interceptors)) {
    return next();                            // 没有拦截器,直接执行
  }
  const context = this.createContext(args, instance, callback);

  const nextFn = async (i = 0) => {
    if (i >= interceptors.length) {           // 走到最内层:真正调 controller
      return defer(() => this.transformDeferred(next));
    }
    const handler = {                         // 给当前拦截器的 "next"
      handle: () => defer(() => nextFn(i + 1)).pipe(mergeAll()),
    };
    return interceptors[i].intercept(context, handler); // 让拦截器自己决定
  };
  return defer(() => nextFn()).pipe(mergeAll());
}
```

拆开看就是**递归套娃**:

```
nextFn(0) → interceptor[0].intercept(ctx, { handle: () => nextFn(1) })
  nextFn(1) → interceptor[1].intercept(ctx, { handle: () => nextFn(2) })
    ...
      nextFn(n) → transformDeferred(next) → 真正执行 controller 方法
```

配合 `logging.interceptor.js`:

```javascript
intercept(context, next) {
  console.log('[日志-前] ...');        // 进洋葱:先执行
  return next.handle().pipe(
    tap((data) => console.log('[日志-后] ...')), // 出洋葱:业务返回后执行
  );
}
```

多层拦截器的执行顺序(全局 → 类级 → 方法级):

```
[计时] 前                ← TimingInterceptor(全局)
[日志-前] GET /api       ← LoggingInterceptor(类级)
   (业务执行 getHello)
[日志-后] 耗时 0ms       ← 出洋葱
[计时] getHello 耗时 0ms ← 出洋葱
```

`next.handle()` 返回的是 **Observable**(rxjs 流),不是 Promise——所以拦截器必须 `import { Observable } from 'rxjs'`。`mergeAll()` 把嵌套流打平,`defer` 保证惰性执行。

**"拦截"的本质**:不调用 `next.handle()` 后面就不执行。看 `auth.interceptor.js`:

```javascript
if (req.headers['authorization'] !== 'Bearer real-token') {
  throw new UnauthorizedException('未授权'); // 直接 401,业务根本不执行
}
return next.handle();  // 才放行
```

## 八、JS 版 vs TS 版(面试常问)

| 维度 | TS 版 | JS 版(本项目) |
|------|-------|---------------|
| 装饰器 | TS 原生支持 | Babel 编译(`babel.config.js`) |
| 依赖注入 | 自动:`design:paramtypes` 反射 | **必须显式 `@Inject(token)`** |
| 类型 | 强类型 | 无类型 |
| 本质 | 一样 | 一样 |

**核心结论**:无论 TS 还是 JS,框架的组织逻辑完全一致——装饰器贴标签 → 容器扫描收集模块树 → 反射/显式 token 注入 → 路由注册 → 洋葱拦截器。JS 版只是把 TS 编译器帮你做的事(`design:paramtypes`)变成了你必须自己写(`@Inject`)。

## 九、30 秒面试话术

> "NestJS 的组织核心是 **元数据驱动 + 容器**。@Module、@Injectable 这些装饰器只是把清单写进 reflect-metadata；启动时 DependenciesScanner 递归收集所有模块形成模块树；Injector 通过构造函数元数据完成依赖注入并缓存实例(JS 模式下用 @Inject 显式声明)；RouterExplorer 再把控制器方法挂到 express 路由上，执行链里用 rxjs 的 Observable 把 guards/pipes/interceptors 串成洋葱模型，最内层才真正调用业务方法。"
