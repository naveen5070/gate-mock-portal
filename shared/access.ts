import type { MockTest } from "./types";

export function requiresAccountForTest(
  test: Pick<MockTest, "id" | "category" | "subject">
): boolean {
  const isTopicPracticeTest =
    test.category === "repeated" || test.id.startsWith("topic-mock-");
  return isTopicPracticeTest && test.subject !== "GA";
}
