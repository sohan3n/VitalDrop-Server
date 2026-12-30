import "dotenv/config";
import { MongoClient } from "mongodb";

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || "vitaldrop";

// Optional: set these in your shell or .env before running to promote real registered accounts
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const VOLUNTEER_EMAIL = process.env.SEED_VOLUNTEER_EMAIL?.trim().toLowerCase();

if (!MONGODB_URI) {
  console.error("Missing MONGODB_URI in environment.");
  process.exit(1);
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const SAMPLE_DONORS = [
  {
    name: "Tanvir Ahmed",
    email: "tanvir.donor@vitaldrop.demo",
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Dhanmondi",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(120)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Nusrat Jahan",
    email: "nusrat.donor@vitaldrop.demo",
    bloodGroup: "A+",
    district: "Dhaka",
    upazila: "Mirpur",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: "",
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Farhan Mahmud",
    email: "farhan.donor@vitaldrop.demo",
    bloodGroup: "B+",
    district: "Chattogram",
    upazila: "Hathazari",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(105)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Sadia Islam",
    email: "sadia.donor@vitaldrop.demo",
    bloodGroup: "AB+",
    district: "Chattogram",
    upazila: "Panchlaish",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(45)), // cooldown
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Rakibul Hasan",
    email: "rakibul.donor@vitaldrop.demo",
    bloodGroup: "O-",
    district: "Sylhet",
    upazila: "Sylhet Sadar",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(150)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Mehedi Karim",
    email: "mehedi.donor@vitaldrop.demo",
    bloodGroup: "A-",
    district: "Rajshahi",
    upazila: "Boalia",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: "",
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Tasnim Akter",
    email: "tasnim.donor@vitaldrop.demo",
    bloodGroup: "B-",
    district: "Khulna",
    upazila: "Khulna Sadar",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(200)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Imran Hossain",
    email: "imran.donor@vitaldrop.demo",
    bloodGroup: "AB-",
    district: "Barishal",
    upazila: "Barishal Sadar",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(100)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Jannatul Ferdous",
    email: "jannat.donor@vitaldrop.demo",
    bloodGroup: "O+",
    district: "Cumilla",
    upazila: "Cumilla Adarsha Sadar",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(30)), // cooldown
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Arifur Rahman",
    email: "arifur.donor@vitaldrop.demo",
    bloodGroup: "B+",
    district: "Dhaka",
    upazila: "Uttara",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(180)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Sumaiya Chowdhury",
    email: "sumaiya.donor@vitaldrop.demo",
    bloodGroup: "A+",
    district: "Rangpur",
    upazila: "Rangpur Sadar",
    role: "donor",
    status: "active",
    isAvailable: false,
    lastDonationDate: "",
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
  {
    name: "Shakil Mia",
    email: "shakil.donor@vitaldrop.demo",
    bloodGroup: "O+",
    district: "Mymensingh",
    upazila: "Mymensingh Sadar",
    role: "donor",
    status: "active",
    isAvailable: true,
    lastDonationDate: formatDate(daysAgo(135)),
    avatar: "https://i.ibb.co/4pDNDk1/avatar.png",
  },
];

const SAMPLE_REQUESTS = [
  { key: "seed-req-01", recipientName: "Kamrul Islam", bloodGroup: "O+", district: "Dhaka", upazila: "Dhanmondi", hospitalName: "Dhaka Medical College Hospital", fullAddress: "Secretariat Rd, Dhaka 1000", donationTime: "10:00", requestMessage: "Urgent surgery scheduled tomorrow morning.", urgency: "critical", status: "pending", daysAgoCreated: 0, donor: null },
  { key: "seed-req-02", recipientName: "Rahima Begum", bloodGroup: "A+", district: "Chattogram", upazila: "Panchlaish", hospitalName: "Chattogram Medical College Hospital", fullAddress: "57 K.B. Fazlul Kader Rd, Chattogram", donationTime: "14:30", requestMessage: "Needed for post-delivery recovery.", urgency: "urgent", status: "pending", daysAgoCreated: 0, donor: null },
  { key: "seed-req-03", recipientName: "Anwar Hossain", bloodGroup: "B+", district: "Sylhet", upazila: "Sylhet Sadar", hospitalName: "MAG Osmani Medical College Hospital", fullAddress: "Medical College Rd, Sylhet", donationTime: "11:00", requestMessage: "Regular transfusion support needed.", urgency: "standard", status: "pending", daysAgoCreated: 1, donor: null },
  { key: "seed-req-04", recipientName: "Shirin Akter", bloodGroup: "AB+", district: "Dhaka", upazila: "Mirpur", hospitalName: "Square Hospital", fullAddress: "18/F Bir Uttam Qazi Nuruzzaman Sarak", donationTime: "09:30", requestMessage: "Patient admitted in ICU.", urgency: "critical", status: "pending", daysAgoCreated: 1, donor: null },
  { key: "seed-req-05", recipientName: "Mizanur Rahman", bloodGroup: "O-", district: "Rajshahi", upazila: "Boalia", hospitalName: "Rajshahi Medical College Hospital", fullAddress: "Laxmipur, Rajshahi", donationTime: "16:00", requestMessage: "Rare blood group urgently needed.", urgency: "critical", status: "pending", daysAgoCreated: 2, donor: null },
  { key: "seed-req-06", recipientName: "Rina Das", bloodGroup: "A-", district: "Khulna", upazila: "Khulna Sadar", hospitalName: "Khulna Medical College Hospital", fullAddress: "Boyra Main Rd, Khulna", donationTime: "12:00", requestMessage: "Planned orthopedic surgery.", urgency: "standard", status: "pending", daysAgoCreated: 2, donor: null },
  { key: "seed-req-07", recipientName: "Babul Sheikh", bloodGroup: "B-", district: "Chattogram", upazila: "Hathazari", hospitalName: "Chattogram General Hospital", fullAddress: "Andarkilla, Chattogram", donationTime: "15:00", requestMessage: "Emergency accident case.", urgency: "urgent", status: "inprogress", daysAgoCreated: 3, donor: { name: "Tanvir Ahmed", email: "tanvir.donor@vitaldrop.demo" } },
  { key: "seed-req-08", recipientName: "Laila Khatun", bloodGroup: "O+", district: "Cumilla", upazila: "Cumilla Adarsha Sadar", hospitalName: "Cumilla Medical College Hospital", fullAddress: "Kuchaituli, Cumilla", donationTime: "10:30", requestMessage: "Thalassemia support.", urgency: "urgent", status: "inprogress", daysAgoCreated: 4, donor: { name: "Arifur Rahman", email: "arifur.donor@vitaldrop.demo" } },
  { key: "seed-req-09", recipientName: "Sohag Mollah", bloodGroup: "AB-", district: "Barishal", upazila: "Barishal Sadar", hospitalName: "Sher-e-Bangla Medical College Hospital", fullAddress: "Band Rd, Barishal", donationTime: "13:00", requestMessage: "Donor confirmed and on the way.", urgency: "standard", status: "inprogress", daysAgoCreated: 5, donor: { name: "Imran Hossain", email: "imran.donor@vitaldrop.demo" } },
  { key: "seed-req-10", recipientName: "Parveen Sultana", bloodGroup: "A+", district: "Dhaka", upazila: "Uttara", hospitalName: "United Hospital", fullAddress: "Plot 15, Rd 71, Gulshan, Dhaka", donationTime: "11:30", requestMessage: "Completed successfully.", urgency: "standard", status: "done", daysAgoCreated: 7, donor: { name: "Nusrat Jahan", email: "nusrat.donor@vitaldrop.demo" } },
  { key: "seed-req-11", recipientName: "Nasir Uddin", bloodGroup: "B+", district: "Mymensingh", upazila: "Mymensingh Sadar", hospitalName: "Mymensingh Medical College Hospital", fullAddress: "Charpara, Mymensingh", donationTime: "09:00", requestMessage: "Thank you to the donor.", urgency: "urgent", status: "done", daysAgoCreated: 10, donor: { name: "Farhan Mahmud", email: "farhan.donor@vitaldrop.demo" } },
  { key: "seed-req-12", recipientName: "Fatema Tuz Zohra", bloodGroup: "O+", district: "Rangpur", upazila: "Rangpur Sadar", hospitalName: "Rangpur Medical College Hospital", fullAddress: "Medical East Gate, Rangpur", donationTime: "14:00", requestMessage: "Successfully transfused.", urgency: "standard", status: "done", daysAgoCreated: 15, donor: { name: "Shakil Mia", email: "shakil.donor@vitaldrop.demo" } },
  { key: "seed-req-13", recipientName: "Harun Or Rashid", bloodGroup: "O-", district: "Dhaka", upazila: "Dhanmondi", hospitalName: "Evercare Hospital Dhaka", fullAddress: "Bashundhara R/A, Dhaka", donationTime: "16:30", requestMessage: "Appreciated the quick response.", urgency: "critical", status: "done", daysAgoCreated: 22, donor: { name: "Rakibul Hasan", email: "rakibul.donor@vitaldrop.demo" } },
  { key: "seed-req-14", recipientName: "Jahanara Begum", bloodGroup: "A+", district: "Sylhet", upazila: "Sylhet Sadar", hospitalName: "Ibn Sina Hospital Sylhet", fullAddress: "Sobhanighat, Sylhet", donationTime: "10:00", requestMessage: "Family arranged a donor internally.", urgency: "standard", status: "canceled", daysAgoCreated: 8, donor: null },
  { key: "seed-req-15", recipientName: "Tariqul Islam", bloodGroup: "B+", district: "Dhaka", upazila: "Mirpur", hospitalName: "Kurmitola General Hospital", fullAddress: "Cantonment, Dhaka", donationTime: "12:30", requestMessage: "Surgery rescheduled.", urgency: "standard", status: "canceled", daysAgoCreated: 18, donor: null },
  { key: "seed-req-16", recipientName: "Salma Akter", bloodGroup: "AB+", district: "Chattogram", upazila: "Panchlaish", hospitalName: "Imperial Hospital Chattogram", fullAddress: "Zakir Hossain Rd, Chattogram", donationTime: "15:30", requestMessage: "Urgent platelet/blood support.", urgency: "urgent", status: "done", daysAgoCreated: 35, donor: { name: "Sadia Islam", email: "sadia.donor@vitaldrop.demo" } },
];

const SAMPLE_FUNDINGS = [
  { transactionId: "SEED-SSLC-1001", provider: "sslcommerz", amount: 1500, donorName: "Tanvir Ahmed", donorEmail: "tanvir.donor@vitaldrop.demo", daysAgoCreated: 1 },
  { transactionId: "SEED-STRIPE-1002", provider: "stripe", amount: 2500, donorName: "Nusrat Jahan", donorEmail: "nusrat.donor@vitaldrop.demo", daysAgoCreated: 4 },
  { transactionId: "SEED-SSLC-1003", provider: "sslcommerz", amount: 1000, donorName: "Farhan Mahmud", donorEmail: "farhan.donor@vitaldrop.demo", daysAgoCreated: 9 },
  { transactionId: "SEED-STRIPE-1004", provider: "stripe", amount: 500, donorName: "Rakibul Hasan", donorEmail: "rakibul.donor@vitaldrop.demo", daysAgoCreated: 14 },
  { transactionId: "SEED-SSLC-1005", provider: "sslcommerz", amount: 3000, donorName: "Arifur Rahman", donorEmail: "arifur.donor@vitaldrop.demo", daysAgoCreated: 21 },
  { transactionId: "SEED-STRIPE-1006", provider: "stripe", amount: 1200, donorName: "Tasnim Akter", donorEmail: "tasnim.donor@vitaldrop.demo", daysAgoCreated: 28 },
];

async function run() {
  const client = new MongoClient(MONGODB_URI!);
  await client.connect();
  const db = client.db(DB_NAME);

  console.log(`Connected to DB "${DB_NAME}". Seeding VitalDrop data...`);

  // 1. Optional role promotion for real registered Admin & Volunteer accounts
  if (ADMIN_EMAIL) {
    const res = await db
      .collection("user")
      .updateOne(
        { email: ADMIN_EMAIL },
        { $set: { role: "admin", status: "active" } }
      );
    console.log(
      res.matchedCount
        ? `Promoted ${ADMIN_EMAIL} -> admin`
        : `Admin email ${ADMIN_EMAIL} not found in "user" collection (register first).`
    );
  }

  if (VOLUNTEER_EMAIL) {
    const res = await db
      .collection("user")
      .updateOne(
        { email: VOLUNTEER_EMAIL },
        { $set: { role: "volunteer", status: "active" } }
      );
    console.log(
      res.matchedCount
        ? `Promoted ${VOLUNTEER_EMAIL} -> volunteer`
        : `Volunteer email ${VOLUNTEER_EMAIL} not found in "user" collection (register first).`
    );
  }

  // 2. Seed sample donors
  const usersCol = db.collection("user");
  for (const donor of SAMPLE_DONORS) {
    await usersCol.updateOne(
      { email: donor.email },
      {
        $setOnInsert: {
          ...donor,
          emailVerified: false,
          createdAt: daysAgo(40),
          updatedAt: daysAgo(1),
        },
      },
      { upsert: true }
    );
  }
  console.log(`Seeded ${SAMPLE_DONORS.length} donor profiles (idempotent).`);

  // 3. Seed sample donation requests
  const requestsCol = db.collection("donationRequests");
  for (const r of SAMPLE_REQUESTS) {
    const createdAt = daysAgo(r.daysAgoCreated);
    await requestsCol.updateOne(
      { seedKey: r.key },
      {
        $setOnInsert: {
          seedKey: r.key,
          requesterName: "VitalDrop Community",
          requesterEmail: "tanvir.donor@vitaldrop.demo",
          recipientName: r.recipientName,
          recipientDistrict: r.district,
          recipientUpazila: r.upazila,
          hospitalName: r.hospitalName,
          fullAddress: r.fullAddress,
          bloodGroup: r.bloodGroup,
          donationDate: formatDate(createdAt),
          donationTime: r.donationTime,
          requestMessage: r.requestMessage,
          contactPhone: "01700000000",
          urgency: r.urgency,
          status: r.status,
          donorName: r.donor?.name ?? null,
          donorEmail: r.donor?.email ?? null,
          createdAt,
          updatedAt: createdAt,
        },
      },
      { upsert: true }
    );
  }
  console.log(`Seeded ${SAMPLE_REQUESTS.length} donation requests (idempotent).`);

  // 4. Seed sample fundings
  const fundingsCol = db.collection("fundings");
  await fundingsCol.createIndex({ transactionId: 1 }, { unique: true });
  for (const f of SAMPLE_FUNDINGS) {
    const createdAt = daysAgo(f.daysAgoCreated);
    await fundingsCol.updateOne(
      { transactionId: f.transactionId },
      {
        $setOnInsert: {
          transactionId: f.transactionId,
          provider: f.provider,
          amount: f.amount,
          currency: "BDT",
          userId: "",
          donorName: f.donorName,
          donorEmail: f.donorEmail,
          gatewayRef: f.transactionId,
          status: "completed",
          createdAt,
        },
      },
      { upsert: true }
    );
  }
  console.log(`Seeded ${SAMPLE_FUNDINGS.length} funding records (idempotent).`);

  await client.close();
  console.log("Seeding complete!");
}

run().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});