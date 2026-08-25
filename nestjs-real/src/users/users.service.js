const { Injectable } = require('@nestjs/common');

/**
 * 子模块业务类 —— 模拟数据库(真实项目里这里会注入 TypeORM Repository)
 * @Injectable() 贴上标签 → 容器自动实例化 → 注入进 UsersController
 */
@Injectable()
class UsersService {
  constructor() {
    this.users = [
      { id: 1, name: '张三' },
      { id: 2, name: '李四' },
    ];
  }

  findAll() {
    return this.users;
  }

  findOne(id) {
    return this.users.find((u) => u.id === id);
  }

  create(name) {
    const user = { id: this.users.length + 1, name };
    this.users.push(user);
    return user;
  }
}

module.exports = { UsersService };
