import type { Metadata } from "next";
import RobotTwinDashboard from "@/components/dashboard/RobotTwinDashboard";

/*
 * The route for "/". In the App Router, page.tsx is a Server Component by default.
 * It stays thin: it sets the page metadata and renders the client-side dashboard,
 * which holds all the interactive state ("use client" lives there, not here).
 */
export const metadata: Metadata = {
  title: "Robot Twin",
  description: "A browser-based digital twin of a 4-axis robot arm",
};

export default function HomePage() {
  return <RobotTwinDashboard />;
}
