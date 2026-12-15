export type ActivityType = "project" | "booking" | "payment" | "expense" | "user";

export interface DashboardActivity {
  id: string;
  type: ActivityType;
  /** ISO date of the event */
  at: string;
  /** Project, customer, expense description or user name, depending on type */
  name: string;
  project?: string;
  unit?: string;
  amount?: number;
  role?: string;
}

export interface TopProject {
  id: string;
  name: string;
  received: number;
  expenses: number;
  profit: number;
}

export interface AdminDashboardData {
  sales: {
    total: number;
    received: number;
    pending: number;
  };
  expenses: {
    total: number;
  };
  profit: number;
  stats: {
    projects: number;
    unitsSold: number;
  };
  activities?: DashboardActivity[];
  topProjects?: TopProject[];
}
