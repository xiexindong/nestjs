# 什么是 RESTful API 接口

## 1. 一句话回答

> **RESTful API 是遵循 REST（Representational State Transfer，表述性状态转移）架构风格设计的 HTTP 接口。核心思想就两句：把一切业务数据都看成"资源"，用 URL 定位资源；用 HTTP 方法（GET / POST / PUT / PATCH / DELETE）表达对资源的操作。**

它和"普通接口"最大的区别：普通接口 URL 是**动词**（`/getUser`），RESTful 接口 URL 是**名词**（`/users`），操作交给 HTTP 方法表达。

## 2. 通俗理解：把服务器当成餐厅

REST 的世界里，所有东西都是"资源"，URL 是资源的"门牌号"，HTTP 方法是"动作"：

| 动作 | HTTP 方法 | 例子 | 餐厅类比 |
|------|-----------|------|----------|
| 查询 | `GET` | `GET /menu` | 看菜单（不改动任何东西） |
| 新增 | `POST` | `POST /dishes` | 下单（创建一份新菜） |
| 整体更新 | `PUT` | `PUT /dishes/5` | 整盘换掉（覆盖整道菜） |
| 部分更新 | `PATCH` | `PATCH /dishes/5` | 给这道菜加辣（只改一部分） |
| 删除 | `DELETE` | `DELETE /dishes/5` | 退掉这道菜 |

**关键区别**：同样的"菜"（资源 `/dishes/5`），用不同的"动词"（HTTP 方法）表达不同的意图——而不是为每个动作单独发明一个新名字（`/getDish`、`/addDish`、`/deleteDish`）。

## 3. REST 的六大约束（面试加分项）

REST 是 Roy Fielding 在 2000 年博士论文中提出的架构风格，有六大约束：

```
1. 客户端-服务端（Client-Server）   → 前后端分离，各司其职
2. 无状态（Stateless）              → 每个请求携带全部信息，服务端不保存会话
3. 可缓存（Cacheable）              → GET 天然支持 HTTP 缓存
4. 统一接口（Uniform Interface）    → 资源标识 + 方法 + 表现层，核心中的核心
5. 分层系统（Layered System）       → 网关、代理、负载均衡可随意插入
6. 按需代码（Code on Demand）       → 可选约束，前端可动态获取脚本
```

其中 **统一接口** 是最核心的一条，也是它和普通接口分道扬镳的地方。

## 4. RESTful 接口 vs 普通接口（传统 RPC 风格）

| 对比项 | 普通接口（RPC 风格） | RESTful 接口 |
|--------|---------------------|--------------|
| URL 形态 | **动词**：`/getUserById`、`/createUser`、`/deleteUser` | **名词（资源）**：`/users`、`/users/5` |
| 操作方式 | 每个动作一个 URL，基本全用 POST | 同一 URL + 不同 HTTP 方法（GET/POST/PUT/PATCH/DELETE） |
| 参数位置 | 多放 body / 自定义参数 | GET 用 query 参数，其余放 body，路径参数 `/users/:id` |
| 结果反馈 | 靠自定义 `code` 字段（如 `{code: 0, msg: "ok"}`） | 靠 HTTP 状态码（200/201/204/400/404/500） |
| 语义表达 | 接口名自己起，团队间不统一 | 方法 + 状态码自带语义，全局一致 |
| 缓存 | 基本没有 | GET 天然可缓存，性能好 |
| 幂等性 | 难以保证，重复调用易重复插入 | PUT/DELETE 幂等，重复调用结果一致 |
| 资源定位 | 一个资源一个 URL，改个动作就要新 URL | 同一资源永远同一 URL，动作靠方法切换 |

**举个具体例子**——同样的"用户管理"，两种风格对比：

```text
❌ 普通接口（RPC 风格）
   POST /getUserById
   POST /getUserByName
   POST /addUser
   POST /updateUser
   POST /deleteUser
   → 5 个动作 5 个 URL，请求全 POST，全靠参数区分

✅ RESTful 接口
   GET    /users/:id       查询用户
   GET    /users?name=xxx  按名字查询
   POST   /users           新增用户
   PUT    /users/:id       整体更新用户
   PATCH  /users/:id       部分更新用户
   DELETE /users/:id       删除用户
   → 1 个资源 /users，6 种操作，URL 全部收敛
```

## 5. 有什么好处

1. **URL 收敛、语义清晰**：URL 只描述"操作谁"，方法描述"干什么"，接口一眼看懂
2. **充分利用 HTTP 协议**：状态码、缓存、重定向、认证（Authorization）等都是现成语义，不用自己发明轮子
3. **可缓存性好**：GET 是安全的、幂等的，可以放心交给浏览器/CDN/代理缓存，显著提升性能
4. **无状态，易于扩展**：服务端不保存客户端会话，任何一台服务器都能处理任意请求，水平扩容无压力
5. **幂等性好，重试安全**：PUT/DELETE 幂等，网络超时后可以放心重试，不会产生脏数据
6. **跨平台跨语言**：基于标准 HTTP + JSON，任何语言、任何终端（Web/App/小程序）都能调用
7. **前后端协作顺畅**：接口风格统一，前后端只需约定资源和字段，不需要"接口名文档"满天飞

## 6. 解决了什么问题

| 痛点 | RESTful 的解法 |
|------|----------------|
| **URL 无限膨胀**：动作越多 URL 越多（getUserByName、getUserByEmail…） | 收敛为"资源 + 方法"，CRUD 就 5 个方法，新业务只是新资源 |
| **接口命名不统一**：删除有人写 deleteUser、有人写 delUser、有人写 removeUser | 统一为 `DELETE /users/:id`，无需命名规范约束 |
| **请求方法滥用**：增删改查全用 POST，网关没法做鉴权和缓存 | 方法即语义，网关可按 GET/POST 差异化处理（GET 可缓存、可只读） |
| **状态码不语义化**：一律 200 + 自定义 code，排查问题靠翻文档 | 直接用 404/400/409/500 表达语义，工具和监控直接可读 |
| **服务端有状态难扩展**：session 存在单机内存，扩容要处理会话同步 | 无状态设计，请求可分发到任意节点，天然支持水平扩展 |
| **前后端沟通成本高**：每个接口都要新文档 | 风格统一 + 可发现性，资源模型即文档 |

## 7. NestJS 中的体现（代码示例）

NestJS 天然支持 RESTful 风格，用装饰器把"资源 + 方法"对应起来：

```typescript
@Controller('users')            // 资源：/users
export class UserController {
  constructor(private userService: UserService) {}

  @Get()                        // 查询列表   GET /users
  findAll() { return this.userService.findAll(); }

  @Get(':id')                   // 查询单个   GET /users/:id
  findOne(@Param('id') id: string) { return this.userService.findOne(id); }

  @Post()                       // 新增       POST /users
  create(@Body() dto: CreateUserDto) { return this.userService.create(dto); }

  @Put(':id')                   // 整体更新   PUT /users/:id
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  @Delete(':id')                // 删除       DELETE /users/:id
  remove(@Param('id') id: string) { return this.userService.remove(id); }
}
```

对应关系：`@Controller('users')` 定义**资源**，`@Get/@Post/@Put/@Delete` 定义**动作**，路径参数 `:id` 定位**具体某个资源**。

## 8. 常见疑问

### Q1：GET 和 POST 都能传数据，为什么不统一用 POST？

因为语义不同：GET 是**只读、安全、可缓存、可幂等**的，URL 可分享可收藏；POST 是**非幂等**的（重复提交会重复创建）。把"查询"做成 GET，才能享受缓存、收藏、预加载等 HTTP 能力。

### Q2：查询用 GET 还是 POST？

- 简单查询、参数少 → 用 GET（可缓存，语义清晰）
- 参数复杂（长列表、多条件组合）、查询条件含敏感信息、路径超长 → 可妥协用 POST，但这是"性能/安全妥协"，不是 RESTful 推荐做法

### Q3：状态码用 HTTP 原生的，还是自定义 code？

推荐**两者结合**：HTTP 状态码表达"请求层面"的结果（2xx 成功、4xx 客户端错误、5xx 服务端错误），body 里的自定义 code 表达"业务层面"的结果（如 `{code: 1001, msg: "用户不存在"}`）。HTTP 状态码是给基础设施/监控看的，code 是给前端业务逻辑判断的。

### Q4：所有接口都必须 RESTful 吗？

不是。REST 适合**面向资源的 CRUD 业务**；而面向"动作/过程"的接口（如 `POST /pay/refund`、`POST /order/confirm`）用 RPC 风格反而更直观。实战中很多项目是"RESTful 为主 + RPC 补充"的混合风格。

### Q5：REST 是协议还是风格？

**风格（架构约束）**，不是协议。它基于 HTTP 协议，但只是指导你"怎么用 HTTP"，所以叫"RESTful（形容词，表示符合 REST 风格）"。

### Q6：前端怎么传值？怎么用 GET/POST/PUT/DELETE？

**传值位置由"动作语义"决定，方法由"动作"决定：**

| 请求 | 参数放哪 | 示例 |
|------|----------|------|
| GET 查 | 拼在 **URL**：路径参数 + query | `GET /users/5`、`GET /users?name=张` |
| POST 增 | 放 **body** | `POST /users`，body 带 `{name, age}` |
| PUT 整体改 | 路径参数(:id) + **body** | `PUT /users/5`，body 带完整数据 |
| PATCH 部分改 | 路径参数(:id) + **body** | `PATCH /users/5`，body 只带改的字段 |
| DELETE 删 | 路径参数(:id) 或 query | `DELETE /users/5` |

**前端写法（fetch）**：

```javascript
// GET —— 默认就是 GET，参数拼 URL
fetch('/users/5');                                  // 路径参数
fetch('/users?name=' + encodeURIComponent('张'));   // query 参数

// POST 新增 —— 数据放 body
fetch('/users', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: '张三', age: 18 }),
});

// PUT 整体更新 —— 路径定位 + body 传完整数据
fetch('/users/5', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: '张三', age: 19 }),
});

// PATCH 局部更新 —— body 只传要改的字段
fetch('/users/5', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ age: 19 }),
});

// DELETE 删除 —— URL 定位就够
fetch('/users/5', { method: 'DELETE' });
```

**前端写法（axios，更常用）**：

```javascript
axios.get('/users/5');                               // GET   路径参数
axios.get('/users', { params: { name: '张' } });     // GET   query
axios.post('/users', { name: '张三', age: 18 });     // POST  数据 body
axios.put('/users/5', { name: '张三', age: 19 });    // PUT   完整覆盖
axios.patch('/users/5', { age: 19 });                // PATCH 只改部分
axios.delete('/users/5');                            // DELETE
```

**三个易混点**：

1. "固定方法"不是随便写，由动作语义决定：新增→POST、查询→GET、整体更新→PUT、局部更新→PATCH、删除→DELETE
2. GET 不带 body（参数只能拼 URL）；POST/PUT/PATCH 的数据放 body；DELETE 一般靠 URL 定位
3. 前端 method 必须和后端装饰器一一对应：前端 `fetch('/users/5', { method: 'DELETE' })` ↔ 后端 `@Delete(':id')`。对不上会返回 **404 或 405**（Method Not Allowed）

**前后端方法对应关系速查表**：

| 动作 | 前端请求 | 后端 NestJS 装饰器 |
|------|----------|---------------------|
| 查询列表 | `GET /users` | `@Get()` |
| 查询单个 | `GET /users/5` | `@Get(':id')` |
| 新增 | `POST /users` | `@Post()` |
| 整体更新 | `PUT /users/5` | `@Put(':id')` |
| 部分更新 | `PATCH /users/5` | `@Patch(':id')` |
| 删除 | `DELETE /users/5` | `@Delete(':id')` |

> 前端写 `method` 时和后端路由装饰器**一一对应**，对不上就 404/405。

## 9. 一图总结

```
普通接口（RPC 风格）                         RESTful 接口
┌──────────────────────┐                   ┌──────────────────────┐
│ URL = 动词（动作）     │                   │ URL = 名词（资源）     │
│  /getUserById        │                   │  /users              │
│  /addUser            │                   │  /users/:id          │
│  /deleteUser         │    ── 区别 ──▶    │                      │
│ 全用 POST            │                   │ GET  查  POST  增     │
│ 自定义 code 反馈      │                   │ PUT  改  PATCH  改     │
│ 无缓存 无状态机       │                   │ DELETE 删             │
│                      │                   │ 状态码反馈  可缓存     │
└──────────────────────┘                   └──────────────────────┘
        │                                            │
        └────────────── 核心一句话 ─────────────────┘
        「URL 定资源，方法定动作，状态码定结果」
```

## 10. 通俗总结

| 概念 | 通俗理解 |
|------|----------|
| **RESTful API 是什么** | 遵循 REST 风格的 HTTP 接口：URL 是名词（资源），HTTP 方法是动词（动作） |
| **资源是什么** | 一切业务数据，如用户、订单、文章，用 URL 唯一标识 |
| **和普通接口的区别** | 普通接口 URL 是动词、一个动作一个 URL；RESTful 资源 + 方法组合，URL 收敛 |
| **最大的好处** | URL 统一、语义清晰、可缓存、无状态可扩展、幂等可重试 |
| **解决了什么问题** | URL 膨胀、命名混乱、方法滥用、状态码不语义化、有状态难扩容 |
| **本质** | 不是新协议，而是"如何优雅地使用 HTTP 协议"的一套约定 |

> 一句话记住：**RESTful API 就是把 HTTP 协议用对了——URL 定资源、方法定动作、状态码定结果，让接口像"查菜单 / 下单 / 退菜"一样自然。**
