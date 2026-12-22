import api from "./axios";
export async function inviteUser(data: {
  name: string;
  email: string;
  role: "SALES" | "ACCOUNTANT";
  password: string;
}) {
  const res = await api.post("/auth/invite", data);
  return res.data;
}

export async function forgotPassword(email: string) {
  const res = await api.post("/auth/forgot-password", { email });
  return res.data;
}

export async function resetPassword(token: string, password: string) {
  const res = await api.post("/auth/reset-password", { token, password });
  return res.data;
}

export async function changePassword(password: string) {
  const res = await api.post("/auth/change-password", { password });
  return res.data;
}
