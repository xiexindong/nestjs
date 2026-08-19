import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';

/**
 * 用户模块
 * 注册 User 实体、UserService、UserController
 * 导出 UserService 供 AuthModule 使用
 */
@Module({
  /**
   * 开通 User 表的数据库操作权限
   * - TypeOrmModule：TypeORM 的集成模块，用来连数据库
   * - forFeature([User])：注册本模块要用到的实体（Entity）列表
   * - 注册后，Service 里才能用 @InjectRepository(User) 注入 User 的 Repository
   * - 不写会导致 Service 注入失败：NestJS 找不到 User 对应的 Repository
   * - 如果要操作多张表：forFeature([User, Role, Permission])
   */
  imports: [TypeOrmModule.forFeature([User])],

  /**
   * 把 UserController 注册成对外接口入口
   * - controllers：模块的控制器数组，对外窗口列表
   * - [UserController]：本模块只有一个控制器，负责 /users 路由
   * - 不写会导致接口全部 404：NestJS 不认识这个 Controller
   */
  controllers: [UserController],

  /**
   * 注册服务（业务逻辑提供者）
   * - providers：模块内部可用的服务列表
   * - [UserService]：本模块的 UserService，可以被 Controller 注入使用
   * - 不写会导致 Controller 注入 UserService 失败
   */
  providers: [UserService],

  /**
   * 导出 UserService 供其他模块使用
   * - exports：对外暴露的服务列表
   * - 其他模块（如 AuthModule）import UserModule 后，才能注入 UserService
   * - 不写会导致其他模块无法使用 UserService（私有，不外借）
   */
  exports: [UserService],
})
export class UserModule {}
