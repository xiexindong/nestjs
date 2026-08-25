const {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  UseInterceptors,
} = require('@nestjs/common');
const { UsersService } = require('./users.service');
const { AuthInterceptor } = require('../interceptors/auth.interceptor');

/**
 * 子模块控制器 —— 完整 REST 姿势
 *   @Controller('users') → 路由前缀 /users
 *   @UseInterceptors(AuthInterceptor) → 类级:整个 /users 都要先鉴权
 *   执行顺序:全局 → 类级 → 方法级(洋葱从外到内)
 */
@Controller('users')
@UseInterceptors(AuthInterceptor)
class UsersController {
  constructor(@Inject(UsersService) usersService) {
    this.usersService = usersService;
  }

  /** GET /users */
  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  /** GET /users/:id —— @Param('id') 从 URL 路径取参数 */
  @Get(':id')
  findOne(@Param('id') id) {
    return this.usersService.findOne(Number(id));
  }

  /** POST /users —— @Body() 拿整个请求体 */
  @Post()
  create(@Body() body) {
    return this.usersService.create(body.name);
  }
}

module.exports = { UsersController };
