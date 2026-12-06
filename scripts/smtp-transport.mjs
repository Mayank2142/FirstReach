import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const driver = fileURLToPath(new URL("./send_test_mail.py", import.meta.url));

export function smtpTransport(configuration = process.env) {
  return {
    send(input) {
      return new Promise((resolve, reject) => {
        const child = spawn(configuration.PROOFR_PYTHON || "python", [driver], {
          env: configuration,
          stdio: ["pipe", "pipe", "ignore"],
          timeout: 8500,
          windowsHide: true,
        });
        const chunks = [];
        child.stdout.on("data", (chunk) => chunks.push(chunk));
        child.on("error", reject);
        child.stdin.on("error", reject);
        child.on("close", (code) => {
          if (code !== 0) {
            reject(new Error("SMTP result unavailable"));
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            reject(new Error("Invalid SMTP result"));
          }
        });
        child.stdin.end(JSON.stringify(input));
      });
    },
  };
}

export function smtpConfigured(configuration) {
  return Boolean(configuration.SMTP_HOST && configuration.SMTP_PORT && configuration.OWNER_FROM &&
    configuration.OWNER_TEST_TO && configuration.OWNER_SEND_SECRET?.length >= 24 &&
    ["starttls", "ssl"].includes(configuration.SMTP_MODE ?? "starttls") &&
    Boolean(configuration.SMTP_USER) === Boolean(configuration.SMTP_PASSWORD));
}
