import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set. Copy .env.example to .env.local.");
  process.exit(1);
}

await mongoose.connect(uri);
const db = mongoose.connection.db;
const users = db.collection("users");
const posts = db.collection("posts");

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "admin-password-1";
const USER_PASSWORD = process.env.SEED_USER_PASSWORD || "student-password-1";

const people = [
  { name: "Campus Administrator", email: "admin@example.edu", role: "admin", source: "admin" },
  { name: "Aisha Rahman", email: "aisha@example.edu", role: "student", source: "admin", studentId: "CS-2201", department: "Computer Science" },
  { name: "Daniel Okoye", email: "daniel@example.edu", role: "student", source: "admin", studentId: "EC-1145", department: "Electronics" },
  { name: "Mei Lin", email: "mei@example.edu", role: "student", source: "admin", studentId: "ME-3310", department: "Mechanical" },
  { name: "Priya Nair", email: "priya@example.edu", role: "student", source: "admin", studentId: "BA-2087", department: "Business" },
  { name: "Tom Alvarez", email: "tom@example.edu", role: "staff", source: "admin", department: "Library Services" },
  { name: "Sara Haddad", email: "sara@example.edu", role: "staff", source: "admin", department: "Cafeteria" },
  { name: "Ben Osei", email: "ben@example.edu", role: "student", source: "self", studentId: "PH-1902", department: "Physics" },
];

const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
const userPasswordHash = await bcrypt.hash(USER_PASSWORD, 10);

const userIds = {};
for (const person of people) {
  // The raw driver bypasses Mongoose timestamps, so createdAt and updatedAt are
  // written explicitly. Without them the admin table has no joined date and
  // sorting by creation order is meaningless.
  const now = new Date();
  const { _id } = await users.findOneAndUpdate(
    { email: person.email },
    {
      $set: {
        ...person,
        passwordHash: person.role === "admin" ? passwordHash : userPasswordHash,
        status: "active",
        passwordChangedAt: new Date(),
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: "after" },
  );
  userIds[person.email] = _id;
}

// Anyone seeded before timestamps existed has none. Backfill rather than
// re-create, so re-running the seed stays idempotent.
await users.updateMany(
  { createdAt: { $exists: false } },
  { $set: { createdAt: new Date(), updatedAt: new Date() } },
);

await posts.deleteMany({});

const seedPosts = [
  { poster: "aisha@example.edu", type: "lost", title: "Black wireless earbuds case", description: "Left my black earbuds case on a table in the Main Library second floor. The case has a small scratch on the front. Contains one earbud and a charger.", category: "electronics", location: "Main Library", age: 2 },
  { poster: "daniel@example.edu", type: "found", title: "Found student ID card near the Cafeteria", description: "Picked up an ID card on the Cafeteria floor near the north tables this afternoon. Handed in to the front desk, they said it may belong to someone in the Business department.", category: "id-cards", location: "Cafeteria", age: 1 },
  { poster: "mei@example.edu", type: "lost", title: "Engineering notebook with blue cover", description: "Lost a A5 notebook with a blue cover, filled with first year lecture notes. Last seen in the Laboratory Block during the Tuesday lab session.", category: "notebooks", location: "Laboratory Block", age: 4 },
  { poster: "priya@example.edu", type: "found", title: "Keys on a red carabiner", description: "Three keys on a red carabiner plus a small brass padlock, found on a bench in the Student Centre. Asking the owner to describe the keys before handing over.", category: "keys", location: "Student Centre", age: 3 },
  { poster: "tom@example.edu", type: "found", title: "Grey hoodie left on a Lecture Hall chair", description: "Plain grey hoodie, size medium, left on a chair in Lecture Hall 3 after the morning session. It is behind the Library Services desk.", category: "clothing", location: "Lecture Halls", age: 1 },
  { poster: "sara@example.edu", type: "lost", title: "Cafeteria staff access card", description: "Lost my staff access card somewhere in the Cafeteria area during the evening shift. It has my name on it and a photograph. I cannot get into the back area without it.", category: "id-cards", location: "Cafeteria", age: 5 },
  { poster: "ben@example.edu", type: "lost", title: "Physics textbook, Halliday 12th edition", description: "Left the Physics textbook in the Examination Hall after the Monday paper. Name written on the inside cover in blue pen.", category: "books", location: "Exam Hall", age: 2 },
  { poster: "aisha@example.edu", type: "found", title: "AirPods charging case, white, slightly yellowed", description: "Found a white charging case in the Gymnasium changing room. No earbuds inside. Holding it at the Sports Complex desk.", category: "electronics", location: "Gymnasium", age: 6 },
  { poster: "mei@example.edu", type: "lost", title: "Umbrella, dark blue, wooden handle", description: "Left a dark blue folding umbrella with a wooden handle in the Auditorium during the guest lecture. It was raining hard when I left.", category: "other", location: "Auditorium", age: 8 },
  { poster: "daniel@example.edu", type: "found", title: "Football, size 5, near the Sports Complex", description: "A well used football was left beside the goalposts. It is with the Sports Complex staff.", category: "sports", location: "Sports Complex", age: 9 },
  { poster: "priya@example.edu", type: "lost", title: "Laptop charger, USB-C, 65W", description: "Lost a 65W USB-C charger in the Admin Block. It has a sticker on it. I need it for coursework tonight.", category: "electronics", location: "Admin Block", age: 1, status: "resolved" },
  { poster: "tom@example.edu", type: "lost", title: "Reading glasses in a green case", description: "Lost my reading glasses in a dark green hard case, probably in the Department Library. I am very short-sighted without them.", category: "other", location: "Department Library", age: 1, status: "resolved" },
  { poster: "sara@example.edu", type: "lost", title: "Old calculator, duplicate post", description: "This was an accidental duplicate post and has been withdrawn.", category: "other", location: "Other", age: 1, status: "deleted" },
];

await posts.insertMany(
  seedPosts.map((post) => ({
    type: post.type,
    title: post.title,
    description: post.description,
    category: post.category,
    location: post.location,
    dateLostOrFound: daysAgo(post.age),
    status: post.status || "open",
    poster: userIds[post.poster],
    photoUrl: null,
    createdAt: daysAgo(post.age),
    updatedAt: daysAgo(post.age),
    resolvedAt: post.status === "resolved" ? daysAgo(post.age - 0.5) : null,
    deletedAt: post.status === "deleted" ? daysAgo(post.age - 0.5) : null,
  })),
);

await posts.createIndex({ status: 1, type: 1, createdAt: -1 });
await posts.createIndex({ title: "text", description: "text" });

console.log(`Seeded ${people.length} users and ${seedPosts.length} posts.`);
console.log(`Admin login:  admin@example.edu / ${ADMIN_PASSWORD}`);
console.log(`User login:   aisha@example.edu / ${USER_PASSWORD}`);

await mongoose.disconnect();
