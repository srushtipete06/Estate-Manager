import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { InviteUserDto } from './dto/invite-user.dto';
import { MailService } from './mail.service';
import { createHash, randomBytes } from 'crypto';

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

function newToken() {
  const token = randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}
function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
function assertPassword(password: unknown) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new BadRequestException('Password must be at least 8 characters');
  }
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private mail: MailService,
  ) {}

  // ===============================
  // SIGNUP → Create Company + Admin
  // ===============================
  async signup(dto: {
    companyName: string;
    companyEmail: string;
    adminName: string;
    adminEmail: string;
    password: string;
  }) {
    assertPassword(dto.password);
    dto.companyEmail = String(dto.companyEmail || '').trim().toLowerCase();
    dto.adminEmail = String(dto.adminEmail || '').trim().toLowerCase();

    // 1️⃣ Prevent duplicate company
    const existingCompany = await this.prisma.company.findUnique({
      where: { email: dto.companyEmail },
    });

    if (existingCompany) {
      throw new BadRequestException(
        'Company already registered. Please login.',
      );
    }

    // 2️⃣ Prevent duplicate admin email
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.adminEmail },
    });

    if (existingUser) {
      throw new BadRequestException('Email already registered');
    }

    // 3️⃣ Hash password
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // 4️⃣ Create company + admin. When email is set up, the admin must confirm
    // their email before logging in; otherwise they are verified straight away.
    const needsVerification = this.mail.configured;
    const verify = needsVerification ? newToken() : null;

    const company = await this.prisma.company.create({
      data: {
        name: dto.companyName,
        email: dto.companyEmail,
        users: {
          create: {
            name: dto.adminName,
            email: dto.adminEmail,
            password: hashedPassword,
            role: 'ADMIN',
            emailVerified: !needsVerification,
            verifyTokenHash: verify?.hash ?? null,
            verifyTokenExpires: verify ? new Date(Date.now() + VERIFY_TTL_MS) : null,
          },
        },
      },
      include: { users: true },
    });

    const admin = company.users[0];

    if (verify) {
      await this.mail.sendVerification(
        { email: admin.email, name: admin.name },
        verify.token,
      );
      return { needsVerification: true, email: admin.email };
    }

    const payload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      companyId: company.id,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        companyId: company.id,
        companyName: company.name,
      },
    };
  }

  // ===============================
  // LOGIN
  // ===============================
  async login(email: string, password: string) {
    email = String(email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { company: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.emailVerified) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please confirm your email first. Check your inbox for the link.',
      });
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        companyId: user.companyId,
        companyName: user.company.name,
      },
    };
  }

  // ===============================
  // INVITE USER (ADMIN ONLY)
  // ===============================
  async inviteUser(dto: InviteUserDto, companyId: string, inviterRole: string) {
    if (inviterRole !== 'ADMIN') {
      throw new ForbiddenException('Only admin can invite users');
    }

    const allowedRoles = ['SUPERVISOR', 'SALES', 'ACCOUNTANT'];
    if (!allowedRoles.includes(dto.role)) {
      throw new BadRequestException('Invalid role');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new BadRequestException('User already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    return this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: hashedPassword,
        role: dto.role,
        companyId,
        emailVerified: true, // added by an admin
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyId: true,
      },
    });
  }

  // ===============================
  // EMAIL VERIFICATION
  // ===============================
  async verifyEmail(token: string) {
    if (!token) throw new BadRequestException('Missing token');
    const user = await this.prisma.user.findUnique({
      where: { verifyTokenHash: hashToken(token) },
    });
    if (!user || !user.verifyTokenExpires || user.verifyTokenExpires < new Date()) {
      throw new BadRequestException(
        'This link is invalid or has expired. Request a new one from the login page.',
      );
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, verifyTokenHash: null, verifyTokenExpires: null },
    });
    return { verified: true, email: user.email };
  }

  async resendVerification(email: string) {
    email = String(email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Same answer whether or not the account exists.
    if (user && !user.emailVerified) {
      const verify = newToken();
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          verifyTokenHash: verify.hash,
          verifyTokenExpires: new Date(Date.now() + VERIFY_TTL_MS),
        },
      });
      await this.mail.sendVerification({ email: user.email, name: user.name }, verify.token);
    }
    return { ok: true };
  }

  // ===============================
  // PASSWORD RESET
  // ===============================
  async forgotPassword(email: string) {
    email = String(email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Same answer whether or not the account exists, so emails can't be probed.
    if (user) {
      const reset = newToken();
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          resetTokenHash: reset.hash,
          resetTokenExpires: new Date(Date.now() + RESET_TTL_MS),
        },
      });
      await this.mail.sendPasswordReset({ email: user.email, name: user.name }, reset.token);
    }
    return { ok: true, emailConfigured: this.mail.configured };
  }

  async resetPassword(token: string, password: string) {
    if (!token) throw new BadRequestException('Missing token');
    assertPassword(password);
    const user = await this.prisma.user.findUnique({
      where: { resetTokenHash: hashToken(token) },
    });
    if (!user || !user.resetTokenExpires || user.resetTokenExpires < new Date()) {
      throw new BadRequestException(
        'This reset link is invalid or has expired. Please request a new one.',
      );
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: await bcrypt.hash(password, 10),
        resetTokenHash: null,
        resetTokenExpires: null,
        // Getting the reset email proves they own the address.
        emailVerified: true,
        verifyTokenHash: null,
        verifyTokenExpires: null,
      },
    });
    return { ok: true };
  }

  async changePassword(userId: string, password: string) {
    assertPassword(password);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: await bcrypt.hash(password, 10) },
    });
    return { ok: true };
  }

  async listCompanyUsers(companyId: string, requesterRole: string) {
    if (requesterRole !== 'ADMIN') {
      throw new ForbiddenException('Only admin can view team users');
    }

    return this.prisma.user.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
    });
  }
}
