import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Mirrors PmGuard exactly — verifies the JWT first, then checks
// req.user.role === 'main_manager'. Apply on every MM controller route:
//   @UseGuards(MmGuard)
@Injectable()
export class MmGuard extends AuthGuard('jwt') implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isJwtValid = (await super.canActivate(context)) as boolean;
    if (!isJwtValid) return false;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || user.role !== 'manager') {
      throw new ForbiddenException(
        'Access denied. This action requires Manager privileges.',
      );
    }

    return true;
  }

  handleRequest(err: any, user: any) {
    if (err || !user) {
      throw err || new ForbiddenException('Invalid or expired session.');
    }
    return user;
  }
}
