import { Controller, Post, Body, Req, UseGuards, Get } from '@nestjs/common';
import { AuthService } from './auth.service';
import { InviteUserDto } from './dto/invite-user.dto';
import { AuthGuard } from '@nestjs/passport';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('signup')
  signup(@Body() dto) {
    return this.authService.signup(dto);
  }

  @Post('login')
  login(@Body() dto) {
    return this.authService.login(dto.email, dto.password);
  }

  @Post('verify-email')
  verifyEmail(@Body() dto) {
    return this.authService.verifyEmail(dto?.token);
  }

  @Post('resend-verification')
  resendVerification(@Body() dto) {
    return this.authService.resendVerification(dto?.email);
  }

  @Post('forgot-password')
  forgotPassword(@Body() dto) {
    return this.authService.forgotPassword(dto?.email);
  }

  @Post('reset-password')
  resetPassword(@Body() dto) {
    return this.authService.resetPassword(dto?.token, dto?.password);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('change-password')
  changePassword(@Body() dto, @Req() req) {
    return this.authService.changePassword(req.user.userId, dto?.password);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('invite')
  invite(@Body() dto: InviteUserDto, @Req() req) {
    return this.authService.inviteUser(dto, req.user.companyId, req.user.role);
  }

  /** List staff users who can access company modules (ADMIN only). */
  @UseGuards(AuthGuard('jwt'))
  @Get('users')
  listUsers(@Req() req) {
    return this.authService.listCompanyUsers(
      req.user.companyId,
      req.user.role,
    );
  }
}
