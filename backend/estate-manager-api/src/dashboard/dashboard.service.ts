import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  // 🔹 COMPANY DASHBOARD (CORRECT FINANCE LOGIC)
  async getCompanyDashboard(companyId: string) {
    // Payments = REAL revenue
    const payments = await this.prisma.payment.findMany({
      where: {
        booking: {
          project: { companyId },
        },
      },
    });

    const received = payments.reduce((sum, p) => sum + p.amount, 0);

    // Sales (booking value)
    const bookings = await this.prisma.booking.findMany({
      where: {
        project: { companyId },
      },
    });

    const totalSales = bookings.reduce((sum, b) => sum + b.totalPrice, 0);

    // Expenses
    const expenses = await this.prisma.expense.findMany({
      where: {
        project: { companyId },
      },
    });

    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

    // KPIs
    const projectsCount = await this.prisma.project.count({
      where: { companyId },
    });

    const unitsSold = await this.prisma.unit.count({
      where: {
        status: 'SOLD',
        project: { companyId },
      },
    });

    const [activities, topProjects] = await Promise.all([
      this.getRecentActivities(companyId),
      this.getTopProjects(companyId),
    ]);

    return {
      sales: {
        total: totalSales,
        received,
        pending: totalSales - received,
      },
      expenses: {
        total: totalExpenses,
      },
      profit: received - totalExpenses, // ✅ CORRECT
      stats: {
        projects: projectsCount,
        unitsSold,
      },
      activities,
      topProjects,
    };
  }

  // 🔹 RECENT ACTIVITY: newest events across projects, bookings, payments,
  // expenses and team members. The frontend turns each into a sentence.
  async getRecentActivities(companyId: string, limit = 12) {
    const [projects, bookings, payments, expenses, users] = await Promise.all([
      this.prisma.project.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { id: true, name: true, createdAt: true },
      }),
      this.prisma.booking.findMany({
        where: { project: { companyId } },
        orderBy: { bookingDate: 'desc' },
        take: limit,
        select: {
          id: true,
          bookingDate: true,
          totalPrice: true,
          customer: { select: { name: true } },
          unit: { select: { unitNumber: true } },
          project: { select: { name: true } },
        },
      }),
      this.prisma.payment.findMany({
        where: { booking: { project: { companyId } } },
        orderBy: { date: 'desc' },
        take: limit,
        select: {
          id: true,
          date: true,
          amount: true,
          booking: {
            select: {
              customer: { select: { name: true } },
              project: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.expense.findMany({
        where: { project: { companyId } },
        orderBy: { date: 'desc' },
        take: limit,
        select: {
          id: true,
          date: true,
          amount: true,
          description: true,
          project: { select: { name: true } },
        },
      }),
      this.prisma.user.findMany({
        where: { companyId, role: { not: 'ADMIN' } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { id: true, name: true, role: true, createdAt: true },
      }),
    ]);

    const items = [
      ...projects.map((p) => ({
        id: `project-${p.id}`,
        type: 'project' as const,
        at: p.createdAt,
        name: p.name,
      })),
      ...bookings.map((b) => ({
        id: `booking-${b.id}`,
        type: 'booking' as const,
        at: b.bookingDate,
        name: b.customer?.name ?? '',
        unit: b.unit?.unitNumber ?? '',
        project: b.project?.name ?? '',
        amount: b.totalPrice,
      })),
      ...payments.map((p) => ({
        id: `payment-${p.id}`,
        type: 'payment' as const,
        at: p.date,
        name: p.booking?.customer?.name ?? '',
        project: p.booking?.project?.name ?? '',
        amount: p.amount,
      })),
      ...expenses.map((e) => ({
        id: `expense-${e.id}`,
        type: 'expense' as const,
        at: e.date,
        name: e.description ?? '',
        project: e.project?.name ?? '',
        amount: e.amount,
      })),
      ...users.map((u) => ({
        id: `user-${u.id}`,
        type: 'user' as const,
        at: u.createdAt,
        name: u.name,
        role: u.role,
      })),
    ];

    return items
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, limit);
  }

  // 🔹 TOP PROJECTS BY PROFIT (money received minus expenses), best first.
  async getTopProjects(companyId: string, limit = 5) {
    const projects = await this.prisma.project.findMany({
      where: { companyId },
      select: { id: true, name: true },
    });
    if (projects.length === 0) return [];

    const [paid, spent] = await Promise.all([
      this.prisma.payment.findMany({
        where: { booking: { project: { companyId } } },
        select: { amount: true, booking: { select: { projectId: true } } },
      }),
      this.prisma.expense.groupBy({
        by: ['projectId'],
        where: { project: { companyId } },
        _sum: { amount: true },
      }),
    ]);

    const receivedBy = new Map<string, number>();
    for (const p of paid) {
      const id = p.booking.projectId;
      receivedBy.set(id, (receivedBy.get(id) ?? 0) + p.amount);
    }
    const spentBy = new Map(
      spent.map((e) => [e.projectId, e._sum.amount ?? 0]),
    );

    return projects
      .map((p) => {
        const received = receivedBy.get(p.id) ?? 0;
        const expenses = spentBy.get(p.id) ?? 0;
        return {
          id: p.id,
          name: p.name,
          received,
          expenses,
          profit: received - expenses,
        };
      })
      .sort((a, b) => b.profit - a.profit)
      .slice(0, limit);
  }

  // 🔹 PROJECT-WISE PROFIT (FIXED)
  async getProjectProfit(projectId: string, companyId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, companyId },
    });

    if (!project) {
      throw new BadRequestException('Invalid project access');
    }

    const bookings = await this.prisma.booking.findMany({
      where: { projectId },
      include: { payments: true },
    });

    const expenses = await this.prisma.expense.findMany({
      where: { projectId },
    });

    const totalSales = bookings.reduce((sum, b) => sum + b.totalPrice, 0);

    const received = bookings.reduce(
      (sum, b) => sum + b.payments.reduce((pSum, p) => pSum + p.amount, 0),
      0,
    );

    const expenseTotal = expenses.reduce((sum, e) => sum + e.amount, 0);

    return {
      projectId,
      projectName: project.name,
      sales: totalSales,
      received,
      expenses: expenseTotal,
      profit: received - expenseTotal, // ✅ FIXED
    };
  }

  // 🔹 CASH FLOW (MONTH-WISE, CORRECT)
  async getCashFlow(companyId: string) {
    const payments = await this.prisma.payment.findMany({
      where: {
        booking: {
          project: { companyId },
        },
      },
    });

    const expenses = await this.prisma.expense.findMany({
      where: {
        project: { companyId },
      },
    });

    const flow: Record<string, { cashIn: number; cashOut: number }> = {};

    for (const p of payments) {
      const month = p.date.toISOString().slice(0, 7);
      flow[month] = flow[month] || { cashIn: 0, cashOut: 0 };
      flow[month].cashIn += p.amount;
    }

    for (const e of expenses) {
      const month = e.date.toISOString().slice(0, 7);
      flow[month] = flow[month] || { cashIn: 0, cashOut: 0 };
      flow[month].cashOut += e.amount;
    }

    return Object.entries(flow).map(([month, data]) => ({
      month,
      ...data,
      net: data.cashIn - data.cashOut,
    }));
  }
}
