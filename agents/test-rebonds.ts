// 14/12 : tests de avisDeRetard (un avis « Delay » n'est pas un rebond). node agents/test-rebonds.ts
import { avisDeRetard } from "./lib/boites-envoi.ts";
const cas: [string, string, boolean][] = [
  ["Delivery Status Notification (Delay)", "Action: delayed\nStatus: 4.7.1", true],
  ["Delivery Status Notification (Delay)", "", true],
  ["Delivery Status Notification (Failure)", "Action: failed\nStatus: 5.1.1", false],
  ["Delivery Status Notification (Failure)", "Action: failed\nStatus: 4.7.1", false],
  ["Undelivered Mail Returned to Sender", "Action: failed\nStatus: 5.1.1", false],
  ["Mail delivery failed: returning message to sender", "", false],
  ["Warning: message delayed", "Action: delayed", true],
];
let ko = 0;
for (const [s, b, att] of cas) { const r = avisDeRetard(s, b); if (r !== att) { ko++; console.log("ÉCHEC", s, JSON.stringify(b), r); } }
console.log(ko ? `${ko} échec(s)` : `${cas.length} cas OK`); process.exit(ko ? 1 : 0);
