import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// This guard does TWO things:
// 1. Extends AuthGuard('jwt') — so it first verifies the JWT is valid
//    (same check as JwtAuthGuard used on applicant routes)
// 2. After JWT is verified, checks that req.user.role === 'policy_manager'
//
// Apply this on every PM controller route:
//   @UseGuards(PmGuard)
@Injectable()
export class PmGuard extends AuthGuard('jwt') implements CanActivate {
   override async canActivate(context: ExecutionContext): Promise<boolean> {
    // First run the standard JWT validation from the parent AuthGuard
    const isJwtValid = (await super.canActivate(context)) as boolean;
    if (!isJwtValid) return false;

    // Now check the role on the request object
    // (req.user was populated by the JWT strategy after token validation)
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || user.role !== 'policy_manager') {
      throw new ForbiddenException(
        'Access denied. This action requires Policy Manager privileges.',
      );
    }

    return true;
  }

  override handleRequest(err: any, user: any) {
    if (err || !user) {
      throw err || new ForbiddenException('Invalid or expired session.');
    }
    return user;
  }
}
