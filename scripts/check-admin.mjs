import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const base = process.env.BASE_URL ?? "http://localhost:3000";

const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL ?? "admin@example.edu",
  password: process.env.SEED_ADMIN_PASSWORD ?? "admin-password-1",
};
const STUDENT = {
  email: "aisha@example.edu",
  password: process.env.SEED_USER_PASSWORD ?? "student-password-1",
};

const stamp = Date.now();
const createdEmail = `check-admin-created-${stamp}@example.edu`;
const createdPassword = "created-password-1";
const importedEmail = `check-admin-imported-${stamp}@example.edu`;
const importedPassword = "imported-password-1";
const partialEmail = `check-admin-partial-${stamp}@example.edu`;

let cookie = "";

function decode(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function actionFields(html) {
  const fields = new Map();
  for (const match of html.matchAll(
    /<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?[^>]*>/g,
  )) {
    fields.set(decode(match[1]), decode(match[2] ?? ""));
  }
  return fields;
}

// The admin page holds several server actions, so the action id has to be taken
// from the one form being posted. Scraping the whole page merges them and
// posts the wrong action, which fails with "Failed to find Server Action".
// Several markers are needed because the row forms share field names.
function formIn(html, ...markers) {
  const forms = [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map(
    ([, inner]) => inner,
  );
  const found = forms.find((inner) => markers.every((marker) => inner.includes(marker)));
  assert.ok(found, `no form matching ${markers.join(" and ")}`);
  return found;
}

async function getPage(path, as = cookie) {
  const response = await fetch(`${base}${path}`, {
    headers: as ? { cookie: as } : {},
    cache: "no-store",
    redirect: "manual",
  });
  return response.text();
}

async function post(path, form, values, as = cookie, files = {}) {
  const body = new FormData();
  // Only the action identity comes from the scraped form. Every real field is
  // supplied by the caller, because FormData.get returns the first of a
  // duplicated key, so a hidden userId in the markup would silently win.
  for (const [key, value] of actionFields(form)) {
    if (key.startsWith("$ACTION")) body.append(key, value);
  }
  for (const [key, value] of Object.entries(values)) body.append(key, value);
  for (const [key, value] of Object.entries(files)) body.append(key, value);

  const response = await fetch(`${base}${path}`, {
    method: "POST",
    body,
    redirect: "manual",
    headers: as ? { cookie: as } : {},
  });

  for (const raw of response.headers.getSetCookie()) {
    const [pair] = raw.split(";");
    if (pair.startsWith("session=")) cookie = pair;
  }

  return {
    status: response.status,
    location: response.headers.get("location"),
    html: await response.text(),
  };
}

async function signIn(who) {
  const previous = cookie;
  cookie = "";
  const done = await post("/login", await getPage("/login", ""), who, "");
  assert.equal(done.status, 303, `sign in as ${who.email} should redirect`);
  assert.ok(cookie, `sign in as ${who.email} should issue a cookie`);
  return previous;
}

async function signInAndReturn(who) {
  const restore = await signIn(who);
  const fresh = cookie;
  cookie = restore;
  return fresh;
}

const mongoose = (await import("mongoose")).default;
const { db } = await import("../src/lib/db.ts");
await db();
const users = mongoose.connection.db.collection("users");
const posts = mongoose.connection.db.collection("posts");

const adminId = (await users.findOne({ email: ADMIN.email }))._id;

const checks = [];
function check(name, fn) {
  checks.push([name, fn]);
}

// Most checks act as an administrator. Signing in per check means one failing
// check cannot leave a stale cookie that cascades into the ones after it.
function adminCheck(name, fn) {
  checks.push([name, async () => {
    cookie = await signInAndReturn(ADMIN);
    await fn();
  }]);
}

check("an anonymous visitor is sent to sign in", async () => {
  const response = await fetch(`${base}/admin`, { redirect: "manual" });
  assert.equal(response.status, 307);
  assert.match(response.headers.get("location") ?? "", /\/login/);
});

check("a student is refused the admin page", async () => {
  await signIn(STUDENT);
  const response = await fetch(`${base}/admin`, {
    headers: { cookie },
    redirect: "manual",
  });
  assert.notEqual(response.status, 200, "a student must not get the admin page");
  cookie = "";
});

adminCheck("an admin sees the user table", async () => {
  await signIn(ADMIN);
  const page = await getPage("/admin");
  assert.ok(page.includes("Administration"), "the heading should render");
  assert.ok(page.includes(ADMIN.email), "the admin should be listed");
  assert.ok(page.includes(">Source<"), "the source column should be there");
});

adminCheck("the user table can be searched", async () => {
  const page = await getPage(`/admin?q=${encodeURIComponent(ADMIN.email)}`);
  assert.ok(page.includes(ADMIN.email), "the search should find the admin");
  const miss = await getPage("/admin?q=check-nothing-matches-this");
  assert.ok(!miss.includes(STUDENT.email), "a search with no hits should list nobody");
});

adminCheck("an admin creates an account that works straight away", async () => {
  const done = await post("/admin", formIn(await getPage("/admin"), 'name="name"'), {
    name: "Admin Check Created",
    email: createdEmail,
    role: "student",
    password: createdPassword,
  });
  assert.ok(done.html.includes("was created"), "the form should confirm");

  const stored = await users.findOne({ email: createdEmail });
  assert.ok(stored, "the account should exist");
  assert.equal(stored.source, "admin", "an admin-made account records its source");

  const back = await signIn({ email: createdEmail, password: createdPassword });
  assert.ok(cookie, "the supplied password should sign in");
  cookie = back;
});

adminCheck("a duplicate email is refused", async () => {
  const done = await post("/admin", formIn(await getPage("/admin"), 'name="name"'), {
    name: "Duplicate",
    email: createdEmail,
    role: "student",
    password: createdPassword,
  });
  assert.ok(done.html.includes("already exists"), "the form should refuse");
});

adminCheck("a short supplied password is refused", async () => {
  const done = await post("/admin", formIn(await getPage("/admin"), 'name="name"'), {
    name: "Short",
    email: `check-admin-short-${stamp}@example.edu`,
    role: "student",
    password: "short",
  });
  assert.ok(done.html.includes("at least"), "the form should refuse");
  const stored = await users.findOne({ email: `check-admin-short-${stamp}@example.edu` });
  assert.equal(stored, null, "no account should have been created");
});

adminCheck("a two row roster imports and both accounts work", async () => {
  const csv = [
    "email,name,role,department,studentId,tempPassword",
    `${importedEmail},Imported Person,student,Physics,PHY-1,${importedPassword}`,
    `check-admin-second-${stamp}@example.edu,"Second, With Comma",staff,Library,,${importedPassword}`,
  ].join("\n");

  const done = await post(
    "/admin",
    formIn(await getPage("/admin"), 'type="file"'),
    {},
    cookie,
    { file: new File([csv], "roster.csv", { type: "text/csv" }) },
  );

  assert.ok(done.html.includes("2 created"), `expected two created, got: ${done.html.match(/Imported \d+ row\(s\)[^<]*/)?.[0]}`);
  assert.ok(done.html.includes(importedEmail), "the report should list the row");

  const second = await users.findOne({ email: `check-admin-second-${stamp}@example.edu` });
  assert.equal(second.name, "Second, With Comma", "a quoted comma should survive");

  const back = await signIn({ email: importedEmail, password: importedPassword });
  assert.ok(cookie, "an imported account should sign in with its temp password");
  cookie = back;
});

adminCheck("re-importing updates rather than duplicates, and keeps the password", async () => {
  const before = await users.countDocuments({
    email: { $in: [importedEmail, `check-admin-second-${stamp}@example.edu`] },
  });

  const csv = [
    "email,name,role,department,studentId,tempPassword",
    `${importedEmail},Imported Person Renamed,student,Physics,PHY-1,`,
  ].join("\n");

  const done = await post(
    "/admin",
    formIn(await getPage("/admin"), 'type="file"'),
    {},
    cookie,
    { file: new File([csv], "roster.csv", { type: "text/csv" }) },
  );
  assert.ok(done.html.includes("1 updated"), "the row should report as updated");

  const after = await users.countDocuments({
    email: { $in: [importedEmail, `check-admin-second-${stamp}@example.edu`] },
  });
  assert.equal(after, before, "no duplicate account should appear");

  const renamed = await users.findOne({ email: importedEmail });
  assert.equal(renamed.name, "Imported Person Renamed", "the name should update");

  // The re-import supplied no password, so the existing one must survive.
  const back = await signIn({ email: importedEmail, password: importedPassword });
  assert.ok(cookie, "re-import must not reset a password");
  cookie = back;
});

adminCheck("bad rows are reported and good rows still import", async () => {
  const csv = [
    "email,name,role",
    `${partialEmail},Fine Person,student`,
    "not-an-email,Broken Row,student",
    `check-admin-dup-${stamp}@example.edu,First,student`,
    `check-admin-dup-${stamp}@example.edu,Second,student`,
    `check-admin-role-${stamp}@example.edu,Wizard,headmaster`,
  ].join("\n");

  const done = await post(
    "/admin",
    formIn(await getPage("/admin"), 'type="file"'),
    {},
    cookie,
    { file: new File([csv], "roster.csv", { type: "text/csv" }) },
  );

  // Five rows, three rejected, so the good row and the first of the duplicated
// pair are both imported.
  assert.ok(done.html.includes("2 created"), "both usable rows should import");
  assert.ok(done.html.includes("3 rejected"), "the three bad rows should be counted");
  assert.ok(done.html.includes("appears twice"), "the duplicate should be reported");
  assert.ok(done.html.includes("Unknown role"), "the bad role should be reported");
  assert.ok(done.html.includes("valid email"), "the bad email should be reported");

  const dupes = await users.countDocuments({ email: `check-admin-dup-${stamp}@example.edu` });
  assert.equal(dupes, 1, "only the first duplicate should exist");
});

adminCheck("a roster with no email column is refused", async () => {
  const done = await post(
    "/admin",
    formIn(await getPage("/admin"), 'type="file"'),
    {},
    cookie,
    { file: new File(["fullname,role\nSomeone,student"], "roster.csv", { type: "text/csv" }) },
  );
  assert.ok(done.html.includes("must contain at least email and name"), "the form should refuse");
});

adminCheck("the downloadable template is a real CSV", async () => {
  const template = await readFile(new URL("../public/admin-user-template.csv", import.meta.url), "utf8");
  const [header] = template.trim().split("\n");
  assert.equal(
    header,
    "email,name,role,department,studentId,tempPassword",
    "the template header should match the documented format",
  );
});

adminCheck("suspending locks the account out immediately", async () => {
  // Hold a real session first, so the check proves the cookie that already
  // exists dies, not merely that a new sign in is refused.
  const held = await signInAndReturn({ email: importedEmail, password: importedPassword });
  const target = await users.findOne({ email: importedEmail });

  const done = await post("/admin", formIn(await getPage("/admin"), 'name="userId"', 'name="status"'), {
    userId: String(target._id),
    status: "suspended",
  });
  assert.match(done.location ?? "", /notice=Account\+suspended/);

  const page = await getPage("/", held);
  assert.ok(
    page.includes("Sign in") && !page.includes("Sign out"),
    "a held cookie should read as signed out",
  );

  const before = await posts.countDocuments({});
  const refused = await post("/posts/new", await getPage("/", held), {
    type: "found",
    title: "Check post from a suspended account",
    description: "Should never be stored.",
    category: "other",
    location: "Cafeteria",
    dateLostOrFound: "2026-01-15",
  }, held);
  assert.notEqual(refused.status, 303, "a suspended account must not publish");
  assert.equal(await posts.countDocuments({}), before, "no post should have been created");

  cookie = "";
});

check("a suspended account cannot sign in again", async () => {
  const response = await post("/login", await getPage("/login", ""), {
    email: importedEmail,
    password: importedPassword,
  }, "");
  assert.notEqual(response.status, 303, "suspended accounts must be refused at sign in");
  assert.ok(response.html.includes("suspended"), "the reason should be given");
});

adminCheck("reactivating restores access", async () => {
  const target = await users.findOne({ email: importedEmail });
  const done = await post("/admin", formIn(await getPage("/admin"), 'name="userId"', 'name="status"'), {
    userId: String(target._id),
    status: "active",
  });
  assert.match(done.location ?? "", /notice=Account\+reactivated/);

  await signIn({ email: importedEmail, password: importedPassword });
  assert.ok(cookie, "the account should sign in again");
  cookie = "";
});

adminCheck("promote and demote move a role", async () => {
  const target = await users.findOne({ email: partialEmail });

  await post("/admin", formIn(await getPage("/admin"), 'name="userId"', 'name="role"'), {
    userId: String(target._id),
    role: "admin",
  });
  assert.equal((await users.findOne({ email: partialEmail })).role, "admin");

  await post("/admin", formIn(await getPage("/admin"), 'name="userId"', 'name="role"'), {
    userId: String(target._id),
    role: "student",
  });
  assert.equal((await users.findOne({ email: partialEmail })).role, "student");
});

adminCheck("an admin cannot demote themselves", async () => {
  const done = await post("/admin", formIn(await getPage("/admin"), 'name="userId"', 'name="role"'), {
    userId: String(adminId),
    role: "student",
  });
  assert.match(
    done.location ?? "",
    /error=You\+cannot\+change\+your\+own\+role/,
    "the guard should refuse",
  );
  assert.equal((await users.findOne({ email: ADMIN.email })).role, "admin", "the role must be intact");
});

adminCheck("an admin cannot suspend themselves", async () => {
  const done = await post("/admin", formIn(await getPage("/admin"), 'name="userId"', 'name="status"'), {
    userId: String(adminId),
    status: "suspended",
  });
  assert.match(done.location ?? "", /error=You\+cannot\+suspend\+yourself/);
  assert.equal((await users.findOne({ email: ADMIN.email })).status, "active");
});

adminCheck("a student replaying the create action is refused", async () => {
  // The action id is scraped while signed in as an admin, then replayed with a
  // student's cookie, which is the only way to prove the action re-checks the
  // role rather than trusting the page.
  const form = formIn(await getPage("/admin"), 'name="name"');
  const studentCookie = await signInAndReturn(STUDENT);

  const done = await post(
    "/admin",
    form,
    {
      name: "Sneaky",
      email: `check-admin-sneak-${stamp}@example.edu`,
      role: "admin",
      password: "sneaky-password-1",
    },
    studentCookie,
  );

  // The proxy already bounces a student away from /admin, so the request may be
  // stopped before the action runs. Either refusal proves the point, what
  // matters is that no admin account was created.
  assert.ok(
    done.html.includes("Not permitted.") || done.location === "/",
    "the request should be refused",
  );
  assert.equal(
    await users.countDocuments({ email: `check-admin-sneak-${stamp}@example.edu` }),
    0,
    "no account should have been created",
  );
});

let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(`     ${error.message}`);
  }
}

// Only rows this script owns. Never a blanket delete on a shared collection.
const owned = (await users.find({ email: /^check-admin-/ }).toArray()).map((u) => u._id);
await posts.deleteMany({ poster: { $in: owned } });
await posts.deleteMany({ title: /^Check post / });
await users.deleteMany({ email: /^check-admin-/ });

console.log(failed === 0 ? `\nAll ${checks.length} checks passed.` : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
