const { Module } = require('@nestjs/common');
const { UsersController } = require('./users.controller');
const { UsersService } = require('./users.service');

/**
 * 子模块:把"管 /users 这一摊子"装进一个盒子
 * 注意这里没有 imports —— 叶子模块没有子树
 * 真实源码:Module 类构造时递归 new 子模块,最终形成 Module 树(见 node_modules/@nestjs/core/injector/module.js)
 */
@Module({
  controllers: [UsersController],
  providers: [UsersService],
})
class UsersModule {}

module.exports = { UsersModule };
