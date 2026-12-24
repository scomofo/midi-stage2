import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HouseLights } from "@/components/stage/house-lights";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  return (
    <HouseLights
      onStudio={() => void navigate({ to: "/studio" })}
      onGig={(riff) => void navigate({ to: "/studio", hash: "gig-" + riff.join("") })}
    />
  );
}
