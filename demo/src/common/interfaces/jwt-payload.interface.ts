/**
 * JWT Payload 结构
 * 签发 token 时放入的数据，校验 token 后能取到
 */
export interface JwtPayload {
  sub: number;       // 用户 ID（JWT 标准字段 sub = subject）
  username: string;  // 用户名
}
