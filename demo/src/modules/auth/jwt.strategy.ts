import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

/**
 * JWT 策略
 * 配合 Passport 验证 token：
 * 1. 从 Authorization: Bearer <token> 中提取 token
 * 2. 用 secret 验证签名
 * 3. 解析出 payload，调用 validate 查询用户
 * 4. 返回的 user 挂到 request.user 上
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly authService: AuthService,
    configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.secret')!,
    });
  }

  /**
   * Passport 自动调用此方法
   * 参数是解码后的 payload
   * 返回的对象会挂到 request.user 上，供 @CurrentUser() 使用
   * 只返回必要字段，避免泄露 password 等敏感信息
   */
  async validate(payload: JwtPayload) {
    const user = await this.authService.validateUser(payload);
    if (!user) {
      throw new UnauthorizedException('token 无效或用户不存在');
    }
    return { sub: user.id, username: user.username } as JwtPayload;
  }
}
