// 使い方: npm run hash-password -- '12文字以上のパスワード'
import { scryptSync, randomBytes } from "node:crypto";

const pw = process.argv[2];
if (!pw || pw.length < 12) {
  console.error("12文字以上のパスワードを引数で渡してください。例: npm run hash-password -- 'my-long-password'");
  process.exit(1);
}
const salt = randomBytes(16).toString("base64url");
const hash = scryptSync(pw, salt, 64).toString("base64url");
console.log(["scrypt", salt, hash].join(":"));
