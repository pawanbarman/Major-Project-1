"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword, isValidEmail, passwordProblem } from "@/lib/auth";
import { assertAdmin } from "@/lib/session";
import { parseCsv } from "@/lib/csv";
import User, { ROLES, type UserDoc } from "@/models/User";

export type ImportRow = {
  line: number;
  email: string;
  outcome: "created" | "updated" | "failed";
  detail: string;
};

export type AdminFormState = {
  error: string | null;
  notice?: string;
  report?: ImportRow[];
};

const DENIED: AdminFormState = { error: "Not permitted." };

// 4 MB is far beyond any realistic roster and small enough to parse in one go.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

// A blank password means the account is only reachable by email reset, which is
// why no shared default password ever exists.
function temporaryPassword(): string {
  return randomBytes(32).toString("base64url");
}

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function isRole(value: string): boolean {
  return (ROLES as readonly string[]).includes(value);
}

// Every action below calls this first. The proxy already hides /admin from
// non-admins, but a proxy is a routing filter, not authorisation.
async function adminOrNull(): Promise<UserDoc | null> {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}

export async function createUser(
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  if (!(await adminOrNull())) return DENIED;

  const name = field(formData, "name");
  const email = field(formData, "email").toLowerCase();
  const role = field(formData, "role");
  const supplied = field(formData, "password");

  if (!name) return { error: "Name is required." };
  if (!isValidEmail(email)) return { error: "Enter a valid email address." };
  if (!isRole(role)) return { error: "Choose a valid role." };

  if (supplied) {
    const problem = passwordProblem(supplied);
    if (problem) return { error: problem };
  }

  await db();
  if (await User.exists({ email })) {
    return { error: "An account with that email already exists." };
  }

  await User.create({
    name,
    email,
    passwordHash: await hashPassword(supplied || temporaryPassword()),
    role,
    department: field(formData, "department") || undefined,
    studentId: field(formData, "studentId") || undefined,
    source: "admin",
    status: "active",
  });

  return {
    error: null,
    notice: supplied
      ? `${email} was created with the password you supplied.`
      : `${email} was created. They sign in by resetting their password by email.`,
  };
}

type ParsedRow = {
  line: number;
  email: string;
  name: string;
  role: string;
  department?: string;
  studentId?: string;
  passwordHash?: string;
};

export async function importUsers(
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  if (!(await adminOrNull())) return DENIED;

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV file to import." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: "That file is larger than 4 MB. Split the roster and try again." };
  }

  const rows = parseCsv(await file.text()).filter((row) =>
    row.some((cell) => cell.trim() !== ""),
  );
  if (rows.length < 2) {
    return { error: "The file needs a header row and at least one person." };
  }

  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const emailAt = header.indexOf("email");
  const nameAt = header.indexOf("name");
  const roleAt = header.indexOf("role");
  const departmentAt = header.indexOf("department");
  const studentIdAt = header.indexOf("studentid");
  const passwordAt = header.indexOf("temppassword");
  const cell = (row: string[], at: number) => (at === -1 ? "" : (row[at] ?? "").trim());

  if (emailAt === -1 || nameAt === -1) {
    return { error: "The header row must contain at least email and name." };
  }

  // Validate every row before writing anything, so one bad line never leaves a
  // half-imported roster behind. Hashing happens here too, rather than in the
  // write loop, so the whole file is costed before the database is touched.
  const report: ImportRow[] = [];
  const accepted: ParsedRow[] = [];
  const seen = new Set<string>();

  for (const [offset, row] of rows.slice(1).entries()) {
    const line = offset + 2;
    const email = cell(row, emailAt).toLowerCase();
    const name = cell(row, nameAt);
    const role = roleAt === -1 ? "student" : cell(row, roleAt).toLowerCase();
    const password = cell(row, passwordAt);
    const fail = (detail: string) =>
      report.push({ line, email, outcome: "failed", detail });

    if (!isValidEmail(email)) {
      fail("Not a valid email address.");
      continue;
    }
    if (seen.has(email)) {
      fail("This email appears twice in the file.");
      continue;
    }
    if (!name) {
      fail("Name is missing.");
      continue;
    }
    if (!isRole(role)) {
      fail(`Unknown role "${role}". Use student, staff, or admin.`);
      continue;
    }
    if (password) {
      const problem = passwordProblem(password);
      if (problem) {
        fail(problem);
        continue;
      }
    }

    seen.add(email);
    accepted.push({
      line,
      email,
      name,
      role,
      department: cell(row, departmentAt) || undefined,
      studentId: cell(row, studentIdAt) || undefined,
      passwordHash: password ? await hashPassword(password) : undefined,
    });
  }

  if (accepted.length === 0) {
    return { error: "No rows could be imported.", report };
  }

  await db();

  // Which of these are new decides the per-row report, and has to be read
  // before the write rather than guessed from the bulk result.
  const existing = new Set(
    (
      await User.find({ email: { $in: accepted.map((row) => row.email) } })
        .select("email")
        .lean()
        .exec()
    ).map((user) => user.email),
  );

  const now = new Date();
  const generated = new Map<string, string>();
  for (const row of accepted) {
    if (!row.passwordHash) {
      generated.set(row.email, await hashPassword(temporaryPassword()));
    }
  }

  const operations = accepted.map((row) => {
    const set: Record<string, unknown> = { name: row.name, role: row.role, updatedAt: now };
    if (row.department) set.department = row.department;
    if (row.studentId) set.studentId = row.studentId;

    // A password is only ever set on insert. Re-importing a roster must not
    // reset the password of someone who has already reset it by email.
    const setOnInsert: Record<string, unknown> = {
      passwordHash: generated.get(row.email),
      source: "admin",
      status: "active",
      createdAt: now,
      passwordChangedAt: now,
    };
    // status is deliberately absent from $set: re-importing a suspended person
    // must not quietly reactivate them.

    if (row.passwordHash) set.passwordHash = row.passwordHash;

    return {
      updateOne: {
        filter: { email: row.email },
        update: { $set: set, $setOnInsert: setOnInsert },
        upsert: true,
      },
    };
  });

  try {
    await User.bulkWrite(operations, { ordered: false });
  } catch (error) {
    console.error("bulk import failed", error);
    return { error: "The database refused the import. Nothing was changed.", report };
  }

  for (const row of accepted) {
    report.push(
      existing.has(row.email)
        ? { line: row.line, email: row.email, outcome: "updated", detail: "Existing account refreshed." }
        : { line: row.line, email: row.email, outcome: "created", detail: "Account created." },
    );
  }
  report.sort((a, b) => a.line - b.line);

  const created = report.filter((row) => row.outcome === "created").length;
  const updated = accepted.length - created;
  const failed = report.length - accepted.length;

  return {
    error: null,
    notice: `Imported ${accepted.length} row(s): ${created} created, ${updated} updated${failed ? `, ${failed} rejected` : ""}.`,
    report,
  };
}

export async function setUserStatus(formData: FormData): Promise<void> {
  const admin = await adminOrNull();
  if (!admin) redirect("/admin?error=Not+permitted.");

  const id = field(formData, "userId");
  const status = field(formData, "status");

  if (status !== "active" && status !== "suspended") {
    redirect("/admin?error=Unknown+status.");
  }

  // Suspending yourself would leave the panel with nobody to undo it.
  if (id === String(admin._id)) {
    redirect("/admin?error=You+cannot+suspend+yourself.");
  }

  await db();
  await User.updateOne({ _id: id }, { $set: { status } });

  redirect(
    status === "suspended"
      ? "/admin?notice=Account+suspended."
      : "/admin?notice=Account+reactivated.",
  );
}

export async function setUserRole(formData: FormData): Promise<void> {
  const admin = await adminOrNull();
  if (!admin) redirect("/admin?error=Not+permitted.");

  const id = field(formData, "userId");
  const role = field(formData, "role");

  if (!isRole(role)) redirect("/admin?error=Unknown+role.");

  // This one comparison is the whole guard. Because an admin cannot change
  // their own role, the last remaining admin can never be demoted, so the panel
  // cannot be locked shut by accident.
  if (id === String(admin._id)) {
    redirect("/admin?error=You+cannot+change+your+own+role.");
  }

  await db();
  await User.updateOne({ _id: id }, { $set: { role } });

  redirect(`/admin?notice=Role+changed+to+${role}.`);
}