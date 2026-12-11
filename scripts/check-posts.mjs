import assert from "node:assert/strict";

const base = process.env.BASE_URL ?? "http://localhost:3000";

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is not set. Run with: npm run check:posts");
  process.exit(1);
}

let cookie = "";

function decode(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

// React renders server-action forms as multipart posts to the same URL, with
// hidden fields describing which action to run and its bound arguments.
function actionFields(html) {
  const fields = new Map();
  for (const match of html.matchAll(
    /<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?[^>]*>/g,
  )) {
    fields.set(decode(match[1]), decode(match[2] ?? ""));
  }
  return fields;
}

// One entry per form, because a page can hold several actions (resolve and
// delete) and each needs its own action id. The inner HTML is kept so a form
// can be identified by its button label, which is the only thing that
// distinguishes an owner control from the message button once both carry a
// postId field.
function forms(html) {
  return [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map(([, inner]) => ({
    fields: actionFields(inner),
    text: inner,
  }));
}

function ownerControls(html) {
  return forms(html)
    .filter(
      (form) =>
        form.fields.has("postId") &&
        (form.text.includes("Mark as resolved") || form.text.includes("Delete post")),
    )
    .map((form) => form.fields);
}

function messageControlOf(html) {
  const form = forms(html).find(
    (candidate) =>
      candidate.fields.has("postId") && candidate.text.includes("Chat with poster"),
  );
  return form ? new Map(form.fields) : null;
}

// The send form carries the action id for sendMessage; it has to be scraped
// rather than hand-built.
async function sendForm(conversationId) {
  const html = await getPage(`/messages/${conversationId}`);
  const form = forms(html).find((candidate) => candidate.fields.has("conversationId"));
  assert.ok(form, "the send form should be present");
  return new Map(form.fields);
}

async function getPage(path, as = cookie) {
  const response = await fetch(`${base}${path}`, {
    headers: as ? { cookie: as } : {},
  });
  assert.equal(response.status, 200, `GET ${path} should render`);
  return response.text();
}

async function postForm(path, form, as = cookie) {
  const body = new FormData();
  for (const [key, value] of form) body.append(key, value);

  const response = await fetch(`${base}${path}`, {
    method: "POST",
    body,
    redirect: "manual",
    headers: as ? { cookie: as } : {},
  });
  return { status: response.status, location: response.headers.get("location") };
}

async function submit(path, html, values, as = cookie) {
  const body = new FormData();
  for (const [key, value] of actionFields(html)) body.append(key, value);
  for (const [key, value] of Object.entries(values)) body.append(key, value);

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

  return { status: response.status, location: response.headers.get("location") };
}

async function newPost(title) {
  const created = await submit("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title,
    description: "Created by the phase checks.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
  });
  assert.equal(created.status, 303, `creating ${title} should redirect`);
  const match = (created.location ?? "").match(/^\/posts\/([a-f0-9]{24})$/);
  assert.ok(match, `expected a post URL, got ${created.location}`);
  return match[1];
}

async function apiGet(path, as = cookie) {
  const response = await fetch(`${base}${path}`, {
    headers: as ? { cookie: as } : {},
    cache: "no-store",
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

// Signs a different account in, returns the previous cookie so it can be put
// back. The caller owns the restore.
async function switchTo(email) {
  const previous = cookie;
  cookie = "";
  await submit("/login", await getPage("/login"), { email, password });
  assert.ok(cookie, `could not sign in as ${email}`);
  return previous;
}

const cards = (html) => html.match(/<article/g)?.length ?? 0;
const idOf = (location) => location.split("/").pop();
// The inbox is a two-pane page; threads are selected with ?c=<id>.
const threadOf = (location) =>
  new URL(location, "http://localhost").searchParams.get("c");

const stamp = Date.now();
const email = `check-posts-${stamp}@example.edu`;
const otherEmail = `check-posts-other-${stamp}@example.edu`;
const seekerEmail = `check-posts-seeker-${stamp}@example.edu`;
const thirdEmail = `check-posts-third-${stamp}@example.edu`;
const password = "a-long-enough-password";

// Queried as raw collections, not the Mongoose models: the models import via
// the "@/" alias, which plain Node cannot resolve.
const mongoose = (await import("mongoose")).default;
const { db } = await import("../src/lib/db.ts");
await db();
const posts = mongoose.connection.db.collection("posts");
const users = mongoose.connection.db.collection("users");
const conversations = mongoose.connection.db.collection("conversations");
const resets = mongoose.connection.db.collection("passwordresettokens");

const RESOLVE = 0;
const DELETE = 1;
const ACKNOWLEDGED = "If an account exists for that address, a reset link is on its way.";
const OLD_PASSWORD = "the-old-password-1";
const NEW_PASSWORD = "the-new-password-2";
const RESET_TOKEN = `check-token-${Date.now()}`;

const bcrypt = (await import("bcryptjs")).default;
const { createHash } = await import("node:crypto");
const tokenHash = (token) => createHash("sha256").update(token).digest("hex");

// A dedicated account for the reset cycle, inserted directly so the checks
// control both the old password and the token itself. A real link is only
// ever seen by the emailed recipient, so the token cannot be read back here.
const resetEmail = `check-reset-${stamp}@example.edu`;
const inserted = await users.insertOne({
  name: "Reset Checker",
  email: resetEmail,
  passwordHash: await bcrypt.hash(OLD_PASSWORD, 10),
  role: "student",
  source: "self",
  status: "active",
  passwordChangedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
});
const resetUserId = inserted.insertedId;

function issueToken(token, expiresInMinutes) {
  return resets.insertOne({
    user: resetUserId,
    tokenHash: tokenHash(token),
    expiresAt: new Date(Date.now() + expiresInMinutes * 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

// The reset form posts its own hidden token field, so only the password is
// added here. Sent without a cookie: the page is public.
async function resetTo(token, password) {
  const page = await getPage(`/reset-password?token=${token}`, "");
  assert.ok(page.includes("name=\"token\""), "the reset page should render its form");
  return submit("/reset-password", page, { password }, "");
}

// Posts a form and returns the rendered reply, for comparing two responses.
async function postFormText(path, html, values) {
  const body = new FormData();
  for (const [key, value] of actionFields(html)) body.append(key, value);
  for (const [key, value] of Object.entries(values)) body.append(key, value);

  const response = await fetch(`${base}${path}`, {
    method: "POST",
    body,
    redirect: "manual",
  });
  return response.text();
}

let ownerId = null;
let publishedLocation = null;
let resolvedId = null;
let deletedId = null;
let conversationId = null;
let withdrawnPostId = null;
let withdrawnConversationId = null;
let messageControl = null;

const checks = [];
function check(name, fn) {
  checks.push([name, fn]);
}

check("register, sign in, and publish a post", async () => {
  const registered = await submit("/register", await getPage("/register"), {
    name: "Post Checker",
    email,
    password,
    role: "student",
  });
  assert.equal(registered.status, 303, "register should redirect");
  assert.ok(cookie, "a session cookie should be issued");

  const loggedIn = await submit("/login", await getPage("/login"), {
    email,
    password,
  });
  assert.equal(loggedIn.status, 303, "login should redirect");

  const owner = await users.findOne({ email });
  ownerId = owner._id;

  const published = await submit("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "Check post: red umbrella",
    description: "Left by the lecture hall doors. Opens on its own.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
  });
  assert.equal(published.status, 303, "publish should redirect");
  assert.match(published.location ?? "", /^\/posts\/[a-f0-9]{24}$/);
  publishedLocation = published.location;
});

check("the new post is stored against its author", async () => {
  const post = await posts.findOne({ _id: new mongoose.Types.ObjectId(idOf(publishedLocation)) });
  assert.ok(post, "post should exist in Mongo");
  assert.equal(post.title, "Check post: red umbrella");
  assert.equal(post.type, "found");
  assert.equal(post.status, "open");

  const author = await users.findOne({ _id: post.poster });
  assert.equal(author.email, email);
});

check("the post detail page renders it", async () => {
  const html = await getPage(`/posts/${idOf(publishedLocation)}`);
  assert.ok(html.includes("Check post: red umbrella"));
  assert.ok(html.includes("Found on"));
});

check("the new post shows up in the feed and in search", async () => {
  const feed = await getPage("/");
  assert.ok(feed.includes("Check post: red umbrella"), "should be in the feed");
  assert.ok((await getPage("/?type=found")).includes("Check post: red umbrella"));
  assert.ok((await getPage("/?q=umbrella")).includes("Check post: red umbrella"));
});

check("an empty title is rejected without creating a post", async () => {
  const before = await posts.countDocuments({ title: "Check post: no title" });
  const result = await submit("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "",
    description: "No title given.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: "2026-01-15",
  });
  assert.equal(await posts.countDocuments({ title: "Check post: no title" }), before);
  assert.notEqual(result.location?.startsWith("/posts/"), true, "should not redirect to a post");
});

check("a future date is rejected", async () => {
  const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const result = await submit("/posts/new", await getPage("/posts/new"), {
    type: "found",
    title: "Check post: tomorrow",
    description: "Dated in the future.",
    category: "other",
    location: "Lecture Halls",
    dateLostOrFound: future,
  });
  assert.equal(await posts.countDocuments({ title: "Check post: tomorrow" }), 0);
  assert.notEqual(result.location?.startsWith("/posts/"), true, "should not redirect to a post");
});

check("feed filter counts match the database", async () => {
  const open = await posts.countDocuments({ status: "open" });
  const lost = await posts.countDocuments({ status: "open", type: "lost" });
  // The feed caps at 30, so only compare when the whole set fits.
  if (open <= 30) assert.equal(cards(await getPage("/")), open, "feed should list every open post");
  if (lost <= 30) assert.equal(cards(await getPage("/?type=lost")), lost, "type=lost should list every lost post");
});

check("resolving moves a post out of the feed and into the archive", async () => {
  resolvedId = await newPost("Check post: to resolve");

  assert.ok((await getPage("/")).includes("Check post: to resolve"), "open in the feed first");
  assert.ok(!(await getPage("/archive")).includes("Check post: to resolve"), "not archived yet");

  const result = await postForm(
    `/posts/${resolvedId}`,
    ownerControls(await getPage(`/posts/${resolvedId}`))[RESOLVE],
  );
  assert.equal(result.status, 303);
  assert.equal(result.location, `/posts/${resolvedId}?resolved=1`);

  const post = await posts.findOne({ _id: new mongoose.Types.ObjectId(resolvedId) });
  assert.equal(post.status, "resolved");
  assert.ok(post.resolvedAt instanceof Date, "resolvedAt should be stamped");

  assert.ok(!(await getPage("/")).includes("Check post: to resolve"), "gone from the feed");
  assert.ok((await getPage("/archive")).includes("Check post: to resolve"), "present in the archive");
  assert.ok((await getPage(`/posts/${resolvedId}`)).includes("Resolved"), "badge on the detail page");
});

check("an already resolved post offers no further changes", async () => {
  assert.equal(
    ownerControls(await getPage(`/posts/${resolvedId}`)).length,
    0,
    "owner controls should disappear once resolved",
  );

  const stale = new Map(ownerControls(await getPage(`/posts/${idOf(publishedLocation)}`))[RESOLVE]);
  stale.set("postId", resolvedId);
  const result = await postForm(`/posts/${resolvedId}`, stale);
  assert.equal(result.location, `/posts/${resolvedId}?error=not-open`);
});

check("deleting hides a post from the feed and the archive", async () => {
  deletedId = await newPost("Check post: to delete");
  assert.ok((await getPage("/")).includes("Check post: to delete"), "open in the feed first");

  const result = await postForm(
    `/posts/${deletedId}`,
    ownerControls(await getPage(`/posts/${deletedId}`))[DELETE],
  );
  assert.equal(result.status, 303);
  assert.equal(result.location, `/posts/${deletedId}`);

  const post = await posts.findOne({ _id: new mongoose.Types.ObjectId(deletedId) });
  assert.equal(post.status, "deleted");
  assert.ok(post.deletedAt instanceof Date, "deletedAt should be stamped");

  assert.ok(!(await getPage("/")).includes("Check post: to delete"), "gone from the feed");
  assert.ok(!(await getPage("/archive")).includes("Check post: to delete"), "gone from the archive");
  assert.ok(
    (await getPage(`/posts/${deletedId}`)).includes("This post has been deleted"),
    "detail page should show the stub",
  );
});

check("a non-owner cannot resolve or delete, and is told why", async () => {
  const ownerCookie = cookie;
  try {
    await submit("/register", await getPage("/register"), {
      name: "Other Checker",
      email: otherEmail,
      password,
      role: "student",
    });
    assert.ok(cookie !== ownerCookie, "the second account should have its own session");

    assert.equal(
      ownerControls(await getPage(`/posts/${resolvedId}`, ownerCookie)).length,
      0,
      "a resolved post has no controls to steal",
    );

    // Reuse the controls from a post this account does own, aimed at the target.
    const victim = await posts.findOne({ status: "open", title: "Check post: red umbrella" });
    const controls = ownerControls(await getPage(`/posts/${victim._id}`, ownerCookie));
    assert.equal(controls.length, 2, "the owner should see two controls");

    for (const which of [RESOLVE, DELETE]) {
      const form = new Map(controls[which]);
      form.set("postId", String(victim._id));
      const result = await postForm(`/posts/${victim._id}`, form);
      assert.equal(
        result.location,
        `/posts/${victim._id}?error=forbidden`,
        `control ${which} should be refused`,
      );
    }

    const unchanged = await posts.findOne({ _id: victim._id });
    assert.equal(unchanged.status, "open", "the post must not have changed");
    assert.ok(!unchanged.resolvedAt && !unchanged.deletedAt, "no timestamps should be set");

    assert.equal(
      ownerControls(await getPage(`/posts/${victim._id}`)).length,
      0,
      "a non-owner should see no controls at all",
    );
  } finally {
    cookie = ownerCookie;
  }
});

check("my posts lists only the signed-in account's own posts", async () => {
  const mine = await posts.countDocuments({ poster: ownerId });
  const html = await getPage("/?mine=1");

  assert.ok(mine > 0, "the check account should own something");
  assert.equal(cards(html), Math.min(mine, 30), "should list exactly this account's posts");
  assert.ok(html.includes("Check post: red umbrella"));
  assert.ok(html.includes("Check post: to resolve"), "resolved posts stay reachable");
  assert.ok(html.includes("Check post: to delete"), "deleted posts stay reachable");
});

check("my posts falls back to the open feed when signed out", async () => {
  const open = await posts.countDocuments({ status: "open" });
  const html = await getPage("/?mine=1", "");
  if (open <= 30) assert.equal(cards(html), open, "should show the ordinary feed instead");
});

check("only a non-owner is offered a way to message the poster", async () => {
  const umbrella = idOf(publishedLocation);

  const ownerView = await getPage(`/posts/${umbrella}`);
  assert.ok(ownerView.includes("Mark as resolved"), "the owner sees their controls");
  assert.ok(!ownerView.includes("Chat with poster"), "the owner has nobody to message");

  const previous = await switchTo(otherEmail);
  try {
    const otherView = await getPage(`/posts/${umbrella}`);
    assert.ok(otherView.includes("Chat with poster"), "a non-owner gets the button");
    assert.ok(!otherView.includes("Mark as resolved"), "a non-owner gets no owner controls");

    // Kept so the guard can be aimed at the owner afterwards: the action id is
    // the same build-wide, so one account's control is enough.
    messageControl = messageControlOf(otherView);
    assert.ok(messageControl, "the message button form should be present");
  } finally {
    cookie = previous;
  }
});

check("the poster cannot start a conversation about their own post", async () => {
  const umbrella = idOf(publishedLocation);
  const form = new Map(messageControl);
  form.set("postId", umbrella);

  const result = await postForm(`/posts/${umbrella}`, form);
  assert.equal(
    result.location,
    `/posts/${umbrella}?error=own-post`,
    "messaging yourself should be refused with a reason",
  );
});

check("starting a conversation is find-or-create, not create", async () => {
  const umbrella = idOf(publishedLocation);

  const previous = await switchTo(otherEmail);
  try {
    const started = await postForm(`/posts/${umbrella}`, new Map(messageControl));
    assert.equal(started.status, 303);
    assert.match(started.location ?? "", /^\/messages\?c=[a-f0-9]{24}$/);
    conversationId = threadOf(started.location);

    const again = await postForm(`/posts/${umbrella}`, new Map(messageControl));
    assert.equal(threadOf(again.location), conversationId, "a second click must reuse the thread");
  } finally {
    cookie = previous;
  }

  const stored = await conversations.findOne({
    _id: new mongoose.Types.ObjectId(conversationId),
  });
  assert.ok(stored, "conversation should exist");
  assert.equal(String(stored.post), umbrella);
  assert.equal(stored.participants.length, 2);
  assert.deepEqual(
    stored.participants.map(String),
    [...stored.participants.map(String)].sort(),
    "participants must be stored sorted so the unique index is stable",
  );
  assert.equal(
    await conversations.countDocuments({ post: new mongoose.Types.ObjectId(umbrella) }),
    1,
    "one thread per post and pair",
  );
});

check("a second seeker on the same post gets their own thread", async () => {
  const umbrella = idOf(publishedLocation);
  const ownerCookie = cookie;

  try {
    cookie = "";
    await submit("/register", await getPage("/register"), {
      name: "Second Seeker",
      email: seekerEmail,
      password,
      role: "student",
    });
    assert.ok(cookie, "the second seeker should be signed in");

    const started = await postForm(`/posts/${umbrella}`, new Map(messageControl));
    assert.equal(started.status, 303, "a second seeker must not trip a server error");
    assert.match(started.location ?? "", /^\/messages\?c=[a-f0-9]{24}$/);
    const seekerThreadId = threadOf(started.location);
    assert.notEqual(seekerThreadId, conversationId, "each seeker holds their own thread");

    const again = await postForm(`/posts/${umbrella}`, new Map(messageControl));
    assert.equal(threadOf(again.location), seekerThreadId, "find-or-create applies to every seeker");

    const stored = await conversations.findOne({
      _id: new mongoose.Types.ObjectId(seekerThreadId),
    });
    assert.ok(stored, "the second seeker's thread should exist");
    assert.equal(String(stored.post), umbrella);
    const ids = stored.participants.map(String).sort();
    const seeker = await users.findOne({ email: seekerEmail });
    assert.ok(seeker, "the second seeker should exist");
    assert.deepEqual(ids, [String(ownerId), String(seeker._id)].sort());
    assert.equal(
      stored.pairKey,
      `${umbrella}:${ids[0]}:${ids[1]}`,
      "pairKey records the unordered pair",
    );
    assert.equal(
      await conversations.countDocuments({ post: new mongoose.Types.ObjectId(umbrella) }),
      2,
      "two pairs mean two threads",
    );
  } finally {
    cookie = ownerCookie;
  }
});

check("a message reaches both participants and the polling route", async () => {
  const previous = await switchTo(otherEmail);
  try {
    const form = await sendForm(conversationId);
    form.set("body", "Is this still at the library?");

    const sent = await postForm(`/messages?c=${conversationId}`, form);
    assert.equal(sent.status, 303);
    assert.equal(sent.location, `/messages?c=${conversationId}`);

    const thread = await getPage(`/messages/${conversationId}`);
    assert.ok(thread.includes("Is this still at the library?"), "sender sees it");

    const poll = await apiGet(`/api/conversations/${conversationId}/messages`);
    assert.equal(poll.status, 200);
    assert.equal(poll.body.messages.length, 1);
    assert.equal(poll.body.messages[0].body, "Is this still at the library?");
    assert.equal(poll.body.messages[0].mine, true, "labelled as mine for the sender");

    const inbox = await getPage("/messages");
    assert.ok(inbox.includes("Is this still at the library?"), "listed in the sender's inbox");
  } finally {
    cookie = previous;
  }

  const ownerThread = await getPage(`/messages/${conversationId}`);
  assert.ok(ownerThread.includes("Is this still at the library?"), "the poster sees it");

  const ownerPoll = await apiGet(`/api/conversations/${conversationId}/messages`);
  assert.equal(ownerPoll.body.messages[0].mine, false, "labelled as not mine for the poster");

  const ownerInbox = await getPage("/messages");
  assert.ok(ownerInbox.includes("Is this still at the library?"), "listed in the poster's inbox");
});

check("an empty message is refused and nothing is stored", async () => {
  const before = await conversations.countDocuments({});
  const form = await sendForm(conversationId);
  form.set("body", "   ");

  const result = await postForm(`/messages?c=${conversationId}`, form);
  assert.equal(result.location, `/messages?c=${conversationId}&error=empty`);

  const stored = await conversations.findOne({ _id: new mongoose.Types.ObjectId(conversationId) });
  assert.equal(stored.messages.length, 1, "no message should have been added");
  assert.ok(before >= 1);
});

check("a third account cannot reach the thread by URL", async () => {
  const ownerCookie = cookie;
  // Scraped while still the owner: the third account cannot load the page that
  // carries the send action, which is the point of the next assertion.
  const form = await sendForm(conversationId);

  try {
    cookie = "";
    await submit("/register", await getPage("/register"), {
      name: "Third Checker",
      email: thirdEmail,
      password,
      role: "student",
    });

    assert.equal(
      (await fetch(`${base}/messages/${conversationId}`, {
        headers: { cookie },
      })).status,
      404,
      "the thread page should be indistinguishable from a missing one",
    );

    const poll = await apiGet(`/api/conversations/${conversationId}/messages`);
    assert.equal(poll.status, 404, "the polling route should refuse too");

    form.set("body", "let me in");
    const sent = await postForm(`/messages?c=${conversationId}`, form);
    assert.equal(sent.status, 303);
    assert.equal(sent.location, "/messages", "posting should bounce without a target");

    const stored = await conversations.findOne({ _id: new mongoose.Types.ObjectId(conversationId) });
    assert.equal(stored.messages.length, 1, "the message must not have landed");
  } finally {
    cookie = ownerCookie;
  }
});

check("the polling route refuses an anonymous caller", async () => {
  const poll = await apiGet(`/api/conversations/${conversationId}/messages`, "");
  assert.equal(poll.status, 401);
});

check("a withdrawn post keeps its thread readable", async () => {
  // The post is the owner's; the other account only discusses it.
  withdrawnPostId = await newPost("Check post: withdrawn but discussed");

  const previous = await switchTo(otherEmail);
  try {
    const start = new Map(messageControl);
    start.set("postId", withdrawnPostId);
    const started = await postForm(`/posts/${withdrawnPostId}`, start);
    withdrawnConversationId = threadOf(started.location);
    assert.notEqual(
      withdrawnConversationId,
      conversationId,
      "a different post must get its own thread",
    );

    const form = await sendForm(withdrawnConversationId);
    form.set("body", "I still need to collect this");
    await postForm(`/messages?c=${withdrawnConversationId}`, form);
  } finally {
    cookie = previous;
  }

  const gone = await postForm(
    `/posts/${withdrawnPostId}`,
    ownerControls(await getPage(`/posts/${withdrawnPostId}`))[DELETE],
  );
  assert.equal(gone.status, 303);

  const post = await posts.findOne({ _id: new mongoose.Types.ObjectId(withdrawnPostId) });
  assert.equal(post.status, "deleted");

  // A deleted post cannot be the start of a new thread, even by POST.
  const thirdCookie = await switchTo(thirdEmail);
  try {
    const blockedForm = new Map(messageControl);
    blockedForm.set("postId", withdrawnPostId);
    const blocked = await postForm(`/posts/${withdrawnPostId}`, blockedForm);
    assert.equal(blocked.status, 303, "messaging a deleted post must not error");
    assert.equal(blocked.location, `/posts/${withdrawnPostId}`, "the deleted post is refused");
    assert.equal(
      await conversations.countDocuments({ post: new mongoose.Types.ObjectId(withdrawnPostId) }),
      1,
      "no thread may be opened on a deleted post",
    );
  } finally {
    cookie = thirdCookie;
  }

  const thread = await getPage(`/messages/${withdrawnConversationId}`);
  assert.ok(thread.includes("I still need to collect this"), "messages stay readable");
  assert.ok(
    thread.includes("withdrawn"),
    "the thread should say the post was withdrawn",
  );

  const poll = await apiGet(`/api/conversations/${withdrawnConversationId}/messages`);
  assert.equal(poll.status, 200, "polling still works");
  assert.equal(poll.body.messages.length, 1);
});

check("a password reset link sets a working password", async () => {
  await issueToken(RESET_TOKEN, 30);

  const before = await getPage("/", "");
  assert.ok(
    before.includes("Sign in"),
    "the reset account should not be signed in yet",
  );

  const done = await resetTo(RESET_TOKEN, NEW_PASSWORD);
  assert.equal(done.status, 303, "a valid reset should redirect");
  assert.match(done.location ?? "", /^\/login\?reset=1$/, "it should land on sign in");
});

check("the new password works and the old one stops working", async () => {
  const stale = await submit("/login", await getPage("/login", ""), {
    email: resetEmail,
    password: OLD_PASSWORD,
  });
  assert.notEqual(stale.status, 303, "the old password must be refused");

  const fresh = await submit("/login", await getPage("/login", ""), {
    email: resetEmail,
    password: NEW_PASSWORD,
  });
  assert.equal(fresh.status, 303, "the new password should be accepted");
  assert.ok(cookie, "signing in should issue a session cookie");
});

check("the link cannot be used a second time", async () => {
  const replay = await resetTo(RESET_TOKEN, "yet-another-password-3");
  assert.equal(replay.status, 200, "a spent link should not redirect");
  const stored = await users.findOne({ email: resetEmail });
  assert.ok(
    await bcrypt.compare(NEW_PASSWORD, stored.passwordHash),
    "the replay must not have changed the password",
  );
});

check("a link cannot be used after it expires", async () => {
  const expired = `check-expired-${Date.now()}`;
  await issueToken(expired, -1);
  const attempt = await resetTo(expired, "some-longer-password-4");
  assert.equal(attempt.status, 200, "an expired link should not redirect");
});

check("a link without a token is refused", async () => {
  const attempt = await getPage("/reset-password", "");
  assert.ok(
    attempt.includes("missing its token"),
    "a tokenless link should explain itself",
  );
});

check("resetting to the same password is refused", async () => {
  const same = `check-same-${Date.now()}`;
  await issueToken(same, 30);
  const attempt = await resetTo(same, NEW_PASSWORD);
  assert.equal(attempt.status, 200, "an unchanged password should not redirect");
});

check("a session held before the reset stops working", async () => {
  // Sign in first, so the cookie was issued before passwordChangedAt moved.
  await submit("/login", await getPage("/login", ""), {
    email: resetEmail,
    password: NEW_PASSWORD,
  });
  const staleCookie = cookie;

  const fresh = `check-invalidates-${Date.now()}`;
  await issueToken(fresh, 30);
  const done = await resetTo(fresh, "a-third-password-5");
  assert.equal(done.status, 303, "the reset itself should succeed");

  const after = await getPage("/", staleCookie);
  assert.ok(
    after.includes("Sign in") && !after.includes("Sign out"),
    "a cookie issued before the reset should no longer be signed in",
  );
});

check("the request form is public and answers the same for any address", async () => {
  await resets.deleteMany({ user: resetUserId });
  const page = await getPage("/forgot-password", "");
  assert.ok(page.includes("Send reset link"), "the form should be public");

  const known = await postFormText("/forgot-password", page, { email: resetEmail });
  const unknown = await postFormText("/forgot-password", page, {
    email: `nobody-${stamp}@example.edu`,
  });

  assert.ok(known.includes(ACKNOWLEDGED), "a known address gets the fixed reply");
  assert.ok(unknown.includes(ACKNOWLEDGED), "an unknown address gets the same reply");

  const issued = await resets.find({ user: resetUserId }).toArray();
  assert.equal(issued.length, 1, "only the registered address should hold a token");
});

check("the request form is rate limited to three an hour", async () => {
  await resets.deleteMany({ user: resetUserId });
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await submit("/forgot-password", await getPage("/forgot-password", ""), {
      email: resetEmail,
    });
  }
  const issued = await resets.find({ user: resetUserId }).toArray();
  assert.equal(issued.length, 3, "the fourth request should not have issued a token");
});

check("a stale token does not count toward the limit", async () => {
  await resets.deleteMany({ user: resetUserId });
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  await resets.insertOne({
    user: resetUserId,
    tokenHash: tokenHash(`old-${Date.now()}`),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    createdAt: twoHoursAgo,
    updatedAt: twoHoursAgo,
  });

  await submit("/forgot-password", await getPage("/forgot-password", ""), {
    email: resetEmail,
  });

  const fresh = await resets
    .find({
      user: resetUserId,
      createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) },
    })
    .toArray();
  assert.equal(
    fresh.length,
    1,
    "a two hour old token should not use up one of the three places",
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

// Threads reference posts and users, so clear them before the rows they point at.
if (ownerId) {
  await conversations.deleteMany({ participants: ownerId });
}
await conversations.deleteMany({
  post: { $in: (await posts.find({ title: /^Check post: / }).toArray()).map((p) => p._id) },
});
await posts.deleteMany({ title: /^Check post: / });
await resets.deleteMany({ user: resetUserId });
await users.deleteMany({ email: { $in: [email, otherEmail, seekerEmail, thirdEmail, resetEmail] } });

console.log(failed === 0 ? `\nAll ${checks.length} checks passed.` : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);