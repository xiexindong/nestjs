import { Injectable, BadRequestException } from '@nestjs/common';
import * as svgCaptcha from 'svg-captcha';
import { randomUUID } from 'crypto';

/**
 * 验证码存储项
 */
interface CaptchaItem {
  text: string;       // 验证码文本
  expireAt: number;   // 过期时间戳（毫秒）
}

/**
 * 验证码服务
 * 使用内存 Map 存储验证码（开发期方案）
 *
 * 切换 Redis 方案：
 *   1. npm install ioredis
 *   2. 把 captchaStore 替换为 ioredis 客户端
 *   3. 用 SET key value EX 300 命令存储，自动过期
 */
@Injectable()
export class CaptchaService {
  // 内存存储：captchaId -> { text, expireAt }
  private readonly captchaStore = new Map<string, CaptchaItem>();

  // 验证码有效期 5 分钟
  private readonly TTL = 5 * 60 * 1000;

  /**
   * 生成图形验证码
   * 返回 captchaId（用于后续校验）和 svg 图片（前端展示）
   * 开发期额外返回 text 方便测试，生产环境应移除 text 字段
   */
  generate(): { captchaId: string; svg: string; text: string } {
    const captcha = svgCaptcha.create({
      size: 4,
      ignoreChars: '0oO1ilI',  // 排除易混淆字符
      noise: 3,                 // 干扰线数量
      color: true,
      background: '#f0f0f0',
    });

    const captchaId = randomUUID();
    this.captchaStore.set(captchaId, {
      text: captcha.text.toLowerCase(),
      expireAt: Date.now() + this.TTL,
    });

    // 顺手清理过期验证码，防止内存泄漏
    this.cleanupExpired();

    return { captchaId, svg: captcha.data, text: captcha.text };
  }

  /**
   * 校验验证码
   * 校验后立即删除（一次性使用）
   */
  verify(captchaId: string, captchaText: string): boolean {
    const item = this.captchaStore.get(captchaId);
    if (!item) {
      throw new BadRequestException('验证码不存在或已使用');
    }

    // 先删除（一次性）
    this.captchaStore.delete(captchaId);

    // 检查是否过期
    if (Date.now() > item.expireAt) {
      throw new BadRequestException('验证码已过期，请重新获取');
    }

    // 不区分大小写比较
    if (item.text !== captchaText.toLowerCase()) {
      throw new BadRequestException('验证码错误');
    }

    return true;
  }

  /**
   * 清理过期的验证码，防止内存泄漏
   */
  private cleanupExpired() {
    const now = Date.now();
    for (const [key, item] of this.captchaStore) {
      if (now > item.expireAt) {
        this.captchaStore.delete(key);
      }
    }
  }
}
