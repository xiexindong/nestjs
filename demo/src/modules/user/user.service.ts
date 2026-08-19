import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

/**
 * 用户服务层
 * 处理与用户相关的数据库操作
 */
@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * 根据 ID 查询用户
   */
  findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  /**
   * 根据用户名查询用户（含密码字段，用于登录校验）
   */
  findByUsername(username: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.username = :username', { username })
      .getOne();
  }

  /**
   * 创建用户
   */
  async create(data: Partial<User>): Promise<User> {
    const user = this.userRepository.create(data);
    return this.userRepository.save(user);
  }

  /**
   * 检查用户名是否已存在
   */
  async isUsernameExist(username: string): Promise<boolean> {
    const count = await this.userRepository.count({ where: { username } });
    return count > 0;
  }

  /**
   * 分页查询用户列表
   * 支持按用户名模糊搜索
   */
  async findList(query: {
    page: number;
    pageSize: number;
    username?: string;
  }) {
    const { page, pageSize, username } = query;

    const qb = this.userRepository
      .createQueryBuilder('user')
      // 显式 select，避免 select password 等敏感字段
      .select([
        'user.id',
        'user.username',
        'user.email',
        'user.avatar',
        'user.createdAt',
        'user.updatedAt',
      ]);

    // 用户名模糊搜索（可选）
    if (username) {
      qb.andWhere('user.username LIKE :username', {
        username: `%${username}%`,
      });
    }

    // 按 id 降序（最新的在前）
    qb.orderBy('user.id', 'DESC');

    // 分页
    qb.skip((page - 1) * pageSize).take(pageSize);

    // 同时查总数和当前页数据
    const [list, total] = await qb.getManyAndCount();

    return {
      list,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }
}
