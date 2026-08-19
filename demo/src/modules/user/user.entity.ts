import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * 用户实体
 * 对应数据库 users 表，TypeORM 会根据实体自动建表（synchronize: true 时）
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 50, comment: '用户名' })
  username: string;

  @Column({ length: 100, select: false, comment: '密码（bcrypt 加密）' })
  password: string;

  @Column({ length: 100, nullable: true, comment: '邮箱' })
  email: string | null;

  @Column({ length: 255, nullable: true, comment: '头像 URL' })
  avatar: string | null;

  @CreateDateColumn({ name: 'created_at', comment: '注册时间' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', comment: '更新时间' })
  updatedAt: Date;
}
