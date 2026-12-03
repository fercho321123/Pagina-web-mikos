import Tracker from "@/components/Tracker";
export const metadata = { title: "Sigue tu pedido · MIKOS", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Tracker token={token} />;
}
