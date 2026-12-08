// The roles on a shared committee, as the app reads them. The database enforces them; this checks the app agrees.
import { asRole, rankOf, ROLE_NAME, GIVEN } from "./chamberRoles.ts";
let checks = 0;
const ok = (v: unknown, m: string) => { checks++; if (!v) { console.error("FAIL", m); process.exit(1); } };

ok(asRole("notes") === "notes" && asRole("cochair") === "cochair" && asRole("head") === "head" && asRole("admin") === "admin", "each stored role is read as itself");
ok(asRole("chair") === "cochair" && asRole(null) === "cochair" && asRole(undefined) === "cochair" && asRole("anything") === "cochair", "an old or unknown role is a Co-Chair, never more");
ok(asRole("notes", true) === "owner" && asRole(null, true) === "owner", "whoever shared it is the owner whatever their row says");
ok(rankOf("owner") === "head" && rankOf("admin") === "head" && rankOf("head") === "head", "the owner, a Collex admin and a Head Chair all rank as Head Chair");
ok(rankOf("cochair") === "cochair" && rankOf("notes") === "notes", "a Co-Chair and a Notepasser keep their own rank");
ok(rankOf(asRole("chair")) !== "head" && rankOf(asRole("")) !== "head", "nothing unknown is ever read as a Head Chair");
ok(ROLE_NAME.notes === "Notepasser" && ROLE_NAME.cochair === "Co-Chair" && ROLE_NAME.head === "Head Chair" && ROLE_NAME.owner === "Head Chair" && ROLE_NAME.admin === "Admin", "the names people read");
ok(GIVEN.join() === "head,cochair,notes", "the three roles that can be given");
console.log(`chamberRoles: ${checks} checks passed`);
