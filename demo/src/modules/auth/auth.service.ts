import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UserService } from '../user/user.service';
import { CaptchaService } from '../captcha/captcha.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

/**
 * 认证服务
 * 处理注册、登录、JWT 签发等核心认证逻辑
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly captchaService: CaptchaService,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * 注册
   * 1. 校验验证码
   * 2. 检查用户名是否已存在
   * 3. bcrypt 加密密码
   * 4. 写入数据库
   */
  async register(dto: RegisterDto) {
    // 1. 校验验证码
    this.captchaService.verify(dto.captchaId, dto.captchaText);

    // 2. 检查用户名是否已存在
    const exists = await this.userService.isUsernameExist(dto.username);
    if (exists) {
      throw new BadRequestException('用户名已被注册');
    }

    // 3. 加密密码（bcrypt，salt rounds = 10）
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // 4. 创建用户
    const user = await this.userService.create({
      username: dto.username,
      password: hashedPassword,
      email: dto.email,
    });

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      message: '注册成功',
    };
  }

  /**
   * 登录
   * 1. 校验验证码
   * 2. 查找用户（含密码字段）
   * 3. bcrypt 比对密码
   * 4. 签发 JWT token
   */
  async login(dto: LoginDto) {
    // 1. 校验验证码
    this.captchaService.verify(dto.captchaId, dto.captchaText);

    // 2. 查找用户
    const user = await this.userService.findByUsername(dto.username);
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    // 3. 比对密码
    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    // 4. 签发 JWT
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
    };
    const token = this.jwtService.sign(payload);

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
      message: '登录成功',
    };
  }

  /**
   * JWT 策略回调：根据 payload 中的用户 ID 查询用户
   * 返回的对象会挂到 request.user 上
   */
  async validateUser(payload: JwtPayload) {
    const user = await this.userService.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('token 无效');
    }
    return user;
  }
}
