import { describe, expect, it } from "vitest";
import { isPermission } from "./auth.js";

describe("isPermission", () => {
  it.each(["articles:read", "articles:write", "articles:publish", "admin"])(
    "accepts %s",
    (value) => {
      expect(isPermission(value)).toBe(true);
    },
  );

  it.each(["articles:delete", "ADMIN", "", 42, undefined])("rejects %j", (value) => {
    expect(isPermission(value)).toBe(false);
  });
});
