# 什么是 NestJS 管道 (Pipe)

## 1. 通俗理解

**管道（Pipe）** 是 NestJS 中一种用于处理输入数据的工具。你可以把它想象成**数据流经的“加工厂”**或者**“安检站”**。

当客户端发送请求时，请求中的数据（比如 URL 参数、查询参数、请求体）会先经过管道的处理，然后才会到达 Controller 中的具体方法（Handler）。

## 2. 核心作用

管道主要有两个核心作用：

*   **数据转换 (Transformation)**
    *   **作用**：将输入的数据转换成你需要的格式或类型。
    *   **比喻**：就像你去银行办卡，你输入的可能是一串数字字符串 `"123456"`，但系统会通过“转换管道”把它转换成整数类型 `123456` 存储起来。

*   **数据验证 (Validation)**
    *   **作用**：检查输入的数据是否符合规则，如果不符合则直接报错，**阻止请求继续执行**。
    *   **比喻**：就像机场安检，你（请求数据）必须符合“行李重量不超过 20kg”、“液体不能超过 100ml”等规则，不符合就会被拦下来（返回错误），根本见不到后面的 Controller。

## 3. 关键特点

*   **单向处理**：管道只处理进入 Controller 方法之前的数据。它的执行顺序是在 **Guard（守卫）之后，Interceptor（拦截器）之前**。
*   **类型检查**：在开启 `ValidationPipe` 的情况下，可以利用 TypeScript 的类型和 `class-validator` 库进行强大的自动验证。
*   **可复用性**：可以将逻辑封装成一个独立的管道类，在多个地方重复使用，保持代码整洁。

## 4. 简单代码示例

下面是一个最简单的内置管道 `ParseIntPipe` 的例子：它用于验证并将 URL 中的 `id` 参数转换为整数。

```typescript
import { Controller, Get, ParseIntPipe, Param } from '@nestjs/common';

@Controller('users')
export class UsersController {
  
  @Get(':id')
  getUserById(@Param('id', ParseIntPipe) id: number) {
    // 1. 客户端请求: GET /users/123
    // 2. ParseIntPipe 会自动尝试把字符串 "123" 转成数字 123
    // 3. 如果客户端请求: GET /users/abc
    //    ParseIntPipe 会发现 "abc" 不能转成数字，直接抛出错误，不会执行下面的代码
    return { id: id }; 
  }
}
```

### 示例 2：使用 ValidationPipe 验证请求体（最常用场景）

实际开发中，我们经常需要验证客户端提交的 JSON 请求体是否符合规则。这时需要配合 **DTO（数据传输对象）** 和 `class-validator` 库一起使用。

**步骤 1：定义 DTO 并添加验证规则**

```typescript
// create-user.dto.ts
import { IsString, IsInt, MinLength, IsEmail } from 'class-validator';

export class CreateUserDto {
  @IsString()
  name: string;

  @IsInt()
  age: number;

  @MinLength(6, { message: '密码长度不能少于6位' })
  password: string;

  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;
}
```

**步骤 2：在 Controller 中绑定 ValidationPipe**

```typescript
import { Controller, Post, Body, ValidationPipe } from '@nestjs/common';
import { CreateUserDto } from './create-user.dto';

@Controller('users')
export class UsersController {

  @Post()
  createUser(@Body(new ValidationPipe()) user: CreateUserDto) {
    // 1. 客户端请求体: { "name": "Tom", "age": "abc", "password": "123", "email": "xx" }
    // 2. ValidationPipe 会逐个校验字段：
    //    - age 不是数字 -> 报错
    //    - password 长度不够 -> 报错 "密码长度不能少于6位"
    //    - email 格式不对 -> 报错 "邮箱格式不正确"
    // 3. 任何一个校验失败，都会直接返回 400 错误，不会执行下面的代码
    return { message: '创建成功', data: user };
  }
}
```

> **小贴士**：实际项目中通常会在 `main.ts` 中全局注册 `ValidationPipe`，这样所有 Controller 都自动生效，不用每个方法手动写。

### 示例 3：自定义管道 —— 将字符串参数统一转为大写

当内置管道满足不了需求时，可以自己实现一个管道。只需要实现 `PipeTransform` 接口即可。

**步骤 1：创建自定义管道类**

```typescript
// uppercase.pipe.ts
import { PipeTransform, Injectable, BadRequestException } from '@nestjs/common';

@Injectable()
export class UpperCasePipe implements PipeTransform {
  // value: 传入的参数值
  // metadata: 参数的元数据信息（类型、名称等）
  transform(value: any, metadata: any) {
    // 如果不是字符串类型，直接报错拦截
    if (typeof value !== 'string') {
      throw new BadRequestException('参数必须是字符串类型');
    }
    // 把字符串转换成大写后返回
    return value.toUpperCase();
  }
}
```

**步骤 2：在 Controller 中使用自定义管道**

```typescript
import { Controller, Get, Query } from '@nestjs/common';
import { UpperCasePipe } from './uppercase.pipe';

@Controller('search')
export class SearchController {

  @Get()
  search(@Query('keyword', UpperCasePipe) keyword: string) {
    // 1. 客户端请求: GET /search?keyword=hello
    // 2. UpperCasePipe 把 "hello" 转成 "HELLO"
    // 3. Controller 收到的 keyword 已经是 "HELLO"
    // 4. 如果请求: GET /search?keyword=123
    //    UpperCasePipe 发现不是字符串，直接抛出 400 错误
    return { keyword };
  }
}
```

> **对比**：示例 1 是 NestJS **内置的转换管道**；示例 2 是**内置的验证管道**；示例 3 是**完全自定义的管道**，可以同时做验证和转换。

## 5. 工作原理（通俗版）

### 🍔 用"餐厅点餐"来理解

想象你去餐厅吃饭，整个流程是这样的：

```
你（客户端） → 服务员（路由） → 质检员（管道） → 厨师（Controller）
   下单          接单            检查/加工          做菜
```

*   **你（客户端）**：发起请求，比如"我要一份宫保鸡丁"。
*   **服务员（路由 Router）**：把你的单子接住，确认要交给哪个厨师处理。
*   **质检员（管道 Pipe）**：在单子交给厨师之前，先检查一遍——菜名对不对？要不要加辣？把"微辣"统一改成"少辣"。
    *   如果发现"你要的菜菜单里没有"，**质检员直接把你拦下来**，根本不会到厨师那一步。
*   **厨师（Controller 方法）**：拿到已经**检查过、加工过**的订单，开始做菜。

> **核心结论**：管道就是在"服务员"和"厨师"中间多加的一道**质检+加工**工序。

### 🔄 执行流程图

当客户端发起一个请求时，NestJS 内部的执行顺序是这样的：

```
客户端请求
   │
   ▼
[1] 中间件 Middleware       ← 日志、CORS 等处理
   │
   ▼
[2] 守卫 Guard              ← 权限检查（你登录了吗？）
   │
   ▼
[3] 拦截器 Interceptor(前)  ← 请求前的预处理
   │
   ▼
[4] 管道 Pipe ⭐            ← 我们今天的主角！处理参数
   │
   ▼
[5] Controller 方法         ← 拿到处理好的参数，执行业务逻辑
   │
   ▼
[6] 拦截器 Interceptor(后)  ← 响应后的处理
   │
   ▼
返回响应给客户端
```

**为什么是这个顺序？**

*   **守卫在管道之前**：先确认"你有权限调用这个接口"，再处理参数。否则没权限的人传一堆参数，白费力气处理。
*   **管道在拦截器之后、Controller 之前**：参数必须先被清洗、验证，才能安全交给 Controller 使用。

### 🔧 管道的本质：一个有约定俗成方法的类

抛开所有花哨的概念，一个管道**本质上就是一个普通的类**，它**必须**有一个叫 `transform` 的方法：

```typescript
@Injectable()                          // 让它能被 NestJS 管理（依赖注入）
export class XxxPipe implements PipeTransform {
  
  transform(value: any, metadata: ArgumentMetadata) {
    //                 ↑                ↑
    //               传入的值        参数的描述信息
    //               比如 "123"      比如说"这是 query 参数, 名字叫 id"
    
    // 处理 value...
    
    return 处理后的值;  // ⭐ 必须返回一个值！这个值会传给 Controller
  }
}
```

**两个关键点**：

1.  **必须有返回值**：`transform` 方法 `return` 的东西，会**替代原始参数**传给 Controller。如果没 `return`，Controller 拿到的就是 `undefined`。
2.  **抛异常 = 拦截**：如果在 `transform` 里 `throw new BadRequestException()`，NestJS 会**立刻终止请求**，返回错误响应，Controller 根本不会执行。

### 📋 `metadata` 参数长什么样？

`transform(value, metadata)` 的第二个参数 `metadata` 包含了关于这个参数的信息，它有 4 个字段：

```typescript
interface ArgumentMetadata {
  type: 'body' | 'query' | 'param' | 'header' | 'custom';  // 参数从哪来
  metatype?: new (...args) => any;  // TypeScript 类型，比如 Number, CreateUserDto
  data?: string;                    // 装饰器里传的名字，比如 @Param('id') 里的 'id'
}
```

**举个具体例子**：

假设有这样一个接口：

```typescript
@Get(':id')
getOne(@Param('id', MyPipe) id: number) { ... }
```

那么 `MyPipe` 的 `transform` 收到的参数会是：

```typescript
transform("123", {
  type: 'param',        // 因为用的是 @Param
  metatype: Number,     // 因为声明的是 number 类型
  data: 'id'            // 因为 @Param('id') 传了 'id'
})
```

**有啥用？** 你可以根据这些信息**分别处理不同来源的参数**。比如同一个管道，对 query 参数宽松一点，对 body 参数严格一点。

### 💡 通俗总结

| 概念 | 通俗理解 |
|------|----------|
| **管道是什么** | 一道在请求到达 Controller 前的"质检+加工"工序 |
| **核心方法** | `transform(value, metadata)`，加工参数并返回 |
| **如何拦截请求** | 在 transform 里 `throw` 异常，请求就到此为止 |
| **如何转换数据** | 在 transform 里 `return` 处理后的新值 |
| **执行时机** | 守卫之后、Controller 之前 |
| **本质** | 一个实现了 `PipeTransform` 接口的普通类 |

> 一句话记住管道：**进 Controller 前的安检站，不合格就拦截，合格就加工后再放行。**

## 6. 拆解 `@Param('id', MyPipe) id: number` 这个写法

这一行看起来信息量很大，其实拆开看就 5 个部分：

```
@Param('id', MyPipe)  id : number
   ↑     ↑     ↑      ↑    ↑
   ①    ②    ③      ④    ⑤
```

| 编号 | 代码 | 作用 |
|------|------|------|
| ① | `@Param` | 参数装饰器，告诉 NestJS "我要从 URL 路径里取参数" |
| ② | `'id'` | 参数名，告诉 NestJS "取名字叫 id 的那个" |
| ③ | `MyPipe` | 管道，告诉 NestJS "取出来后用这个管道加工" |
| ④ | `id` | 变量名，加工后的值存到这里 |
| ⑤ | `number` | TypeScript 类型标注，告诉编译器是数字 |

### 📖 先看不带管道的版本（最基础）

```typescript
@Get(':id')
getUser(@Param('id') id: string) {
  //                       ↑ 注意是 string
  return { id };
}
```

这个最容易理解：从 URL 取 `id` 参数，存到变量 `id` 里。

**关键点**：URL 参数**天然都是字符串**！所以类型是 `string`。如果客户端请求 `/users/123`，那么 `id = "123"`（字符串，不是数字）。你想用它做数学运算或查数据库（要数字 ID）就很不方便。

### ➕ 加上管道之后

```typescript
@Get(':id')
getUser(@Param('id', ParseIntPipe) id: number) {
  //              ↑ 加了管道                ↑ 类型变成 number
  return { id };
}
```

对比基础版本，有两处变化：

1.  装饰器里**多了 `, ParseIntPipe`** —— 表示"取出来后用这个管道加工"
2.  类型从 `string` **变成了 `number`** —— 因为管道把它转成数字了

**执行流程**：

```
1. 客户端请求 /users/123
2. NestJS 从 URL 取出 "123"（字符串）
3. 交给 ParseIntPipe 加工 → 变成 123（数字）
4. 把 123 赋值给变量 id
5. 进入 Controller 方法体执行
```

### 🤔 为什么管道要写在装饰器里？

你可能会问：**为什么不单独写一行调用管道？** 比如：

```typescript
// ❌ 假想的写法（实际不这么写）
getUser(@Param('id') id: string) {
  const num = ParseIntPipe.run(id);  // 手动调用？
}
```

原因有两个：

**1. 声明式更简洁**

把"取参数 + 加工"这两件事**声明在一起**，NestJS 自动按顺序执行。如果手动调用，每个参数都要写一堆加工代码，Controller 会很乱。

**2. NestJS 要明确"管道作用在哪个参数上"**

NestJS 通过**位置**判断管道归属——管道写在哪个参数的装饰器里，就作用在哪个参数上。不写在装饰器里，NestJS 不知道它该处理谁。

```typescript
// 管道只对 id 生效，name 不受影响
getUser(
  @Param('id', ParseIntPipe) id: number,   // ✅ 被管道加工
  @Param('name') name: string,             // ❌ 不被加工
) { ... }
```

### 🎭 三种等价写法

NestJS 给了 3 种绑定管道的方式，效果一样，按场景选：

**写法 1：传类（最常用）**

```typescript
@Param('id', ParseIntPipe) id: number
```

NestJS 会自动帮你 `new ParseIntPipe()`，省事。

**写法 2：传实例（需要配置时用）**

```typescript
@Param('id', new ParseIntPipe({
  exceptionFactory: (error) => new BadRequestException('ID 必须是数字'),
})) id: number
```

当你想自定义错误信息或传入配置时，需要手动实例化。

**写法 3：用 `@UsePipes()` 装饰器（方法/类级别）**

```typescript
@UsePipes(ParseIntPipe)    // 作用于整个方法的所有参数
@Get(':id')
getUser(@Param('id') id: number) { ... }
```

适合**多个参数都要用同一个管道**的场景，避免重复写。

### 🎯 TypeScript 参数装饰器语法补充

其实 `@Param('id', MyPipe) id: number` 是 TypeScript 的**参数装饰器**语法。通用结构是：

```typescript
方法名(@装饰器(参数1, 参数2, ...) 变量名: 类型) { ... }
```

**底层原理**：`@Param('id', MyPipe)` 本质上是调用 `Param('id', MyPipe)` 这个函数，它返回一个装饰器函数，然后这个装饰器"贴"在 `id` 参数上。

可以这样理解：**装饰器是给参数贴的"标签"**，告诉 NestJS 这个参数从哪来、怎么加工。NestJS 在运行时读取这些标签，按标签的指示去处理参数。

### 💡 一句话总结

> `@Param('id', MyPipe) id: number` 拆开就是：**从 URL 取名叫 `id` 的参数 → 用 `MyPipe` 加工 → 存到变量 `id` 里 → 类型是 `number`**。

其中 `@Param` 和 `MyPipe` 是 NestJS 提供的能力，`id` 和 `number` 是 TypeScript 的语法，两者配合完成"取参 + 加工"两件事。
