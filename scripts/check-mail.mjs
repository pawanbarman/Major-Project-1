import { mailMode, verifyMailTransport } from "../src/lib/mail.ts";

const mode = mailMode();

if (mode === "log") {
  console.log("MAIL_MODE=log, so nothing is sent.");
  console.log("Set MAIL_MODE=smtp in .env.local to talk to Brevo for real.");
  process.exit(0);
}

try {
  await verifyMailTransport();
  console.log("ok   Brevo accepted the SMTP credentials");
  console.log("");
  console.log("A successful handshake does not prove the From domain is authenticated.");
  console.log("Send one real message and check that the From address is unchanged.");
} catch (error) {
  console.error("FAIL Brevo rejected the SMTP credentials");
  console.error(`     ${error.message}`);
  console.error("");
  console.error("Two usual causes:");
  console.error("  1. BREVO_SMTP_KEY holds the v3 API key instead of the SMTP key.");
  console.error("     They are different secrets. SMTP keys start with xsmtpsib-.");
  console.error("  2. The relay hostname was pasted into BREVO_SMTP_LOGIN as well.");
  console.error("     The login is just the address Brevo showed under SMTP & API.");
  process.exit(1);
}