import { describe, expect, it } from "vitest";
import { parseRepoName } from "./intake";

describe("parseRepoName (D58)", () => {
  it.each([
    ["octocat/Hello-World", "octocat/Hello-World"],
    ["https://github.com/octocat/Hello-World", "octocat/Hello-World"],
    ["https://github.com/octocat/Hello-World.git", "octocat/Hello-World"],
    ["github.com/octocat/Hello-World/tree/main/src", "octocat/Hello-World"],
    ["git@github.com:octocat/Hello-World.git", "octocat/Hello-World"],
    ["  octocat/Hello-World/  ", "octocat/Hello-World"],
  ])("reads %s", (input, expected) => {
    expect(parseRepoName(input)).toBe(expected);
  });

  it.each(["", "octocat", "https://gitlab.com/a/b", "-bad/name", "owner/..", "a b/c"])("refuses %s", (input) => {
    expect(parseRepoName(input)).toBeNull();
  });
});
