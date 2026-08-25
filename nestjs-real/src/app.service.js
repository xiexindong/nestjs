const { Injectable } = require('@nestjs/common');

/**
 * 业务类(provider) —— 真正的逻辑在这层
 * @Injectable() 就是"贴标签":告诉容器"我能被 new 出来、供别人注入"
 */
@Injectable()
class AppService {
  getHello() {
    return 'Hello Real NestJS (纯 JS 版)!';
  }
}

module.exports = { AppService };
