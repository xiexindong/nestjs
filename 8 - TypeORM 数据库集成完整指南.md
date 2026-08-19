# NestJS + TypeORM 数据库集成完整指南

> 本文演示 Entity 定义、Repository 模式、关系映射、迁移（Migration）、事务、QueryBuilder 等全链路用法。
> 示例用 SQLite（零配置开箱即用），切换 MySQL/PostgreSQL 只需改配置。

---

## 一、TypeORM 核心概念

| 概念 | 说明 |
|------|------|
| **Entity** | 用 `@Entity()` 装饰的类，对应数据库的一张表 |
| **Column** | 用 `@Column()` 装饰的属性，对应表的字段 |
| **Repository** | 类似 DAO，封装对某张表的增删改查操作 |
| **EntityManager** | 统一管理所有 Repository，可跨表操作和事务 |
| **Migration** | 数据库结构变更的版本控制，可回滚 |
| **QueryBuilder** | 链式 API 构建复杂 SQL，处理 JOIN/分组/子查询 |

**两种使用模式：**

| 模式 | 特点 | 适用场景 |
|------|------|---------|
| **Repository 模式**（推荐） | 注入 Repository，通过它操作 | NestJS 标准，职责清晰，易测试 |
| **Active Record 模式** | Entity 继承 BaseEntity，直接 `user.save()` | 简单项目，快速开发 |

---

## 二、依赖安装

```bash
# TypeORM 核心 + NestJS 集成
npm install @nestjs/typeorm typeorm

# 数据库驱动（按需选择一个）
npm install sqlite3        # SQLite（演示用，零配置）
# npm install mysql2       # MySQL
# npm install pg           # PostgreSQL
```

---

## 三、数据库连接配置

### 3.1 方式一：forRoot（同步配置，简单项目）

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './modules/user/entities/user.entity';
import { Post } from './modules/post/entities/post.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'db.sqlite',          // SQLite 文件路径
      entities: [User, Post],         // 注册所有 Entity
      synchronize: true,              // ⚠️ 自动同步表结构（仅开发环境！）
    }),
  ],
})
export class AppModule {}
```

### 3.2 方式二：forRootAsync（异步配置，生产推荐）

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get('DB_HOST', 'localhost'),
        port: config.get<number>('DB_PORT', 3306),
        username: config.get('DB_USER', 'root'),
        password: config.get('DB_PASS', ''),
        database: config.get('DB_NAME', 'test'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],  // 自动扫描
        synchronize: config.get('NODE_ENV') !== 'production',  // 生产关闭
        logging: config.get('NODE_ENV') !== 'production',       // 打印 SQL
      }),
    }),
  ],
})
export class AppModule {}
```

### 3.3 forFeature（在子模块中注册 Entity）

```typescript
// modules/user/user.module.ts
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User])],  // ⭐ 注册 User Repository
  providers: [UserService],
})
export class UserModule {}
```

**forRoot vs forFeature：**
- `forRoot`：全局只调一次，配置数据库连接
- `forFeature`：每个业务模块调，注册本模块用到的 Entity，让 Repository 可注入

---

## 四、Entity 定义详解

### 4.1 基础 Entity

```typescript
// modules/user/entities/user.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')  // 表名 'users'，不写则用类名小写
export class User {
  @PrimaryGeneratedColumn()          // 自增主键
  id: number;

  @Column({ unique: true })          // 唯一约束
  username: string;

  @Column({ select: false })         // 查询时不返回（密码字段）
  password: string;

  @Column({ nullable: true })        // 可为空
  avatar: string;

  @Column({ default: 'user' })       // 默认值
  role: string;

  @Column({ type: 'int', default: 0 })
  age: number;

  @CreateDateColumn()                // 自动生成创建时间
  createdAt: Date;

  @UpdateDateColumn()                // 自动更新修改时间
  updatedAt: Date;
}
```

### 4.2 主键生成策略

```typescript
// ① 自增主键（最常用）
@PrimaryGeneratedColumn()
id: number;

// ② UUID 主键
@PrimaryGeneratedColumn('uuid')
id: string;

// ③ 自定义列名
@PrimaryGeneratedColumn({ name: 'user_id' })
id: number;
```

### 4.3 列类型映射

```typescript
@Column({ type: 'varchar', length: 100 })   // 字符串
@Column({ type: 'text' })                    // 长文本
@Column({ type: 'int' })                     // 整数
@Column({ type: 'decimal', precision: 10, scale: 2 })  // 金额
@Column({ type: 'boolean', default: false }) // 布尔
@Column({ type: 'datetime' })                // 日期时间
@Column({ type: 'json' })                    // JSON（MySQL）
@Column({ type: 'simple-array' })            // 数组（存成逗号分隔字符串）
@Column({ type: 'simple-json' })             // 简单 JSON 对象
```

---

## 五、关系映射（核心难点）

### 5.1 一对一（OneToOne）

**场景：** 用户 ↔ 用户详情

```typescript
// user.entity.ts
import { OneToOne, JoinColumn } from 'typeorm';
import { UserDetail } from './user-detail.entity';

@Entity()
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => UserDetail, (detail) => detail.user, {
    cascade: true,            // 关联操作：保存 user 时自动保存 detail
    eager: false,             // false: 不自动加载；true: 查 user 自动 JOIN detail
  })
  @JoinColumn()               // 拥有外键的一方（user_id 加在 user_detail 表）
  detail: UserDetail;
}

// user-detail.entity.ts
@Entity()
export class UserDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  bio: string;

  @OneToOne(() => User, (user) => user.detail)  // 反向引用
  user: User;
}
```

### 5.2 一对多 / 多对一（OneToMany / ManyToOne）

**场景：** 用户（一）↔ 文章（多）

```typescript
// post.entity.ts（多方，拥有外键）
@Entity()
export class Post {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @ManyToOne(() => User, (user) => user.posts, {
    onDelete: 'CASCADE',     // 删除用户时级联删除文章
  })
  author: User;              // post 表会有 authorId 字段
}

// user.entity.ts（一方）
@Entity()
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToMany(() => Post, (post) => post.author)
  posts: Post[];             // 一个用户有多篇文章
}
```

### 5.3 多对多（ManyToMany）

**场景：** 文章 ↔ 标签

```typescript
// post.entity.ts
@Entity()
export class Post {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToMany(() => Tag, (tag) => tag.posts, { cascade: true })
  @JoinTable()               // 拥有关系的一方加 @JoinTable，自动创建中间表
  tags: Tag[];
}

// tag.entity.ts
@Entity()
export class Tag {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @ManyToMany(() => Post, (post) => post.tags)
  posts: Post[];
}
```

### 5.4 关系选项速查

| 选项 | 作用 |
|------|------|
| `eager: true` | 查询时自动 JOIN 加载关联数据（慎用，影响性能） |
| `cascade: true` | 级联保存/删除关联实体 |
| `onDelete: 'CASCADE'` | 外键级联删除 |
| `onDelete: 'SET NULL'` | 外键置空 |
| `nullable: false` | 外键非空 |
| `lazy: true` | 懒加载（返回 Promise） |

---

## 六、Repository 使用（CRUD 完整示例）

### 6.1 注入 Repository

```typescript
// modules/user/user.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}
}
```

### 6.2 增（Create）

```typescript
// 方式一：create + save（两步，save 返回完整实体）
async create(dto: CreateUserDto): Promise<User> {
  const user = this.userRepository.create(dto);  // 创建实例（不入库）
  return await this.userRepository.save(user);   // 保存到数据库
}

// 方式二：直接 save（一步）
async create(dto: CreateUserDto): Promise<User> {
  return await this.userRepository.save(dto);
}

// 批量插入
async createMany(dtos: CreateUserDto[]): Promise<User[]> {
  return await this.userRepository.save(dtos);
}
```

### 6.3 查（Read）

```typescript
// 查全部
async findAll(): Promise<User[]> {
  return await this.userRepository.find();
}

// 按条件查
async findByRole(role: string): Promise<User[]> {
  return await this.userRepository.find({
    where: { role },
    order: { createdAt: 'DESC' },
    take: 10,              // LIMIT 10
    skip: 0,               // OFFSET 0（分页）
  });
}

// 查单个
async findOne(id: number): Promise<User> {
  const user = await this.userRepository.findOne({ where: { id } });
  if (!user) throw new NotFoundException(`用户 ${id} 不存在`);
  return user;
}

// 查关联数据（手动加载关系）
async findOneWithPosts(id: number): Promise<User> {
  return await this.userRepository.findOne({
    where: { id },
    relations: ['posts', 'detail'],  // 加载关联
  });
}

// 部分字段查询
async findUsernames(): Promise<Partial<User>[]> {
  return await this.userRepository.find({
    select: ['id', 'username'],
  });
}

// 计数
async count(): Promise<number> {
  return await this.userRepository.count();
}

// 判断是否存在
async exists(username: string): Promise<boolean> {
  return await this.userRepository.exists({ where: { username } });
}
```

### 6.4 改（Update）

```typescript
// 方式一：save（返回更新后的实体，推荐）
async update(id: number, dto: UpdateUserDto): Promise<User> {
  const user = await this.findOne(id);  // 先查是否存在
  Object.assign(user, dto);             // 合并字段
  return await this.userRepository.save(user);
}

// 方式二：update（不返回实体，只更新）
async update(id: number, dto: UpdateUserDto): Promise<void> {
  await this.userRepository.update(id, dto);
}
```

### 6.5 删（Delete）

```typescript
// 方式一：remove（先查再删，触发 @BeforeRemove 钩子）
async remove(id: number): Promise<void> {
  const user = await this.findOne(id);
  await this.userRepository.remove(user);
}

// 方式二：delete（直接按 id 删，不查询）
async delete(id: number): Promise<void> {
  await this.userRepository.delete(id);
}

// 软删除（需 Entity 配合 @DeleteDateColumn）
async softDelete(id: number): Promise<void> {
  await this.userRepository.softDelete(id);
}
```

### 6.6 软删除配置

```typescript
@Entity()
export class User {
  // ...其他字段

  @DeleteDateColumn()   // 软删除标记字段
  deletedAt: Date | null;
}
// 软删除后：deletedAt 被设为删除时间，find() 自动过滤已删除的
// 恢复：userRepository.restore(id)
```

---

## 七、QueryBuilder（复杂查询）

Repository 的 find 适合简单查询，复杂场景用 QueryBuilder：

```typescript
// 联表查询 + 条件 + 排序 + 分页
async findUsersWithPostCount(page: number, pageSize: number) {
  return await this.userRepository
    .createQueryBuilder('user')
    .leftJoinAndSelect('user.posts', 'post')      // LEFT JOIN
    .where('user.role = :role', { role: 'user' })  // 参数绑定（防 SQL 注入）
    .andWhere('user.age > :age', { age: 18 })
    .orderBy('user.createdAt', 'DESC')
    .skip((page - 1) * pageSize)
    .take(pageSize)
    .getManyAndCount();   // 返回 [列表, 总数]
}

// 聚合查询
async getUserPostCount(userId: number): Promise<number> {
  return await this.userRepository
    .createQueryBuilder('user')
    .leftJoin('user.posts', 'post')
    .where('user.id = :userId', { userId })
    .select('COUNT(post.id)', 'count')
    .getRawOne();         // 返回原始数据 { count: '5' }
}

// 子查询
async findUsersWithMoreThanNPosts(n: number) {
  return await this.userRepository
    .createQueryBuilder('user')
    .where((qb) => {
      const subQuery = qb
        .subQuery()
        .select('post.authorId')
        .from(Post, 'post')
        .groupBy('post.authorId')
        .having('COUNT(post.id) > :n')
        .getQuery();
      return `user.id IN ${subQuery}`;
    })
    .setParameter('n', n)
    .getMany();
}
```

**getMany vs getRawOne：**
- `getMany()`：返回 Entity 实例
- `getRawOne()` / `getRawMany()`：返回原始数据库行（用于聚合查询）

---

## 八、事务处理

### 8.1 方式一：EntityManager（推荐）

```typescript
import { EntityManager } from 'typeorm';

@Injectable()
export class TransferService {
  constructor(
    @InjectEntityManager() private readonly entityManager: EntityManager,
  ) {}

  async transfer(fromId: number, toId: number, amount: number) {
    await this.entityManager.transaction(async (manager) => {
      // 在事务内用 manager 操作（不是 this.userRepository）
      const from = await manager.findOne(Account, { where: { id: fromId } });
      const to = await manager.findOne(Account, { where: { id: toId } });

      if (from.balance < amount) {
        throw new Error('余额不足');  // 抛异常自动回滚
      }

      from.balance -= amount;
      to.balance += amount;

      await manager.save(from);
      await manager.save(to);
    });
    // 事务自动提交；中途抛异常自动回滚
  }
}
```

### 8.2 方式二：QueryRunner（手动控制）

```typescript
async transfer(fromId: number, toId: number, amount: number) {
  const queryRunner = this.dataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    const from = await queryRunner.manager.findOne(Account, { where: { id: fromId } });
    const to = await queryRunner.manager.findOne(Account, { where: { id: toId } });

    from.balance -= amount;
    to.balance += amount;

    await queryRunner.manager.save(from);
    await queryRunner.manager.save(to);

    await queryRunner.commitTransaction();   // 提交
  } catch (err) {
    await queryRunner.rollbackTransaction();  // 回滚
    throw err;
  } finally {
    await queryRunner.release();              // 释放连接
  }
}
```

**两种方式对比：**
- `entityManager.transaction`：自动管理，代码简洁，推荐
- `QueryRunner`：手动控制，适合需要事务中发送事件/日志的复杂场景

---

## 九、数据库迁移（Migration）

### 9.1 为什么用迁移？

`synchronize: true` 在开发时方便，但**生产环境危险**（可能丢数据）。生产环境用 Migration 版本化管理表结构变更。

### 9.2 配置迁移

**方式一：DataSource 配置文件（TypeORM 0.3+ 推荐）**

```typescript
// data-source.ts（项目根目录）
import { DataSource } from 'typeorm';
import { User } from './src/modules/user/entities/user.entity';
import { Post } from './src/modules/post/entities/post.entity';

export default new DataSource({
  type: 'sqlite',
  database: 'db.sqlite',
  entities: [User, Post],
  migrations: ['src/migrations/*.ts'],   // 迁移文件目录
});
```

**方式二：package.json 添加 CLI 命令**

```json
{
  "scripts": {
    "typeorm": "ts-node ./node_modules/typeorm/cli.js -d data-source.ts",
    "migration:generate": "npm run typeorm migration:generate src/migrations/%npm_config_name%",
    "migration:create": "npm run typeorm migration:create src/migrations/%npm_config_name%",
    "migration:run": "npm run typeorm migration:run",
    "migration:revert": "npm run typeorm migration:revert"
  }
}
```

### 9.3 迁移工作流

```
① 修改 Entity（加字段/改类型/加表）
       ↓
② 生成迁移文件（对比 Entity 和数据库差异）
    npm run migration:generate --name=AddUserAvatar
       ↓
③ 检查生成的迁移文件
       ↓
④ 执行迁移
    npm run migration:run
       ↓
⑤ 需要回退时
    npm run migration:revert
```

### 9.4 迁移文件结构

```typescript
// src/migrations/1700000000000-AddUserAvatar.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserAvatar1700000000000 implements MigrationInterface {
  // 正向执行：升级
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "avatar" varchar(255)`,
    );
  }

  // 逆向执行：回滚
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "avatar"`);
  }
}
```

### 9.5 手动创建迁移（复杂变更）

```bash
# 创建空迁移文件（自己写 SQL）
npm run migration:create --name=CreatePostTable
```

```typescript
export class CreatePostTable1700000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "posts" (
        "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        "title" varchar(255) NOT NULL,
        "content" text NOT NULL,
        "authorId" integer,
        "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
        CONSTRAINT "FK_posts_author" FOREIGN KEY ("authorId") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);

    // 创建索引
    await queryRunner.query(
      `CREATE INDEX "IDX_posts_title" ON "posts" ("title")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_posts_title"`);
    await queryRunner.query(`DROP TABLE "posts"`);
  }
}
```

### 9.6 在 NestJS 启动时自动运行迁移

```typescript
// app.module.ts
TypeOrmModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    type: 'sqlite',
    database: 'db.sqlite',
    entities: [__dirname + '/**/*.entity{.ts,.js}'],
    migrations: [__dirname + '/migrations/*{.ts,.js}'],
    migrationsRun: true,          // ⭐ 启动时自动执行迁移
    synchronize: false,            // ⭐ 生产关闭
  }),
})
```

### 9.7 synchronize vs migration 对比

| 维度 | synchronize: true | migration |
|------|-------------------|-----------|
| 适用环境 | 开发 | 生产 |
| 原理 | 自动对比 Entity 和 DB 差异，直接改表 | 生成 SQL 脚本，手动审核执行 |
| 数据安全 | 可能丢数据（删列/改类型） | 可控，可回滚 |
| 版本管理 | 无 | 有（git 管理 .ts 迁移文件） |
| 团队协作 | 差（每人本地 DB 可能不一致） | 好（共享迁移文件） |

---

## 十、完整模块示例（User CRUD）

### 10.1 Entity

```typescript
// modules/user/entities/user.entity.ts
import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn, DeleteDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 50 })
  username: string;

  @Column({ select: false })
  password: string;

  @Column({ type: 'int', default: 0 })
  age: number;

  @Column({ default: 'user' })
  role: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @DeleteDateColumn()
  deletedAt: Date | null;
}
```

### 10.2 DTO

```typescript
// modules/user/dto/create-user.dto.ts
import { IsString, IsInt, IsNotEmpty, MinLength, Min } from 'class-validator';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  username: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsInt()
  @Min(0)
  age: number;
}
```

```typescript
// modules/user/dto/update-user.dto.ts
import { PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(CreateUserDto) {}
```

### 10.3 Service

```typescript
// modules/user/user.service.ts
import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const exists = await this.userRepository.exists({ where: { username: dto.username } });
    if (exists) {
      throw new ConflictException('用户名已存在');
    }
    const user = this.userRepository.create(dto);
    return await this.userRepository.save(user);
  }

  async findAll(page = 1, pageSize = 10) {
    const [list, total] = await this.userRepository.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { list, total, page, pageSize };
  }

  async findOne(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`用户 ${id} 不存在`);
    }
    return user;
  }

  async update(id: number, dto: UpdateUserDto): Promise<User> {
    const user = await this.findOne(id);
    Object.assign(user, dto);
    return await this.userRepository.save(user);
  }

  async remove(id: number): Promise<void> {
    const user = await this.findOne(id);
    await this.userRepository.softRemove(user);  // 软删除
  }
}
```

### 10.4 Controller + Module

```typescript
// modules/user/user.controller.ts
import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Get()
  findAll(@Query('page') page = 1, @Query('pageSize') pageSize = 10) {
    return this.userService.findAll(+page, +pageSize);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.userService.update(+id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.userService.remove(+id);
  }
}
```

```typescript
// modules/user/user.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [UserController],
  providers: [UserService],
})
export class UserModule {}
```

---

## 十一、常见问题与最佳实践

### 11.1 N+1 查询问题

**问题：** 查询列表后，循环查关联数据，产生 N+1 次 SQL。

```typescript
// ❌ N+1 查询
const users = await userRepo.find();           // 1 次
for (const user of users) {
  const posts = await postRepo.find({ where: { author: user } });  // N 次
}

// ✅ 正确：用 relations 一次 JOIN
const users = await userRepo.find({ relations: ['posts'] });

// ✅ 更好：QueryBuilder 控制 JOIN 方式
const users = await userRepo
  .createQueryBuilder('user')
  .leftJoinAndSelect('user.posts', 'post')
  .getMany();
```

### 11.2 密码字段处理

```typescript
// Entity 中标记 select: false
@Column({ select: false })
password: string;

// 需要验证密码时手动 select
const user = await userRepo
  .createQueryBuilder('user')
  .addSelect('user.password')   // 手动加回 password 字段
  .where('user.username = :username', { username })
  .getOne();
```

### 11.3 生产环境配置清单

```typescript
{
  synchronize: false,        // 关闭自动同步
  migrationsRun: true,       // 启动自动执行迁移
  logging: false,            // 关闭 SQL 日志（或用文件日志）
  maxQueryExecutionTime: 1000,  // 慢查询阈值（ms）
  extra: {
    connectionLimit: 10,     // 连接池大小
  },
}
```

---

## 十二、面试速答模板

### Q1：NestJS 中如何集成 TypeORM？forRoot 和 forFeature 的区别？

答：
- `TypeOrmModule.forRoot()`：在根模块配置数据库连接，全局只调一次
- `TypeOrmModule.forFeature([User, Post])`：在业务模块注册 Entity，让对应的 Repository 可被注入

forRoot 负责「连接」，forFeature 负责「注册本模块用到的表」。

### Q2：Repository 模式和 Active Record 模式的区别？

答：
- **Repository 模式**：通过 `@InjectRepository(User)` 注入 Repository，在 Service 中调用 `repository.find()/save()`。职责分离清晰，易测试，NestJS 推荐。
- **Active Record 模式**：Entity 继承 `BaseEntity`，直接 `user.save()`。代码简洁但 Entity 承担了数据访问职责，耦合度高。

### Q3：synchronize 和 migration 的区别？生产环境用哪个？

答：
- `synchronize: true`：自动对比 Entity 和数据库差异，直接改表。开发方便但**生产危险**（可能丢数据）。
- `migration`：生成 SQL 脚本，手动审核执行，可回滚，有版本管理。

**生产环境必须用 migration**，关闭 synchronize。迁移文件用 git 管理，团队共享。

### Q4：什么是 N+1 查询问题？怎么解决？

答：
查询列表后循环查关联数据，产生 N+1 次 SQL，性能差。

解决方式：
1. `find({ relations: ['posts'] })` 一次 JOIN 加载
2. 用 QueryBuilder 的 `leftJoinAndSelect` 精确控制
3. 用 `QueryBuilder + IN` 批量查询后内存中关联

### Q5：TypeORM 中事务怎么用？

答：
两种方式：
1. **entityManager.transaction(async (manager) => {...})**：自动管理，抛异常自动回滚，推荐
2. **QueryRunner**：手动 startTransaction / commitTransaction / rollbackTransaction，适合复杂场景

事务内必须用传入的 `manager` 操作，不能用 `this.userRepository`，否则不在事务内。

### Q6：一对一、一对多、多对多关系怎么定义？

答：
- **一对一**：`@OneToOne(() => B)` + `@JoinColumn()`（拥有外键方加 JoinColumn）
- **一对多**：一方 `@OneToMany(() => Post, post => post.author)`，多方 `@ManyToOne(() => User)`
- **多对多**：一方 `@ManyToMany(() => Tag) + @JoinTable()`，另一方只需 `@ManyToMany(() => Post)`

关系装饰器的参数：`() => 目标Entity` + `(目标) => 目标.反向属性`。

### Q7：软删除怎么实现？

答：
Entity 加 `@DeleteDateColumn() deletedAt: Date | null`，调用 `repository.softRemove(user)` 后 deletedAt 被设值，`find()` 自动过滤已删除的。恢复用 `repository.restore(id)`。
