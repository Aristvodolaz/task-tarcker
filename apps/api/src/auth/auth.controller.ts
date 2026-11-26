import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { parseBody } from '../common/zod-body';
import { loginSchema, registerSchema } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() body: unknown) {
    return this.auth.register(parseBody(registerSchema, body));
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    return this.auth.login(parseBody(loginSchema, body));
  }
}
