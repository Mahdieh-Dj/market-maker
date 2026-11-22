import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthUserDto } from './dto/auth-response.dto';

export interface AuthRequest {
  headers: { authorization?: string };
  user: AuthUserDto;
  sessionToken: string;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const match = /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.authorization ?? '');
    if (!match) throw new UnauthorizedException();
    request.user = await this.auth.authenticate(match[1]);
    request.sessionToken = match[1];
    return true;
  }
}
