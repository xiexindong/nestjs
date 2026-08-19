import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
} from 'class-validator';

/**
 * 注册 DTO
 * 定义注册接口的请求体结构，配合全局 ValidationPipe 自动校验
 */
export class RegisterDto {
  @IsString({ message: '用户名必须是字符串' })
  @IsNotEmpty({ message: '用户名不能为空' })
  @Length(4, 20, { message: '用户名长度 4-20 个字符' })
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: '用户名只能包含字母、数字、下划线',
  })
  username: string;

  @IsString({ message: '密码必须是字符串' })
  @IsNotEmpty({ message: '密码不能为空' })
  @Length(6, 20, { message: '密码长度 6-20 个字符' })
  password: string;

  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'captchaId 不能为空' })
  captchaId: string;

  @IsString()
  @IsNotEmpty({ message: '验证码不能为空' })
  captchaText: string;
}
