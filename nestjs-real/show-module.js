/**
 * ════════════════════════════════════════════════════════════════
 *  NestJS 是怎么组织起来的?
 *  —— 4 步演示「声明 → 装配①收集模块树」一步步怎么来,最终目的何在
 * ════════════════════════════════════════════════════════════════
 *
 *  总目标(先看终点):
 *    你贴标签(声明"有哪些零件、谁属于谁")
 *      → 框架读标签(收集模块树)→ 实例化注入 → 挂路由
 *      → 最后:你随手写的几个类,变成一套能跑的 Web 应用
 *
 *  运行: node show-module.js
 */
require('reflect-metadata');

const MODULE_METADATA = 'modules'; // @nestjs/common 真实的元数据 key

// 模拟 @Module 装饰器(与真实源码行为一致:只往类的元数据写一行信息)
function Module(meta) {
  return (target) => Reflect.defineMetadata(MODULE_METADATA, meta, target);
}

console.log('══════════════════════════════════════════════');
console.log('第 1 步  创建类 —— 此时类上什么都没有');
console.log('══════════════════════════════════════════════\n');

class AppModule {}
class AppController {}
class AppService {}
class UsersModule {}
class UsersController {}
class UsersService {}

console.log('   class AppModule {}        class UsersModule {}');
console.log('   class AppController {}    class UsersController {}');
console.log('   class AppService {}       class UsersService {}  (共 6 个类)\n');
console.log('   读一下 AppModule 的元数据:');
console.log(`     → ${JSON.stringify(Reflect.getMetadata(MODULE_METADATA, AppModule))}`);
console.log('   结论:框架眼里它们只是 6 个空类,不知道怎么用、谁是谁的。\n');

console.log('══════════════════════════════════════════════');
console.log('第 2 步  贴标签 —— 告诉框架"类之间怎么组织"');
console.log('══════════════════════════════════════════════\n');
console.log('   @Module({');
console.log('     imports:     [UsersModule],');
console.log('     controllers: [AppController],');
console.log('     providers:   [AppService],');
console.log('   }) class AppModule {}');
console.log('   @Module({');
console.log('     controllers: [UsersController],');
console.log('     providers:   [UsersService],');
console.log('   }) class UsersModule {}');
console.log('   装饰器语法 = 执行 Module({...})(类),等价下面的调用:\n');

Module({
  imports: [UsersModule],
  controllers: [AppController],
  providers: [AppService],
})(AppModule);
Module({
  imports: [],
  controllers: [UsersController],
  providers: [UsersService],
})(UsersModule);

console.log('   Module({imports:[UsersModule], ...})(AppModule);');
console.log('   Module({...})(UsersModule);\n');
console.log('   再读 AppModule 的元数据(标签贴上了):');
const appMeta = Reflect.getMetadata(MODULE_METADATA, AppModule);
console.log(`     imports     → [${appMeta.imports.map((c) => c.name)}]`);
console.log(`     controllers → [${appMeta.controllers.map((c) => c.name)}]`);
console.log(`     providers   → [${appMeta.providers.map((c) => c.name)}]`);
console.log('   关键:里面存的是"类引用"不是字符串 —— 框架后面能直接拿来用。\n');

console.log('══════════════════════════════════════════════');
console.log('第 3 步  容器收集 —— 读 AppModule 的标签,发现 imports');
console.log('══════════════════════════════════════════════\n');
console.log('   Container.addModule(AppModule) 把标签拆成 4 张表:');
console.log('     _imports     ← [UsersModule]');
console.log('     _controllers ← [AppController]');
console.log('     _providers   ← [AppService]');
console.log('     _exports     ← []');
console.log('   看到 _imports 里有模块 → 递归读 UsersModule 的标签:\n');
const usersMeta = Reflect.getMetadata(MODULE_METADATA, UsersModule);
console.log(`   UsersModule: imports=[]  controllers=[${usersMeta.controllers.map((c) => c.name)}]  providers=[${usersMeta.providers.map((c) => c.name)}]`);
console.log('   → imports 为空 = 叶子,递归停止。\n');

console.log('══════════════════════════════════════════════');
console.log('第 4 步  模块树成形 —— 这一步的产出');
console.log('══════════════════════════════════════════════\n');
console.log('   AppModule');
console.log('   ├─ imports: [UsersModule]  ← 递归读它的标签');
console.log('   │    ├─ controllers: [UsersController]');
console.log('   │    └─ providers:   [UsersService]');
console.log('   │         └─ imports: [] → 叶子,停');
console.log('   ├─ controllers: [AppController]');
console.log('   └─ providers:   [AppService]\n');

console.log('──────────────────────────────────────────────');
console.log('最终目的:');
console.log('──────────────────────────────────────────────');
console.log('  你只负责:贴标签(声明"有哪些零件、谁属于谁")');
console.log('  框架拿到:一棵模块树 —— 这就是全局"零件清单"');
console.log('  接下来交给装配的另外两步:');
console.log('    ② 实例化:按树挨个 new,Service 塞进 Controller(依赖注入)');
console.log('    ③ 挂路由:Controller 里的 @Get/@Post 标签 → express 路由');
console.log('  一句话:装饰器是"你写的声明",模块树是"框架的施工图",');
console.log('  最终目的是把随手写的类,自动变成一套能跑的 Web 应用。');
