import { it } from "vitest";
import { getPersonRoles, mergeRoleSpells } from "@/lib/people";
const y = (s: string) => Number(s.slice(0, 4));
it("scan", () => {
  const all = getPersonRoles();
  const by = new Map<string, typeof all>();
  for (const r of all) { const g = by.get(r.person_id) ?? []; g.push(r); by.set(r.person_id, g); }
  const out: string[] = [];
  for (const [pid, rs] of by) {
    const m = mergeRoleSpells(rs);
    for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
      const a = m[i]!, b = m[j]!;
      const ae = y(a.to_date ?? a.from_date), be = y(b.to_date ?? b.from_date);
      if (y(a.from_date) > be || y(b.from_date) > ae) continue;
      out.push(`${pid}\t${a.category}/${b.category}\t${a.title} [${a.organization_id ?? "-"}|${a.body ?? "-"}] ${a.from_date}-${a.to_date ?? ""}\t${b.title} [${b.organization_id ?? "-"}|${b.body ?? "-"}] ${b.from_date}-${b.to_date ?? ""}`);
    }
  }
  require("node:fs").writeFileSync("/tmp/scan/overlaps.tsv", out.join("\n"));
  console.log(all.length, by.size, out.length);
});
