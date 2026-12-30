import {
  Body,
  CanActivate,
  Controller,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Get,
  Global,
  HttpCode,
  Injectable,
  Module,
  Post,
  UnauthorizedException,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { IsEmail, IsString, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { AdminRole } from '../common/enums';
import { env } from '../config/env';
import { Admin } from '../database/entities';

class LoginDto {
  @IsEmail() @MaxLength(190)
  email: string;

  @IsString() @MaxLength(200)
  password: string;
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();
    let payload: { sub: number; v: number };
    try {
      payload = await this.jwt.verifyAsync(token, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException('Session expirée');
    }
    // Relecture en base : désactivation ou changement de mot de passe prennent effet immédiatement.
    const admin = await this.admins.findOneBy({ id: payload.sub });
    if (!admin?.isActive || admin.tokenVersion !== payload.v) throw new UnauthorizedException('Session expirée');
    req.admin = admin;
    return true;
  }
}

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest().admin?.role !== AdminRole.SUPER_ADMIN) {
      throw new ForbiddenException('Réservé aux super administrateurs');
    }
    return true;
  }
}

export const AdminOnly = () => applyDecorators(UseGuards(AdminGuard));
export const CurrentAdmin = createParamDecorator((_, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().admin);

const profile = (a: Admin) => ({ id: a.id, email: a.email, fullName: a.fullName, role: a.role });

/** Empreinte factice : même temps de réponse qu'un compte existant. */
const DUMMY_HASH = bcrypt.hashSync('ndao-voyage-dummy', 12);

@Controller('auth')
export class AuthController {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
  ) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto) {
    const admin = await this.admins
      .createQueryBuilder('a')
      .addSelect('a.passwordHash')
      .where('a.email = :email', { email: dto.email.toLowerCase() })
      .getOne();
    const valid = await bcrypt.compare(dto.password, admin?.passwordHash ?? DUMMY_HASH);
    if (!admin || !valid || !admin.isActive) throw new UnauthorizedException('Identifiants incorrects');
    await this.admins.update(admin.id, { lastLoginAt: new Date() });
    const token = await this.jwt.signAsync({ sub: admin.id, v: admin.tokenVersion });
    return { token, admin: profile(admin) };
  }

  @Get('me')
  @AdminOnly()
  me(@CurrentAdmin() admin: Admin) {
    return profile(admin);
  }
}

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([Admin]),
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: env.jwtSecret,
        signOptions: { expiresIn: env.jwtExpiresIn as `${number}h`, algorithm: 'HS256' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AdminGuard, SuperAdminGuard],
  exports: [AdminGuard, SuperAdminGuard, JwtModule, TypeOrmModule],
})
export class AuthModule {}
