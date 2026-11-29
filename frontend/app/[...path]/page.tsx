import { Application } from "@/components/application";
import { notFound } from "next/navigation";
import { isKnownRoute } from "@/lib/routes";
export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  if (!isKnownRoute("/" + path.join("/"))) notFound();
  return <Application path={"/" + path.join("/")} />;
}
