import { IsNotEmpty, IsString, Length } from 'class-validator';

/**
 * 登录 DTO
 */
export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: '用户名不能为空' })
  username: string;

  @IsString()
  @IsNotEmpty({ message: '密码不能为空' })
  @Length(6, 20, { message: '密码长度 6-20 个字符' })
  password: string;

  @IsString()
  @IsNotEmpty({ message: 'captchaId 不能为空' })
  captchaId: string;

  @IsString()
  @IsNotEmpty({ message: '验证码不能为空' })
  captchaText: string;
}
