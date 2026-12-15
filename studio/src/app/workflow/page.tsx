import type { Metadata } from "next";
import { ToolsWorkflowClient } from "@/components/ToolsWorkflowClient";

export const metadata: Metadata = {
  title: "Tools & Workflow",
  description:
    "Post-production software stack and six-stage editing delivery pipeline by Atideto Technologies.",
};

export default function WorkflowPage() {
  return <ToolsWorkflowClient />;
}
