/**
 * 全局配置加载函数
 *
 * 源码层面的角色：
 *  本文件被 app.module.ts 的 ConfigModule.forRoot({ load: [configuration] }) 引用
 *  NestFactory.create 扫描到 ConfigModule 时，会：
 *   1) 先调用 dotenv 读 .env，把键值对塞到 process.env 里
 *   2) 调用 configuration() 这个工厂函数，拿到返回的对象（下面那一大坨）
 *   3) 把这个对象注册成 ConfigModule 的内部配置
 *  之后应用里任何地方用 configService.get('database.host') 就会从这个对象里取
 *
 * 数据流向：.env → process.env → configuration() 加工 → ConfigModule → configService.get()
 *
 * 取法演示：
 *  configService.get('app.port')          // 3000（默认值）
 *  configService.get<number>('db.port')   // 3306（number 类型）
 *  configService.get('jwt', { infer: true }).secret  // 嵌套取（3.0+ 语法）
 */
export default () => ({
  // 应用服务本身的配置
  app: {
    // HTTP 监听端口
    //   读取顺序：.env 里的 APP_PORT → 没有则回退默认 '3000' → parseInt 转成数字 3000
    //   被谁用：main.ts 里的 const port = process.env.APP_PORT ?? 3000
    //            （注意：这里其实还有一条直读 process.env 的路径，建议以后改为 configService.get('app.port') 更统一）
    //   例：.env 里写 APP_PORT=4000 → 最终监听 4000 端口
    port: parseInt(process.env.APP_PORT ?? '3000', 10),
  },

  // MySQL 数据库连接配置
  //   被谁用：app.module.ts 里 TypeOrmModule.forRootAsync 的 useFactory(config) 里，
  //           通过 config.get('database.xxx') 逐个取，组装成 mysql2 连接池参数
  database: {
    // MySQL 主机地址
    //   例：.env 里写 DB_HOST=127.0.0.1 → 连接本机；生产环境写内网 MySQL 域名
    host: process.env.DB_HOST ?? 'localhost',
    // MySQL 端口，.env 里是字符串，所以 parseInt 成数字（TypeORM 连接要求 number）
    port: parseInt(process.env.DB_PORT ?? '3306', 10),
    // 数据库用户名
    //   例：.env DB_USERNAME=admin → 用 admin 账号登录 MySQL
    username: process.env.DB_USERNAME ?? 'root',
    // 数据库密码（线上强烈建议放 .env，不要写死默认值）
    password: process.env.DB_PASSWORD ?? '',
    // 要连接的数据库名
    //   例：.env DB_DATABASE=nestjs_demo → 连到 nestjs_demo 库
    //        如果库里没 user 表，synchronize=true 时会自动创建
    database: process.env.DB_DATABASE ?? 'nestjs_demo',
    // TypeORM 同步标志：是否在启动时自动对齐实体和表结构
    //   为什么用 === 'true'：.env 里的值都是字符串，读出来要么是 'true' 要么不是
    //   true  → 启动时自动 CREATE TABLE / ALTER TABLE（开发省事，会丢数据风险）
    //   false → 完全不动数据库结构（生产必备，配合 migrations）
    //   ⚠️ 坑：.env 里写 DB_SYNC=true 没问题，但千万别写 1 / yes / on，都会被解析成 false！
    synchronize: process.env.DB_SYNC === 'true',
  },

  // JWT 配置
  //   被谁用：auth.module.ts 里 JwtModule.registerAsync 的 useFactory(config)，
  //           用 configService.get('jwt.secret') / .expiresIn 传给 @nestjs/jwt 内部
  //           JwtStrategy 里也通过 config.get('jwt.secret') 取同样的 secret 做验签
  //           （签发和验签必须用同一个 secret，否则 token 会验不过）
  jwt: {
    // 签名密钥
    //   ⚠️ 生产必须换成随机长字符串（如 openssl rand -hex 32）
    //       用默认 'default-secret' 等于没加密，任何人都能伪造 token
    secret: process.env.JWT_SECRET ?? 'default-secret',
    // token 有效期
    //   支持写法：'7d'（7天）/'24h'（24小时）/'120s'（120秒）/ 60*60*24（秒数）
    //   例：.env JWT_EXPIRES_IN=2h → 登录 token 2 小时后过期，用户要重新登录
    expiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  },

  // Redis 连接配置
  //   被谁用：CaptchaService（生成验证码时，把 captchaId → 验证码文本存 Redis，设置 TTL）
  //           登录接口 AuthService.login 里也去 Redis 读对应 captchaId 的验证码做比对
  //           比对成功后删除 Redis key，防止验证码重复使用
  redis: {
    // Redis 主机地址
    //   例：.env REDIS_HOST=127.0.0.1 → 连本机 Redis
    host: process.env.REDIS_HOST ?? 'localhost',
    // Redis 端口，同样 parseInt 转 number
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  },
});
