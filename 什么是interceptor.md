# 什么是 NestJS 拦截器 (Interceptor)

## 1. 通俗理解

**拦截器（Interceptor）** 是 NestJS 中一种"AOP（面向切面）"工具。你可以把它想象成**餐厅里的"包厢专属服务员"**。

当请求到达 Controller 方法前后，拦截器都会介入一次：

```
请求来了 → [拦截器(前)] → Controller 方法 → [拦截器(后)] → 响应返回
              上单前确认      厨师做菜          上菜前摆盘
```

*   **下单前**：服务员先确认一下需求（比如"是否需要发票""几人份"）——这是**方法执行前**的逻辑。
*   **上菜前**：服务员检查一下菜品，摆盘、加装饰，再端给客人——这是**方法执行后**的逻辑。

> **核心特点**：拦截器是**前后都能管**的，这是它和管道最大的区别（管道只能管"前"，管不了"后"）。

## 2. 核心作用

拦截器主要有 4 个用途：

### (1) 在方法执行前后绑定额外逻辑
比如：记录每个接口的耗时日志（请求前记录开始时间，请求后计算耗时）。

### (2) 转换函数返回的结果
比如：Controller 返回的是原始数据 `{ id: 1, name: "Tom" }`，拦截器可以包装成统一格式：

```json
{ "code": 200, "message": "success", "data": { "id": 1, "name": "Tom" } }
```

### (3) 转换函数抛出的异常
比如：把 Controller 抛出的数据库异常统一转换成自定义的业务错误码。

### (4) 扩展基础函数行为
比如：给所有接口加上**缓存**、**超时控制**、**重试机制**。

## 3. 关键特点

*   **前后双杀**：既能拦截"进"的请求，也能拦截"出"的响应。
*   **基于 RxJS**：用 Observable（可观察对象）处理响应流，可以链式操作。
*   **执行顺序**：在 **Guard（守卫）之后，Pipe（管道）之前**执行。
*   **可全局/局部使用**：可以在单个方法上用，也可以注册成全局拦截器。
*   **本质是类**：实现 `NestInterceptor` 接口，核心方法叫 `intercept`。

## 4. 简单代码示例

### 示例 1：日志拦截器（最经典场景）

记录每个接口的请求耗时，不管 Controller 是什么，都能自动记录。

```typescript
// logging.interceptor.ts
import {
  Injectable, NestInterceptor, ExecutionContext, CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // ① 请求进来时（Controller 执行前）
    const now = Date.now();
    console.log('📢 请求来了，准备交给 Controller...');

    // ② next.handle() 表示"放行"，让请求继续走
    //    它返回的是一个 Observable，表示"未来 Controller 会产生响应"
    return next.handle().pipe(
      // ③ tap 会在响应返回时触发，但不会修改响应内容
      tap(() => {
        console.log(`✅ 请求处理完毕，耗时: ${Date.now() - now}ms`);
      }),
    );
  }
}
```

**使用方式**：

```typescript
import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { LoggingInterceptor } from './logging.interceptor';

@Controller('users')
@UseInterceptors(LoggingInterceptor)  // 整个 Controller 都生效
export class UsersController {
  @Get(':id')
  getUser() {
    return { id: 1, name: 'Tom' };
  }
}
```

**输出**：

```
📢 请求来了，准备交给 Controller...
✅ 请求处理完毕，耗时: 12ms
```

### 示例 2：响应格式化拦截器（实际开发最常用）

把所有 Controller 的返回值统一包装成 `{ code, message, data }` 格式，前端就不用每个接口都处理了。

```typescript
// transform.interceptor.ts
import {
  Injectable, NestInterceptor, ExecutionContext, CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      // map 会"改写"响应内容
      map((data) => ({
        code: 200,
        message: 'success',
        data,                        // 把 Controller 返回的原数据塞进 data 字段
      })),
    );
  }
}
```

**效果**：

```typescript
// Controller 里这样写
@Get()
getUser() {
  return { id: 1, name: 'Tom' };   // 原本直接返回这个
}

// 但前端实际收到的是
{
  "code": 200,
  "message": "success",
  "data": { "id": 1, "name": "Tom" }
}
```

### 示例 3：超时拦截器

防止某个接口卡死太久，超过 3 秒就自动返回超时错误。

```typescript
// timeout.interceptor.ts
import {
  Injectable, NestInterceptor, ExecutionContext, CallHandler,
  RequestTimeoutException,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { timeout, catchError } from 'rxjs/operators';

@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      timeout(3000),                          // 3 秒没响应就触发错误
      catchError((err) => {
        if (err.name === 'TimeoutError') {
          // 把内部超时错误转成友好的业务错误
          return throwError(() => new RequestTimeoutException('请求超时，请稍后重试'));
        }
        return throwError(() => err);
      }),
    );
  }
}
```

## 5. 工作原理（通俗版）

### 🛎️ 用"包厢服务员"理解

拦截器就像包厢里专属的服务员，**全流程都跟着**：

```
客人点单 → 服务员(前) → 厨师做菜 → 服务员(后) → 菜端上桌
            确认需求              摆盘装饰
```

*   **下单前**（请求拦截）：服务员确认一下"几人份""要不要辣"。
*   **下单后**（响应拦截）：菜做好后，服务员摆盘、装饰，再端出去。

### 🔄 执行流程图（拦截器的位置）

```
客户端请求
   │
   ▼
[1] 中间件 Middleware       ← 日志、CORS
   │
   ▼
[2] 守卫 Guard              ← 权限检查
   │
   ▼
[3] 拦截器 Interceptor(前) ⭐ ← 请求前的逻辑（记录开始时间）
   │
   ▼
[4] 管道 Pipe               ← 参数校验/转换
   │
   ▼
[5] Controller 方法         ← 执行业务逻辑
   │
   ▼
[6] 拦截器 Interceptor(后) ⭐ ← 响应后的逻辑（格式化、计算耗时）
   │
   ▼
[7] 异常过滤器 Exception Filter  ← 如果有错误，这里兜底
   │
   ▼
返回响应给客户端
```

**关键**：拦截器在请求流程中**出现两次**——一次在 Controller 前，一次在 Controller 后。所以它能"前后夹击"。

### 🔧 拦截器的本质：一个类 + `intercept` 方法

抛开所有概念，一个拦截器**本质上就是一个类**，必须实现 `intercept` 方法：

```typescript
@Injectable()
export class XxxInterceptor implements NestInterceptor {
  
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    //          ↑                          ↑
    //       执行上下文                 下一步处理器
    //       (拿到请求、响应对象)       (调用它会执行 Controller)
    
    // ① 请求前的逻辑（在 next.handle() 之前）
    console.log('Controller 即将执行...');
    
    // ② next.handle() = 放行！让 Controller 执行
    //    返回的是 Observable，代表"未来 Controller 的响应"
    return next.handle().pipe(
      // ③ 响应后的逻辑（用 RxJS 操作符处理）
      tap(data => console.log('Controller 执行完毕')),
      map(data => /* 改写响应 */),
    );
  }
}
```

**三个关键点**：

1.  **`next.handle()` 是分水岭**：它**之前**的代码 = 请求前逻辑，它**之后**(在 `pipe` 里)的代码 = 响应后逻辑。
2.  **必须返回 Observable**：不能直接 `return data`，要返回 `next.handle().pipe(...)`。
3.  **不调 `next.handle()` = 拦截请求**：如果你不调用它，Controller 根本不会执行——这其实就是拦截器叫"拦截"的原因。

### 📋 `intercept` 的两个参数详解

#### 参数 1：`context`（执行上下文）

它是个"百宝箱"，能拿到请求和响应的任何信息：

```typescript
const ctx = context.switchToHttp();     // 切到 HTTP 上下文
const request = ctx.getRequest<Request>();   // 拿到 Express 的 Request 对象
const response = ctx.getResponse<Response>(); // 拿到 Express 的 Response 对象

console.log(request.url);       // '/users/123'
console.log(request.method);    // 'GET'
```

#### 参数 2：`next`（下一个处理器）

调用 `next.handle()` 表示"放行"，让请求继续往下走（去执行 Controller）。它返回一个 **Observable**，是 RxJS 的概念。

> **小白理解 Observable**：可以当成"Promise 的升级版"。Promise 只能产生一次结果，Observable 可以产生多次（虽然 HTTP 场景下通常也是一次）。

### 🧩 RxJS 常用操作符速查

拦截器最常用的几个 RxJS 操作符：

| 操作符 | 作用 | 类比 |
|--------|------|------|
| `tap(data => ...)` | 偷看响应，但不修改 | 看一眼菜，不动它 |
| `map(data => ...)` | 改写响应内容 | 给菜加装饰再端出去 |
| `catchError(err => ...)` | 捕获错误并替换 | 菜做坏了，换一道 |
| `timeout(3000)` | 设置超时时间 | 3秒没上菜就报警 |
| `retry(3)` | 失败自动重试 | 菜做坏了，重做 3 次 |

### 💡 通俗总结

| 概念 | 通俗理解 |
|------|----------|
| **拦截器是什么** | 包厢服务员，前后都管 |
| **核心方法** | `intercept(context, next)` |
| **请求前逻辑** | `next.handle()` 之前写的代码 |
| **响应后逻辑** | `next.handle().pipe(...)` 里写的代码 |
| **如何拦截请求** | 不调用 `next.handle()`，Controller 就不会执行 |
| **如何改写响应** | 用 `map` 操作符处理 Observable |
| **执行时机** | 守卫之后、管道之前（请求侧）；Controller 之后（响应侧） |
| **本质** | 一个实现了 `NestInterceptor` 接口的普通类 |

> 一句话记住拦截器：**Controller 前后都插一脚的"服务员"，能看、能改、能拦，全靠 `next.handle()` 这道分水岭。**

## 6. 与管道（Pipe）的对比

| 维度 | 管道 Pipe | 拦截器 Interceptor |
|------|-----------|---------------------|
| **作用范围** | 只处理参数 | 处理整个请求/响应 |
| **能否改响应** | ❌ 不能 | ✅ 可以 |
| **能否记日志** | ❌ 不合适 | ✅ 经典场景 |
| **执行时机** | Controller 前 | Controller 前 + 后 |
| **核心方法** | `transform(value, metadata)` | `intercept(context, next)` |
| **是否依赖 RxJS** | ❌ 不依赖 | ✅ 依赖 |
| **典型用途** | 参数校验、类型转换 | 日志、响应格式化、缓存、超时 |

**选型建议**：

*   要校验/转换参数 → 用 **Pipe**
*   要改写响应格式、记录耗时、加缓存 → 用 **Interceptor**
*   要在 Controller 执行前后都做事 → 用 **Interceptor**
