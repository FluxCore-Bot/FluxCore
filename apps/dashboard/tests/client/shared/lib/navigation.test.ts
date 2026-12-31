import { describe, it, expect } from "vitest";
import { NAV_GROUPS, navItems } from "../../../../src/client/shared/lib/navigation";

describe("navigation registry", () => {
  it("lists every guild route", () => {
    expect(navItems).toHaveLength(18);
  });

  it("gives every item a guild-scoped path, an i18n key, and an icon", () => {
    for (const item of navItems) {
      expect(item.path).toMatch(/^\/guild\/\$guildId\//);
      expect(item.i18nKey).toMatch(/^nav\./);
      expect(item.icon).toBeTruthy();
    }
  });

  it("puts every page but the overview in a group, in the order of the groups", () => {
    const [overview, ...rest] = navItems;
    expect(overview.group).toBeUndefined();
    const order = NAV_GROUPS.map((group) => group.id);
    expect([...new Set(rest.map((item) => item.group))]).toEqual(order);
    const positions = rest.map((item) => (item.group ? order.indexOf(item.group) : -1));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("uses unique paths", () => {
    const paths = navItems.map((i) => i.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("permission-gates every item except the overview", () => {
    const ungated = navItems.filter((i) => !i.permission);
    expect(ungated.map((i) => i.path)).toEqual(["/guild/$guildId/overview"]);
  });
});
