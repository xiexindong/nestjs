import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserService } from './user.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { ListUserDto } from './dto/list-user.dto';

/**
 * 用户控制器
 * 提供受登录保护的用户相关接口
 */
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  /**
   * 用户列表（分页 + 用户名模糊搜索）
   * GET /api/users?page=1&pageSize=10&username=test
   */
  @Get()
  getList(@Query() query: ListUserDto) {
    return this.userService.findList({
      page: query.page!,
      pageSize: query.pageSize!,
      username: query.username,
    });
  }

  /**
   * 获取当前登录用户信息
   * GET /api/users/profile
   * 需要在请求头携带 Authorization: Bearer <token>
   */
  @Get('profile')
  getProfile(@CurrentUser() user: JwtPayload) {
    return this.userService.findById(user.sub);
  }
}
