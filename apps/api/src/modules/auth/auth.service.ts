import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { verifyPassword } from './password';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const DUMMY_HASH = `scrypt:00000000000000000000000000000000:${'0'.repeat(128)}`;
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { username: dto.username.trim() } });
    const valid = await verifyPassword(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) throw new UnauthorizedException('نام کاربری یا رمز عبور نادرست است.');

    const accessToken = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    await this.prisma.session.create({
      data: { tokenHash: tokenHash(accessToken), userId: user.id, expiresAt },
    });
    return {
      accessToken, tokenType: 'Bearer', expiresAt: expiresAt.toISOString(),
      user: { id: user.id, username: user.username },
    };
  }

  async authenticate(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw new UnauthorizedException();
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { user: { select: { id: true, username: true } } },
    });
    if (!session || session.expiresAt <= new Date()) throw new UnauthorizedException();
    return session.user;
  }

  async logout(token: string) {
    await this.prisma.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
  }
}
