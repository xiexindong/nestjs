import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';

/**
 * 用户列表查询 DTO
 * query 参数会由全局 ValidationPipe 的 transform 自动转成声明的类型
 */
export class ListUserDto {
  /** 页码，默认 1 */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须是整数' })
  @Min(1, { message: 'page 最小为 1' })
  page?: number = 1;

  /** 每页条数，默认 10，最大 100 */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须是整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(100, { message: 'pageSize 最大为 100' })
  pageSize?: number = 10;

  /** 用户名模糊搜索（可选） */
  @IsOptional()
  @IsString({ message: 'username 必须是字符串' })
  @Transform(({ value }) => value?.trim())
  username?: string;
}
