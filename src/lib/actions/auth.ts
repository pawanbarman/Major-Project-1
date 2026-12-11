"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword, isValidEmail, passwordProblem, verifyPassword } from "@/lib/auth";
import { clearSessionCookie, setSessionCookie } from "@/lib/session";
import User from "@/models/User";

export type AuthFormState = { error: string | null; reset?: boolean };

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function safeRedirect(target: string): string {
  if (!target.startsWith("/") || target.startsWith("//")) return "/";
  return target;
}

export async function login(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = field(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = field(formData, "next") || "/";

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  await db();
  const user = await User.findOne({ email }).exec();

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Email or password is incorrect." };
  }
  if (user.status !== "active") {
    return { error: "This account has been suspended." };
  }

  await setSessionCookie(user);
  redirect(safeRedirect(next));
}

export async function register(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const name = field(formData, "name");
  const email = field(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const requestedRole = field(formData, "role");
  const next = field(formData, "next") || "/";

  if (!name) return { error: "Name is required." };
  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address." };
  }
  const problem = passwordProblem(password);
  if (problem) return { error: problem };

  await db();
  if (await User.exists({ email })) {
    return { error: "An account with that email already exists." };
  }

  try {
    await User.create({
      name,
      email,
      passwordHash: await hashPassword(password),
      role: requestedRole === "staff" ? "staff" : "student",
      department: field(formData, "department") || undefined,
      studentId: field(formData, "studentId") || undefined,
      source: "self",
      status: "active",
    });
  } catch {
    return { error: "Could not create the account. Try again." };
  }

  const user = await User.findOne({ email }).exec();
  if (!user) return { error: "Could not create the account. Try again." };

  await setSessionCookie(user);
  redirect(safeRedirect(next));
}

export async function logout(): Promise<void> {
  await clearSessionCookie();
  redirect("/");
}
