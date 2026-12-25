import { APIErrorCode, APIResponseError } from "@notionhq/client";
import { expect, it } from "vitest";
import { describeScanError } from "./scan-error";

const apiError = (code: APIErrorCode, status: number) =>
  Object.assign(Object.create(APIResponseError.prototype), { name: "APIResponseError", code, status, message: "secret detail" });

it("tells the user how to fix a rejected token", () => {
  expect(describeScanError(apiError(APIErrorCode.Unauthorized, 401))).toMatch(/NOTION_TOKEN/);
  expect(describeScanError(apiError(APIErrorCode.RateLimited, 429))).toMatch(/Wait a minute/);
});

it.each([new Error("secret detail"), null, "text"])("never repeats unknown error text", (error) => {
  expect(describeScanError(error)).not.toMatch(/secret|text/);
});
