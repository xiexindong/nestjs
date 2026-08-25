const { Module } = require('@nestjs/common');
const { AppController } = require('./app.controller');
const { AppService } = require('./app.service');
const { UsersModule } = require('./users/users.module');

/**
 * 根模块 —— 整棵"零件树"的根
 *
 * 真实源码里,@Module 装饰器做的事(node_modules/@nestjs/common/decorators/modules/module.decorator.js):
 *   Reflect.defineMetadata(MODULE_METADATA, { imports, controllers, providers, exports }, target)
 * 只贴标签,不干活。真正"按清单组装"的是 Container.addModule() → Module 类的递归构造。
 *
 * 纯 JS 注意事项:
 *   - 装饰器语法由 Babel 编译(babel.config.js)
 *   - require 必须在装饰器使用前执行,所以 require 放在文件顶部
 */
@Module({
  imports: [UsersModule],      // 子树:挂子模块(容器会递归读它的 @Module 元数据)
  controllers: [AppController],// 谁接 HTTP 请求
  providers: [AppService],     // 谁能被注入(业务类)
})
class AppModule {}

module.exports = { AppModule };
