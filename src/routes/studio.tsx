import { createFileRoute } from "@tanstack/react-router";
import { StageApp } from "@/components/stage/stage-app";

export const Route = createFileRoute("/studio")({ component: StageApp });
