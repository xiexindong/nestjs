import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * 全局异常过滤器
 * 统一处理所有异常，返回格式化的错误响应
 *
 * 返回格式：
 * {
 *   code: 400,
 *   message: "错误信息",
 *   timestamp: "2026-08-14T...",
 *   path: "/api/auth/login"
 * }
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // 判断异常类型，决定状态码和消息
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string;
    if (isHttpException) {
      const res = exception.getResponse();
      // class-validator 抛出的异常 res 是对象 { message: [...], error: 'Bad Request' }
      message =
        typeof res === 'string'
          ? res
          : (res as any).message?.toString?.() ?? '请求错误';
    } else {
      message = '服务器内部错误';
      this.logger.error('未处理异常', (exception as Error)?.stack);
    }

    response.status(status).json({
      code: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
