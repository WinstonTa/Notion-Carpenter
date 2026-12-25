import { expect, it } from "vitest";
import { isLocalRequest } from "./local-request";

it.each([
  ["localhost:3000", true], ["127.0.0.1:3000", true], ["[::1]:3000", true], ["LOCALHOST", true],
  ["example.com", false], ["localhost.example.com", false], ["192.168.1.4:3000", false], ["", false], [null, false],
])("%s -> %s", (host, expected) => expect(isLocalRequest(host)).toBe(expected));
