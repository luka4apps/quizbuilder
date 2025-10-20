import { useLocation, useParams, Link } from "react-router-dom";

export default function SummaryPage() {
  const { state } = useLocation() as any;
  const { username = "demo", slug = "demo-quiz" } = useParams();
  const score = Number(state?.score || 0);
  return (
    <div className="min-h-screen">
      <div className="max-w-2xl mx-auto px-6 py-12 text-center">
        <div className="text-sm text-zinc-500">@{username}/{slug}</div>
        <h1 className="mt-2 text-2xl font-semibold">Summary</h1>
        <div className="mt-6 text-5xl font-bold text-brand-600">{Math.round(score * 100)}%</div>
        <div className="mt-2 text-zinc-600">Weighted score</div>
        <div className="mt-8">
          <Link to={`/@${username}/${slug}`} className="px-4 py-2 rounded border hover:bg-zinc-50">Retake</Link>
          <Link to="/app" className="ml-3 px-4 py-2 rounded bg-brand-500 text-white hover:bg-brand-600">Back to Dashboard</Link>
        </div>
      </div>
    </div>
  );
}
